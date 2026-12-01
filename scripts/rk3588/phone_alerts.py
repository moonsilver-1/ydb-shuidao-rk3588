"""Board-local phone alerts. The presentation gateway mounts the authenticated API."""
import asyncio
import base64
import hashlib
import json
import logging
import os
import re
import sqlite3
import time
from contextlib import closing
from pathlib import Path
from urllib.parse import urlsplit

import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pywebpush import WebPushException, webpush
from requests import Session

LABELS = {"leaf_blast": "稻瘟病", "brown_spot": "褐斑病", "bacterial_leaf_streak": "细菌性条斑病"}
ORIGINS = ["https://shawn-nine.vercel.app", "https://zhang-hn-1.github.io"]
PHONE_URL = ORIGINS[0] + "/riceguard/alerts/"
ROOT = Path(os.getenv("RICEGUARD_ALERT_DIR", str(Path.home() / ".local/share/riceguard-alerts")))
LOG = logging.getLogger("riceguard.alerts")


def db():
    conn = sqlite3.connect(ROOT / "alerts.db", timeout=4)
    conn.row_factory = sqlite3.Row
    return conn


def initialize():
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(db()) as c, c:
        c.executescript("""
            CREATE TABLE IF NOT EXISTS targets(kind TEXT, owner TEXT, config TEXT NOT NULL,
                PRIMARY KEY(kind, owner));
            CREATE TABLE IF NOT EXISTS alerts(id INTEGER PRIMARY KEY, created REAL NOT NULL,
                disease TEXT NOT NULL, body TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS deliveries(alert INTEGER, kind TEXT, owner TEXT, state TEXT,
                attempts INTEGER DEFAULT 0, due REAL DEFAULT 0, PRIMARY KEY(alert,kind,owner));
        """)
        c.execute("UPDATE deliveries SET state='unknown' WHERE state='sending'")
    keyfile = ROOT / "vapid.pem"
    if not keyfile.exists():
        pem = ec.generate_private_key(ec.SECP256R1()).private_bytes(serialization.Encoding.PEM,
              serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
        with os.fdopen(os.open(keyfile, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as f:
            f.write(pem)
    os.chmod(ROOT / "alerts.db", 0o600)


def public_key():
    key = serialization.load_pem_private_key((ROOT / "vapid.pem").read_bytes(), password=None)
    raw = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class Streak:
    def __init__(self):
        self.reset()

    def reset(self):
        self.label = None
        self.count = 0
        self.last = 0

    def observe(self, result, now):
        label = result.get("top1_class") if result.get("detected") is True else None
        if label not in LABELS:
            self.reset()
            return False
        self.count = self.count + 1 if label == self.label and now - self.last <= 4 else 1
        self.label, self.last = label, now
        return self.count >= 3


def enqueue(disease, body, *, owner=None):
    now = time.time()
    with closing(db()) as c, c:
        c.execute("BEGIN IMMEDIATE")
        if owner is None and c.execute("SELECT 1 FROM alerts WHERE disease=? AND created>? LIMIT 1",
                                       (disease, now - 600)).fetchone():
            return None
        targets = c.execute("SELECT kind,owner FROM targets WHERE ? IS NULL OR owner IN (?, 'wechat')",
                            (owner, owner)).fetchall()
        if not targets:
            return None
        key = c.execute("INSERT INTO alerts(created,disease,body) VALUES (?,?,?)",
                        (now, disease, body)).lastrowid
        c.executemany("INSERT INTO deliveries(alert,kind,owner,state) VALUES (?,?,?,'queued')",
                      [(key, t["kind"], t["owner"]) for t in targets])
        return key


async def monitor():
    streak = Streak()
    last_frame = None
    async with httpx.AsyncClient(timeout=3, trust_env=False) as client:
        while True:
            try:
                with closing(db()) as c:
                    bound = c.execute("SELECT 1 FROM targets LIMIT 1").fetchone()
                if bound:
                    res = await client.get("http://127.0.0.1:8000/api/v1/rk3588/display_frame")
                    res.raise_for_status()
                    frame = res.json()
                else:
                    frame = None
                if frame is None:
                    streak.reset()
                    last_frame = None
                else:
                    # Older board releases expose a JPEG and its result only; do not count a polled frame twice.
                    identity = frame.get("frame_id") or hashlib.blake2s(frame["image"].encode("ascii")).digest()
                    if identity != last_frame:
                        last_frame = identity
                        result = frame["result"]
                        if streak.observe(result, time.monotonic()):
                            code = result["top1_class"]
                            body = f"杭州 · RK3588 现场摄像头连续检出疑似{LABELS[code]}。本帧置信度 {result['top1_confidence']:.1%}，模型耗时 {result['inference_ms']} ms。"
                            enqueue(code, body)
            except Exception as e:
                streak.reset()
                last_frame = None
                LOG.warning("Phone alert input unavailable (%s)", type(e).__name__)
            await asyncio.sleep(.45 if last_frame is not None else 1)


class NoRedirects(Session):
    def request(self, *args, **kwargs):
        kwargs["allow_redirects"] = False
        return super().request(*args, **kwargs)


def deliver_one():
    now = time.time()
    with closing(db()) as c, c:
        c.execute("BEGIN IMMEDIATE")
        row = c.execute("""SELECT d.*,t.config,a.body,a.created,a.disease FROM deliveries d
            JOIN targets t USING(kind,owner) JOIN alerts a ON a.id=d.alert
            WHERE state='queued' AND due<=? ORDER BY d.alert LIMIT 1""", (now,)).fetchone()
        if not row:
            return False
        key = (row["alert"], row["kind"], row["owner"])
        c.execute("UPDATE deliveries SET state='sending',attempts=attempts+1 WHERE alert=? AND kind=? AND owner=?", key)
    title = "稻影知微 · " + ("测试通知" if row["disease"] == "test" else "疑似" + LABELS[row["disease"]])
    body = time.strftime("%Y-%m-%d %H:%M:%S", time.localtime(row["created"])) + "　" + row["body"]
    state = "failed"
    invalid = False
    try:
        if row["kind"] == "wechat":
            r = httpx.post("https://www.pushplus.plus/send", json={"token":row["config"],"title":title,
                "content":body,"template":"txt","channel":"wechat"}, timeout=10)
            state = "accepted" if r.is_success and r.json().get("code") == 200 else "failed"
            if r.status_code == 429:
                state = "queued"
        else:
            msg = {"id": row["alert"], "title": title, "body": body}
            with NoRedirects() as session:
                response = webpush(json.loads(row["config"]), data=json.dumps(msg, ensure_ascii=False),
                        vapid_private_key=str(ROOT / "vapid.pem"), vapid_claims={"sub": ORIGINS[0]},
                        ttl=900, timeout=10, requests_session=session)
                state = "accepted" if 200 <= response.status_code < 300 else "failed"
    except WebPushException as err:
        status = getattr(err.response, "status_code", None)
        invalid = status in (404, 410)
        state = "expired" if invalid else ("queued" if status == 429 else "failed" if status else "unknown")
    except Exception:
        state = "unknown"
    if state == "queued" and row["attempts"] >= 2:
        state = "failed"
    with closing(db()) as c, c:
        c.execute("UPDATE deliveries SET state=?,due=? WHERE alert=? AND kind=? AND owner=?",
                  (state, time.time()+60, *key))
        if invalid:
            c.execute("DELETE FROM targets WHERE kind=? AND owner=? AND config=?", (*key[1:], row["config"]))
    return True


async def dispatch():
    while True:
        try:
            worked = await asyncio.to_thread(deliver_one)
        except Exception as e:
            worked = False
            LOG.warning("Phone alert delivery unavailable (%s)", type(e).__name__)
        if not worked:
            await asyncio.sleep(1)


def valid_subscription(sub):
    try:
        parts = urlsplit(sub["endpoint"])
        host = parts.hostname or ""
        trusted = host in {"fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"} or host.endswith((".push.apple.com", ".push.services.mozilla.com", ".notify.windows.com"))
        if not trusted or parts.scheme != "https" or parts.port not in (None, 443) or parts.username is not None or not parts.path.strip("/"):
            return False
        for name, length in (("auth",16),("p256dh",65)):
            value = sub["keys"][name]
            if len(value)>120 or not re.fullmatch(r"[A-Za-z0-9_-]+={0,2}", value):
                return False
            raw = base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))
            if len(raw) != length:
                return False
            if name == "p256dh":
                ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(),raw)
        return len(sub["endpoint"]) <= 4096
    except (KeyError, TypeError, ValueError):
        return False


