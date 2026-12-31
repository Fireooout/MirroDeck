import fs from 'node:fs'
import path from 'node:path'
import { app } from 'electron'
import type {
  AppSettings,
  MirrorOptions,
  MirrorPresetId,
  SavedWirelessDevice
} from '@shared/types'
import { BASE_MIRROR_OPTIONS, DEFAULT_VIRTUAL_DISPLAY_OPTIONS } from '@shared/presets'

function createDefaultSettings(): AppSettings {
  const pictures = app.getPath('pictures')
  const videos = app.getPath('videos')
  return {
    settingsVersion: 4,
    theme: 'system',
    locale: 'system',
    closeToTray: true,
    dockPlacement: 'auto',
    dockAutoHide: true,
    dockAutoHideDelaySec: 5,
    defaultPreset: 'balanced',
    defaultOptions: { ...BASE_MIRROR_OPTIONS },
    devicePresets: {},
    deviceOverrides: {},
    virtualDisplayDefaults: { ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS },
    favoriteApps: {},
    savedWirelessDevices: [],
    screenshotDir: path.join(pictures, 'MirroDeck'),
    recordingDir: path.join(videos, 'MirroDeck'),
    recordFormat: 'mp4',
    customEngineDir: null
  }
}

export class SettingsStore {
  private readonly filePath: string
  private settings: AppSettings

  constructor() {
    this.filePath = path.join(app.getPath('userData'), 'settings.json')
    this.settings = this.load()
  }

  private load(): AppSettings {
    const defaults = createDefaultSettings()
    if (!fs.existsSync(this.filePath)) {
      return defaults
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as Partial<AppSettings>
      const prevVersion = raw.settingsVersion ?? 1
      const needsV2Migration = prevVersion < 2
      const needsV3Migration = prevVersion < 3
      const needsV4Migration = prevVersion < 4
      const rawVd = raw.virtualDisplayDefaults
      const merged: AppSettings = {
        ...defaults,
        ...raw,
        settingsVersion: 4,
        theme: needsV2Migration ? 'system' : (raw.theme ?? defaults.theme),
        locale: needsV2Migration ? 'system' : (raw.locale ?? defaults.locale),
        dockAutoHide: raw.dockAutoHide ?? true,
        dockAutoHideDelaySec: raw.dockAutoHideDelaySec ?? 5,
        defaultOptions: needsV2Migration
          ? { ...BASE_MIRROR_OPTIONS }
          : {
              ...defaults.defaultOptions,
              ...(raw.defaultOptions ?? {})
            },
        virtualDisplayDefaults: needsV4Migration
          ? {
              ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS,
              preserveOnClose: rawVd?.preserveOnClose ?? DEFAULT_VIRTUAL_DISPLAY_OPTIONS.preserveOnClose,
              desktopMode: rawVd?.desktopMode ?? DEFAULT_VIRTUAL_DISPLAY_OPTIONS.desktopMode,
              forceRestartApp: rawVd?.forceRestartApp ?? DEFAULT_VIRTUAL_DISPLAY_OPTIONS.forceRestartApp,
              noSystemDecorations:
                rawVd?.noSystemDecorations ?? DEFAULT_VIRTUAL_DISPLAY_OPTIONS.noSystemDecorations
            }
          : {
              ...defaults.virtualDisplayDefaults,
              ...(rawVd ?? {}),
              useNativeDisplay: rawVd?.useNativeDisplay ?? true
            },
        devicePresets: raw.devicePresets ?? {},
        deviceOverrides: raw.deviceOverrides ?? {},
        favoriteApps: raw.favoriteApps ?? {},
        savedWirelessDevices: Array.isArray(raw.savedWirelessDevices)
          ? raw.savedWirelessDevices
          : []
      }
      if (needsV2Migration || needsV3Migration || needsV4Migration) {
        this.settings = merged
        this.persist()
      }
      return merged
    } catch {
      return defaults
    }
  }

  private persist(): void {
    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true })
    const tmp = `${this.filePath}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.settings, null, 2), 'utf8')
    fs.renameSync(tmp, this.filePath)
  }

  get(): AppSettings {
    return this.settings
  }

  update(patch: Partial<AppSettings>): AppSettings {
    this.settings = {
      ...this.settings,
      ...patch,
      defaultOptions: patch.defaultOptions
        ? { ...this.settings.defaultOptions, ...patch.defaultOptions }
        : this.settings.defaultOptions,
      virtualDisplayDefaults: patch.virtualDisplayDefaults
        ? { ...this.settings.virtualDisplayDefaults, ...patch.virtualDisplayDefaults }
        : this.settings.virtualDisplayDefaults
    }
    this.persist()
    return this.settings
  }

  updateDeviceOverride(
    serial: string,
    presetId: MirrorPresetId,
    override?: Partial<MirrorOptions>
  ): AppSettings {
    const devicePresets = { ...this.settings.devicePresets, [serial]: presetId }
    const deviceOverrides = { ...this.settings.deviceOverrides }
    if (override) {
      deviceOverrides[serial] = { ...(deviceOverrides[serial] ?? {}), ...override }
    } else if (presetId !== 'custom') {
      delete deviceOverrides[serial]
    }
    this.settings = { ...this.settings, devicePresets, deviceOverrides }
    this.persist()
    return this.settings
  }

  toggleFavoriteApp(serial: string, packageName: string): AppSettings {
    const current = this.settings.favoriteApps[serial] ?? []
    const next = current.includes(packageName)
      ? current.filter((p) => p !== packageName)
      : [...current, packageName]
    this.settings = {
      ...this.settings,
      favoriteApps: {
        ...this.settings.favoriteApps,
        [serial]: next
      }
    }
    this.persist()
    return this.settings
  }

  saveWirelessDevice(device: SavedWirelessDevice): AppSettings {
    const filtered = this.settings.savedWirelessDevices.filter((d) => d.endpoint !== device.endpoint)
    this.settings = {
      ...this.settings,
      savedWirelessDevices: [device, ...filtered].slice(0, 12)
    }
    this.persist()
    return this.settings
  }

  removeWirelessDevice(endpoint: string): AppSettings {
    this.settings = {
      ...this.settings,
      savedWirelessDevices: this.settings.savedWirelessDevices.filter((d) => d.endpoint !== endpoint)
    }
    this.persist()
    return this.settings
  }
}
