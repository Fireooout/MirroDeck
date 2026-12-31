import path from 'node:path'
import { app, BrowserWindow, Menu, Tray, nativeImage, nativeTheme } from 'electron'
import type { DockPlacement } from '@shared/types'
import { resolveLocale } from '@shared/presets'
import type { EdgeSide, Win32WindowTracker } from '../native/win32-tracker'
import type { SettingsStore } from '../store/settings-store'
import { IPC } from '@shared/ipc-channels'

const DOCK_WIDTH = 52
const DOCK_HEIGHT_EXPANDED = 588
const DOCK_HEIGHT_COLLAPSED = 52
const EDGE_SIDES: EdgeSide[] = ['top', 'bottom', 'left', 'right']

export class WindowManager {
  private mainWindow: BrowserWindow | null = null
  private tray: Tray | null = null
  private readonly dockWindows = new Map<string, BrowserWindow>()
  private readonly edgeWindows = new Map<string, Record<EdgeSide, BrowserWindow>>()
  private readonly dockVisibility = new Map<string, boolean>()
  private isQuitting = false

  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly tracker: Win32WindowTracker,
    private readonly onBeforeQuit: () => void
  ) {}

  setQuitting(val: boolean): void {
    this.isQuitting = val
  }

  getMainWindow(): BrowserWindow | null {
    return this.mainWindow && !this.mainWindow.isDestroyed() ? this.mainWindow : null
  }

  getTracker(): Win32WindowTracker {
    return this.tracker
  }

  getIconPath(): string {
    if (app.isPackaged) {
      return path.join(process.resourcesPath, '..', 'icon.ico')
    }
    return path.join(process.cwd(), 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png')
  }

  createMainWindow(): BrowserWindow {
    const settings = this.settingsStore.get()
    const iconCandidates = [
      path.join(process.resourcesPath, 'icon.png'),
      path.join(process.cwd(), 'build', 'icon.png')
    ]
    let winIcon = nativeImage.createEmpty()
    for (const candidate of iconCandidates) {
      const loaded = nativeImage.createFromPath(candidate)
      if (!loaded.isEmpty()) {
        winIcon = loaded
        break
      }
    }

    const win = new BrowserWindow({
      width: 1220,
      height: 780,
      minWidth: 980,
      minHeight: 660,
      show: false,
      frame: false,
      titleBarStyle: 'hidden',
      backgroundColor:
        settings.theme === 'system'
          ? nativeTheme.shouldUseDarkColors
            ? '#0B0D10'
            : '#FAFAFB'
          : settings.theme === 'light'
            ? '#FAFAFB'
            : '#0B0D10',
      icon: winIcon.isEmpty() ? undefined : winIcon,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    })

    win.on('ready-to-show', () => {
      win.show()
    })

    win.on('maximize', () => {
      win.webContents.send(IPC.EVT_MAXIMIZED_CHANGED, true)
    })

    win.on('unmaximize', () => {
      win.webContents.send(IPC.EVT_MAXIMIZED_CHANGED, false)
    })

    win.on('close', (event) => {
      if (!this.isQuitting && this.settingsStore.get().closeToTray) {
        event.preventDefault()
        win.hide()
      }
    })

    win.on('closed', () => {
      this.mainWindow = null
    })

    if (process.env.ELECTRON_RENDERER_URL) {
      void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}/index.html`)
    } else {
      void win.loadFile(path.join(__dirname, '../renderer/index.html'))
    }

    this.mainWindow = win
    return win
  }

  createTray(): void {
    const iconCandidates = [
      path.join(process.resourcesPath, 'icon.png'),
      path.join(process.cwd(), 'build', 'icon.png')
    ]
    let trayIcon = nativeImage.createEmpty()
    for (const candidate of iconCandidates) {
      const loaded = nativeImage.createFromPath(candidate)
      if (!loaded.isEmpty()) {
        trayIcon = loaded.resize({ width: 16, height: 16 })
        break
      }
    }

    this.tray = new Tray(trayIcon)
    this.tray.setToolTip('MirroDeck · 镜台')
    this.tray.on('double-click', () => {
      this.showMainWindow()
    })
    this.updateTrayMenu(0)
  }

  updateTrayMenu(activeSessionsCount: number): void {
    if (!this.tray) return
    const isZh = resolveLocale(this.settingsStore.get().locale, app.getLocale()) === 'zh-CN'
    const menu = Menu.buildFromTemplate([
      {
        label: isZh ? '打开 MirroDeck（镜台）' : 'Open MirroDeck',
        click: () => this.showMainWindow()
      },
      {
        label: isZh
          ? `活跃投屏会话：${activeSessionsCount}`
          : `Active sessions: ${activeSessionsCount}`,
        enabled: false
      },
      { type: 'separator' },
      {
        label: isZh ? '退出' : 'Quit',
        click: () => {
          this.isQuitting = true
          this.onBeforeQuit()
          app.quit()
        }
      }
    ])
    this.tray.setContextMenu(menu)
  }

  showMainWindow(): void {
    const win = this.getMainWindow()
    if (!win) {
      this.createMainWindow()
      return
    }
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }

  createDockForSession(
    sessionId: string,
    pid: number,
    windowTitle: string,
    isBorderless: boolean,
    lockAspectRatio: boolean,
    onFullscreenChanged?: (isFullscreen: boolean) => void
  ): void {
    this.destroyDockForSession(sessionId)

    const placement = this.settingsStore.get().dockPlacement
    this.dockVisibility.set(sessionId, placement !== 'disabled')

    const dockWin = new BrowserWindow({
      width: DOCK_WIDTH,
      height: DOCK_HEIGHT_EXPANDED,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      movable: !this.tracker.isSupported(), // freely draggable on non-Windows fallback
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      alwaysOnTop: true,
      focusable: false,
      hasShadow: false,
      webPreferences: {
        preload: path.join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: false
      }
    })

    dockWin.setAlwaysOnTop(true, 'floating')

    if (process.env.ELECTRON_RENDERER_URL) {
      void dockWin.loadURL(
        `${process.env.ELECTRON_RENDERER_URL}/dock.html?sessionId=${encodeURIComponent(sessionId)}`
      )
    } else {
      void dockWin.loadFile(path.join(__dirname, '../renderer/dock.html'), {
        query: { sessionId }
      })
    }

    dockWin.on('closed', () => {
      this.dockWindows.delete(sessionId)
      this.dockVisibility.delete(sessionId)
      this.destroyEdgeWindows(sessionId)
      this.tracker.stopTracking(sessionId)
    })

    this.dockWindows.set(sessionId, dockWin)

    if (isBorderless && this.tracker.isSupported()) {
      const createdEdges = {} as Record<EdgeSide, BrowserWindow>
      for (const side of EDGE_SIDES) {
        const edgeWin = new BrowserWindow({
          width: side === 'top' || side === 'bottom' ? 300 : 10,
          height: side === 'top' ? 16 : side === 'bottom' ? 10 : 300,
          show: false,
          frame: false,
          transparent: true,
          resizable: false,
          movable: false,
          minimizable: false,
          maximizable: false,
          skipTaskbar: true,
          alwaysOnTop: true,
          focusable: false,
          hasShadow: false,
          webPreferences: {
            preload: path.join(__dirname, '../preload/index.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: false
          }
        })
        edgeWin.setAlwaysOnTop(true, 'floating')
        if (process.env.ELECTRON_RENDERER_URL) {
          void edgeWin.loadURL(
            `${process.env.ELECTRON_RENDERER_URL}/edge.html?sessionId=${encodeURIComponent(sessionId)}&side=${side}`
          )
        } else {
          void edgeWin.loadFile(path.join(__dirname, '../renderer/edge.html'), {
            query: { sessionId, side }
          })
        }
        createdEdges[side] = edgeWin
      }
      this.edgeWindows.set(sessionId, createdEdges)
    }

    if (this.tracker.isSupported()) {
      this.tracker.startTracking({
        sessionId,
        pid,
        expectedTitle: windowTitle,
        isBorderless,
        lockAspectRatio,
        getDockWindow: () => this.dockWindows.get(sessionId) ?? null,
        getEdgeWindows: () => this.edgeWindows.get(sessionId) ?? null,
        getPlacement: (): DockPlacement => this.settingsStore.get().dockPlacement,
        getAutoHideConfig: () => {
          const s = this.settingsStore.get()
          return { enabled: s.dockAutoHide, delaySec: s.dockAutoHideDelaySec }
        },
        isUserVisible: () => this.dockVisibility.get(sessionId) ?? true,
        onFullscreenChanged
      })
    } else if (placement !== 'disabled') {
      dockWin.once('ready-to-show', () => {
        if (!dockWin.isDestroyed()) dockWin.showInactive()
      })
    }
  }

  private destroyEdgeWindows(sessionId: string): void {
    const edges = this.edgeWindows.get(sessionId)
    if (!edges) return
    for (const w of Object.values(edges)) {
      if (w && !w.isDestroyed()) {
        w.destroy()
      }
    }
    this.edgeWindows.delete(sessionId)
  }

  hideDockTemporarily(sessionId: string): void {
    this.tracker.hideDockTemporarily(sessionId)
  }

  setDockCollapsed(sessionId: string, collapsed: boolean): void {
    const dockWin = this.dockWindows.get(sessionId)
    if (!dockWin || dockWin.isDestroyed()) return
    const bounds = dockWin.getBounds()
    const targetHeight = collapsed ? DOCK_HEIGHT_COLLAPSED : DOCK_HEIGHT_EXPANDED
    const deltaY = Math.round((bounds.height - targetHeight) / 2)
    dockWin.setBounds({
      x: bounds.x,
      y: Math.max(0, bounds.y + deltaY),
      width: DOCK_WIDTH,
      height: targetHeight
    })
  }

  setDockVisible(sessionId: string, visible: boolean): void {
    this.dockVisibility.set(sessionId, visible)
    const dockWin = this.dockWindows.get(sessionId)
    if (!dockWin || dockWin.isDestroyed()) return
    if (visible) {
      this.tracker.wakeDock(sessionId)
    } else {
      dockWin.hide()
    }
  }

  destroyDockForSession(sessionId: string): void {
    this.tracker.stopTracking(sessionId)
    this.destroyEdgeWindows(sessionId)
    this.dockVisibility.delete(sessionId)
    const dockWin = this.dockWindows.get(sessionId)
    if (dockWin && !dockWin.isDestroyed()) {
      dockWin.destroy()
    }
    this.dockWindows.delete(sessionId)
  }

  destroyAllDocks(): void {
    for (const id of [...this.dockWindows.keys()]) {
      this.destroyDockForSession(id)
    }
  }

  broadcast(channel: string, payload: unknown): void {
    const main = this.getMainWindow()
    if (main) {
      main.webContents.send(channel, payload)
    }
    for (const dock of this.dockWindows.values()) {
      if (!dock.isDestroyed()) {
        dock.webContents.send(channel, payload)
      }
    }
  }

  destroyTray(): void {
    if (this.tray) {
      this.tray.destroy()
      this.tray = null
    }
  }
}
