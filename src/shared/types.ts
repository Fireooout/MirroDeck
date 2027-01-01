export type ThemeMode = 'dark' | 'light' | 'system'
export type ResolvedLocale = 'zh-CN' | 'en-US'
export type LocaleCode = 'system' | ResolvedLocale
export type DockPlacement = 'auto' | 'right' | 'left' | 'disabled'
export type RecordFormat = 'mp4' | 'mkv'
export type VideoCodec = 'h264' | 'h265' | 'av1'
export type AudioCodec = 'opus' | 'aac' | 'flac' | 'raw'
export type AudioSource = 'output' | 'playback' | 'mic'
export type MirrorPresetId = 'balanced' | 'ultra' | 'power-saver' | 'audio-only' | 'custom'
export type SessionKind = 'screen' | 'virtual-app' | 'audio'
export type ConnectionType = 'usb' | 'wifi'
export type RotateDirection = 'left' | 'right'
export type WindowManipulationMode =
  | 'move'
  | 'n'
  | 's'
  | 'e'
  | 'w'
  | 'ne'
  | 'nw'
  | 'se'
  | 'sw'

export interface EngineStatus {
  ready: boolean
  source: 'bundled' | 'custom' | 'system' | 'missing'
  scrcpyPath: string | null
  adbPath: string | null
  scrcpyVersion: string | null
  adbVersion: string | null
  bundledTarget: string
  error?: string
}

export interface EngineUpdateInfo {
  currentVersion: string | null
  latestVersion: string | null
  updateAvailable: boolean
  releaseUrl: string
  checkedAt: string
}

export interface DeviceInfo {
  serial: string
  state: 'device' | 'unauthorized' | 'offline' | string
  connectionType: ConnectionType
  model: string
  manufacturer: string
  androidVersion: string
  sdkVersion: number
  batteryLevel: number | null
  isCharging: boolean
  screenWidth: number | null
  screenHeight: number | null
  ipAddress: string | null
}

export interface MirrorOptions {
  videoCodec: VideoCodec
  videoBitRateMbps: number
  maxSize: number // 0 means native resolution
  maxFps: number
  noAudio: boolean
  audioSource: AudioSource
  audioCodec: AudioCodec
  audioDup: boolean // Android 13+ duplicate audio
  audioBufferMs: number
  turnScreenOff: boolean
  stayAwake: boolean
  keepActive: boolean
  powerOffOnClose: boolean
  alwaysOnTop: boolean
  windowBorderless: boolean
  showTouches: boolean
  uhidKeyboard: boolean
  uhidMouse: boolean
  disableClipboardSync: boolean
  noVideo: boolean
  noControl: boolean
}

export interface VirtualDisplayOptions {
  useNativeDisplay: boolean
  flexDisplay: boolean
  width: number
  height: number
  dpi: number
  preserveOnClose: boolean
  desktopMode: boolean
  forceRestartApp: boolean
  noSystemDecorations: boolean
}

export interface MirrorSession {
  id: string
  serial: string
  deviceModel: string
  kind: SessionKind
  pid: number
  windowTitle: string
  appPackage?: string
  appName?: string
  startedAt: number
  isAlwaysOnTop: boolean
  isScreenOff: boolean
  isBorderless: boolean
  isFullscreen: boolean
  isRecording: boolean
  recordingElapsedSec: number
  dockVisible: boolean
}

export interface AndroidAppInfo {
  packageName: string
  label: string
  isSystem: boolean
}

export interface RemoteFileEntry {
  name: string
  path: string
  isDirectory: boolean
  isSymlink: boolean
  size: number
  modified: string
  permissions: string
}

export interface PullEntryTarget {
  path: string
  name: string
  isDirectory: boolean
}

export interface BatchPullResult {
  targetDir: string
  succeeded: number
  failed: Array<{ name: string; error: string }>
}

export interface BatchDeleteResult {
  deleted: number
  failed: Array<{ path: string; error: string }>
}

