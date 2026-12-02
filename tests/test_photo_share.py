import json

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api import routes_rk3588 as stream, routes_vision as vision


def test_photo_delivery_and_wechat_receipt(monkeypatch):
    app = FastAPI()
    app.include_router(vision.router)
    monkeypatch.setattr(vision, "_tickets", {})
    monkeypatch.setattr(stream, "_last_photo", None)
    monkeypatch.setattr(stream, "_live_result", {"state": "idle"})
    photo_id = vision._remember({
        "filename": "test.jpg", "top1_class_cn": "健康", "top1_confidence": 0.91, "inference_ms": 18,
    })
    assert "photo" not in stream._snapshot()

    provider_calls = []
    def provider(request):
        payload = json.loads(request.content)
        assert payload["channel"] == "wechat" and "91.0%" in payload["content"]
        provider_calls.append(request.url.host)
        return httpx.Response(200, json={"code": 200, "data": "test-receipt"})

    async_client = httpx.AsyncClient
    monkeypatch.setattr(vision.httpx, "AsyncClient", lambda **kw: async_client(transport=httpx.MockTransport(provider), **kw))
    with TestClient(app) as client:
        def send(channel, **params):
            return client.post("/api/v1/vision/share", json={"share_id": photo_id, "channel": channel, **params})

        assert send("phone").json()["status"] == "published"
        stream._publish_result({"state": "idle"})
        assert stream._snapshot()["photo"]["filename"] == "test.jpg"
        assert send("wechat").status_code == 400
        for _ in range(2):
            assert send("wechat", token="x" * 32).json()["receipt"] == "test-receipt"
        assert provider_calls == ["www.pushplus.plus"]
        vision._tickets[photo_id]["created"] -= 3601
        assert send("phone").status_code == 410
