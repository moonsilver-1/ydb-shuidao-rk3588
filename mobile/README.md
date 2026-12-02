# RiceGuard 移动端

基于 Flutter 的水稻病虫害智能检测与预警系统移动端应用。

## 功能

- **首页**：风险仪表盘 + 环境四指标 + 最新预警入口
- **识别**：图片分类 / 文字诊断 / 视频检测（三标签页）
- **监测**：板端摄像头实时推理、置信度、耗时和更新时间
- **预警**：风险列表 + 确认/关闭操作
- **设置**：语言/主题/API地址/模型版本

## 离线/在线模式

- **离线模式**：TFLite 模型本地推理，仅支持图片分类
- **在线模式**：连接 FastAPI 后端，支持全部功能

## 技术栈

- Flutter 3.35+
- Riverpod（状态管理）
- Go Router（路由）
- TFLite Flutter（离线推理）
- HTTP（在线 API 调用）
- Google Fonts（Noto Sans SC）

## 项目结构

```
mobile/
  assets/
    models/          TFLite 模型
    data/            病害知识库
    images/          图片资源
  lib/
    main.dart        入口
    app/
      router.dart    路由配置
    pages/           5个页面
    widgets/         UI组件
    services/        推理/API/知识库服务
```

## 接收板端实时结果

手机和板卡连接到同一局域网。打开 App 的“设置”，编辑后端服务器地址，例如 `http://192.168.1.100:8000`。打开“实时监测”，板上开始摄像头采集后，结果会自动更新。无需安装 App 时，可在手机浏览器打开同一地址下的 `/mobile/live`。

## 构建

```bash
flutter pub get
flutter run
flutter build apk --release
```

### 接收电脑上传照片的识别结果

电脑打开 /identify 上传照片，分类完成后点「发送到手机」，也可在上传前勾选「识别后自动发送到手机」。同一局域网内，在手机浏览器打开接收服务的 /mobile/live，或在 App 配置接收服务地址后进入监控页。接收端打开时实时更新，重新打开可查看本次服务运行期间最近发送的一条。点击「发送到微信」可通过已绑定的 PushPlus 令牌发送文字结果。
