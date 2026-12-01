import sys
from dataclasses import replace
from pathlib import Path
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.api import main, routes_vision
from app.core.vision.rice_cls_ensemble import RiceClassifierEnsemble


def test_sota_averages_probabilities_without_consult_credentials(monkeypatch, tmp_path):
    labels = [
        "健康（healthy）",
        "叶斑病（leaf blast）",
        "棕色斑点（brown spot）",
        "水稻细菌性条斑病（neck blast）",
    ]

    class Checkpoint:
        device = "cpu"

        def __init__(self, path, **kwargs):
            if path.endswith("yolov8n_cls_best.pt"):
                self.names = dict(enumerate(labels))
                self.scores = [0.60, 0.05, 0.20, 0.15]
            else:
                self.names = dict(enumerate(reversed(labels)))
                self.scores = [0.85, 0.05, 0.05, 0.05]

        def predict(self, source, *, imgsz, verbose):
            assert imgsz == 224
            assert source.mode == "RGB"
            return [SimpleNamespace(probs=SimpleNamespace(data=SimpleNamespace(tolist=lambda: self.scores)))]

    monkeypatch.setitem(sys.modules, "ultralytics", SimpleNamespace(YOLO=Checkpoint))
    monkeypatch.setattr(routes_vision, "_sota_engine", RiceClassifierEnsemble(routes_vision._MODELS_DIR))
    settings = replace(
        main.get_settings(), multiagent_llm="openai", multiagent_openai_api_key="",
        run_dir=str(tmp_path / "runs"), cases_dir=str(tmp_path / "cases"), kb_dir=str(tmp_path / "kb"),
    )
    monkeypatch.setattr(main, "get_settings", lambda: settings)
    sample = Path(__file__).resolve().parents[1] / "稻病检测演示图片集" / "bacterial_streak_1.jpg"
    with TestClient(main.app) as client:
        with sample.open("rb") as image:
            response = client.post(
                "/api/v1/vision/image",
                params={"model_id": "rice_cls_sota"},
                files={"file": ("bacterial_streak_1.jpg", image, "image/jpeg")},
            )
        invalid_image = client.post(
            "/api/v1/vision/image",
            params={"model_id": "rice_cls_sota"},
            files={"file": ("invalid.jpg", b"invalid image", "image/jpeg")},
        )

    assert response.status_code == 200
    result = response.json()
    assert result["model_id"] == "rice_cls_sota"
    assert result["top1_class"] == "bacterial_leaf_streak"
    assert result["top1_confidence"] == 0.5
    assert [(row["cls"], row["confidence"]) for row in result["top5"]] == [
        ("bacterial_leaf_streak", 0.5),
        ("healthy", 0.325),
        ("brown_spot", 0.125),
        ("leaf_blast", 0.05),
    ]
    assert invalid_image.status_code == 400
