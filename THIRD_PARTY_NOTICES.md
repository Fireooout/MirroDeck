# Third-Party Notices

MirroDeck（镜台）builds upon and distributes/integrates the following open-source components:

## 1. scrcpy
- **Upstream**: https://github.com/Genymobile/scrcpy
- **Copyright**: Copyright (C) 2018-2026 Genymobile / Romain Vimont
- **License**: Apache License, Version 2.0 (https://www.apache.org/licenses/LICENSE-2.0)
- **Usage**: Official unmodified `scrcpy v5.2` engine binaries are downloaded via `scripts/fetch-engine.mjs` (verified by SHA-256) and bundled in release installers to provide low-latency Android screen mirroring, audio forwarding, recording, and virtual displays.

## 2. Android Debug Bridge (adb) / Platform-Tools
- **Upstream**: https://developer.android.com/tools/releases/platform-tools
- **Copyright**: Copyright (C) The Android Open Source Project
- **License**: Apache License, Version 2.0
- **Usage**: Included inside the official `scrcpy` Windows release archive for USB/wireless device discovery, pairing, file transfer, APK installation, and shell control.

## 3. Notable Application Dependencies
- **Electron** — MIT License
- **React & React DOM** — MIT License
- **Zustand** — MIT License
- **Lucide Icons (`lucide-react`)** — ISC License
- **Tailwind CSS** — MIT License
- **koffi** — MIT License
- **qrcode** — MIT License
- **bonjour-service** — MIT License