class Binding(BaseModel):
    device: str = Field(pattern=r"^[a-f0-9-]{36}$")
    subscription: dict | None = None
    token: str | None = Field(default=None, max_length=96)


def create_api(authorize):
    api = FastAPI(docs_url=None, redoc_url=None, openapi_url=None, dependencies=[Depends(authorize)])
    api.add_middleware(CORSMiddleware, allow_origins=ORIGINS, allow_methods=["POST"],
                       allow_headers=["Authorization","Content-Type"])
    @api.post("/{action}")
    def manage(action: str, binding: Binding):
        owner = binding.device
        with closing(db()) as c, c:
            if action == "web":
                if not valid_subscription(binding.subscription or {}):
                    raise HTTPException(422, "当前浏览器推送订阅无效或不受支持")
                config = json.dumps({k:binding.subscription[k] for k in ("endpoint","keys")},sort_keys=True)
                c.execute("DELETE FROM targets WHERE kind='web' AND config=? AND owner<>?", (config,owner))
                c.execute("INSERT OR REPLACE INTO targets VALUES ('web',?,?)",(owner,config))
            elif action == "wechat":
                if not re.fullmatch(r"[0-9A-Za-z_-]{16,96}", binding.token or ""):
                    raise HTTPException(422, "请填写有效的 PushPlus 消息令牌")
                c.execute("INSERT OR REPLACE INTO targets VALUES ('wechat','wechat',?)",(binding.token,))
            elif action in ("remove-web","remove-wechat"):
                kind = action[7:]
                target = owner if kind == "web" else "wechat"
                c.execute("DELETE FROM targets WHERE kind=? AND owner=?",(kind,target))
                c.execute("UPDATE deliveries SET state='cancelled' WHERE kind=? AND owner=? AND state='queued'",(kind,target))
            elif action not in ("status","test"):
                raise HTTPException(404)
        if action == "test" and not enqueue("test", "手机提醒通道测试。", owner=owner):
            raise HTTPException(409,"请先绑定一个接收渠道")
        with closing(db()) as c:
            kinds = [r[0] for r in c.execute("SELECT kind FROM targets WHERE owner IN (?, 'wechat')",(owner,))]
            rows = c.execute("""SELECT a.id,a.body,a.created,d.kind,d.state FROM deliveries d JOIN alerts a ON a.id=d.alert
                 WHERE d.owner IN (?, 'wechat') ORDER BY a.id DESC,d.kind LIMIT 12""",(owner,)).fetchall()
        return {"key":public_key(), "channels":kinds, "deliveries":[dict(r) for r in rows]}
    return api
