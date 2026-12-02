import hashlib
import secrets
import time
from typing import Literal

import httpx
from pydantic import BaseModel, SecretStr
from app.api.routes_rk3588 import publish_photo
from fastapi import APIRouter, UploadFile, File, HTTPException, Request
from typing import Optional
from pathlib import Path

from starlette.concurrency import run_in_threadpool

from app.core.vision.rice_cls_ensemble import (
    CHECKPOINT_NAMES,
    MODEL_ID,
    MODEL_NAME,
    RiceClassifierEnsemble,
)
from app.core.vision.rknn_service import RK3588EdgeVisionEngine

router = APIRouter(prefix="/api/v1/vision", tags=["vision"])

_MODELS_DIR = Path(__file__).resolve().parents[1] / "models"
_edge_engine = RK3588EdgeVisionEngine(_MODELS_DIR)
_sota_engine = RiceClassifierEnsemble(_MODELS_DIR)


# Share only server-produced predictions. Images and delivery tokens are never cached.
_tickets: dict[str, dict] = {}


def _remember(result: dict) -> str:
    if len(_tickets) >= 128:
        del _tickets[next(iter(_tickets))]
    key = secrets.token_urlsafe(24)
    _tickets[key] = {"created": time.monotonic(), "photo": {
        "filename": result["filename"], "time_ms": int(time.time() * 1000),
        "label": result["top1_class_cn"], "confidence": result["top1_confidence"],
        "inference_ms": result["inference_ms"],
    }, "wechat": {}, "sending": set()}
    return key


class ShareRequest(BaseModel):
    share_id: str
    channel: Literal["phone", "wechat"]
    token: SecretStr | None = None


@router.post("/share")
async def share_result(body: ShareRequest):
    ticket = _tickets.get(body.share_id)
    if ticket is None or time.monotonic() - ticket["created"] > 3600:
        raise HTTPException(410, "这次结果已过期，请重新分类")
    photo = ticket["photo"]
    if body.channel == "phone":
        publish_photo(photo)
        return {"status": "published"}

    token = body.token.get_secret_value().strip() if body.token else ""
    if not 16 <= len(token) <= 96 or not token.isascii() or not token.isalnum():
        raise HTTPException(400, "请填写有效的 PushPlus 收件令牌")
    recipient = hashlib.sha256(token.encode()).digest()
    if recipient in ticket["wechat"]:
        return {"status": "accepted", "receipt": ticket["wechat"][recipient]}
    if recipient in ticket["sending"]:
        raise HTTPException(409, "正在提交这条微信通知")
    ticket["sending"].add(recipient)
    try:
        text = (f"{photo['filename']}\n模型初筛：{photo['label']}\n"
                f"置信度 {photo['confidence']:.1%}\n推理耗时 {photo['inference_ms']} ms")
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.post("https://www.pushplus.plus/send", json={
                "token": token, "title": "水稻照片分类结果", "content": text,
                "template": "txt", "channel": "wechat",
            })
            resp.raise_for_status()
            result = resp.json()
        if not isinstance(result, dict) or result.get("code") != 200 or not result.get("data"):
            raise HTTPException(502, "微信推送平台未受理，请检查令牌及公众号绑定状态")
        ticket["wechat"][recipient] = str(result["data"])
        return {"status": "accepted", "receipt": str(result["data"])}
    except (httpx.HTTPError, ValueError) as err:
        raise HTTPException(502, "未能确认微信平台是否收到请求，请先查看微信消息") from err
    finally:
        ticket["sending"].discard(recipient)


@router.post("/image")
async def classify_image(
    request: Request,
    file: UploadFile = File(...),
    model_id: Optional[str] = None,
    shareable: bool = False,
):
    """使用边缘分类模型，或通过 model_id 选择双模型融合分类。"""
    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="图片内容为空")

    try:
        if model_id == MODEL_ID:
            result = await run_in_threadpool(_sota_engine.infer_bytes, image_bytes)
        else:
            result = _edge_engine.infer_bytes(image_bytes)
        response = {
            "model_id": model_id or "best_cls",
            "top1_class": result["top1_class"],
            "top1_class_cn": result["top1_class_cn"],
            "top1_confidence": result["top1_confidence"],
            "top5": result["top5"],
            "inference_ms": result["inference_ms"],
            "backend": result["backend"],
            "device": result["device"],
            "filename": file.filename,
        }
        if shareable:
            response["share_id"] = _remember(response)
        return response
    except ValueError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err
    except RuntimeError as err:
        raise HTTPException(status_code=500, detail=str(err)) from err


@router.get("/models")
async def list_models(request: Request):
    """列出可用的视觉模型与当前边缘加速后端"""
    info = _edge_engine.get_info()
    pipeline = getattr(request.app.state, "pipeline", None)
    models = [
        {
            "id": "best_cls",
            "type": "classification",
            "name": "水稻病害分类模型（YOLOv8n-cls）",
            "classes": ["brown_spot", "healthy", "leaf_blast", "bacterial_leaf_streak"],
            "backend": info["backend"],
            "device": info["device"],
            "npu_accelerated": info["npu_accelerated"],
            "status": "ready" if info["model_file"] != "none" else "not_loaded",
        },
        {
            "id": MODEL_ID,
            "type": "classification",
            "name": f"水稻病害融合分类（{MODEL_NAME}）",
            "classes": list(CHECKPOINT_NAMES.values()),
            "backend": "Ultralytics (PyTorch)",
            "npu_accelerated": False,
            "status": "ready" if _sota_engine.is_available() else "not_loaded",
        },
    ]
    if pipeline and getattr(pipeline, "detector", None) and pipeline.detector.is_available():
        models.append({
            "id": "best",
            "type": "detection",
            "name": "水稻病害检测模型（YOLOv8）",
            "status": "ready",
        })
    return {"models": models, "edge_engine": info}