export interface TransferProgressEvent {
  id: string
  serial: string
  direction: 'push' | 'pull' | 'apk'
  fileName: string
  remotePath?: string
  localPath?: string
  percent: number
  status: 'running' | 'completed' | 'error'
  error?: string
  updatedAt: number
}

export interface ApkInstallResult {
  localPath: string
  fileName: string
  success: boolean
  message: string
}

export interface MediaItem {
  id: string
  kind: 'screenshot' | 'recording'
  fileName: string
  filePath: string
  mediaUrl: string
  serial: string
  deviceModel: string
  sizeBytes: number
  durationSec?: number
  createdAt: number
}

export type WirelessPairingPhase = 'idle' | 'waiting' | 'pairing' | 'connecting' | 'connected' | 'error'

export interface WirelessPairingState {
  phase: WirelessPairingPhase
  serviceName?: string
  qrPayload?: string
  qrDataUrl?: string
  targetEndpoint?: string
  connectedSerial?: string
  message?: string
}

export interface SavedWirelessDevice {
  endpoint: string // e.g. 192.168.1.24:5555
  model: string
  lastConnectedAt: number
}

export interface AppSettings {
  settingsVersion?: number
  theme: ThemeMode
  locale: LocaleCode
  closeToTray: boolean
  dockPlacement: DockPlacement
  dockAutoHide: boolean
  dockAutoHideDelaySec: number
  defaultPreset: MirrorPresetId
  defaultOptions: MirrorOptions
  devicePresets: Record<string, MirrorPresetId>
  deviceOverrides: Record<string, Partial<MirrorOptions>>
  virtualDisplayDefaults: VirtualDisplayOptions
  favoriteApps: Record<string, string[]> // serial -> packageName[]
  savedWirelessDevices: SavedWirelessDevice[]
  screenshotDir: string
  recordingDir: string
  recordFormat: RecordFormat
  customEngineDir: string | null
}

export interface ToastPayload {
  level: 'info' | 'success' | 'warning' | 'error'
  message: string
}

export interface DeviceKeyCommand {
  key: 'back' | 'home' | 'recents' | 'power' | 'volume_up' | 'volume_down' | 'mute' | 'menu'
}

export interface DockContext {
  sessionId: string
  session: MirrorSession | null
  settings: AppSettings
}

export interface MirroDeckApi {
  // Utility
  getPathForFile: (file: File) => string

  // Engine
  getEngineStatus: () => Promise<EngineStatus>
  checkEngineUpdate: () => Promise<EngineUpdateInfo>
  pickCustomEngineDir: () => Promise<string | null>

  // Devices
  listDevices: () => Promise<DeviceInfo[]>
  refreshDevices: () => Promise<DeviceInfo[]>
  sendKey: (serial: string, key: DeviceKeyCommand['key']) => Promise<void>
  expandNotifications: (serial: string) => Promise<void>
  collapseNotifications: (serial: string) => Promise<void>
  rotateDevice: (serial: string) => Promise<void>
  toggleScreenPower: (serial: string, screenOff: boolean) => Promise<void>
  pushClipboard: (serial: string, text?: string) => Promise<void>
  listApps: (serial: string) => Promise<AndroidAppInfo[]>

  // Wireless
  startWirelessQr: () => Promise<WirelessPairingState>
  stopWirelessQr: () => Promise<void>
  pairWithCode: (hostPort: string, code: string) => Promise<{ success: boolean; message: string; serial?: string }>
  connectWireless: (hostPort: string, model?: string) => Promise<{ success: boolean; message: string }>
  disconnectWireless: (hostPort: string) => Promise<void>
  enableTcpIpFromUsb: (serial: string) => Promise<{ success: boolean; endpoint?: string; message: string }>
  removeSavedWireless: (endpoint: string) => Promise<void>

