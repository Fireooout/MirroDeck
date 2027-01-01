import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { promisify } from 'node:util'
import { clipboard } from 'electron'
import type { AndroidAppInfo, DeviceInfo, DeviceKeyCommand } from '@shared/types'
import type { EngineManager } from '../engine/engine-manager'
import {
  detectConnectionType,
  parseBatteryDump,
  parseDevicePowerState,
  parseDevicesListOutput,
  parseIpRoute,
  parseListAppsOutput,
  parseWmSize,
  type DevicePowerState
} from './parsers'

const execFileAsync = promisify(execFile)

const KEYEVENT_MAP: Record<DeviceKeyCommand['key'], string> = {
  back: '4',
  home: '3',
  recents: '187',
  power: '26',
  volume_up: '24',
  volume_down: '25',
  mute: '164',
  menu: '82'
}

export class AdbService {
  private devices: DeviceInfo[] = []
  private readonly listeners = new Set<(devices: DeviceInfo[]) => void>()
  private trackerProcess: ChildProcess | null = null
  private pollTimer: NodeJS.Timeout | null = null
  private reconnectTimer: NodeJS.Timeout | null = null
  private disposed = false
  private refreshInFlight: Promise<DeviceInfo[]> | null = null
  private readonly deviceCache = new Map<string, DeviceInfo>()

  constructor(private readonly engineManager: EngineManager) {}

  onDevicesChanged(cb: (devices: DeviceInfo[]) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private emit(): void {
    const snapshot = [...this.devices]
    for (const cb of this.listeners) cb(snapshot)
  }

  getDevices(): DeviceInfo[] {
    return [...this.devices]
  }

  getDevice(serial: string): DeviceInfo | undefined {
    return this.devices.find((d) => d.serial === serial)
  }

  getAdbPath(): string {
    const resolved = this.engineManager.resolvePaths()
    if (!resolved.adbPath) {
      throw new Error('adb binary is not available')
    }
    return resolved.adbPath
  }

  async runAdb(args: string[], timeout = 15000): Promise<string> {
    const adbPath = this.getAdbPath()
    const { stdout } = await execFileAsync(adbPath, args, {
      timeout,
      windowsHide: true,
      maxBuffer: 16 * 1024 * 1024
    })
    return stdout
  }

  async runAdbBuffer(args: string[], timeout = 15000): Promise<Buffer> {
    const adbPath = this.getAdbPath()
    const { stdout } = await execFileAsync(adbPath, args, {
      timeout,
      windowsHide: true,
      encoding: 'buffer',
      maxBuffer: 32 * 1024 * 1024
    })
    return stdout
  }

  async start(): Promise<void> {
    this.disposed = false
    const resolved = this.engineManager.resolvePaths()
    if (!resolved.adbPath) return

    try {
      await this.runAdb(['start-server'], 10000)
    } catch (err) {
      console.warn('[AdbService] start-server warning:', err)
    }

    await this.refreshDevices()
    this.startDeviceTracker()
    // Periodic battery/IP telemetry refresh every 15s
    this.pollTimer = setInterval(() => {
      if (!this.disposed) {
        void this.refreshDevices()
      }
    }, 15000)
  }

  private startDeviceTracker(): void {
    if (this.disposed) return
    let adbPath: string
    try {
      adbPath = this.getAdbPath()
    } catch {
      return
    }

    try {
      const child = spawn(adbPath, ['track-devices'], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore']
      })
      this.trackerProcess = child
      let debounceTimer: NodeJS.Timeout | null = null

      child.stdout?.on('data', () => {
        if (debounceTimer) clearTimeout(debounceTimer)
        debounceTimer = setTimeout(() => {
          void this.refreshDevices()
        }, 250)
      })

      child.on('exit', () => {
        if (this.trackerProcess === child) this.trackerProcess = null
        if (!this.disposed) {
          this.reconnectTimer = setTimeout(() => this.startDeviceTracker(), 3000)
        }
      })

      child.on('error', () => {
        if (this.trackerProcess === child) this.trackerProcess = null
      })
    } catch {
      // Fallback poll remains active
    }
  }

