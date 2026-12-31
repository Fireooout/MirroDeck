import type { WindowManipulationMode } from '@shared/types'

export interface RectBounds {
  left: number
  top: number
  right: number
  bottom: number
}

export interface DipRect {
  x: number
  y: number
  width: number
  height: number
}

export function computeManipulatedRect(
  startRect: RectBounds,
  dx: number,
  dy: number,
  mode: WindowManipulationMode,
  minWidth = 240,
  minHeight = 240,
  aspectRatio?: number
): RectBounds {
  let { left, top, right, bottom } = startRect

  if (mode === 'move') {
    return {
      left: left + dx,
      top: top + dy,
      right: right + dx,
      bottom: bottom + dy
    }
  }

  if (aspectRatio && aspectRatio > 0) {
    const startW = Math.max(1, startRect.right - startRect.left)
    const startH = Math.max(1, startRect.bottom - startRect.top)
    const effectiveMinW = Math.max(minWidth, Math.ceil(minHeight * aspectRatio))
    const effectiveMinH = Math.max(minHeight, Math.ceil(minWidth / aspectRatio))

    let nextW = startW
    let nextH = startH

    if (mode === 'e' || mode === 'w') {
      const signedDx = mode === 'e' ? dx : -dx
      nextW = Math.max(effectiveMinW, Math.round(startW + signedDx))
      nextH = Math.max(effectiveMinH, Math.round(nextW / aspectRatio))
    } else if (mode === 's' || mode === 'n') {
      const signedDy = mode === 's' ? dy : -dy
      nextH = Math.max(effectiveMinH, Math.round(startH + signedDy))
      nextW = Math.max(effectiveMinW, Math.round(nextH * aspectRatio))
    } else {
      const signedDx = mode.includes('e') ? dx : -dx
      const signedDy = mode.includes('s') ? dy : -dy
      if (Math.abs(signedDx) / startW >= Math.abs(signedDy) / startH) {
        nextW = Math.max(effectiveMinW, Math.round(startW + signedDx))
        nextH = Math.max(effectiveMinH, Math.round(nextW / aspectRatio))
      } else {
        nextH = Math.max(effectiveMinH, Math.round(startH + signedDy))
        nextW = Math.max(effectiveMinW, Math.round(nextH * aspectRatio))
      }
    }

    if (mode.includes('w')) {
      left = startRect.right - nextW
      right = startRect.right
    } else {
      left = startRect.left
      right = startRect.left + nextW
    }

    if (mode.includes('n')) {
      top = startRect.bottom - nextH
      bottom = startRect.bottom
    } else {
      top = startRect.top
      bottom = startRect.top + nextH
    }

    return { left, top, right, bottom }
  }

  if (mode.includes('w')) {
    left = Math.min(startRect.left + dx, startRect.right - minWidth)
  }
  if (mode.includes('e')) {
    right = Math.max(startRect.right + dx, startRect.left + minWidth)
  }
  if (mode.includes('n')) {
    top = Math.min(startRect.top + dy, startRect.bottom - minHeight)
  }
  if (mode.includes('s')) {
    bottom = Math.max(startRect.bottom + dy, startRect.top + minHeight)
  }

  return { left, top, right, bottom }
}

export function buildWin32KeyLParam(
  scanCode: number,
  opts: { extended?: boolean; altDown?: boolean; keyUp?: boolean } = {}
): number {
  let lParam = 1 | ((scanCode & 0xff) << 16)
  if (opts.extended) lParam |= 1 << 24
  if (opts.altDown) lParam |= 1 << 29
  if (opts.keyUp) lParam |= (1 << 30) | (1 << 31)
  return lParam >>> 0
}

export function isPointInRect(
  px: number,
  py: number,
  rect: DipRect,
  pad = 0
): boolean {
  return (
    px >= rect.x - pad &&
    px <= rect.x + rect.width + pad &&
    py >= rect.y - pad &&
    py <= rect.y + rect.height + pad
  )
}

export function isPointInDockRevealZone(
  px: number,
  py: number,
  winRect: DipRect,
  side: 'left' | 'right',
  isFullscreen: boolean
): boolean {
  const withinY = py >= winRect.y - 12 && py <= winRect.y + winRect.height + 12
  if (!withinY) return false

  if (isFullscreen) {
    if (side === 'right') {
      return px >= winRect.x + winRect.width - 14 && px <= winRect.x + winRect.width + 2
    }
    return px >= winRect.x - 2 && px <= winRect.x + 14
  }

  if (side === 'right') {
    const rightEdge = winRect.x + winRect.width
    return px >= rightEdge - 14 && px <= rightEdge + 28
  }
  return px >= winRect.x - 28 && px <= winRect.x + 14
}

export function shouldAutoHideDock(
  nowMs: number,
  lastActivityMs: number,
  delaySec: number,
  autoHideEnabled: boolean,
  isCursorOnDock: boolean
): boolean {
  if (!autoHideEnabled || isCursorOnDock) return false
  const thresholdMs = Math.max(1, delaySec) * 1000
  return nowMs - lastActivityMs >= thresholdMs
}
