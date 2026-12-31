import type {
  AppSettings,
  LocaleCode,
  MirrorOptions,
  MirrorPresetId,
  ResolvedLocale,
  VirtualDisplayOptions
} from './types'

export function resolveLocale(
  locale: LocaleCode | undefined,
  systemTag?: string
): ResolvedLocale {
  if (locale === 'zh-CN' || locale === 'en-US') {
    return locale
  }
  const tag = (systemTag ?? '').toLowerCase()
  return tag.startsWith('zh') ? 'zh-CN' : 'en-US'
}

export const BASE_MIRROR_OPTIONS: MirrorOptions = {
  videoCodec: 'h264',
  videoBitRateMbps: 8,
  maxSize: 1600,
  maxFps: 60,
  noAudio: false,
  audioSource: 'output',
  audioCodec: 'opus',
  audioDup: false,
  audioBufferMs: 50,
  turnScreenOff: true,
  stayAwake: true,
  keepActive: false,
  powerOffOnClose: false,
  alwaysOnTop: false,
  windowBorderless: true,
  showTouches: false,
  uhidKeyboard: true,
  uhidMouse: false,
  disableClipboardSync: false,
  noVideo: false,
  noControl: false
}

export const MIRROR_PRESETS: Record<Exclude<MirrorPresetId, 'custom'>, MirrorOptions> = {
  balanced: {
    ...BASE_MIRROR_OPTIONS
  },
  ultra: {
    ...BASE_MIRROR_OPTIONS,
    videoCodec: 'h265',
    videoBitRateMbps: 16,
    maxSize: 0,
    maxFps: 120,
    audioBufferMs: 40,
    uhidKeyboard: true,
    uhidMouse: true
  },
  'power-saver': {
    ...BASE_MIRROR_OPTIONS,
    videoCodec: 'h264',
    videoBitRateMbps: 4,
    maxSize: 1280,
    maxFps: 60,
    turnScreenOff: true,
    stayAwake: true,
    powerOffOnClose: true
  },
  'audio-only': {
    ...BASE_MIRROR_OPTIONS,
    noVideo: true,
    noControl: true,
    noAudio: false,
    audioBufferMs: 120,
    stayAwake: false
  }
}

export const DEFAULT_VIRTUAL_DISPLAY_OPTIONS: VirtualDisplayOptions = {
  useNativeDisplay: true,
  flexDisplay: false,
  width: 1080,
  height: 1920,
  dpi: 420,
  preserveOnClose: true,
  desktopMode: false,
  forceRestartApp: false,
  noSystemDecorations: false
}

export const VIRTUAL_DISPLAY_SIZE_PRESETS = [
  { id: 'native', useNativeDisplay: true, width: 0, height: 0, dpi: 0 },
  { id: 'phone', useNativeDisplay: false, width: 1080, height: 1920, dpi: 420 },
  { id: 'desktop', useNativeDisplay: false, width: 1024, height: 768, dpi: 180 },
  { id: 'tablet', useNativeDisplay: false, width: 1280, height: 800, dpi: 200 }
] as const

export function resolveVirtualDisplayEffectiveMode(vd: VirtualDisplayOptions): {
  effectiveNative: boolean
  effectiveFlex: boolean
} {
  const effectiveNative = Boolean(vd.useNativeDisplay || vd.width <= 0 || vd.height <= 0)
  const effectiveFlex = Boolean(vd.flexDisplay && !effectiveNative)
  return { effectiveNative, effectiveFlex }
}

export function getPresetOptions(presetId: MirrorPresetId, fallback: MirrorOptions): MirrorOptions {
  if (presetId === 'custom') {
    return { ...fallback }
  }
  return { ...MIRROR_PRESETS[presetId] }
}

export function resolveMirrorOptions(
  settings: Pick<AppSettings, 'defaultPreset' | 'defaultOptions' | 'devicePresets' | 'deviceOverrides'>,
  serial: string,
  explicitPresetId?: MirrorPresetId,
  explicitOverride?: Partial<MirrorOptions>
): MirrorOptions {
  const effectivePreset = explicitPresetId ?? settings.devicePresets[serial] ?? settings.defaultPreset
  const base =
    effectivePreset === 'custom'
      ? { ...settings.defaultOptions }
      : { ...MIRROR_PRESETS[effectivePreset] }
  const deviceOverride = settings.deviceOverrides[serial] ?? {}
  return {
    ...base,
    ...(effectivePreset === 'custom' ? {} : deviceOverride),
    ...(explicitOverride ?? {})
  }
}
