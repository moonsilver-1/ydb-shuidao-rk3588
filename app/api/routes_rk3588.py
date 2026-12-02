"""
RK3588 硬件实时遥测、板端推理压测与实时摄像头帧检测路由：
  - GET  /api/v1/rk3588/telemetry   读取 RK3588 真实 Linux sysfs (NPU 3核负载/频率、CPU、温度、内存、板卡型号)
  - POST /api/v1/rk3588/benchmark   在当前板卡上运行真实热身 + N 轮推理压测，返回 P50/P95/P99/FPS
  - POST /api/v1/rk3588/infer_frame 实时摄像头单帧高速 YOLO 推理（RKNN NPU -> ONNX -> PyTorch）
"""
from __future__ import annotations

import asyncio
import base64
import json
import os
import secrets
import platform
import re
import socket
import statistics
import time
from io import BytesIO
from pathlib import Path
from typing import Any, Literal

import numpy as np
from fastapi import APIRouter, File, Header, HTTPException, Query, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse
from PIL import Image, ImageFilter, ImageOps

from app.core.vision.demo_camera_target import extract_demo_photo
from app.core.vision.rknn_service import RK3588EdgeVisionEngine

router = APIRouter(prefix="/api/v1/rk3588", tags=["rk3588"])

PROJECT_ROOT = Path(__file__).resolve().parents[2]
MODELS_DIR = PROJECT_ROOT / "app" / "models"
DEMO_IMAGE_DIR = PROJECT_ROOT / "稻病检测演示图片集"

_engine = RK3588EdgeVisionEngine(MODELS_DIR)
_prev_cpu_stat: tuple[int, int] | None = None


def _read_text(path: str) -> str | None:
    try:
        return Path(path).read_text(encoding="utf-8", errors="ignore").strip().replace("\x00", "")
    except Exception:
        return None


def _get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def _read_rk3588_npu_loads() -> tuple[list[int], float | None, int | None]:
    """尝试读取 RK3588 /sys/kernel/debug/rknpu/load 或 devfreq 节点"""
    # 示例输出: "NPU load:  Core0: 42%, Core1: 38%, Core2: 45%,"
    raw = _read_text("/sys/kernel/debug/rknpu/load")
    freq_mhz: int | None = None
    for cand in [
        "/sys/class/devfreq/fdab0000.npu/cur_freq",
        "/sys/devices/platform/fdab0000.npu/devfreq/fdab0000.npu/cur_freq",
    ]:
        f_txt = _read_text(cand)
        if f_txt and f_txt.isdigit():
            freq_mhz = round(int(f_txt) / 1_000_000)
            break

    if raw:
        nums = [int(m) for m in re.findall(r"Core\d:\s*(\d+)%", raw)]
        if len(nums) >= 3:
            cores = nums[:3]
            return cores, round(sum(cores) / len(cores), 1), freq_mhz

    # 备选：devfreq load 格式 "35@1000000000Hz"
    dev_load = _read_text("/sys/class/devfreq/fdab0000.npu/load")
    if dev_load and "@" in dev_load:
        try:
            pct = int(dev_load.split("@")[0].strip())
            return [], float(pct), freq_mhz
        except ValueError:
            pass

    return [], None, freq_mhz


def _read_linux_cpu_pct() -> float | None:
    global _prev_cpu_stat
    raw = _read_text("/proc/stat")
    if not raw:
        return None
    first = raw.splitlines()[0].split()
    if len(first) < 5 or first[0] != "cpu":
        return None
    vals = [int(v) for v in first[1:9]]
    idle = vals[3] + (vals[4] if len(vals) > 4 else 0)
    total = sum(vals)
    if _prev_cpu_stat is None:
        _prev_cpu_stat = (idle, total)
        return None
    prev_idle, prev_total = _prev_cpu_stat
    _prev_cpu_stat = (idle, total)
    dt = max(1, total - prev_total)
    di = max(0, idle - prev_idle)
    return round((1.0 - di / dt) * 100.0, 1)


