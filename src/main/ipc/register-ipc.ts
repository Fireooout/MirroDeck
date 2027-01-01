import { dialog, ipcMain, shell } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type {
  AndroidAppInfo,
  AppSettings,
  DeviceKeyCommand,
  DockContext,
  MirrorOptions,
  MirrorPresetId,
  PullEntryTarget,
  RotateDirection,
  VirtualDisplayOptions,
  WindowManipulationMode
} from '@shared/types'
import type { EngineManager } from '../engine/engine-manager'
import type { AdbService } from '../adb/adb-service'
import type { WirelessPairingService } from '../adb/wireless-pairing'
import type { ScrcpySessionManager } from '../scrcpy/session-manager'
import type { FileManagerService } from '../files/file-service'
import type { MediaGalleryService } from '../media/media-service'
import type { SettingsStore } from '../store/settings-store'
import type { WindowManager } from '../windows/window-manager'

export interface AppServices {
  engineManager: EngineManager
  adbService: AdbService
  wirelessService: WirelessPairingService
  sessionManager: ScrcpySessionManager
  fileService: FileManagerService
  mediaService: MediaGalleryService
  settingsStore: SettingsStore
  windowManager: WindowManager
}

export function registerIpcHandlers(services: AppServices): void {
  const {
    engineManager,
    adbService,
    wirelessService,
    sessionManager,
    fileService,
    mediaService,
    settingsStore,
    windowManager
  } = services

  // Broadcast service events to renderer windows
  adbService.onDevicesChanged((devices) => {
    windowManager.broadcast(IPC.EVT_DEVICES_CHANGED, devices)
  })
  sessionManager.onSessionsChanged((sessions) => {
    windowManager.broadcast(IPC.EVT_SESSIONS_CHANGED, sessions)
    windowManager.updateTrayMenu(sessions.length)
  })
  wirelessService.onStateChanged((state) => {
    windowManager.broadcast(IPC.EVT_WIRELESS_STATE, state)
  })
  fileService.onTransferProgress((evt) => {
    windowManager.broadcast(IPC.EVT_TRANSFER_PROGRESS, evt)
  })
  mediaService.onMediaChanged((items) => {
    windowManager.broadcast(IPC.EVT_MEDIA_CHANGED, items)
  })

  const broadcastSettings = (settings: AppSettings) => {
    windowManager.broadcast(IPC.EVT_SETTINGS_CHANGED, settings)
    windowManager.updateTrayMenu(sessionManager.listSessions().length)
  }

  // Engine
  ipcMain.handle(IPC.ENGINE_GET_STATUS, () => engineManager.getStatus(true))
  ipcMain.handle(IPC.ENGINE_CHECK_UPDATE, () => engineManager.checkForUpdates())
  ipcMain.handle(IPC.ENGINE_PICK_CUSTOM_DIR, async () => {
    const win = windowManager.getMainWindow()
    const opts: Electron.OpenDialogOptions = { properties: ['openDirectory'] }
    const result = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts)
    if (result.canceled || result.filePaths.length === 0) return null
    const chosen = result.filePaths[0]
    engineManager.invalidateCache()
    const next = settingsStore.update({ customEngineDir: chosen })
    broadcastSettings(next)
    return chosen
  })

  // Devices
  ipcMain.handle(IPC.DEVICES_LIST, () => adbService.getDevices())
  ipcMain.handle(IPC.DEVICES_REFRESH, () => adbService.refreshDevices())
  ipcMain.handle(IPC.DEVICES_SEND_KEY, (_e, serial: string, key: DeviceKeyCommand['key']) =>
    adbService.sendKey(serial, key)
  )
  ipcMain.handle(IPC.DEVICES_EXPAND_NOTIFICATIONS, (_e, serial: string) =>
    adbService.expandNotifications(serial)
  )
  ipcMain.handle(IPC.DEVICES_COLLAPSE_NOTIFICATIONS, (_e, serial: string) =>
    adbService.collapseNotifications(serial)
  )
  ipcMain.handle(IPC.DEVICES_ROTATE, (_e, serial: string) => {
    const active = sessionManager.findActiveVisualSessionForSerial(serial)
    if (active) {
      sessionManager.rotateSessionView(active.id, 'right')
      return
    }
    return adbService.rotateDevice(serial)
  })
  ipcMain.handle(IPC.DEVICES_TOGGLE_SCREEN, (_e, serial: string, screenOff: boolean) => {
    const active = sessionManager.findActiveVisualSessionForSerial(serial)
    if (active) {
      return sessionManager.setSessionScreenOff(active.id, screenOff)
    }
    return adbService.toggleScreenPower(serial, screenOff)
  })
  ipcMain.handle(IPC.DEVICES_PUSH_CLIPBOARD, (_e, serial: string, text?: string) =>
    adbService.pushClipboard(serial, text)
  )
  ipcMain.handle(IPC.DEVICES_LIST_APPS, (_e, serial: string) => adbService.listApps(serial))

  // Wireless Pairing
  ipcMain.handle(IPC.WIRELESS_START_QR, () => wirelessService.startQrPairing())
  ipcMain.handle(IPC.WIRELESS_STOP_QR, () => wirelessService.stopQrPairing())
  ipcMain.handle(IPC.WIRELESS_PAIR_CODE, async (_e, hostPort: string, code: string) => {
    const res = await wirelessService.pairWithCode(hostPort, code)
    if (res.success) broadcastSettings(settingsStore.get())
    return res
  })
  ipcMain.handle(IPC.WIRELESS_CONNECT, async (_e, hostPort: string, model?: string) => {
    const res = await wirelessService.connectWireless(hostPort, model)
    if (res.success) broadcastSettings(settingsStore.get())
    return res
  })
  ipcMain.handle(IPC.WIRELESS_DISCONNECT, (_e, hostPort: string) =>
    wirelessService.disconnectWireless(hostPort)
  )
  ipcMain.handle(IPC.WIRELESS_ENABLE_TCPIP, async (_e, serial: string) => {
    const res = await wirelessService.enableTcpIpFromUsb(serial)
    if (res.success) broadcastSettings(settingsStore.get())
    return res
  })
  ipcMain.handle(IPC.WIRELESS_REMOVE_SAVED, (_e, endpoint: string) => {
    const next = settingsStore.removeWirelessDevice(endpoint)
    broadcastSettings(next)
  })

  // Sessions & Recording
  ipcMain.handle(IPC.SESSIONS_LIST, () => sessionManager.listSessions())
  ipcMain.handle(
    IPC.SESSIONS_START_MIRROR,
    (_e, serial: string, presetId?: MirrorPresetId, customOverride?: Partial<MirrorOptions>) =>
      sessionManager.startMirror(serial, presetId, customOverride)
  )
  ipcMain.handle(
    IPC.SESSIONS_START_VIRTUAL_APP,
    (_e, serial: string, app: AndroidAppInfo, vdOptions?: Partial<VirtualDisplayOptions>) =>
      sessionManager.startVirtualApp(serial, app, vdOptions)
  )
  ipcMain.handle(IPC.SESSIONS_STOP, (_e, sessionId: string) => sessionManager.stopSession(sessionId))
  ipcMain.handle(IPC.SESSIONS_STOP_ALL, () => sessionManager.stopAllSessions())
  ipcMain.handle(IPC.SESSIONS_TOGGLE_TOP, (_e, sessionId: string) =>
    sessionManager.toggleSessionTop(sessionId)
  )
  ipcMain.handle(IPC.SESSIONS_TOGGLE_SCREEN_OFF, (_e, sessionId: string) =>
    sessionManager.toggleSessionScreenOff(sessionId)
  )
  ipcMain.handle(IPC.SESSIONS_TOGGLE_FULLSCREEN, (_e, sessionId: string) =>
    sessionManager.toggleSessionFullscreen(sessionId)
  )
  ipcMain.handle(
    IPC.SESSIONS_ROTATE_VIEW,
    (_e, sessionId: string, direction: RotateDirection = 'right') =>
      sessionManager.rotateSessionView(sessionId, direction)
  )
  ipcMain.handle(IPC.SESSIONS_ROTATE_DEVICE, (_e, sessionId: string) =>
    sessionManager.rotateSessionDevice(sessionId)
  )
  ipcMain.handle(IPC.SESSIONS_START_RECORDING, (_e, serial: string, includeAudio?: boolean) =>
    sessionManager.startRecording(serial, includeAudio)
  )
  ipcMain.handle(IPC.SESSIONS_STOP_RECORDING, (_e, serial: string) =>
    sessionManager.stopRecording(serial)
  )

  // File Manager
  ipcMain.handle(IPC.FILES_LIST, (_e, serial: string, remotePath: string) =>
    fileService.listDirectory(serial, remotePath)
  )
  ipcMain.handle(IPC.FILES_PICK_AND_PUSH, (_e, serial: string, remoteDir: string) =>
    fileService.pickAndPushFiles(windowManager.getMainWindow(), serial, remoteDir)
  )
  ipcMain.handle(
    IPC.FILES_PUSH_PATHS,
    (_e, serial: string, localPaths: string[], remoteDir: string) =>
      fileService.pushPaths(serial, localPaths, remoteDir)
  )
  ipcMain.handle(IPC.FILES_PULL, (_e, serial: string, remotePath: string, fileName: string) =>
    fileService.pullFile(windowManager.getMainWindow(), serial, remotePath, fileName)
  )
  ipcMain.handle(IPC.FILES_PULL_ENTRIES, (_e, serial: string, entries: PullEntryTarget[]) =>
    fileService.pullEntries(windowManager.getMainWindow(), serial, entries)
  )
  ipcMain.handle(IPC.FILES_MKDIR, (_e, serial: string, remotePath: string) =>
    fileService.createDirectory(serial, remotePath)
  )
  ipcMain.handle(IPC.FILES_RENAME, (_e, serial: string, oldPath: string, newPath: string) =>
    fileService.renameEntry(serial, oldPath, newPath)
  )
  ipcMain.handle(IPC.FILES_DELETE, (_e, serial: string, remotePath: string) =>
    fileService.deleteEntry(serial, remotePath)
  )
  ipcMain.handle(IPC.FILES_DELETE_ENTRIES, (_e, serial: string, remotePaths: string[]) =>
    fileService.deleteEntries(serial, remotePaths)
  )
  ipcMain.handle(IPC.FILES_INSTALL_APKS, (_e, serial: string, localApkPaths: string[]) =>
    fileService.installApks(serial, localApkPaths)
  )
  ipcMain.handle(IPC.FILES_PICK_AND_INSTALL_APKS, (_e, serial: string) =>
    fileService.pickAndInstallApks(windowManager.getMainWindow(), serial)
  )

  // Media Gallery
  ipcMain.handle(IPC.MEDIA_LIST, () => mediaService.listMedia())
  ipcMain.handle(IPC.MEDIA_CAPTURE_SCREENSHOT, (_e, serial: string) =>
    mediaService.captureScreenshot(serial)
  )
  ipcMain.handle(IPC.MEDIA_COPY_SCREENSHOT, (_e, id: string) => mediaService.copyScreenshot(id))
  ipcMain.handle(IPC.MEDIA_OPEN, (_e, id: string) => mediaService.openMedia(id))
  ipcMain.handle(IPC.MEDIA_REVEAL, (_e, id: string) => mediaService.revealMedia(id))
  ipcMain.handle(IPC.MEDIA_DELETE, (_e, id: string) => mediaService.deleteMedia(id))
  ipcMain.handle(IPC.MEDIA_OPEN_FOLDER, (_e, kind: 'screenshot' | 'recording') =>
    mediaService.openMediaFolder(kind)
  )
  ipcMain.handle(IPC.MEDIA_PICK_FOLDER, async (_e, kind: 'screenshot' | 'recording') => {
    const chosen = await mediaService.pickMediaFolder(windowManager.getMainWindow(), kind)
    if (chosen) broadcastSettings(settingsStore.get())
    return chosen
  })

  // Settings
  ipcMain.handle(IPC.SETTINGS_GET, () => settingsStore.get())
  ipcMain.handle(IPC.SETTINGS_UPDATE, (_e, patch: Partial<AppSettings>) => {
    const next = settingsStore.update(patch)
    if ('customEngineDir' in patch) engineManager.invalidateCache()
    broadcastSettings(next)
    return next
  })
  ipcMain.handle(
    IPC.SETTINGS_UPDATE_DEVICE_OVERRIDE,
    (_e, serial: string, presetId: MirrorPresetId, override?: Partial<MirrorOptions>) => {
      const next = settingsStore.updateDeviceOverride(serial, presetId, override)
      broadcastSettings(next)
      return next
    }
  )
  ipcMain.handle(IPC.SETTINGS_TOGGLE_FAVORITE_APP, (_e, serial: string, packageName: string) => {
    const next = settingsStore.toggleFavoriteApp(serial, packageName)
    broadcastSettings(next)
    return next
  })

  // Window & Dock Controls
  ipcMain.handle(IPC.WINDOW_MINIMIZE, () => windowManager.getMainWindow()?.minimize())
  ipcMain.handle(IPC.WINDOW_MAXIMIZE, () => {
    const win = windowManager.getMainWindow()
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.handle(IPC.WINDOW_CLOSE, () => windowManager.getMainWindow()?.close())
  ipcMain.handle(
    IPC.WINDOW_IS_MAXIMIZED,
    () => windowManager.getMainWindow()?.isMaximized() ?? false
  )
  ipcMain.handle(IPC.DOCK_GET_CONTEXT, (event): DockContext => {
    const url = event.sender.getURL()
    const parsed = new URL(url)
    const sessionId = parsed.searchParams.get('sessionId') ?? ''
    const session = sessionManager.listSessions().find((s) => s.id === sessionId) ?? null
    return {
      sessionId,
      session,
      settings: settingsStore.get()
    }
  })
  ipcMain.handle(IPC.DOCK_SET_COLLAPSED, (_e, sessionId: string, collapsed: boolean) =>
    windowManager.setDockCollapsed(sessionId, collapsed)
  )
  ipcMain.handle(IPC.DOCK_SET_VISIBLE, (_e, sessionId: string, visible: boolean) =>
    sessionManager.setDockVisibleFlag(sessionId, visible)
  )
  ipcMain.handle(IPC.DOCK_HIDE_TEMP, (_e, sessionId: string) =>
    windowManager.hideDockTemporarily(sessionId)
  )
  ipcMain.handle(
    IPC.DOCK_BEGIN_MANIPULATION,
    (_e, sessionId: string, mode: WindowManipulationMode) => {
      const tracker = windowManager.getTracker()
      tracker.beginManipulation(sessionId, mode)
    }
  )
  ipcMain.handle(IPC.APP_OPEN_EXTERNAL, (_e, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      return shell.openExternal(url)
    }
    return undefined
  })
}
