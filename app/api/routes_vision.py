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


@router.post("/image")
async def classify_image(
    request: Request,
    file: UploadFile = File(...),
    model_id: Optional[str] = None,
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
        return {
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