def _read_linux_mem() -> tuple[float, float, float] | None:
    raw = _read_text("/proc/meminfo")
    if not raw:
        return None
    kv: dict[str, int] = {}
    for line in raw.splitlines():
        parts = line.split(":")
        if len(parts) == 2:
            num = re.findall(r"\d+", parts[1])
            if num:
                kv[parts[0].strip()] = int(num[0])
    total_kb = kv.get("MemTotal")
    avail_kb = kv.get("MemAvailable", kv.get("MemFree"))
    if not total_kb or avail_kb is None:
        return None
    used_gb = round((total_kb - avail_kb) / 1024 / 1024, 2)
    total_gb = round(total_kb / 1024 / 1024, 2)
    pct = round((total_kb - avail_kb) / total_kb * 100.0, 1)
    return used_gb, total_gb, pct


def _read_linux_temps() -> dict[str, float]:
    temps: dict[str, float] = {}
    base = Path("/sys/class/thermal")
    if not base.exists():
        return temps
    for zone in sorted(base.glob("thermal_zone*")):
        t_type = _read_text(str(zone / "type")) or zone.name
        t_val = _read_text(str(zone / "temp"))
        if t_val and t_val.lstrip("-").isdigit():
            c = round(int(t_val) / 1000.0, 1)
            if 5.0 <= c <= 115.0:
                temps[t_type] = c
    return temps


def _read_uptime_hours() -> float | None:
    raw = _read_text("/proc/uptime")
    if not raw:
        return None
    try:
        return round(float(raw.split()[0]) / 3600.0, 1)
    except Exception:
        return None


@router.get("/telemetry")
async def get_rk3588_telemetry() -> dict[str, Any]:
    """获取运行环境及可用的硬件遥测。"""
    arch = platform.machine().lower()
    sys_name = platform.system()
    board_model = _read_text("/proc/device-tree/model") or f"{sys_name} ({arch})"
    compatible = _read_text("/proc/device-tree/compatible") or ""
    is_real_rk3588 = "rk3588" in (board_model + " " + compatible).lower()

    npu_cores, npu_avg, npu_freq_mhz = _read_rk3588_npu_loads()
    cpu_pct = _read_linux_cpu_pct()
    mem_info = _read_linux_mem()
    temps = _read_linux_temps()
    uptime_h = _read_uptime_hours()
    engine_info = _engine.get_info()

    # 提取 SoC / NPU 温度
    soc_temp = None
    npu_temp = None
    for k, v in temps.items():
        kl = k.lower()
        if "npu" in kl:
            npu_temp = v
        elif "soc" in kl or "bigcore" in kl or "cpu" in kl:
            soc_temp = soc_temp or v
    return {
        "is_real_hardware": is_real_rk3588,
        "npu_sysfs_live": npu_avg is not None,
        "board_model": board_model,
        "arch": arch,
        "os": f"{sys_name} {platform.release()}",
        "lan_ip": _get_lan_ip(),
        "port": int(os.environ.get("PORT", "8000")),
        "npu": {
            "cores_pct": npu_cores,
            "avg_pct": npu_avg,
            "freq_mhz": npu_freq_mhz,
            "tops": 6.0 if is_real_rk3588 else None,
            "temp_c": npu_temp,
        },
        "cpu": {
            "usage_pct": cpu_pct,
            "cores": os.cpu_count() or 8,
            "topology": "4×Cortex-A76 @2.4GHz + 4×Cortex-A55 @1.8GHz" if is_real_rk3588 else f"{os.cpu_count() or 8} Logical Cores",
            "temp_c": soc_temp,
        },
        "memory": {
            "used_gb": mem_info[0] if mem_info else None,
            "total_gb": mem_info[1] if mem_info else None,
            "usage_pct": mem_info[2] if mem_info else None,
        },
        "uptime_hours": uptime_h,
        "inference_engine": engine_info,
        "timestamp": time.time(),
    }


