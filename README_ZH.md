# MirroDeck（镜台）

**现代化、纯粹开源、零付费墙的安卓手机投屏与桌面融合工作台，底层基于 [scrcpy v5.2](https://github.com/Genymobile/scrcpy)。**

简体中文 | [English](./README.md)

[![CI](https://github.com/Fireooout/MirroDeck/actions/workflows/ci.yml/badge.svg)](https://github.com/Fireooout/MirroDeck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Engine: scrcpy v5.2](https://img.shields.io/badge/Engine-scrcpy%20v5.2-22c55e.svg)](https://github.com/Genymobile/scrcpy/releases/tag/v5.2)

---

## 为什么做 MirroDeck（镜台）？

传统的安卓投屏软件要么界面停留在多年前的工具时代，要么逐渐走向商业付费授权。**MirroDeck（镜台）** 将极简克制的 Linear / Raycast 现代桌面设计语言，与最新的 `scrcpy v5.2` 引擎能力结合在一起——**完全开源（MIT）、开箱即用、零付费墙**。

### 核心特性

- **极速原生画质与原声转发（`scrcpy v5.2`）**：默认 GPU 硬件解码（SDL3）、支持 H.264 / H.265 / AV1、Android 11+ 原生低延迟音频转发、Android 13+ 双端同时出声（`--audio-dup`）及双向剪贴板同步。
- **场景预设优先**：首页一键切换 *均衡 / 极清（H.265 120fps）/ 省电办公（息屏投屏）/ 纯音频*，高级编解码与 UHID 键鼠参数优雅收纳在设备级侧滑抽屉内。
- **磁吸伴随悬浮操控条**：独立无边框半透明毛玻璃胶囊条（不抢占键盘输入法焦点），在 Windows 下通过 `koffi` + `user32.dll` 精准同步投屏窗口坐标（完整适配高 DPI 缩放、靠边自动翻转、最小化自动隐藏）；支持截屏、实时计时录屏、**原生可控息屏/亮屏（`Alt+O / Alt+Shift+O`，息屏全程保持可控；锁屏启动先亮屏待解锁再自动息屏，息屏期间单按实体电源键自动转为亮屏）**、**一键全屏**、动态置顶、**原生无损旋转**（区分「旋转投屏画面 `Alt+→/←`（左键顺时针/右键逆时针）」与「请求手机横竖屏切换 `Alt+R`」，不误锁系统自动旋转）、音量、通知栏、三大导航键、**一键隐藏与默认 5 秒无操作自动隐藏**（鼠标移至窗口侧边即可唤出），以及直接拖拽文件/APK 到悬浮条秒传秒装。
- **无边框窗口自由拖动与等比边缘缩放**：在无边框纯净模式下，通过四周超薄透明交互条完整保留 **8 方向边缘/角落缩放**（原生/固定比例模式默认**锁定纵横比**杜绝黑边畸变，Flex 重排模式支持自由宽高调整）、顶部极简拖动手柄、悬浮条顶部握柄拖动以及 **`Alt + 左键拖动`** 窗口任意位置移动。
- **无线调试一键扫码配对**：内置 Android 11+ 标准二维码配对（`WIFI:T:ADB;...`）与局域网 mDNS 自动发现，同时支持 6 位配对码、USB 一键切换无线模式及历史无线设备快速重连。
- **虚拟屏独立应用启动器**：通过 `scrcpy --list-apps` 读取手机已安装应用并作为独立桌面窗口运行。默认采用**原生手机**模式（`--new-display` + `--render-fit=letterbox`）直接继承真机分辨率与 DPI，确保微信、短剧等固定比例应用清晰等比不畸变；按需可选 **弹性重排 (Flex)**（自动解除 `--max-size` 冲突）与实验性 Android 17+ 桌面模式。
- **可视化文件管理与多选批量操作**：常用目录快捷入口、可点击面包屑导航、**桌面级多选**（复选框、全选/半选表头、`Ctrl`/`Shift`/`Ctrl+A`/`Esc`/`Delete` 快捷键）、**批量下载（支持整个文件夹递归拉取）**与**批量删除**、带进度条的双向 `adb push/pull`、资源管理器直接拖拽上传以及 `.apk` 自动识别批量安装。
- **媒体画廊与无损后台录屏**：投屏期间可并发开启无窗后台高清录屏（MP4/MKV），停止时通过独立 Win32 `CTRL_C_EVENT` 助手确保 MP4 索引头完整不损坏；截图默认自动写入系统剪贴板并统一收录在媒体画廊中。
- **中英双语与深浅主题**：默认跟随系统，实时切换 **跟随系统 / 简体中文 / English** 与 **跟随系统 / 深曜石 / 纯净瓷白** 主题（顶部标题栏附带一键主题切换按钮）。
- **省心覆盖升级**：Windows NSIS 安装包内置升级清理钩子，覆盖安装时自动结束旧版占用的 `adb`/`scrcpy` 进程并保留用户配置，**无需手动卸载重装**。

---

## 本地开发与构建

### 环境要求
- Node.js >= 20
- `pnpm` >= 10
- 开启 **USB 调试** 或 **无线调试（Android 11+）** 的安卓手机

### 启动步骤

```bash
git clone https://github.com/Fireooout/MirroDeck.git
cd MirroDeck

pnpm install
pnpm generate:icons
pnpm fetch:engine      # 自动拉取并 SHA-256 校验官方 scrcpy v5.2
pnpm dev
```

### 校验与打包

```bash
pnpm typecheck         # TypeScript 全工程类型检查
pnpm lint              # ESLint 规范检查
pnpm test              # Vitest 单元测试
pnpm build             # 生产构建
pnpm build:win         # 打包 Windows NSIS 安装包与绿色便携版（输出至 dist/）
```

---

## 演进路线图

- [ ] 手机摄像头投屏模式（`--video-source=camera`）
- [ ] 多设备批量操作（批量截图、批量装包、统一息屏）
- [ ] macOS / Linux 预编译发行包
- [ ] 可选的自定义键鼠映射方案

---

## 开源协议与致谢

- **MirroDeck（镜台）** 基于 [MIT License](./LICENSE) 开源。
- 底层引擎基于 [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy)（Apache-2.0）与 Android Platform-Tools（`adb`）。详见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