  stop(): void {
    this.disposed = true
    if (this.pollTimer) {
      clearInterval(this.pollTimer)
      this.pollTimer = null
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.trackerProcess) {
      try {
        this.trackerProcess.kill()
      } catch {
        // ignore
      }
      this.trackerProcess = null
    }
  }

  async refreshDevices(): Promise<DeviceInfo[]> {
    if (this.refreshInFlight) return this.refreshInFlight
    this.refreshInFlight = this.doRefreshDevices().finally(() => {
      this.refreshInFlight = null
    })
    return this.refreshInFlight
  }

  private async doRefreshDevices(): Promise<DeviceInfo[]> {
    try {
      const rawOutput = await this.runAdb(['devices'], 8000)
      const rawLines = parseDevicesListOutput(rawOutput)

      const enriched = await Promise.all(
        rawLines.map(async (item): Promise<DeviceInfo> => {
          const cached = this.deviceCache.get(item.serial)
          const connectionType = detectConnectionType(item.serial)
          if (item.state !== 'device') {
            return {
              serial: item.serial,
              state: item.state,
              connectionType,
              model: cached?.model ?? item.serial,
              manufacturer: cached?.manufacturer ?? '',
              androidVersion: cached?.androidVersion ?? '',
              sdkVersion: cached?.sdkVersion ?? 0,
              batteryLevel: cached?.batteryLevel ?? null,
              isCharging: cached?.isCharging ?? false,
              screenWidth: cached?.screenWidth ?? null,
              screenHeight: cached?.screenHeight ?? null,
              ipAddress: cached?.ipAddress ?? null
            }
          }

          try {
            const [modelRaw, mfgRaw, verRaw, sdkRaw, batteryRaw, sizeRaw, ipRaw] =
              await Promise.all([
                this.runAdb(['-s', item.serial, 'shell', 'getprop', 'ro.product.model'], 5000).catch(
                  () => ''
                ),
                this.runAdb(
                  ['-s', item.serial, 'shell', 'getprop', 'ro.product.manufacturer'],
                  5000
                ).catch(() => ''),
                this.runAdb(
                  ['-s', item.serial, 'shell', 'getprop', 'ro.build.version.release'],
                  5000
                ).catch(() => ''),
                this.runAdb(
                  ['-s', item.serial, 'shell', 'getprop', 'ro.build.version.sdk'],
                  5000
                ).catch(() => ''),
                this.runAdb(['-s', item.serial, 'shell', 'dumpsys', 'battery'], 5000).catch(
                  () => ''
                ),
                this.runAdb(['-s', item.serial, 'shell', 'wm', 'size'], 5000).catch(() => ''),
                this.runAdb(['-s', item.serial, 'shell', 'ip', 'route'], 5000).catch(() => '')
              ])

            const battery = parseBatteryDump(batteryRaw)
            const size = parseWmSize(sizeRaw)
            const ipFromSerial =
              connectionType === 'wifi' && /^\d{1,3}(?:\.\d{1,3}){3}:\d+$/.test(item.serial)
                ? item.serial.split(':')[0]
                : null

            const info: DeviceInfo = {
              serial: item.serial,
              state: item.state,
              connectionType,
              model: modelRaw.trim() || cached?.model || item.serial,
              manufacturer: mfgRaw.trim() || cached?.manufacturer || '',
              androidVersion: verRaw.trim() || cached?.androidVersion || '',
              sdkVersion: parseInt(sdkRaw.trim(), 10) || cached?.sdkVersion || 0,
              batteryLevel: battery.level,
              isCharging: battery.isCharging,
              screenWidth: size.width,
              screenHeight: size.height,
              ipAddress: parseIpRoute(ipRaw) ?? ipFromSerial ?? cached?.ipAddress ?? null
            }
            this.deviceCache.set(item.serial, info)
            return info
          } catch {
            return (
              cached ?? {
                serial: item.serial,
                state: item.state,
                connectionType,
                model: item.serial,
                manufacturer: '',
                androidVersion: '',
                sdkVersion: 0,
                batteryLevel: null,
                isCharging: false,
                screenWidth: null,
                screenHeight: null,
                ipAddress: null
              }
            )
          }
        })
      )

      const prevJson = JSON.stringify(this.devices)
      this.devices = enriched
      if (JSON.stringify(this.devices) !== prevJson) {
        this.emit()
      }
      return [...this.devices]
    } catch {
      return [...this.devices]
    }
  }