@router.post("/benchmark")
async def run_rk3588_benchmark(
    runs: int = Query(default=20, ge=5, le=100),
) -> dict[str, Any]:
    """在当前设备/RK3588 上执行真实水稻病害影像热身 + N 轮推理压测"""
    engine_info = _engine.get_info()
    if engine_info["model_file"] == "none":
        raise HTTPException(status_code=503, detail="推理引擎暂不可用")
    sample_files = sorted(DEMO_IMAGE_DIR.glob("*.jpg")) if DEMO_IMAGE_DIR.exists() else []
    if not sample_files:
        raise HTTPException(status_code=503, detail="缺少基准测试样本")
    payloads = [(p.name, p.read_bytes()) for p in sample_files[:5]]

    # 预热 2 轮，消除冷启动毛刺
    for _, b in payloads[:2]:
        _engine.infer_bytes(b)

    latencies: list[float] = []
    last_pred: dict[str, Any] = {}
    for i in range(runs):
        fname, img_bytes = payloads[i % len(payloads)]
        res = _engine.infer_bytes(img_bytes)
        latencies.append(float(res["inference_ms"]))
        last_pred = {"filename": fname, **res}

    sorted_lat = sorted(latencies)
    p50 = round(statistics.median(sorted_lat), 2)
    p95 = round(sorted_lat[min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.95))], 2)
    p99 = round(sorted_lat[min(len(sorted_lat) - 1, int(len(sorted_lat) * 0.99))], 2)
    avg_ms = round(sum(sorted_lat) / len(sorted_lat), 2)
    fps = round(1000.0 / max(avg_ms, 0.1), 1)

    return {
        "runs": runs,
        "engine": engine_info,
        "avg_ms": avg_ms,
        "min_ms": round(min(sorted_lat), 2),
        "max_ms": round(max(sorted_lat), 2),
        "p50_ms": p50,
        "p95_ms": p95,
        "p99_ms": p99,
        "fps": fps,
        "latencies": [round(x, 2) for x in latencies],
        "last_sample": last_pred,
    }


def _has_visible_foliage(frame: Image.Image) -> bool:
    """Screen for green foliage or a slender leaf against a plain background."""
    crop = ImageOps.fit(frame.convert("RGB"), (160, 160), method=Image.Resampling.BILINEAR)
    red, green, blue = np.asarray(crop, dtype=np.int16).transpose(2, 0, 1)
    vegetation = (green >= 35) & (green - red >= 8) & (green - blue >= 12) & (green * 100 >= red * 107)
    # Ignore isolated green pixels and edges introduced by JPEG compression.
    coherent = Image.fromarray(vegetation).convert("L").filter(ImageFilter.MinFilter(3))
    if np.count_nonzero(np.asarray(coherent)) / vegetation.size >= 0.025:
        return True

    # Thin or yellowed leaves can have little green. Require an elongated, localized
    # foreground so warm skin tones and room backgrounds alone do not pass.
    foreground = (green >= 30) & (green - blue >= 14) & (red - blue >= 14)
    points = np.argwhere(foreground)
    if not 0.012 <= len(points) / foreground.size <= 0.28:
        return False
    minor, major = np.linalg.eigvalsh(np.cov(points, rowvar=False))
    return major >= 20 ** 2 and major >= 3.5 ** 2 * max(minor, 1)


# One presenter, one latest frame. Uvicorn runs this service with a single worker.
_display_owner: str | None = None
_display_frame: dict[str, Any] | None = None
_display_expiry: asyncio.TimerHandle | None = None


_display_source = "pc"
_frame_number = 0
_live_result: dict[str, Any] = {"state": "idle"}
_listeners: set[asyncio.Queue] = set()
_last_photo: dict[str, Any] | None = None


def _snapshot() -> dict[str, Any]:
    return {**_live_result, "photo": _last_photo} if _last_photo else _live_result


