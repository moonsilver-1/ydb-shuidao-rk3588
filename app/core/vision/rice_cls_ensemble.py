from __future__ import annotations

from io import BytesIO
from pathlib import Path
from threading import Lock
from time import perf_counter
from typing import Any

from PIL import Image

from app.core.vision.rknn_service import RICE_CLS_CN

MODEL_ID = "rice_cls_sota"
MODEL_NAME = "YOLOv8n-cls + YOLO26n-cls"
CHECKPOINT_NAMES = {
    "健康（healthy）": "healthy",
    "叶斑病（leaf blast）": "leaf_blast",
    "棕色斑点（brown spot）": "brown_spot",
    "水稻细菌性条斑病（neck blast）": "bacterial_leaf_streak",
}


class RiceClassifierEnsemble:
    """Average the two bundled classifiers' probabilities in label order."""

    def __init__(self, models_dir: Path):
        self.weights = (
            models_dir / "yolov8n_cls_best.pt",
            models_dir / "yolo26n_cls_best.pt",
        )
        self._models: list[tuple[Any, list[int]]] = []
        self._lock = Lock()

    def is_available(self) -> bool:
        return all(path.is_file() for path in self.weights)

    def _load_models(self) -> None:
        if not self.is_available():
            raise RuntimeError("融合分类需要 YOLOv8n-cls 和 YOLO26n-cls 两个权重文件")

        try:
            from ultralytics import YOLO
        except ImportError as err:
            raise RuntimeError("融合分类需要 Ultralytics 和 PyTorch 运行环境") from err

        models = []
        for path in self.weights:
            model = YOLO(str(path), task="classify", verbose=False)
            indices = {name: index for index, name in model.names.items()}
            if len(model.names) != len(CHECKPOINT_NAMES) or indices.keys() != CHECKPOINT_NAMES.keys():
                raise RuntimeError(f"融合权重的类别不匹配：{path.name}")
            models.append((model, [indices[name] for name in CHECKPOINT_NAMES]))
        self._models = models

    def infer_bytes(self, image_bytes: bytes) -> dict[str, Any]:
        try:
            with Image.open(BytesIO(image_bytes)) as source:
                image = source.convert("RGB")
        except (OSError, Image.DecompressionBombError) as err:
            raise ValueError("无法读取图片内容") from err

        with self._lock:
            if not self._models:
                self._load_models()
            started = perf_counter()
            predictions = []
            for model, indices in self._models:
                result = model.predict(image, imgsz=224, verbose=False)[0]
                scores = result.probs.data.tolist()
                predictions.append([scores[index] for index in indices])
            elapsed_ms = round((perf_counter() - started) * 1000, 2)
            device = str(self._models[0][0].device)

        averaged = (sum(scores) / len(predictions) for scores in zip(*predictions))
        ranked = sorted(zip(CHECKPOINT_NAMES.values(), averaged), key=lambda item: item[1], reverse=True)
        top5 = [
            {"cls": name, "cls_cn": RICE_CLS_CN[name], "confidence": round(score, 4)}
            for name, score in ranked
        ]
        top1 = top5[0]
        return {
            "top1_class": top1["cls"],
            "top1_class_cn": top1["cls_cn"],
            "top1_confidence": top1["confidence"],
            "top5": top5,
            "inference_ms": elapsed_ms,
            "backend": f"{MODEL_NAME} (PyTorch)",
            "device": device,
        }