  // Sessions & Recording
  listSessions: () => Promise<MirrorSession[]>
  startMirror: (serial: string, presetId?: MirrorPresetId, customOverride?: Partial<MirrorOptions>) => Promise<MirrorSession>
  startVirtualApp: (
    serial: string,
    app: AndroidAppInfo,
    vdOptions?: Partial<VirtualDisplayOptions>
  ) => Promise<MirrorSession>
  stopSession: (sessionId: string) => Promise<void>
  stopAllSessions: () => Promise<void>
  toggleSessionTop: (sessionId: string) => Promise<boolean>
  toggleSessionScreenOff: (sessionId: string) => Promise<boolean>
  toggleSessionFullscreen: (sessionId: string) => Promise<boolean>
  rotateSessionView: (sessionId: string, direction?: RotateDirection) => Promise<boolean>
  rotateSessionDevice: (sessionId: string) => Promise<boolean>
  startRecording: (serial: string, includeAudio?: boolean) => Promise<{ recordingPath: string }>
  stopRecording: (serial: string) => Promise<MediaItem | null>

  // Files
  listFiles: (serial: string, remotePath: string) => Promise<RemoteFileEntry[]>
  pickAndPushFiles: (serial: string, remoteDir: string) => Promise<number>
  pushPaths: (serial: string, localPaths: string[], remoteDir: string) => Promise<number>
  pullFile: (serial: string, remotePath: string, fileName: string) => Promise<string | null>
  pullEntries: (serial: string, entries: PullEntryTarget[]) => Promise<BatchPullResult | null>
  createDirectory: (serial: string, remotePath: string) => Promise<void>
  renameEntry: (serial: string, oldPath: string, newPath: string) => Promise<void>
  deleteEntry: (serial: string, remotePath: string) => Promise<void>
  deleteEntries: (serial: string, remotePaths: string[]) => Promise<BatchDeleteResult>
  installApks: (serial: string, localApkPaths: string[]) => Promise<ApkInstallResult[]>
  pickAndInstallApks: (serial: string) => Promise<ApkInstallResult[]>

  // Media
  listMedia: () => Promise<MediaItem[]>
  captureScreenshot: (serial: string) => Promise<MediaItem>
  copyScreenshot: (id: string) => Promise<void>
  openMedia: (id: string) => Promise<void>
  revealMedia: (id: string) => Promise<void>
  deleteMedia: (id: string) => Promise<void>
  openMediaFolder: (kind: 'screenshot' | 'recording') => Promise<void>
  pickMediaFolder: (kind: 'screenshot' | 'recording') => Promise<string | null>

  // Settings
  getSettings: () => Promise<AppSettings>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  updateDeviceOverride: (
    serial: string,
    presetId: MirrorPresetId,
    override?: Partial<MirrorOptions>
  ) => Promise<AppSettings>
  toggleFavoriteApp: (serial: string, packageName: string) => Promise<AppSettings>

  // Window & Dock
  minimizeWindow: () => Promise<void>
  maximizeWindow: () => Promise<void>
  closeWindow: () => Promise<void>
  isWindowMaximized: () => Promise<boolean>
  getDockContext: () => Promise<DockContext>
  setDockCollapsed: (sessionId: string, collapsed: boolean) => Promise<void>
  setDockVisible: (sessionId: string, visible: boolean) => Promise<void>
  hideDockTemporarily: (sessionId: string) => Promise<void>
  beginWindowManipulation: (sessionId: string, mode: WindowManipulationMode) => Promise<void>
  openExternal: (url: string) => Promise<void>

  // Event Subscriptions
  onDevicesChanged: (cb: (devices: DeviceInfo[]) => void) => () => void
  onSessionsChanged: (cb: (sessions: MirrorSession[]) => void) => () => void
  onWirelessState: (cb: (state: WirelessPairingState) => void) => () => void
  onTransferProgress: (cb: (evt: TransferProgressEvent) => void) => () => void
  onMediaChanged: (cb: (items: MediaItem[]) => void) => () => void
  onSettingsChanged: (cb: (settings: AppSettings) => void) => () => void
  onMaximizedChanged: (cb: (maximized: boolean) => void) => () => void
  onToast: (cb: (toast: ToastPayload) => void) => () => void
}