def publish_photo(photo: dict[str, Any]) -> None:
    global _last_photo
    _last_photo = photo
    _publish_result(_live_result)


def _publish_result(value: dict[str, Any]) -> None:
    global _live_result
    _live_result = value
    for queue in _listeners:
        if queue.full():
            queue.get_nowait()
        queue.put_nowait(_snapshot())


@router.get("/live_results")
async def live_results():
    async def events():
        queue = asyncio.Queue(maxsize=1)
        _listeners.add(queue)
        queue.put_nowait(_snapshot())
        try:
            while True:
                try:
                    value = await asyncio.wait_for(queue.get(), timeout=10)
                except asyncio.TimeoutError:
                    yield ": heartbeat\n\n"
                    continue
                yield "data: " + json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n\n"
        finally:
            _listeners.discard(queue)

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


def _clear_display_frame() -> None:
    global _display_frame, _display_expiry
    _display_frame = None
    _publish_result({"state": "idle"})
    if _display_expiry is not None:
        _display_expiry.cancel()
        _display_expiry = None


@router.post("/display_session")
async def open_display_session(source: Literal["pc", "board"] = "pc"):
    global _display_owner, _display_source
    _display_source = source
    _clear_display_frame()
    _display_owner = secrets.token_urlsafe(24)
    return JSONResponse({"session": _display_owner}, headers={"Cache-Control": "no-store"})


@router.delete("/display_session")
async def close_display_session(x_display_session: str = Header()):
    global _display_owner
    if x_display_session == _display_owner:
        _display_owner = None
        _clear_display_frame()
    return {"ok": True}


@router.get("/display_frame")
async def get_display_frame():
    return JSONResponse(_display_frame, headers={"Cache-Control": "no-store"})


@router.post("/infer_frame")
async def infer_camera_frame(file: UploadFile = File(...), display_session: str | None = Header(None, alias="X-Display-Session")) -> dict[str, Any]:
    """筛查实时画面，存在明显叶片特征时执行分类。"""
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="图像帧为空")
    if display_session and display_session != _display_owner:
        raise HTTPException(status_code=409, detail="电脑投屏会话已结束")
    original = data
    if display_session and len(original) > 1024 * 1024:
        raise HTTPException(status_code=413, detail="投屏画面过大")
    try:
        with Image.open(BytesIO(data)) as frame:
            if display_session and frame.format != "JPEG":
                raise HTTPException(status_code=400, detail="投屏需要 JPEG 画面")
            photo = extract_demo_photo(frame)
            has_foliage = _has_visible_foliage(photo if photo is not None else frame)
            if has_foliage and photo is not None:
                buffer = BytesIO()
                photo.save(buffer, format="JPEG", quality=92)
                data = buffer.getvalue()
    except (OSError, Image.DecompressionBombError) as err:
        raise HTTPException(status_code=400, detail="无法读取图像帧") from err

    filename = file.filename or "camera_frame.jpg"
    if not has_foliage:
        result = {
            "detected": False,
            "top1_class": None,
            "top1_class_cn": None,
            "top1_confidence": None,
            "top5": [],
            "filename": filename,
        }
    else:
        if _engine.get_info()["model_file"] == "none":
            raise HTTPException(status_code=503, detail="摄像头分类模型暂不可用")
        result = {**_engine.infer_bytes(data), "detected": True, "filename": filename}

    if display_session and display_session == _display_owner:
        global _display_frame, _display_expiry, _frame_number
        if _display_expiry is not None:
            _display_expiry.cancel()
        _frame_number += 1
        _display_frame = {"image": base64.b64encode(original).decode("ascii"), "result": result,
                          "frame_id": _frame_number, "source": _display_source}
        _publish_result({"state": "live", "frame_id": _frame_number, "source": _display_source,
                         "time_ms": int(time.time() * 1000), "result": result})
        _display_expiry = asyncio.get_running_loop().call_later(4, _clear_display_frame)
    return result
