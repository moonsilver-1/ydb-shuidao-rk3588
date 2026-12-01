"""
RK3588 边缘端三引擎自适应视觉推理服务：
  1. RKNN-Toolkit-Lite2 (RK3588 3-Core NPU INT8，6 TOPS，~8~18ms)
  2. ONNXRuntime (ARM64 / x86 轻量化推理，无需 2GB PyTorch，~25~45ms)
  3. Ultralytics PyTorch (.pt 回退引擎)

设计目标：在 RK3588 开发板上开箱即用，优先吃满 3 核 NPU，未转 .rknn 时自动用 best_cls.onnx 高速推理。
"""
from __future__ import annotations

import logging
import platform
import time
from io import BytesIO
from pathlib import Path
from threading import Lock
from typing import Any

import numpy as np

RICE_CLS_NAMES = [
    "brown_spot",             # 褐斑病
    "healthy",                # 健康
    "leaf_blast",             # 稻瘟病
    "bacterial_leaf_streak",  # 细菌性条斑病
]

RICE_CLS_CN = {
    "brown_spot": "褐斑病",
    "healthy": "健康水稻",
    "leaf_blast": "稻瘟病",
    "bacterial_leaf_streak": "细菌性条斑病",
    "neck_blast": "细菌性条斑病",
}


def _softmax(logits: np.ndarray) -> np.ndarray:
    x = logits.astype(np.float32).reshape(-1)
    if np.all(x >= 0) and abs(float(np.sum(x)) - 1.0) < 0.05:
        return x
    x = x - np.max(x)
    exp = np.exp(x)
    return exp / (np.sum(exp) + 1e-9)


def _preprocess_cls_image(image_bytes: bytes, size: int = 224) -> tuple[np.ndarray, tuple[int, int]]:
    from PIL import Image

    img = Image.open(BytesIO(image_bytes)).convert("RGB")
    orig_size = img.size
    # Center crop + resize consistent with YOLOv8-cls standard preprocessing
    w, h = img.size
    side = min(w, h)
    left = (w - side) // 2
    top = (h - side) // 2
    img = img.crop((left, top, left + side, top + side)).resize((size, size), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float32) / 255.0
    return arr, orig_size


