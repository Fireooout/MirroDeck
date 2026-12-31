import { describe, expect, it } from 'vitest'
import {
  computeManipulatedRect,
  isPointInDockRevealZone,
  isPointInRect,
  shouldAutoHideDock
} from '../src/main/native/window-geometry'

describe('window-geometry helpers', () => {
  const base = { left: 100, top: 100, right: 500, bottom: 700 }

  it('moves window across all edges identically', () => {
    expect(computeManipulatedRect(base, 40, -25, 'move')).toEqual({
      left: 140,
      top: 75,
      right: 540,
      bottom: 675
    })
  })

  it('resizes all 8 edge/corner handles cleanly', () => {
    expect(computeManipulatedRect(base, -20, 0, 'w')).toEqual({
      left: 80,
      top: 100,
      right: 500,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 30, 0, 'e')).toEqual({
      left: 100,
      top: 100,
      right: 530,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 0, -15, 'n')).toEqual({
      left: 100,
      top: 85,
      right: 500,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 0, 25, 's')).toEqual({
      left: 100,
      top: 100,
      right: 500,
      bottom: 725
    })
    expect(computeManipulatedRect(base, -10, -10, 'nw')).toEqual({
      left: 90,
      top: 90,
      right: 500,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 15, -10, 'ne')).toEqual({
      left: 100,
      top: 90,
      right: 515,
      bottom: 700
    })
    expect(computeManipulatedRect(base, -10, 20, 'sw')).toEqual({
      left: 90,
      top: 100,
      right: 500,
      bottom: 720
    })
    expect(computeManipulatedRect(base, 20, 30, 'se')).toEqual({
      left: 100,
      top: 100,
      right: 520,
      bottom: 730
    })
  })

  it('clamps min width/height without drifting anchored edge', () => {
    expect(computeManipulatedRect(base, 500, 0, 'w', 240, 240)).toEqual({
      left: 260,
      top: 100,
      right: 500,
      bottom: 700
    })
    expect(computeManipulatedRect(base, -500, 0, 'e', 240, 240)).toEqual({
      left: 100,
      top: 100,
      right: 340,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 0, 800, 'n', 240, 240)).toEqual({
      left: 100,
      top: 460,
      right: 500,
      bottom: 700
    })
    expect(computeManipulatedRect(base, 0, -800, 's', 240, 240)).toEqual({
      left: 100,
      top: 100,
      right: 500,
      bottom: 340
    })
  })

  it('detects cursor containment and dock reveal zones accurately', () => {
    const win = { x: 200, y: 100, width: 400, height: 600 }
    expect(isPointInRect(250, 200, win)).toBe(true)
    expect(isPointInRect(195, 200, win, 10)).toBe(true)
    expect(isPointInRect(150, 200, win, 10)).toBe(false)

    // Right edge windowed reveal zone
    expect(isPointInDockRevealZone(605, 300, win, 'right', false)).toBe(true)
    expect(isPointInDockRevealZone(400, 300, win, 'right', false)).toBe(false)
    // Left edge windowed reveal zone
    expect(isPointInDockRevealZone(190, 300, win, 'left', false)).toBe(true)
    expect(isPointInDockRevealZone(260, 300, win, 'left', false)).toBe(false)

    // Fullscreen right/left edges
    const fs = { x: 0, y: 0, width: 1920, height: 1080 }
    expect(isPointInDockRevealZone(1916, 540, fs, 'right', true)).toBe(true)
    expect(isPointInDockRevealZone(1800, 540, fs, 'right', true)).toBe(false)
    expect(isPointInDockRevealZone(4, 540, fs, 'left', true)).toBe(true)
    expect(isPointInDockRevealZone(80, 540, fs, 'left', true)).toBe(false)
  })

  it('evaluates 5-second idle auto-hide rules', () => {
    expect(shouldAutoHideDock(4999, 0, 5, true, false)).toBe(false)
    expect(shouldAutoHideDock(5000, 0, 5, true, false)).toBe(true)
    expect(shouldAutoHideDock(9000, 0, 5, true, true)).toBe(false)
    expect(shouldAutoHideDock(9000, 0, 5, false, false)).toBe(false)
  })
})
