#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
py=.venv_rk3588/bin/python
if [[ ! -x "$py" ]]; then
  echo "请先运行 bash scripts/rk3588/deploy_rk3588.sh 安装运行环境。" >&2
  exit 1
fi
export PORT="${PORT:-8000}"
echo "板端浏览器入口 http://127.0.0.1:$PORT/rk3588"
exec "$py" -m uvicorn app.api.main:app --host "${HOST:-0.0.0.0}" --port "$PORT" --workers 1
