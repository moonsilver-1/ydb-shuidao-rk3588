#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

if [[ "$(uname -s)/$(uname -m)" != Linux/aarch64 ]]; then
  echo "请在 ARM64 Linux 板端运行安装脚本。" >&2
  exit 1
fi
python_bin="${PYTHON:-python3}"
"$python_bin" -c 'import sys; assert (3,10) <= sys.version_info[:2] <= (3,11), "请选择 Python 3.10 或 3.11，可通过 PYTHON 指定"'
if [[ -f SHA256SUMS ]]; then sha256sum -c --quiet SHA256SUMS; fi
if [[ ! -f web/dist/index.html ]]; then
  echo "缺少前端产物，请使用构建好的迁移包。" >&2
  exit 1
fi
"$python_bin" -m venv .venv_rk3588
py=.venv_rk3588/bin/python
"$py" -m pip install -r scripts/rk3588/requirements_rk3588.txt
"$py" -m pip check
if [[ ! -e .env ]]; then
  cp -n scripts/rk3588/board.env.example .env
fi
"$py" scripts/rk3588/check_runtime.py
echo "安装检查通过，使用 bash scripts/rk3588/start_rk3588.sh 启动。"
