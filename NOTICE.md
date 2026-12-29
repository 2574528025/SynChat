# 第三方组件与许可声明

SynChat 是在以下开源项目基础上二次开发的，各组件版权归原作者所有，按其各自许可证分发。

| 组件 | 版本 / 基线 | 用途 | 许可证 | 来源 |
|---|---|---|---|---|
| Syncthing | v2.2.0（Windows 内置引擎）；子模块 v2.2.1-rc.1（安卓） | P2P 同步引擎、REST API | MPL-2.0 | https://syncthing.net / https://github.com/syncthing/syncthing |
| Syncthing-Fork (syncthing-android) | commit `581a252fd26a1ff6f540852a68214c2e48a3f86f`（应用版本 2.2.1.0） | 安卓端基础工程与引擎服务 | MPL-2.0 | https://github.com/researchxxl/syncthing-android |
| Electron | 28.3.3 | Windows 桌面壳 | MIT | https://www.electronjs.org |
| electron-builder | 24.13.3（仅构建期） | 打包工具 | MIT | https://github.com/electron-userland/electron-builder |

## 本项目的改动

- 桌面端：`desktop/main.js`、`desktop/preload.js`、`desktop/src/*` 及其 `package.json` 打包配置（聊天窗口、拖拽发送、设备别名与文件夹映射、引擎守护）。
- 安卓端：`android/SynChat-Android-changes.patch` 与 `android/改动文件/` 中的 9 个新增/修改文件（`ChatActivity.java`、`assets/chat/*`、`MainActivity` 聊天气泡入口、`build-syncthing.py` 构建适配等）。

MPL-2.0 全文见仓库根目录 [LICENSE](LICENSE)。若分发包含修改过的 MPL-2.0 覆盖文件，须按该许可证要求公开相应源码（本仓库已提供补丁与改后完整文件）。
