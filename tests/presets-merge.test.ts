import { describe, expect, it } from 'vitest'
import { BASE_MIRROR_OPTIONS, resolveLocale, resolveMirrorOptions } from '../src/shared/presets'

describe('resolveMirrorOptions', () => {
  it('merges preset defaults with per-device overrides', () => {
    const settings = {
      defaultPreset: 'balanced' as const,
      defaultOptions: { ...BASE_MIRROR_OPTIONS },
      devicePresets: { DEV1: 'ultra' as const },
      deviceOverrides: { DEV1: { videoBitRateMbps: 24, turnScreenOff: true } }
    }

    const dev1 = resolveMirrorOptions(settings, 'DEV1')
    expect(dev1.videoCodec).toBe('h265')
    expect(dev1.videoBitRateMbps).toBe(24)
    expect(dev1.turnScreenOff).toBe(true)

    const dev2 = resolveMirrorOptions(settings, 'DEV2')
    expect(dev2.videoCodec).toBe('h264')
    expect(dev2.videoBitRateMbps).toBe(8)
  })

  it('gives explicit override highest precedence', () => {
    const settings = {
      defaultPreset: 'balanced' as const,
      defaultOptions: { ...BASE_MIRROR_OPTIONS },
      devicePresets: {},
      deviceOverrides: { DEV1: { maxFps: 90 } }
    }
    const merged = resolveMirrorOptions(settings, 'DEV1', 'power-saver', { maxFps: 30 })
    expect(merged.turnScreenOff).toBe(true)
    expect(merged.maxFps).toBe(30)
  })

  it('resolves system locale and explicit overrides correctly', () => {
    expect(resolveLocale('system', 'zh-CN')).toBe('zh-CN')
    expect(resolveLocale('system', 'zh-TW')).toBe('zh-CN')
    expect(resolveLocale('system', 'en-US')).toBe('en-US')
    expect(resolveLocale('system', 'ja-JP')).toBe('en-US')
    expect(resolveLocale('en-US', 'zh-CN')).toBe('en-US')
    expect(resolveLocale('zh-CN', 'en-US')).toBe('zh-CN')
  })
})
