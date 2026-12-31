import { describe, expect, it } from 'vitest'
import { buildScrcpyArgs } from '../src/main/scrcpy/args-builder'
import { BASE_MIRROR_OPTIONS, DEFAULT_VIRTUAL_DISPLAY_OPTIONS, MIRROR_PRESETS } from '../src/shared/presets'

describe('buildScrcpyArgs', () => {
  it('builds balanced preset args cleanly', () => {
    const args = buildScrcpyArgs('ABC123', MIRROR_PRESETS.balanced, {
      windowTitle: 'MirroDeck · Pixel 9 [#a1b2]'
    })
    expect(args).toContain('-s')
    expect(args).toContain('ABC123')
    expect(args).toContain('--video-codec=h264')
    expect(args).toContain('--video-bit-rate=8M')
    expect(args).toContain('--max-size=1600')
    expect(args).toContain('--max-fps=60')
    expect(args).toContain('--turn-screen-off')
    expect(args).toContain('--stay-awake')
    expect(args).toContain('--window-borderless')
    expect(args).toContain('--keyboard=uhid')
    expect(args).toContain('--window-title=MirroDeck · Pixel 9 [#a1b2]')
    expect(args).not.toContain('--no-audio')
    expect(args).not.toContain('--audio-source=output')
  })

  it('builds ultra preset with h265, native res, 120fps, and UHID', () => {
    const args = buildScrcpyArgs('SER1', MIRROR_PRESETS.ultra)
    expect(args).toContain('--video-codec=h265')
    expect(args).toContain('--video-bit-rate=16M')
    expect(args).toContain('--max-fps=120')
    expect(args.some((a) => a.startsWith('--max-size='))).toBe(false)
    expect(args).toContain('--keyboard=uhid')
    expect(args).toContain('--mouse=uhid')
  })

  it('builds audio-only preset without video or control', () => {
    const args = buildScrcpyArgs('SER2', MIRROR_PRESETS['audio-only'], { noWindow: true })
    expect(args).toContain('--no-video')
    expect(args).toContain('--no-window')
    expect(args).toContain('--no-control')
    expect(args).toContain('--audio-buffer=120')
    expect(args).not.toContain('--stay-awake')
  })

  it('prefers --audio-dup without emitting conflicting --audio-source', () => {
    const args = buildScrcpyArgs('SER3', {
      ...BASE_MIRROR_OPTIONS,
      audioSource: 'mic',
      audioDup: true
    })
    expect(args).toContain('--audio-dup')
    expect(args.some((a) => a.startsWith('--audio-source='))).toBe(false)
  })

  it('builds default native virtual display args with letterbox fit and max-size preserved', () => {
    const args = buildScrcpyArgs('SER4', BASE_MIRROR_OPTIONS, {
      windowTitle: 'MirroDeck · WeChat',
      virtualDisplay: {
        packageName: 'com.tencent.mm',
        options: {
          ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS
        }
      }
    })
    expect(args).toContain('--new-display')
    expect(args.some((a) => a.startsWith('--new-display='))).toBe(false)
    expect(args).toContain('--render-fit=letterbox')
    expect(args).toContain('--max-size=1600')
    expect(args).not.toContain('--flex-display')
    expect(args).toContain('--start-app=com.tencent.mm')
    expect(args).toContain('--no-vd-destroy-content')
    expect(args).toContain('--display-ime-policy=local')
  })

  it('builds fixed custom virtual display args with letterbox fit and max-size preserved', () => {
    const args = buildScrcpyArgs('SER4B', BASE_MIRROR_OPTIONS, {
      windowTitle: 'MirroDeck · Hongguo',
      virtualDisplay: {
        packageName: 'com.phoenix.read',
        options: {
          ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS,
          useNativeDisplay: false,
          flexDisplay: false,
          width: 1080,
          height: 1920,
          dpi: 420
        }
      }
    })
    expect(args).toContain('--new-display=1080x1920/420')
    expect(args).toContain('--render-fit=letterbox')
    expect(args).toContain('--max-size=1600')
    expect(args).not.toContain('--flex-display')
  })

  it('builds flex virtual display args, omits max-size, and enforces vd-desktop-mode exclusion', () => {
    const args = buildScrcpyArgs('SER4C', BASE_MIRROR_OPTIONS, {
      windowTitle: 'MirroDeck · Settings',
      virtualDisplay: {
        packageName: 'com.android.settings',
        options: {
          ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS,
          useNativeDisplay: false,
          flexDisplay: true,
          width: 1024,
          height: 768,
          dpi: 180,
          desktopMode: true,
          noSystemDecorations: true,
          forceRestartApp: true
        }
      }
    })
    expect(args).toContain('--new-display=1024x768/180')
    expect(args).toContain('--flex-display')
    expect(args.some((a) => a.startsWith('--max-size='))).toBe(false)
    expect(args).not.toContain('--render-fit=letterbox')
    expect(args).toContain('--start-app=+com.android.settings')
    expect(args).toContain('--no-vd-destroy-content')
    expect(args).toContain('--display-ime-policy=local')
    expect(args).toContain('--vd-desktop-mode')
    expect(args).not.toContain('--no-vd-system-decorations')
  })

  it('ignores flexDisplay when useNativeDisplay is true', () => {
    const args = buildScrcpyArgs('SER4D', BASE_MIRROR_OPTIONS, {
      virtualDisplay: {
        packageName: 'com.tencent.mm',
        options: {
          ...DEFAULT_VIRTUAL_DISPLAY_OPTIONS,
          useNativeDisplay: true,
          flexDisplay: true
        }
      }
    })
    expect(args).toContain('--new-display')
    expect(args).toContain('--render-fit=letterbox')
    expect(args).toContain('--max-size=1600')
    expect(args).not.toContain('--flex-display')
  })

  it('builds headless recording args with optional audio', () => {
    const withAudio = buildScrcpyArgs('SER5', BASE_MIRROR_OPTIONS, {
      noWindow: true,
      recordPath: 'C:/Videos/test.mp4',
      recordFormat: 'mp4'
    })
    expect(withAudio).toContain('--record=C:/Videos/test.mp4')
    expect(withAudio).toContain('--record-format=mp4')
    expect(withAudio).toContain('--no-playback')
    expect(withAudio).toContain('--no-control')
    expect(withAudio).toContain('--no-window')
    expect(withAudio).not.toContain('--no-audio')

    const muted = buildScrcpyArgs(
      'SER5',
      { ...BASE_MIRROR_OPTIONS, noAudio: true },
      { noWindow: true, recordPath: 'C:/Videos/muted.mkv', recordFormat: 'mkv' }
    )
    expect(muted).toContain('--no-audio')
    expect(muted).toContain('--record-format=mkv')
  })
})