  async sendKey(serial: string, key: DeviceKeyCommand['key']): Promise<void> {
    const code = KEYEVENT_MAP[key]
    await this.runAdb(['-s', serial, 'shell', 'input', 'keyevent', code], 5000)
  }

  async expandNotifications(serial: string): Promise<void> {
    await this.runAdb(['-s', serial, 'shell', 'cmd', 'statusbar', 'expand-notifications'], 5000)
  }

  async collapseNotifications(serial: string): Promise<void> {
    await this.runAdb(['-s', serial, 'shell', 'cmd', 'statusbar', 'collapse'], 5000)
  }

  async rotateDevice(serial: string): Promise<void> {
    // Never force-disable accelerometer_rotation (auto-rotate).
    // Only cycle user_rotation when the user has already locked rotation manually;
    // active mirroring sessions rotate via scrcpy v5.2 native shortcuts instead.
    try {
      const autoRotate = (
        await this.runAdb(
          ['-s', serial, 'shell', 'settings', 'get', 'system', 'accelerometer_rotation'],
          4000
        )
      ).trim()
      if (autoRotate !== '0') {
        return
      }
      const current = (
        await this.runAdb(
          ['-s', serial, 'shell', 'settings', 'get', 'system', 'user_rotation'],
          4000
        )
      ).trim()
      const next = ((parseInt(current, 10) || 0) + 1) % 4
      await this.runAdb(
        ['-s', serial, 'shell', 'settings', 'put', 'system', 'user_rotation', String(next)],
        4000
      )
    } catch (err) {
      console.warn('[AdbService] rotateDevice failed:', err)
    }
  }

  async getDevicePowerState(serial: string): Promise<DevicePowerState | null> {
    try {
      const output = await this.runAdb(
        [
          '-s',
          serial,
          'shell',
          "dumpsys power | grep -E 'mWakefulness=|mLastSleepReason='; echo '---TRUST---'; dumpsys trust | grep -E 'deviceLocked=' | head -n 4; echo '---POLICY---'; dumpsys window policy | grep -E 'isStatusBarKeyguard|showing=|mShowingLockscreen|keyguardOccluded' | head -n 12"
        ],
        4000
      )
      return parseDevicePowerState(output)
    } catch {
      return null
    }
  }

  async wakeDevice(serial: string): Promise<void> {
    await this.runAdb(['-s', serial, 'shell', 'input', 'keyevent', '224'], 4000)
  }

  async toggleScreenPower(serial: string, screenOff: boolean): Promise<void> {
    // Active scrcpy sessions must use native Alt+O / Alt+Shift+O via Win32WindowTracker
    // so InputDispatcher keeps Display 0 controllable. This ADB helper is only a fallback
    // when no active scrcpy session or native tracker is available.
    if (!screenOff) {
      await this.wakeDevice(serial)
      return
    }
    await this.runAdb(['-s', serial, 'shell', 'input', 'keyevent', '223'], 5000)
  }

  async pushClipboard(serial: string, text?: string): Promise<void> {
    const value = text ?? clipboard.readText()
    if (!value) return
    const safe = value.replace(/'/g, `'\\''`)
    await this.runAdb(['-s', serial, 'shell', `input text '${safe}'`], 6000)
  }

  async captureScreenshotPng(serial: string): Promise<Buffer> {
    const buf = await this.runAdbBuffer(['-s', serial, 'exec-out', 'screencap', '-p'], 12000)
    if (!buf || buf.length < 24) {
      throw new Error('Failed to capture screenshot from device')
    }
    return buf
  }

  async listApps(serial: string): Promise<AndroidAppInfo[]> {
    const resolved = this.engineManager.resolvePaths()
    if (!resolved.scrcpyPath) {
      throw new Error('scrcpy binary is not available')
    }
    const { stdout } = await execFileAsync(resolved.scrcpyPath, ['-s', serial, '--list-apps'], {
      timeout: 20000,
      windowsHide: true,
      maxBuffer: 8 * 1024 * 1024
    })
    return parseListAppsOutput(stdout)
  }
}
