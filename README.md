# SynChat · 聊天式跨网文件互传

基于开源 [Syncthing](https://syncthing.net) 二次开发的**聊天式跨设备文件传输软件**：把文件拖进与某台设备对应的聊天窗口，即通过 P2P 点对点同步到对方设备。两端**无需处于同一局域网**，双方在线时直连，否则经 Syncthing 加密中继转发；不经过任何第三方业务服务器，端到端加密。

- **Windows 桌面端**：Electron 28 壳 + 内置 `syncthing.exe`，微信式交互（左侧设备标签 + 右侧独立聊天窗 + 拖拽发送）。
- **Android 端**：基于 [researchxxl/syncthing-android](https://github.com/researchxxl/syncthing-android)（Syncthing-Fork）二次开发，新增 `ChatActivity` + WebView 聊天界面，主界面右下角聊天气泡进入，其余引擎/服务复用上游。
- **开源协议**：MPL-2.0（与上游一致，详见 [LICENSE](LICENSE) 与 [NOTICE.md](NOTICE.md)）。

---

## 特性

| 特性 | 说明 |
|---|---|
| 跨网直连 / 中继 | 基于 Syncthing，无需公网 IP、无需同一局域网 |
| 端到端加密 | 传输由 Syncthing 设备证书加密，无中心业务服务器 |
| 聊天式交互 | 每台设备一个标签/窗口，拖文件即发送，消息气泡反映当前文件夹文件 |
| 文件夹自动配对 | 两端按同一规则自动创建并共享 `chat-<对方设备ID前7位大写>` 文件夹 |
| 开箱即用 | 桌面端内置官方 `syncthing.exe`，无需单独安装引擎 |

---

## 仓库结构

```
SynChat/
├── README.md                  ← 本文件
├── CHANGELOG.md               ← 版本记录
├── LICENSE / NOTICE.md        ← MPL-2.0 及第三方组件声明
├── desktop/                   ← Windows 桌面端完整源码（Electron 28）
│   ├── main.js                ← 主进程：引擎守护 / REST API / IPC / 事件轮询
│   ├── preload.js             ← contextBridge 暴露 window.synchat
│   ├── package.json           ← 含 extraResources 打包配置
│   ├── src/                   ← index.html / renderer.js / styles.css
│   └── bin/syncthing.exe      ← 官方 Syncthing v2.2.0 Windows x64 引擎
├── android/                   ← 安卓端二次开发改动（不含上游整仓）
│   ├── SynChat-Android-changes.patch   ← 相对上游 commit 581a252 的完整补丁
│   ├── 改动文件/              ← 9 个新增/修改文件的改后完整内容
│   ├── 如何获取源码与构建.md  ← 工具链、命令、7 条踩坑清单
│   └── 构建配置参考/          ← gradle-wrapper.properties / local.properties 样本
├── docs/                      ← 使用说明、配对指南、界面预览、验证与决策记录
│   ├── 使用说明.txt
│   ├── 安卓端安装说明.txt
│   ├── 安卓配对指南.html      ← 含文件夹 ID 自动计算器与排查步骤
│   ├── 安卓端界面预览.html
│   ├── 验证记录.md
│   ├── 本机部署与测试记录.md
│   ├── 需求与时间线.md
│   └── 工作日志_2026-12-20.md
└── scripts/                   ← 本机部署与自测脚本
    ├── local-deploy.sh / .bat ← 安装依赖、启动桌面端（支持 SELFTEST 模式）
    └── selftest.sh / .bat     ← 一键自测并输出 selftest-result.json
```

> **成品下载**：见本仓库 [Releases → v1.0.0](../../releases/tag/v1.0.0)（体积较大，不纳入 Git 主分支）：
>
> | 资产 | 大小 | SHA256 |
> |---|---|---|
> | `SynChat-Windows-portable-v1.0.0.zip` | 117.5 MB | `72bf0f41c297af1443d05ff45e87f5050d304f75265c3a2e5070ef412c9e2bdc` |
> | `SynChat-Android.apk` | 90.5 MB | `d4d1c116543bbf112b9b4211acb1b1b448ef8db6ecd37be34a191f84ff5d356d` |
>
> Windows 解压后双击 `SynChat.exe`；安卓 APK 为 debug 签名（可与官方版共存）。

---

## 快速开始：Windows 本机部署与测试

环境要求：Node.js ≥ 18、npm（国内网络建议 `registry.npmmirror.com`），Windows x64。

```bash
cd desktop
npm install --cache=.npmcache
# 国内网络加速：
# npm config set registry https://registry.npmmirror.com
# export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/

npm start                       # 开发模式运行
# 或一键脚本（Bash）：
../scripts/local-deploy.sh run
```

打包免安装版：

```bash
npm run dist                    # electron-builder --win --x64
# 产物：desktop/dist/win-unpacked/SynChat.exe
```

**自测模式**（约 4 秒，写出 `%APPDATA%\synchat\selftest-result.json` 并退出）：

```bash
SYNCHAT_SELFTEST=1 npm start -- --disable-gpu
# 或：../scripts/selftest.sh
```

无头/远程桌面环境如出现 `GPU process isn't usable`，使用稳定参数组合：

```bash
env -u ELECTRON_RUN_AS_NODE SYNCHAT_SELFTEST=1 ./node_modules/.bin/electron . \
  --no-sandbox --disable-gpu-sandbox --disable-gpu --disable-features=Vulkan
```

> 运行前请先结束残留的 `SynChat.exe` / `syncthing.exe` 进程，否则 Syncthing 会报 `Failed to acquire lock`，导致自测误判。详见 [docs/验证记录.md](docs/验证记录.md)。

---

## 快速开始：Android

### 安装成品
1. 从 [Releases](../../releases) 下载 `SynChat-Android.apk` 传到手机安装（需允许安装未知来源应用）。
2. 当前 APK 为 **debug 签名**，包名 `com.github.catfriend1.syncthingfork.debug`，可与官方 Syncthing-Fork 共存；minSdk 23 / targetSdk 37。
3. 首次打开按向导完成 Syncthing 初始化，**务必授权存储权限并加入电池优化白名单**。
4. 主界面点击右下角蓝色聊天气泡进入 SynChat 聊天界面。

### 从源码构建
完整步骤（上游地址、基线 commit、JDK21 / Gradle 9.9.3 / Android SDK 37 + NDK 30 / Go 1.27.5 工具链、签名命令与踩坑清单）见 [android/如何获取源码与构建.md](android/如何获取源码与构建.md)。概要：

```bash
git clone https://github.com/researchxxl/syncthing-android.git syncthing-fork
cd syncthing-fork
git checkout 581a252fd26a1ff6f540852a68214c2e48a3f86f
git submodule update --init --depth 1
git apply /path/to/SynChat-Android-changes.patch
gradle :app:assembleDebug --no-daemon
# zipalign + apksigner 签名后即可安装
```

> 注意：`android/syncthing/build-syncthing.py` 中硬编码了构建机的 Go 路径，换机器构建时需改为本机 Go 路径或确保 `go` 已在 PATH。

---

## 两台设备如何配对（关键）

文件夹 ID 是两端的**配对协议**，必须一致：

```
chat- + 对方设备 ID 的前 7 位（转大写）
```

例如对方设备 ID 为 `ZXHNNDS-...` → 为它创建的共享文件夹 ID 为 `chat-ZXHNNDS`。

1. 两端打开软件，各自复制「我的设备 ID」。
2. **互相添加**：桌面点 `+` 填手机 ID；手机聊天界面点「＋设备」填电脑 ID。两端都要加对方。
3. 添加时各自自动创建并共享上述命名的聊天文件夹，无需手动建文件夹。
4. 设备圆点变绿（已连接）后：桌面拖文件进聊天窗；手机点「发送文件」选文件。
5. 收到文件的位置：桌面在 `%APPDATA%\synchat\chat-files\chat-XXXXXXX\`，点窗口右上角「接收文件夹」可打开；手机在应用共享目录，聊天界面可直接看到。

若使用**官方 Syncthing-Fork 等其他客户端**与桌面 SynChat 互通，需手动建文件夹且 ID 必须等于 `chat-<手机设备ID前7位大写>`；[docs/安卓配对指南.html](docs/安卓配对指南.html) 内置 ID 自动计算器与排查步骤。

---

## 架构说明

```
Electron 主进程 desktop/main.js
 ├─ 启动内置 syncthing.exe（--no-browser --gui-address=127.0.0.1:18384
 │    --gui-apikey=synchat-local-apikey-2026 --home=<userData>/syncthing-home --logflags=0）
 ├─ 轮询 /rest/system/status 等待就绪，向界面发 engine-status
 ├─ 每 1s 轮询 /rest/events?since=... 推送 item-finished（同步完成）
 └─ IPC：设备别名、聊天文件夹映射、发送/选文件、打开接收目录、连接状态
渲染进程 desktop/src/（preload.js 通过 contextBridge 暴露 window.synchat）
```

- 数据目录：`%APPDATA%\synchat\`，含 `syncthing-home/`（配置与证书）、`synchat-state.json`（别名与文件夹映射）、`chat-files/<folderId>/`（聊天文件夹）、`selftest-result.json`（自测报告）。
- **打包要点**：`syncthing.exe` 必须放在 asar 之外（`extraResources` → `resources/bin/`），否则打包版 `spawn` 报 `ENOENT`。`getSyncthingExe()` 按 `app.isPackaged` 切换路径。
- **安全边界**：Syncthing GUI/API 仅监听 `127.0.0.1:18384`，API Key 只用于本机回环；拖文件 = 复制进共享文件夹，不含删除/执行逻辑。
- **安卓端桥接**：`ChatActivity.java` 通过 `@JavascriptInterface` 暴露 `window.SynChat`（`engineStatus/ping/getMyId/getDevices/listFiles/addDevice/pickFile/copyToClipboard`），内部用 `getApi()` 复用 `RestApi`；SAF 选文件后复制到共享文件夹并 `rescanAll`。

---

## 已知限制

- **安卓端未做真机/模拟器实测**：仅完成 APK 结构、Manifest、签名、前端 JS 语法与 mock 校验；WebView 桥接、SAF 选文件、真实互传待设备验证。
- **未做端到端双机同步实测**：当前验证集中在本机引擎、API、UI 加载与静态校验。
- **NSIS 安装包未产出**：`electron-builder` 下载 `winCodeSign` 受网络限制，目前以 `win-unpacked` 免安装目录分发。
- **安卓 APK 为 debug 签名**：正式发布需更换正式签名证书、应用名与图标。
- **iOS 未适配**：可用 Syncthing 官方 iOS 客户端配合（需手动对齐文件夹 ID）。
- **历史消息未持久化**：聊天气泡仅反映当前共享文件夹内的文件。

---

## 文档索引

- [使用说明（桌面端）](docs/使用说明.txt) · [安卓端安装说明](docs/安卓端安装说明.txt)
- [安卓配对指南（含文件夹 ID 计算器）](docs/安卓配对指南.html) · [安卓端界面预览](docs/安卓端界面预览.html)
- [验证记录](docs/验证记录.md) · [本机部署与测试记录](docs/本机部署与测试记录.md)
- [需求与时间线](docs/需求与时间线.md) · [工作日志](docs/工作日志_2026-12-20.md)
- [安卓端源码获取与构建](android/如何获取源码与构建.md)

## 许可与致谢

本项目采用 [MPL-2.0](LICENSE)。第三方组件许可与来源详见 [NOTICE.md](NOTICE.md)：
- [Syncthing](https://syncthing.net) — MPL-2.0
- [Syncthing-Fork / syncthing-android](https://github.com/researchxxl/syncthing-android) — MPL-2.0
- [Electron](https://www.electronjs.org) — MIT
