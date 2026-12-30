# 更新日志

## 1.0.1（2026-12-30）

### 修复
- 桌面端启动时顶栏「我的设备 ID」偶尔显示「读取失败」：界面初始化时 Syncthing 引擎尚未监听 `127.0.0.1:18384`，`get-my-id` 报 `ECONNREFUSED` 且只尝试一次。现主进程 IPC 会等待引擎就绪（最长 15 秒），界面在收到 `engine-status(ready)` 时刷新设备 ID 与设备列表并定时兜底重试；自测报告新增 `myIdShown` 字段，直接校验界面显示值。

## 1.0.0（2026-12-20）

### 新增
- Windows 桌面端：Electron 28 + 内置 Syncthing v2.2.0，微信式设备标签与聊天窗口、拖拽发送、同步完成事件提示。
- Android 端：基于 Syncthing-Fork v2.2.1.0 二次开发聊天界面（`ChatActivity` + WebView 桥接 + 主界面聊天气泡入口），支持 `chat-<设备ID前7位大写>` 文件夹自动创建与共享。
- 两端统一的文件夹 ID 协议，跨网 P2P / 加密中继文件互传。
- 本机部署与自测脚本、完整使用说明、配对指南（含文件夹 ID 计算器）与验证记录。

### 修复
- 打包版启动报 `spawn ... syncthing.exe ENOENT`：将引擎外置到 `resources/bin/`（`extraResources`）并按 `app.isPackaged` 切换路径，补充 `spawn` 错误兜底。

### 已知限制
- 安卓端与双机真实同步未做真机实测；APK 为 debug 签名。
- NSIS 安装包因 winCodeSign 下载受限未产出，以免安装目录分发。
