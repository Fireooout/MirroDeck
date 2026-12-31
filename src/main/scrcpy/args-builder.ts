import type { MirrorOptions, VirtualDisplayOptions } from '@shared/types'
import { resolveVirtualDisplayEffectiveMode } from '@shared/presets'

export interface ScrcpyBuildMeta {
  windowTitle?: string
  noWindow?: boolean
  recordPath?: string
  recordFormat?: 'mp4' | 'mkv'
  virtualDisplay?: {
    options: VirtualDisplayOptions
    packageName: string
  }
}

export function buildScrcpyArgs(
  serial: string,
  options: MirrorOptions,
  meta: ScrcpyBuildMeta = {}
): string[] {
  const args: string[] = ['-s', serial, '--no-terminal-title']

  if (meta.windowTitle) {
    args.push(`--window-title=${meta.windowTitle}`)
  }

  // Dedicated headless recording mode
  if (meta.recordPath) {
    args.push(`--record=${meta.recordPath}`)
    if (meta.recordFormat) {
      args.push(`--record-format=${meta.recordFormat}`)
    }
    if (meta.noWindow) {
      args.push('--no-playback', '--no-control', '--no-window')
    }
    if (options.noAudio) {
      args.push('--no-audio')
    } else {
      args.push(`--audio-codec=${options.audioCodec}`)
      if (options.audioDup) {
        args.push('--audio-dup')
      } else if (options.audioSource !== 'output') {
        args.push(`--audio-source=${options.audioSource}`)
      }
    }
    return args
  }

  // Resolve virtual display mode early so video encoding options stay compatible
  const vdMode = meta.virtualDisplay
    ? resolveVirtualDisplayEffectiveMode(meta.virtualDisplay.options)
    : null

  // Video options
  if (options.noVideo) {
    args.push('--no-video')
    if (meta.noWindow) {
      args.push('--no-window')
    }
  } else {
    args.push(`--video-codec=${options.videoCodec}`)
    args.push(`--video-bit-rate=${Math.max(1, Math.round(options.videoBitRateMbps))}M`)
    if (options.maxSize > 0 && !vdMode?.effectiveFlex) {
      args.push(`--max-size=${options.maxSize}`)
    }
    if (options.maxFps > 0) {
      args.push(`--max-fps=${options.maxFps}`)
    }
  }

  // Audio options (native Android 11+ forwarding in scrcpy v5.2)
  if (options.noAudio) {
    args.push('--no-audio')
  } else {
    if (options.audioDup) {
      // --audio-dup implies --audio-source=playback
      args.push('--audio-dup')
    } else if (options.audioSource !== 'output') {
      args.push(`--audio-source=${options.audioSource}`)
    }
    if (options.audioCodec !== 'opus') {
      args.push(`--audio-codec=${options.audioCodec}`)
    }
    if (options.audioBufferMs > 0 && options.audioBufferMs !== 50) {
      args.push(`--audio-buffer=${options.audioBufferMs}`)
    }
  }

  // Virtual Display app window (scrcpy v5.2 native/fixed/flex & vd-desktop-mode)
  if (meta.virtualDisplay && vdMode) {
    const { options: vd, packageName } = meta.virtualDisplay
    if (vdMode.effectiveNative) {
      args.push('--new-display')
    } else {
      args.push(`--new-display=${vd.width}x${vd.height}/${vd.dpi}`)
    }
    if (vdMode.effectiveFlex) {
      args.push('--flex-display')
    } else {
      args.push('--render-fit=letterbox')
    }
    const appArg = vd.forceRestartApp ? `+${packageName}` : packageName
    args.push(`--start-app=${appArg}`)
    args.push('--vd-name=MirroDeck')
    args.push('--display-ime-policy=local')
    args.push('--keep-active')
    if (vd.preserveOnClose) {
      args.push('--no-vd-destroy-content')
    }
    // Enforce scrcpy v5.2 mutual exclusion:
    // --vd-desktop-mode is incompatible with --no-vd-system-decorations
    if (vd.desktopMode) {
      args.push('--vd-desktop-mode')
    } else if (vd.noSystemDecorations) {
      args.push('--no-vd-system-decorations')
    }
  } else {
    if (options.turnScreenOff && !options.noVideo) {
      args.push('--turn-screen-off')
    }
    if (options.powerOffOnClose) {
      args.push('--power-off-on-close')
    }
    if (options.keepActive) {
      args.push('--keep-active')
    }
  }

  // Control & Input
  if (options.noControl) {
    args.push('--no-control')
  } else {
    if (options.uhidKeyboard) {
      args.push('--keyboard=uhid')
    }
    if (options.uhidMouse) {
      args.push('--mouse=uhid')
    }
    if (options.disableClipboardSync) {
      args.push('--no-clipboard-autosync')
    }
  }

  if (options.stayAwake && !options.noVideo) {
    args.push('--stay-awake')
  }
  if (options.showTouches && !options.noVideo) {
    args.push('--show-touches')
  }
  if (options.alwaysOnTop && !options.noVideo) {
    args.push('--always-on-top')
  }
  if (options.windowBorderless && !options.noVideo) {
    args.push('--window-borderless')
  }

  return args
}
