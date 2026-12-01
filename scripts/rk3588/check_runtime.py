"""Exercise the packaged web app and visual models without a camera or cloud key."""
import argparse
import os
import sys
from io import BytesIO
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)

from fastapi.testclient import TestClient
from PIL import Image
from app.api.main import app


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--require-npu", action="store_true")
    args = parser.parse_args()
    with TestClient(app) as client:
        def checked(response):
            response.raise_for_status()
            return response

        checked(client.get("/health"))
        assert 'id="root"' in checked(client.get("/rk3588")).text, "Missing built frontend"
        image = checked(client.get("/demo-images/healthy_1.jpg")).content
        board = checked(client.get("/api/v1/rk3588/telemetry")).json()
        engine = board["inference_engine"]
        print("Device:", board["board_model"], "| Engine:", engine["backend"], engine["model_file"])
        assert engine["model_file"] != "none", "Edge model unavailable"
        if args.require_npu:
            assert board["is_real_hardware"] and engine["npu_accelerated"], "RK3588 NPU is not active"
        for model in ("best_cls", "rice_cls_sota"):
            result = checked(client.post("/api/v1/vision/image", params={"model_id": model},
                                         files={"file": ("sample.jpg", image, "image/jpeg")})).json()
            assert result["top1_class"] and len(result["top5"]) == 4
            print(model, result["backend"], result["inference_ms"], "ms")
        frame = BytesIO()
        Image.new("RGB", (224, 224), "gray").save(frame, "JPEG")
        empty = checked(client.post("/api/v1/rk3588/infer_frame",
                                    files={"file": ("blank.jpg", frame.getvalue(), "image/jpeg")})).json()
        assert empty["detected"] is False and empty["top1_class"] is None
        timings = checked(client.post("/api/v1/rk3588/benchmark?runs=5")).json()
        assert len(timings["latencies"]) == 5
        print("PASS: web, models, empty frame, benchmark")


if __name__ == "__main__":
    main()
