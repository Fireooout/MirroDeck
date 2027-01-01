import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type {
  AndroidAppInfo,
  AppSettings,
  DeviceInfo,
  DeviceKeyCommand,
  MediaItem,
  MirroDeckApi,
  MirrorOptions,
  MirrorPresetId,
  MirrorSession,
  PullEntryTarget,
  RotateDirection,
  ToastPayload,
  TransferProgressEvent,
  VirtualDisplayOptions,
  WindowManipulationMode,
  WirelessPairingState
} from '@shared/types'

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T) => cb(payload)
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: MirroDeckApi = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),

  // Engine
  getEngineStatus: () => ipcRenderer.invoke(IPC.ENGINE_GET_STATUS),
  checkEngineUpdate: () => ipcRenderer.invoke(IPC.ENGINE_CHECK_UPDATE),
  pickCustomEngineDir: () => ipcRenderer.invoke(IPC.ENGINE_PICK_CUSTOM_DIR),

  // Devices
  listDevices: () => ipcRenderer.invoke(IPC.DEVICES_LIST),
  refreshDevices: () => ipcRenderer.invoke(IPC.DEVICES_REFRESH),
  sendKey: (serial: string, key: DeviceKeyCommand['key']) =>
    ipcRenderer.invoke(IPC.DEVICES_SEND_KEY, serial, key),
  expandNotifications: (serial: string) =>
    ipcRenderer.invoke(IPC.DEVICES_EXPAND_NOTIFICATIONS, serial),
  collapseNotifications: (serial: string) =>
    ipcRenderer.invoke(IPC.DEVICES_COLLAPSE_NOTIFICATIONS, serial),
  rotateDevice: (serial: string) => ipcRenderer.invoke(IPC.DEVICES_ROTATE, serial),
  toggleScreenPower: (serial: string, screenOff: boolean) =>
    ipcRenderer.invoke(IPC.DEVICES_TOGGLE_SCREEN, serial, screenOff),
  pushClipboard: (serial: string, text?: string) =>
    ipcRenderer.invoke(IPC.DEVICES_PUSH_CLIPBOARD, serial, text),
  listApps: (serial: string) => ipcRenderer.invoke(IPC.DEVICES_LIST_APPS, serial),

  // Wireless
  startWirelessQr: () => ipcRenderer.invoke(IPC.WIRELESS_START_QR),
  stopWirelessQr: () => ipcRenderer.invoke(IPC.WIRELESS_STOP_QR),
  pairWithCode: (hostPort: string, code: string) =>
    ipcRenderer.invoke(IPC.WIRELESS_PAIR_CODE, hostPort, code),
  connectWireless: (hostPort: string, model?: string) =>
    ipcRenderer.invoke(IPC.WIRELESS_CONNECT, hostPort, model),
  disconnectWireless: (hostPort: string) =>
    ipcRenderer.invoke(IPC.WIRELESS_DISCONNECT, hostPort),
  enableTcpIpFromUsb: (serial: string) =>
    ipcRenderer.invoke(IPC.WIRELESS_ENABLE_TCPIP, serial),
  removeSavedWireless: (endpoint: string) =>
    ipcRenderer.invoke(IPC.WIRELESS_REMOVE_SAVED, endpoint),

  // Sessions
  listSessions: () => ipcRenderer.invoke(IPC.SESSIONS_LIST),
  startMirror: (serial: string, presetId?: MirrorPresetId, customOverride?: Partial<MirrorOptions>) =>
    ipcRenderer.invoke(IPC.SESSIONS_START_MIRROR, serial, presetId, customOverride),
  startVirtualApp: (
    serial: string,
    app: AndroidAppInfo,
    vdOptions?: Partial<VirtualDisplayOptions>
  ) => ipcRenderer.invoke(IPC.SESSIONS_START_VIRTUAL_APP, serial, app, vdOptions),
  stopSession: (sessionId: string) => ipcRenderer.invoke(IPC.SESSIONS_STOP, sessionId),
  stopAllSessions: () => ipcRenderer.invoke(IPC.SESSIONS_STOP_ALL),
  toggleSessionTop: (sessionId: string) => ipcRenderer.invoke(IPC.SESSIONS_TOGGLE_TOP, sessionId),
  toggleSessionScreenOff: (sessionId: string) =>
    ipcRenderer.invoke(IPC.SESSIONS_TOGGLE_SCREEN_OFF, sessionId),
  toggleSessionFullscreen: (sessionId: string) =>
    ipcRenderer.invoke(IPC.SESSIONS_TOGGLE_FULLSCREEN, sessionId),
  rotateSessionView: (sessionId: string, direction: RotateDirection = 'right') =>
    ipcRenderer.invoke(IPC.SESSIONS_ROTATE_VIEW, sessionId, direction),
  rotateSessionDevice: (sessionId: string) =>
    ipcRenderer.invoke(IPC.SESSIONS_ROTATE_DEVICE, sessionId),
  startRecording: (serial: string, includeAudio?: boolean) =>
    ipcRenderer.invoke(IPC.SESSIONS_START_RECORDING, serial, includeAudio),
  stopRecording: (serial: string) => ipcRenderer.invoke(IPC.SESSIONS_STOP_RECORDING, serial),

  // Files
  listFiles: (serial: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FILES_LIST, serial, remotePath),
  pickAndPushFiles: (serial: string, remoteDir: string) =>
    ipcRenderer.invoke(IPC.FILES_PICK_AND_PUSH, serial, remoteDir),
  pushPaths: (serial: string, localPaths: string[], remoteDir: string) =>
    ipcRenderer.invoke(IPC.FILES_PUSH_PATHS, serial, localPaths, remoteDir),
  pullFile: (serial: string, remotePath: string, fileName: string) =>
    ipcRenderer.invoke(IPC.FILES_PULL, serial, remotePath, fileName),
  pullEntries: (serial: string, entries: PullEntryTarget[]) =>
    ipcRenderer.invoke(IPC.FILES_PULL_ENTRIES, serial, entries),
  createDirectory: (serial: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FILES_MKDIR, serial, remotePath),
  renameEntry: (serial: string, oldPath: string, newPath: string) =>
    ipcRenderer.invoke(IPC.FILES_RENAME, serial, oldPath, newPath),
  deleteEntry: (serial: string, remotePath: string) =>
    ipcRenderer.invoke(IPC.FILES_DELETE, serial, remotePath),
  deleteEntries: (serial: string, remotePaths: string[]) =>
    ipcRenderer.invoke(IPC.FILES_DELETE_ENTRIES, serial, remotePaths),
  installApks: (serial: string, localApkPaths: string[]) =>
    ipcRenderer.invoke(IPC.FILES_INSTALL_APKS, serial, localApkPaths),
  pickAndInstallApks: (serial: string) =>
    ipcRenderer.invoke(IPC.FILES_PICK_AND_INSTALL_APKS, serial),

  // Media
  listMedia: () => ipcRenderer.invoke(IPC.MEDIA_LIST),
  captureScreenshot: (serial: string) => ipcRenderer.invoke(IPC.MEDIA_CAPTURE_SCREENSHOT, serial),
  copyScreenshot: (id: string) => ipcRenderer.invoke(IPC.MEDIA_COPY_SCREENSHOT, id),
  openMedia: (id: string) => ipcRenderer.invoke(IPC.MEDIA_OPEN, id),
  revealMedia: (id: string) => ipcRenderer.invoke(IPC.MEDIA_REVEAL, id),
  deleteMedia: (id: string) => ipcRenderer.invoke(IPC.MEDIA_DELETE, id),
  openMediaFolder: (kind: 'screenshot' | 'recording') =>
    ipcRenderer.invoke(IPC.MEDIA_OPEN_FOLDER, kind),
  pickMediaFolder: (kind: 'screenshot' | 'recording') =>
    ipcRenderer.invoke(IPC.MEDIA_PICK_FOLDER, kind),

  // Settings
  getSettings: () => ipcRenderer.invoke(IPC.SETTINGS_GET),
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE, patch),
  updateDeviceOverride: (
    serial: string,
    presetId: MirrorPresetId,
    override?: Partial<MirrorOptions>
  ) => ipcRenderer.invoke(IPC.SETTINGS_UPDATE_DEVICE_OVERRIDE, serial, presetId, override),
  toggleFavoriteApp: (serial: string, packageName: string) =>
    ipcRenderer.invoke(IPC.SETTINGS_TOGGLE_FAVORITE_APP, serial, packageName),

  // Window & Dock
  minimizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MINIMIZE),
  maximizeWindow: () => ipcRenderer.invoke(IPC.WINDOW_MAXIMIZE),
  closeWindow: () => ipcRenderer.invoke(IPC.WINDOW_CLOSE),
  isWindowMaximized: () => ipcRenderer.invoke(IPC.WINDOW_IS_MAXIMIZED),
  getDockContext: () => ipcRenderer.invoke(IPC.DOCK_GET_CONTEXT),
  setDockCollapsed: (sessionId: string, collapsed: boolean) =>
    ipcRenderer.invoke(IPC.DOCK_SET_COLLAPSED, sessionId, collapsed),
  setDockVisible: (sessionId: string, visible: boolean) =>
    ipcRenderer.invoke(IPC.DOCK_SET_VISIBLE, sessionId, visible),
  hideDockTemporarily: (sessionId: string) =>
    ipcRenderer.invoke(IPC.DOCK_HIDE_TEMP, sessionId),
  beginWindowManipulation: (sessionId: string, mode: WindowManipulationMode) =>
    ipcRenderer.invoke(IPC.DOCK_BEGIN_MANIPULATION, sessionId, mode),
  openExternal: (url: string) => ipcRenderer.invoke(IPC.APP_OPEN_EXTERNAL, url),

  // Subscriptions
  onDevicesChanged: (cb: (devices: DeviceInfo[]) => void) =>
    subscribe(IPC.EVT_DEVICES_CHANGED, cb),
  onSessionsChanged: (cb: (sessions: MirrorSession[]) => void) =>
    subscribe(IPC.EVT_SESSIONS_CHANGED, cb),
  onWirelessState: (cb: (state: WirelessPairingState) => void) =>
    subscribe(IPC.EVT_WIRELESS_STATE, cb),
  onTransferProgress: (cb: (evt: TransferProgressEvent) => void) =>
    subscribe(IPC.EVT_TRANSFER_PROGRESS, cb),
  onMediaChanged: (cb: (items: MediaItem[]) => void) => subscribe(IPC.EVT_MEDIA_CHANGED, cb),
  onSettingsChanged: (cb: (settings: AppSettings) => void) =>
    subscribe(IPC.EVT_SETTINGS_CHANGED, cb),
  onMaximizedChanged: (cb: (maximized: boolean) => void) =>
    subscribe(IPC.EVT_MAXIMIZED_CHANGED, cb),
  onToast: (cb: (toast: ToastPayload) => void) => subscribe(IPC.EVT_TOAST, cb)
}

contextBridge.exposeInMainWorld('mirrodeck', api)
