import crypto from 'node:crypto'
import { spawn, type ChildProcess } from 'node:child_process'
import path from 'node:path'
import type {
  AndroidAppInfo,
  MediaItem,
  MirrorOptions,
  MirrorPresetId,
  MirrorSession,
  RotateDirection,
  VirtualDisplayOptions
} from '@shared/types'
import { resolveMirrorOptions, resolveVirtualDisplayEffectiveMode } from '@shared/presets'
import type { EngineManager } from '../engine/engine-manager'
import type { AdbService } from '../adb/adb-service'
import type { SettingsStore } from '../store/settings-store'
import type { MediaGalleryService } from '../media/media-service'
import { sendGracefulCtrlC, type Win32WindowTracker } from '../native/win32-tracker'
import { buildScrcpyArgs } from './args-builder'

interface InternalSession {
  info: MirrorSession
  child: ChildProcess
}

interface InternalRecorder {
  serial: string
  deviceModel: string
  filePath: string
  child: ChildProcess
  startedAt: number
  timer: NodeJS.Timeout
  stopping: boolean
}

export class ScrcpySessionManager {
  private readonly sessions = new Map<string, InternalSession>()
  private readonly recorders = new Map<string, InternalRecorder>()
  private readonly sessionListeners = new Set<(sessions: MirrorSession[]) => void>()

  constructor(
    private readonly engineManager: EngineManager,
    private readonly adbService: AdbService,
    private readonly settingsStore: SettingsStore,
    private readonly mediaService: MediaGalleryService,
    private readonly tracker: Win32WindowTracker,
    private readonly dockHooks: {
      onCreateDock: (
        sessionId: string,
        pid: number,
        windowTitle: string,
        isBorderless: boolean,
        lockAspectRatio: boolean,
        onFullscreenChanged: (isFullscreen: boolean) => void
      ) => void
      onDestroyDock: (sessionId: string) => void
      onUpdateVisibility: (sessionId: string, visible: boolean) => void
    }
  ) {}

  onSessionsChanged(cb: (sessions: MirrorSession[]) => void): () => void {
    this.sessionListeners.add(cb)
    return () => this.sessionListeners.delete(cb)
  }

  private emit(): void {
    const list = this.listSessions()
    for (const cb of this.sessionListeners) cb(list)
  }

  listSessions(): MirrorSession[] {
    return [...this.sessions.values()].map((s) => {
      const rec = this.recorders.get(s.info.serial)
      return {
        ...s.info,
        isRecording: Boolean(rec),
        recordingElapsedSec: rec ? Math.floor((Date.now() - rec.startedAt) / 1000) : 0
      }
    })
  }

  private getScrcpyPathAndCwd(): { scrcpyPath: string; cwd: string } {
    const resolved = this.engineManager.resolvePaths()
    if (!resolved.scrcpyPath) {
      throw new Error('scrcpy binary not found. Please run `pnpm fetch:engine` or set a custom engine directory.')
    }
    return { scrcpyPath: resolved.scrcpyPath, cwd: path.dirname(resolved.scrcpyPath) }
  }

