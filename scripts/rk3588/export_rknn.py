#!/usr/bin/env python3
"""
将 ONNX 水稻病害模型转换为 RK3588 专用 INT8 量化 .rknn 模型（在 x86 Linux PC / WSL2 上运行）
依赖：pip install rknn-toolkit2

用法：
  python scripts/rk3588/export_rknn.py
  python scripts/rk3588/export_rknn.py --onnx app/models/best_cls.onnx --out app/models/best_cls.rknn --quant int8
"""
from __future__ import annotations

import argparse
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ONNX = PROJECT_ROOT / "app" / "models" / "best_cls.onnx"
DEFAULT_OUT = PROJECT_ROOT / "app" / "models" / "best_cls.rknn"
CALIB_DIR = PROJECT_ROOT / "稻病检测演示图片集"


def build_calib_list(calib_dir: Path, out_txt: Path) -> Path:
    imgs = sorted(calib_dir.glob("*.jpg")) + sorted(calib_dir.glob("*.png"))
    if not imgs:
        raise FileNotFoundError(f"未在 {calib_dir} 找到量化校准图片，请检查路径。")
    out_txt.write_text("\n".join(str(p.resolve()) for p in imgs) + "\n", encoding="utf-8")
    print(f"[RKNN] 已生成量化校准列表：{out_txt}（共 {len(imgs)} 张真实水稻影像）")
    return out_txt


def convert_to_rknn(onnx_path: Path, rknn_path: Path, quant_mode: str = "int8") -> None:
    try:
        from rknn.api import RKNN  # type: ignore
    except ImportError as exc:
        raise SystemExit(
            "未检测到 rknn-toolkit2！请在 x86_64 Linux / WSL2 环境安装：\n"
            "  pip install rknn-toolkit2\n"
            "转换完成后把生成的 app/models/best_cls.rknn 拷贝至 RK3588 开发板即可自动激活 3 核 NPU 加速。"
        ) from exc

    do_quant = quant_mode.lower() == "int8"
    calib_txt = build_calib_list(CALIB_DIR, PROJECT_ROOT / "scripts" / "rk3588" / "calib_dataset.txt")

    rknn = RKNN(verbose=False)
    print(f"[RKNN] 1/4 配置 RK3588 目标平台（量化模式: {quant_mode.upper()}）...")
    ret = rknn.config(
        mean_values=[[0, 0, 0]],
        std_values=[[255, 255, 255]],
        target_platform="rk3588",
        quantized_algorithm="normal",
        optimization_level=3,
    )
    if ret != 0:
        raise RuntimeError(f"rknn.config failed: {ret}")

    print(f"[RKNN] 2/4 加载 ONNX 模型：{onnx_path}")
    ret = rknn.load_onnx(model=str(onnx_path))
    if ret != 0:
        raise RuntimeError(f"rknn.load_onnx failed: {ret}")

    print("[RKNN] 3/4 编译图优化与 INT8 量化校准...")
    ret = rknn.build(do_quantization=do_quant, dataset=str(calib_txt) if do_quant else None)
    if ret != 0:
        raise RuntimeError(f"rknn.build failed: {ret}")

    rknn_path.parent.mkdir(parents=True, exist_ok=True)
    print(f"[RKNN] 4/4 导出 RK3588 权重：{rknn_path}")
    ret = rknn.export_rknn(str(rknn_path))
    if ret != 0:
        raise RuntimeError(f"rknn.export_rknn failed: {ret}")

    rknn.release()
    size_mb = rknn_path.stat().st_size / (1024 * 1024)
    print(f"[RKNN] 转换成功！输出文件：{rknn_path} ({size_mb:.2f} MB)")
    print("[RKNN] 拷贝至 RK3588 的 app/models/best_cls.rknn 后，后端将自动切换至 RKNNLite 3核 NPU INT8 加速。")


def main() -> None:
    parser = argparse.ArgumentParser(description="Export RiceGuard ONNX model to RK3588 RKNN")
    parser.add_argument("--onnx", type=Path, default=DEFAULT_ONNX)
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT)
    parser.add_argument("--quant", choices=["int8", "fp16"], default="int8")
    args = parser.parse_args()
    convert_to_rknn(args.onnx, args.out, args.quant)


if __name__ == "__main__":
    main()
