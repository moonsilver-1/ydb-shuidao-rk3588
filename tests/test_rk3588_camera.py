from io import BytesIO
from pathlib import Path
from unittest.mock import Mock

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw

from app.api import routes_rk3588


def test_camera_rejects_a_background_without_leaf_pixels(monkeypatch):
    engine = Mock()
    engine.infer_bytes.return_value = {"top1_class": "brown_spot", "top1_confidence": 0.94}
    monkeypatch.setattr(routes_rk3588, "_engine", engine)
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    frame = Image.new("RGB", (320, 240), "#b1a69e")
    draw = ImageDraw.Draw(frame)
    draw.ellipse((85, 50, 235, 229), fill="#bb967e")
    draw.rectangle((42, 120, 47, 127), fill="#00aa00")
    buffer = BytesIO()
    frame.save(buffer, format="JPEG")

    with TestClient(app) as client:
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": ("live.jpg", buffer.getvalue(), "image/jpeg")})

    assert response.status_code == 200
    assert response.json()["detected"] is False
    assert response.json()["top1_class"] is None
    assert response.json()["top5"] == []
    engine.infer_bytes.assert_not_called()


def test_camera_passes_a_leaf_to_the_real_inference_path(monkeypatch):
    engine = Mock()
    engine.get_info.return_value = {"model_file": "best_cls.pt"}
    engine.infer_bytes.return_value = {"top1_class": "leaf_blast", "top1_confidence": 0.94}
    monkeypatch.setattr(routes_rk3588, "_engine", engine)
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    sample = Path(__file__).resolve().parents[1] / "稻病检测演示图片集" / "leaf_blast_1.jpg"
    frame = sample.read_bytes()

    with TestClient(app) as client:
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": (sample.name, frame, "image/jpeg")})
        assert response.status_code == 200
        assert response.json()["detected"] is True
        assert response.json()["top1_class"] == "leaf_blast"
        engine.infer_bytes.assert_called_once_with(frame)

        engine.get_info.return_value = {"model_file": "none"}
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": (sample.name, frame, "image/jpeg")})
        assert response.status_code == 503
        engine.infer_bytes.assert_called_once_with(frame)


def test_camera_accepts_a_slender_yellow_leaf_on_a_plain_background(monkeypatch):
    engine = Mock()
    engine.get_info.return_value = {"model_file": "best_cls.pt"}
    engine.infer_bytes.return_value = {"top1_class": "brown_spot", "top1_confidence": 0.94}
    monkeypatch.setattr(routes_rk3588, "_engine", engine)
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    frame = Image.new("RGB", (240, 240), "#dedee5")
    ImageDraw.Draw(frame).polygon(((107, 25), (126, 25), (134, 210), (122, 220)), fill="#92833f")
    buffer = BytesIO()
    frame.save(buffer, format="JPEG", quality=80)

    with TestClient(app) as client:
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": ("live.jpg", buffer.getvalue(), "image/jpeg")})

    assert response.status_code == 200
    assert response.json()["detected"] is True
    assert response.json()["top1_class"] == "brown_spot"
    engine.infer_bytes.assert_called_once_with(buffer.getvalue())


def test_camera_classifies_the_photo_inside_a_small_rotated_demo_border(monkeypatch):
    engine = Mock()
    engine.get_info.return_value = {"model_file": "best_cls.pt"}
    engine.infer_bytes.return_value = {"top1_class": "brown_spot"}
    monkeypatch.setattr(routes_rk3588, "_engine", engine)
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    card = Image.new("RGB", (66, 66), "#e600d3")
    draw = ImageDraw.Draw(card)
    draw.rectangle((4, 4, 61, 61), fill="#dedee5")
    draw.rectangle((29, 8, 33, 57), fill="#92833f")
    card = card.rotate(12, Image.Resampling.BICUBIC, expand=True, fillcolor="#989898")
    frame = Image.new("RGB", (240, 240), "#989898")
    frame.paste(card, (132, 48))
    buffer = BytesIO()
    frame.save(buffer, format="JPEG", quality=80)

    with TestClient(app) as client:
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": ("live.jpg", buffer.getvalue(), "image/jpeg")})

    assert response.status_code == 200
    assert response.json()["detected"] is True
    assert response.json()["top1_class"] == "brown_spot"
    engine.infer_bytes.assert_called_once()
    with Image.open(BytesIO(engine.infer_bytes.call_args.args[0])) as crop:
        assert crop.size == (224, 224)
        assert crop.getpixel((110, 112))[2] < 125


def test_an_empty_demo_border_does_not_trigger_classification(monkeypatch):
    engine = Mock()
    monkeypatch.setattr(routes_rk3588, "_engine", engine)
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    frame = Image.new("RGB", (240, 240), "#989898")
    draw = ImageDraw.Draw(frame)
    draw.rectangle((112, 72, 184, 144), fill="#e600d3")
    draw.rectangle((116, 76, 180, 140), fill="#dedee5")
    buffer = BytesIO()
    frame.save(buffer, format="JPEG", quality=80)

    with TestClient(app) as client:
        response = client.post("/api/v1/rk3588/infer_frame", files={"file": ("live.jpg", buffer.getvalue(), "image/jpeg")})

    assert response.status_code == 200
    assert response.json()["detected"] is False
    engine.infer_bytes.assert_not_called()


def test_display_shares_only_current_presenters_frame():
    app = FastAPI()
    app.include_router(routes_rk3588.router)
    buffer = BytesIO()
    Image.new("RGB", (160, 160), "#444444").save(buffer, format="JPEG")
    files = {"file": ("camera.jpg", buffer.getvalue(), "image/jpeg")}
    base = "/api/v1/rk3588"

    with TestClient(app) as client:
        def presenter():
            return {"X-Display-Session": client.post(base + "/display_session").json()["session"]}

        old = presenter()
        current = presenter()
        assert client.post(base + "/infer_frame", files=files, headers=old).status_code == 409
        assert client.post(base + "/infer_frame", files=files).status_code == 200
        assert client.get(base + "/display_frame").json() is None
        result = client.post(base + "/infer_frame", files=files, headers=current).json()
        assert result["detected"] is False
        client.delete(base + "/display_session", headers=old)
        frame = client.get(base + "/display_frame").json()
        assert frame["image"] and frame["result"] == result
        client.delete(base + "/display_session", headers=current)
        assert client.get(base + "/display_frame").json() is None
        assert client.post(base + "/infer_frame", files=files, headers=current).status_code == 409
