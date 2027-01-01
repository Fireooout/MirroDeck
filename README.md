# MirroDeck（镜台）

**A modern, 100% open-source Android screen mirroring & desktop fusion workbench powered by [scrcpy v5.2](https://github.com/Genymobile/scrcpy).**

[简体中文](./README_ZH.md) | English

[![CI](https://github.com/Fireooout/MirroDeck/actions/workflows/ci.yml/badge.svg)](https://github.com/Fireooout/MirroDeck/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Engine: scrcpy v5.2](https://img.shields.io/badge/Engine-scrcpy%20v5.2-22c55e.svg)](https://github.com/Genymobile/scrcpy/releases/tag/v5.2)

---

## Why MirroDeck?

Traditional screen mirroring utilities are either visually dated or moving toward closed paid tiers. **MirroDeck（镜台）** pairs a clean, Linear/Raycast-inspired desktop experience with the latest `scrcpy v5.2` engine — completely free, MIT-licensed, and zero paywalls.

### Highlights

- **Ultra-Low-Latency Native Mirroring (`scrcpy v5.2`)**: Default GPU hardware decoding (SDL3), H.264 / H.265 / AV1 codecs, native Android 11+ low-latency audio forwarding, Android 13+ dual playback (`--audio-dup`), and bidirectional clipboard sync.
- **Scenario Presets First**: Switch instantly between *Balanced*, *Ultra HD (120fps H.265)*, *Eco Office (screen-off)*, and *Audio Only*, with per-device advanced overrides tucked cleanly into a slide-over drawer.
- **Magnetic Companion Floating Dock**: A frameless, translucent, non-focusable control pill that tracks your `scrcpy` window on Windows (via `koffi` + `user32.dll` with High-DPI conversion) and flips sides automatically near screen edges — screenshot, record with live timer, **controllable native screen-off/on (`Alt+O / Alt+Shift+O`) with smart lockscreen-aware delayed screen-off and physical power-button wake sync**, **fullscreen toggle**, always-on-top, **native non-destructive rotation** (rotate mirror view `Alt+→/←` via left/right click, and request phone orientation flip `Alt+R` without locking system auto-rotate), volume, notifications, navigation keys, **manual hide button + 5-second idle auto-hide** (hover the window edge to wake), and drag-and-drop file/APK upload right onto the dock.
- **Borderless Window Resize & Drag**: Even in borderless mode, thin edge strips preserve **8-direction edge/corner resizing** (automatically **aspect-ratio-locked** for native/fixed displays and free for Flex Reflow), a subtle top drag pill, Floating Dock grip dragging, and **`Alt + Left-Click-Drag`** window moving.
- **Wireless Debugging QR Pairing**: Scan-to-pair QR code (`WIFI:T:ADB;...`) with automatic mDNS (`_adb-tls-pairing._tcp` / `_adb-tls-connect._tcp`) discovery, plus 6-digit pairing code and one-click USB-to-Wi-Fi conversion.
- **Virtual Display App Launcher**: Read installed apps via `scrcpy --list-apps` and launch any Android app in an independent desktop window. Defaults to **Native Phone** (`--new-display` + `--render-fit=letterbox`) so apps like WeChat and short-drama players scale cleanly without DPI mismatch or layout breakage, with optional **Flex Reflow** (`--flex-display`, automatically decoupled from `--max-size`) and experimental Android 17+ Desktop Mode presets.
- **Visual File Manager & Batch Operations**: Quick storage shortcuts, clickable breadcrumbs, **desktop-grade multi-select** (checkboxes, select-all/indeterminate header, `Ctrl`/`Shift`/`Ctrl+A`/`Esc`/`Delete`), **batch download (including recursive folders)** and **batch delete**, progress-tracked `adb push/pull`, Explorer drag-and-drop upload, and automatic batch `.apk` installation.
- **Media Gallery & Intact HD Recording**: Concurrent non-disruptive background recording (`mp4`/`mkv`) stopped gracefully with a Win32 `CTRL_C_EVENT` helper so MP4 headers finalize cleanly, alongside instant screenshots auto-copied to the clipboard.
- **Bilingual & Theme-Adaptive**: Built-in **System / English / 简体中文** switching and **System / Obsidian Dark / Porcelain Light** themes with a titlebar quick toggle.
- **In-Place Upgrades**: The Windows NSIS installer cleanly stops any bundled `adb`/`scrcpy` processes before overwriting, so upgrading to a new release requires **no manual uninstall** and preserves user settings.

---

## Architecture

```text
MirroDeck/
├── scripts/
│   ├── fetch-engine.mjs         # Downloads & SHA-256 verifies official scrcpy v5.2
│   └── generate-icons.mjs       # Generates multi-size app icons
├── src/
│   ├── shared/                  # Types, IPC channels & scenario presets
│   ├── main/
│   │   ├── engine/              # Engine resolver & upstream update checker
│   │   ├── adb/                 # track-devices, parsers, wireless QR + mDNS
│   │   ├── scrcpy/              # Pure v5.2 arg builder & multi-session manager
│   │   ├── native/              # Win32 HWND tracker (koffi) & graceful Ctrl+C helper
│   │   ├── files/               # Safe file browser, progress push/pull, APK batch install
│   │   ├── media/               # Screenshot clipboard pipeline & local gallery index
│   │   ├── store/               # Atomic JSON settings & per-device overrides
│   │   └── windows/             # Main window, system tray & companion floating docks
│   ├── preload/                 # Typed contextBridge IPC + webUtils file paths
│   └── renderer/                # React 19 + Tailwind v4 UI + floating dock app
└── tests/                       # Vitest unit tests
```

---

## Quick Start (Development)

### Prerequisites
- Node.js >= 20
- `pnpm` >= 10
- An Android device with **USB Debugging** or **Wireless Debugging (Android 11+)** enabled

### Run Locally

```bash
git clone https://github.com/Fireooout/MirroDeck.git
cd MirroDeck

pnpm install
pnpm generate:icons
pnpm fetch:engine      # Downloads & verifies official scrcpy v5.2 (Windows x64/ARM64)
pnpm dev
```

### Quality Gates & Packaging

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm build:win         # Builds Windows NSIS installer + Portable executable into dist/
```

---

## Roadmap

- [ ] Camera mirroring mode (`--video-source=camera`)
- [ ] Multi-device batch actions (simultaneous screenshots, APK push, screen-off)
- [ ] macOS & Linux prebuilt release artifacts
- [ ] Optional custom key-mapping profiles for games & productivity

---

## License & Acknowledgments

- **MirroDeck** is released under the [MIT License](./LICENSE).
- Powered by [Genymobile/scrcpy](https://github.com/Genymobile/scrcpy) (Apache-2.0) and Android Platform-Tools (`adb`). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for details.