class RK3588EdgeVisionEngine:
    """自适应边缘推理引擎：自动按 RKNN NPU -> ONNXRuntime -> PyTorch 优先级加载"""

    def __init__(self, models_dir: Path):
        self.models_dir = models_dir
        self._lock = Lock()
        self._initialized = False
        self.backend_name: str = "uninitialized"
        self.backend_device: str = "cpu"
        self.active_model_path: str = ""
        self._rknn: Any = None
        self._ort_session: Any = None
        self._ort_input_name: str = ""
        self._yolo_pt: Any = None

    def _init_if_needed(self) -> None:
        if self._initialized:
            return
        with self._lock:
            if self._initialized:
                return

            rknn_path = self.models_dir / "best_cls.rknn"
            onnx_path = self.models_dir / "best_cls.onnx"
            pt_path = self.models_dir / "best_cls.pt"

            # 1. 优先尝试 RK3588 真实 NPU (rknnlite)
            if rknn_path.exists():
                # Some RKNNLite releases replace Python's process-wide log level names.
                # Keep existing aliases usable by PyTorch and the API after initialization.
                levels = logging._nameToLevel.copy()
                level_names = {level: logging.getLevelName(level) for level in levels.values()}
                try:
                    from rknnlite.api import RKNNLite  # type: ignore

                    rknn = RKNNLite()
                    ret = rknn.load_rknn(str(rknn_path))
                    if ret == 0:
                        # 调度 RK3588 全部 3 个 NPU 核心 (NPU_CORE_0_1_2)
                        ret = rknn.init_runtime(core_mask=RKNNLite.NPU_CORE_0_1_2)
                        if ret == 0:
                            self._rknn = rknn
                            self.backend_name = "RKNN-Toolkit-Lite2"
                            self.backend_device = "RK3588 NPU Core 0+1+2"
                            self.active_model_path = str(rknn_path.name)
                            self._initialized = True
                            return
                except Exception:
                    pass
                finally:
                    for name, level in levels.items():
                        logging.addLevelName(level, name)
                    for level, name in level_names.items():
                        logging.addLevelName(level, name)

            # 2. 其次使用轻量 ONNXRuntime（ARM64 RK3588 上无需安装重型 PyTorch）
            if onnx_path.exists():
                try:
                    import onnxruntime as ort  # type: ignore

                    opts = ort.SessionOptions()
                    opts.intra_op_num_threads = 4
                    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                    sess = ort.InferenceSession(
                        str(onnx_path),
                        sess_options=opts,
                        providers=["CPUExecutionProvider"],
                    )
                    self._ort_session = sess
                    self._ort_input_name = sess.get_inputs()[0].name
                    self.backend_name = "ONNX Runtime (CPU)"
                    self.backend_device = platform.machine() + " CPU"
                    self.active_model_path = str(onnx_path.name)
                    self._initialized = True
                    return
                except Exception:
                    pass

            # 3. 回退到 Ultralytics PyTorch (.pt)
            if pt_path.exists():
                try:
                    from ultralytics import YOLO  # type: ignore

                    self._yolo_pt = YOLO(str(pt_path))
                    self.backend_name = "Ultralytics YOLOv8 (PyTorch)"
                    self.backend_device = str(getattr(self._yolo_pt, "device", "cpu"))
                    self.active_model_path = str(pt_path.name)
                    self._initialized = True
                    return
                except Exception:
                    pass

            self.backend_name = "未加载分类模型"
            self.backend_device = "CPU (No Weight Loaded)"
            self._initialized = True

    def get_info(self) -> dict[str, Any]:
        self._init_if_needed()
        return {
            "backend": self.backend_name,
            "device": self.backend_device,
            "model_file": self.active_model_path or "none",
            "has_rknn_model": (self.models_dir / "best_cls.rknn").exists(),
            "has_onnx_model": (self.models_dir / "best_cls.onnx").exists(),
            "has_pt_model": (self.models_dir / "best_cls.pt").exists(),
            "npu_accelerated": self._rknn is not None,
        }

    def infer_bytes(self, image_bytes: bytes) -> dict[str, Any]:
        self._init_if_needed()
        t0 = time.perf_counter()

        if self._rknn is not None:
            arr, orig_size = _preprocess_cls_image(image_bytes, 224)
            # RKNN INT8 typically expects NHWC uint8 [1, 224, 224, 3]
            inp = np.expand_dims((arr * 255.0).clip(0, 255).astype(np.uint8), axis=0)
            outputs = self._rknn.inference(inputs=[inp])
            probs = _softmax(outputs[0])
        elif self._ort_session is not None:
            arr, orig_size = _preprocess_cls_image(image_bytes, 224)
            # ONNX YOLOv8-cls expects NCHW float32 [1, 3, 224, 224]
            inp = np.transpose(arr, (2, 0, 1))[None, ...].astype(np.float32)
            outputs = self._ort_session.run(None, {self._ort_input_name: inp})
            probs = _softmax(outputs[0])
        elif self._yolo_pt is not None:
            from PIL import Image

            img = Image.open(BytesIO(image_bytes)).convert("RGB")
            orig_size = img.size
            res = self._yolo_pt(img, verbose=False)[0]
            probs = np.array(res.probs.data.tolist(), dtype=np.float32)
        else:
            raise RuntimeError("未加载可用的分类模型")

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        ranked = sorted(
            [
                {
                    "cls": RICE_CLS_NAMES[i] if i < len(RICE_CLS_NAMES) else f"class_{i}",
                    "cls_cn": RICE_CLS_CN.get(
                        RICE_CLS_NAMES[i] if i < len(RICE_CLS_NAMES) else f"class_{i}",
                        f"类别{i}",
                    ),
                    "confidence": round(float(p), 4),
                }
                for i, p in enumerate(probs)
            ],
            key=lambda x: x["confidence"],
            reverse=True,
        )
        top1 = ranked[0] if ranked else {"cls": "healthy", "cls_cn": "健康水稻", "confidence": 0.0}

        return {
            "top1_class": top1["cls"],
            "top1_class_cn": top1["cls_cn"],
            "top1_confidence": top1["confidence"],
            "top5": ranked[:5],
            "inference_ms": elapsed_ms,
            "backend": self.backend_name,
            "device": self.backend_device,
            "image_size": {"width": orig_size[0], "height": orig_size[1]},
        }