  private spawnSessionProcess(
    serial: string,
    kind: MirrorSession['kind'],
    args: string[],
    windowTitle: string,
    extra: Partial<
      Pick<
        MirrorSession,
        'appPackage' | 'appName' | 'isAlwaysOnTop' | 'isScreenOff' | 'isBorderless'
      >
    > & { lockAspectRatio?: boolean }
  ): MirrorSession {
    const { scrcpyPath, cwd } = this.getScrcpyPathAndCwd()
    const device = this.adbService.getDevice(serial)
    const deviceModel = device?.model ?? serial
    const id = crypto.randomUUID().slice(0, 8)

    const child = spawn(scrcpyPath, args, {
      cwd,
      windowsHide: kind === 'audio',
      stdio: ['ignore', 'pipe', 'pipe']
    })

    const info: MirrorSession = {
      id,
      serial,
      deviceModel,
      kind,
      pid: child.pid ?? 0,
      windowTitle,
      appPackage: extra.appPackage,
      appName: extra.appName,
      startedAt: Date.now(),
      isAlwaysOnTop: Boolean(extra.isAlwaysOnTop),
      isScreenOff: Boolean(extra.isScreenOff),
      isBorderless: Boolean(extra.isBorderless),
      isFullscreen: false,
      isRecording: this.recorders.has(serial),
      recordingElapsedSec: 0,
      dockVisible: kind !== 'audio' && this.settingsStore.get().dockPlacement !== 'disabled'
    }

    this.sessions.set(id, { info, child })

    child.stderr?.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8').trim()
      if (text) console.warn(`[scrcpy:${id}]`, text)
    })

    child.on('exit', () => {
      this.dockHooks.onDestroyDock(id)
      this.sessions.delete(id)
      this.emit()
    })

    child.on('error', (err) => {
      console.error(`[scrcpy:${id}] spawn error:`, err)
      this.dockHooks.onDestroyDock(id)
      this.sessions.delete(id)
      this.emit()
    })

    if (kind !== 'audio' && child.pid) {
      this.dockHooks.onCreateDock(
        id,
        child.pid,
        windowTitle,
        info.isBorderless,
        extra.lockAspectRatio ?? true,
        (isFs) => {
          const current = this.sessions.get(id)
          if (!current || current.info.isFullscreen === isFs) return
          current.info.isFullscreen = isFs
          this.emit()
        }
      )
    }

    this.emit()
    return { ...info }
  }

  async startMirror(
    serial: string,
    presetId?: MirrorPresetId,
    customOverride?: Partial<MirrorOptions>
  ): Promise<MirrorSession> {
    const settings = this.settingsStore.get()
    const options = resolveMirrorOptions(settings, serial, presetId, customOverride)
    const device = this.adbService.getDevice(serial)
    const model = device?.model ?? serial
    const tag = crypto.randomBytes(2).toString('hex')
    const kind: MirrorSession['kind'] = options.noVideo ? 'audio' : 'screen'
    const windowTitle = `MirroDeck · ${model} [#${tag}]`

    const args = buildScrcpyArgs(serial, options, {
      windowTitle,
      noWindow: options.noVideo
    })

    return this.spawnSessionProcess(serial, kind, args, windowTitle, {
      isAlwaysOnTop: options.alwaysOnTop,
      isScreenOff: options.turnScreenOff,
      isBorderless: options.windowBorderless && kind !== 'audio',
      lockAspectRatio: true
    })
  }

  async startVirtualApp(
    serial: string,
    app: AndroidAppInfo,
    vdOverride?: Partial<VirtualDisplayOptions>
  ): Promise<MirrorSession> {
    const settings = this.settingsStore.get()
    const options = resolveMirrorOptions(settings, serial)
    const vdOptions: VirtualDisplayOptions = {
      ...settings.virtualDisplayDefaults,
      ...(vdOverride ?? {})
    }
    const tag = crypto.randomBytes(2).toString('hex')
    const windowTitle = `MirroDeck · ${app.label} [#${tag}]`

    const args = buildScrcpyArgs(
      serial,
      { ...options, noVideo: false, noControl: false },
      {
        windowTitle,
        virtualDisplay: {
          options: vdOptions,
          packageName: app.packageName
        }
      }
    )

    const { effectiveFlex } = resolveVirtualDisplayEffectiveMode(vdOptions)

    return this.spawnSessionProcess(serial, 'virtual-app', args, windowTitle, {
      appPackage: app.packageName,
      appName: app.label,
      isAlwaysOnTop: options.alwaysOnTop,
      isBorderless: options.windowBorderless,
      lockAspectRatio: !effectiveFlex
    })
  }

  async stopSession(sessionId: string): Promise<void> {
    const entry = this.sessions.get(sessionId)
    if (!entry) return

    this.dockHooks.onDestroyDock(sessionId)

    const closedGracefully = this.tracker.closeWindowGracefully(sessionId)
    if (!closedGracefully) {
      try {
        entry.child.kill()
      } catch {
        // ignore
      }
      return
    }

    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        try {
          entry.child.kill()
        } catch {
          // ignore
        }
        resolve()
      }, 2000)
      entry.child.once('exit', () => {
        clearTimeout(timeout)
        resolve()
      })
    })
  }

  async stopAllSessions(): Promise<void> {
    const ids = [...this.sessions.keys()]
    await Promise.all(ids.map((id) => this.stopSession(id)))
    const recSerials = [...this.recorders.keys()]
    await Promise.all(recSerials.map((serial) => this.stopRecording(serial)))
  }

  async toggleSessionTop(sessionId: string): Promise<boolean> {
    const entry = this.sessions.get(sessionId)
    if (!entry) return false
    const next = !entry.info.isAlwaysOnTop
    entry.info.isAlwaysOnTop = next
    this.tracker.setAlwaysOnTop(sessionId, next)
    this.emit()
    return next
  }

  async toggleSessionScreenOff(sessionId: string): Promise<boolean> {
    const entry = this.sessions.get(sessionId)
    if (!entry) return false
    const next = !entry.info.isScreenOff
    await this.adbService.toggleScreenPower(entry.info.serial, next)
    entry.info.isScreenOff = next
    this.emit()
    return next
  }

  toggleSessionFullscreen(sessionId: string): boolean {
    const entry = this.sessions.get(sessionId)
    if (!entry) return false
    return this.tracker.toggleFullscreen(sessionId)
  }

  rotateSessionView(sessionId: string, direction: RotateDirection = 'right'): boolean {
    const entry = this.sessions.get(sessionId)
    if (!entry || entry.info.kind === 'audio') return false
    return this.tracker.rotateDisplay(sessionId, direction)
  }

  rotateSessionDevice(sessionId: string): boolean {
    const entry = this.sessions.get(sessionId)
    if (!entry || entry.info.kind === 'audio') return false
    return this.tracker.rotateDeviceScreen(sessionId)
  }

  findActiveVisualSessionForSerial(serial: string): MirrorSession | undefined {
    let fallback: MirrorSession | undefined
    for (const { info } of this.sessions.values()) {
      if (info.serial !== serial || info.kind === 'audio') continue
      if (info.kind === 'screen') return { ...info }
      if (!fallback) fallback = { ...info }
    }
    return fallback
  }

  setDockVisibleFlag(sessionId: string, visible: boolean): void {
    const entry = this.sessions.get(sessionId)
    if (!entry) return
    entry.info.dockVisible = visible
    this.dockHooks.onUpdateVisibility(sessionId, visible)
    this.emit()
  }

  async startRecording(serial: string, includeAudio = true): Promise<{ recordingPath: string }> {
    const existing = this.recorders.get(serial)
    if (existing) {
      return { recordingPath: existing.filePath }
    }

    const { scrcpyPath, cwd } = this.getScrcpyPathAndCwd()
    const device = this.adbService.getDevice(serial)
    const deviceModel = device?.model ?? serial
    const settings = this.settingsStore.get()
    const options = resolveMirrorOptions(settings, serial)
    const recordingPath = this.mediaService.createRecordingPath(serial, deviceModel)

    const args = buildScrcpyArgs(
      serial,
      { ...options, noAudio: !includeAudio },
      {
        noWindow: true,
        recordPath: recordingPath,
        recordFormat: settings.recordFormat
      }
    )

    const child = spawn(scrcpyPath, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    const startedAt = Date.now()
    const timer = setInterval(() => {
      this.emit()
    }, 1000)

    const rec: InternalRecorder = {
      serial,
      deviceModel,
      filePath: recordingPath,
      child,
      startedAt,
      timer,
      stopping: false
    }
    this.recorders.set(serial, rec)

    child.on('exit', () => {
      clearInterval(rec.timer)
      if (this.recorders.get(serial) === rec) {
        this.recorders.delete(serial)
      }
      if (!rec.stopping) {
        const durationSec = (Date.now() - rec.startedAt) / 1000
        this.mediaService.registerRecording(rec.filePath, serial, deviceModel, durationSec)
      }
      this.emit()
    })

    child.on('error', (err) => {
      console.error('[recorder] spawn error:', err)
      clearInterval(rec.timer)
      this.recorders.delete(serial)
      this.emit()
    })

    this.emit()
    return { recordingPath }
  }

  async stopRecording(serial: string): Promise<MediaItem | null> {
    const rec = this.recorders.get(serial)
    if (!rec) return null
    rec.stopping = true
    clearInterval(rec.timer)

    const durationSec = Math.max(1, (Date.now() - rec.startedAt) / 1000)
    const exitPromise = new Promise<void>((resolve) => {
      rec.child.once('exit', () => resolve())
    })

    if (rec.child.pid) {
      await sendGracefulCtrlC(rec.child.pid)
    }

    const timeout = new Promise<void>((resolve) => {
      setTimeout(() => {
        try {
          rec.child.kill()
        } catch {
          // ignore
        }
        resolve()
      }, 4500)
    })

    await Promise.race([exitPromise, timeout])
    this.recorders.delete(serial)
    const mediaItem = this.mediaService.registerRecording(
      rec.filePath,
      rec.serial,
      rec.deviceModel,
      durationSec
    )
    this.emit()
    return mediaItem
  }
}
