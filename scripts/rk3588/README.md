# RiceGuard 板端迁移

适用于 RK3588 的 64 位 Debian / Ubuntu，Python 3.10 或 3.11。迁移包已包含前端、摄像头分类模型、两份融合权重和演示样本。安装需要联网下载 ARM64 Python 依赖，或配置已有的兼容 wheel 仓库。板端需要 venv、libGL、libglib 和中文字体。

## 安装与启动

在板端将包解压到新的可写目录，进入包含 app 和 web 的目录后执行以下命令。

```bash
bash scripts/rk3588/deploy_rk3588.sh
bash scripts/rk3588/start_rk3588.sh
```

安装脚本校验发行文件、创建虚拟环境，并用实际图片运行两个分类接口和五轮压测。使用非默认 Python 时可设置 PYTHON=python3.11。默认端口为 8000，可用 PORT 覆盖。首次模型加载需要一定时间。

板上浏览器访问 http://127.0.0.1:8000/rk3588 并授权摄像头。摄像头取自打开页面的浏览器。电脑连接板卡服务时，可用 SSH 转发后在电脑浏览器访问 http://localhost:8000 ，或使用已配置的 HTTPS。普通局域网 HTTP 可查看页面，通常无法采集浏览器摄像头。

```bash
ssh -L 8000:127.0.0.1:8000 用户名@板卡地址
```

## 手机接收实时推理

在板上浏览器打开 `http://localhost:8000/rk3588?display=1`，点击“开启板端摄像头”并授权。手机连到板子所在局域网，在浏览器打开 `http://板子IP:8000/mobile/live`，或在 Android App 的“设置”里将服务器地址设为 `http://板子IP:8000`，再打开“实时监测”。每次摄像头推理完成，后台通过 `/api/v1/rk3588/live_results` 向打开的监测页发送新结果。关闭采集或超过四秒没有新帧，页面清除旧读数。断线后会自动重连。

## 专家会诊

安装脚本在解压目录生成 .env，已有配置会保留。默认使用本地 Ollama 地址，视觉监测可独立启动。使用本地会诊需要自行部署对应模型。要使用云端会诊，编辑 .env 并填入自己使用的模型服务。下例对应 DeepSeek 的 OpenAI 兼容接口。修改后重启服务。已有密钥、上传记录及病例库需由项目负责人单独迁移。云端会诊需要网络。

```dotenv
MULTIAGENT_LLM=openai
MULTIAGENT_OPENAI_BASE_URL=https://api.deepseek.com/v1
MULTIAGENT_OPENAI_MODEL=deepseek-chat
MULTIAGENT_OPENAI_API_KEY=
DEEPSEEK_API_KEY=${MULTIAGENT_OPENAI_API_KEY}
STRICT_REAL_OUTPUT=true
```

网页每次打开时通过 Open-Meteo 获取杭州天气，并调用 DEEPSEEK_API_KEY 对应的服务生成巡田建议。板端需要能访问天气服务；DeepSeek 暂时不可用时仍可查看气象数据。

## NPU 验收

默认包内的 best_cls.onnx 由 ONNX Runtime 在 CPU 上执行。融合识别由两份 PyTorch 权重执行。要启用摄像头模型 NPU 推理，在兼容的 Linux 转换机安装 RKNN-Toolkit2，运行 python scripts/rk3588/export_rknn.py；将产物 best_cls.rknn 放入板端 app/models，并在板端虚拟环境安装与板卡 BSP、驱动和 Python 匹配的 RKNN-Toolkit-Lite2。重启后执行严格自检，核对实际引擎。

```bash
.venv_rk3588/bin/python scripts/rk3588/check_runtime.py --require-npu
```

请在板上用同一组样图比较 CPU 与 NPU 分类结果，再记录板端实测时延。采集页的硬件读数取决于当前板卡开放的系统接口。

## 在开发机重新打包

在项目根目录执行前端构建，再运行打包脚本。输出目录可自选。

```bash
npm --prefix web ci
npm --prefix web run build
python scripts/rk3588/package_release.py riceguard-rk3588.zip
```
