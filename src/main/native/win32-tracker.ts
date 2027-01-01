import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { app, screen, type BrowserWindow } from 'electron'
import type { DockPlacement, WindowManipulationMode } from '@shared/types'
import {
  buildWin32KeyLParam,
  computeManipulatedRect,
  isPointInDockRevealZone,
  isPointInRect,
  shouldAutoHideDock,
  type RectBounds
} from './window-geometry'

export type EdgeSide = 'top' | 'bottom' | 'left' | 'right'

export interface AutoHideConfig {
  enabled: boolean
  delaySec: number
}

export interface TrackOptions {
  sessionId: string
  pid: number
  expectedTitle: string
  isBorderless: boolean
  lockAspectRatio: boolean
  getDockWindow: () => BrowserWindow | null
  getEdgeWindows: () => Record<EdgeSide, BrowserWindow> | null
  getPlacement: () => DockPlacement
  getAutoHideConfig: () => AutoHideConfig
  isUserVisible: () => boolean
  onFullscreenChanged?: (isFullscreen: boolean) => void
}

interface Win32Bindings {
  EnumWindows: (cb: unknown, lParam: number) => boolean
  GetWindowThreadProcessId: (hwnd: unknown, lpdwProcessId: Uint32Array) => number
  GetWindowTextW: (hwnd: unknown, buf: Buffer, maxCount: number) => number
  IsWindow: (hwnd: unknown) => boolean
  IsWindowVisible: (hwnd: unknown) => boolean
  IsIconic: (hwnd: unknown) => boolean
  GetWindowRect: (hwnd: unknown, rect: Int32Array) => boolean
  GetCursorPos: (pt: Int32Array) => boolean
  GetAsyncKeyState: (vKey: number) => number
  SetWindowPos: (
    hwnd: unknown,
    hwndInsertAfter: number,
    x: number,
    y: number,
    cx: number,
    cy: number,
    uFlags: number
  ) => boolean
  PostMessageW: (hwnd: unknown, msg: number, wParam: number, lParam: number) => boolean
  SetForegroundWindow: (hwnd: unknown) => boolean
  ShowWindow: (hwnd: unknown, nCmdShow: number) => boolean
  registerEnumCb: (fn: (hwnd: unknown, lParam: number) => boolean) => unknown
  unregisterEnumCb: (cb: unknown) => void
  hwndToNum: (hwnd: unknown) => bigint | number
}

const SWP_NOSIZE = 0x0001
const SWP_NOMOVE = 0x0002
const SWP_NOZORDER = 0x0004
const SWP_NOACTIVATE = 0x0010
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2
const WM_CLOSE = 0x0010
const WM_KEYDOWN = 0x0100
const WM_KEYUP = 0x0101
const WM_SYSKEYDOWN = 0x0104
const WM_SYSKEYUP = 0x0105
const SW_RESTORE = 9
const VK_LBUTTON = 0x01
const VK_SHIFT = 0x10
const VK_MENU = 0x12
const VK_LEFT = 0x25
const VK_RIGHT = 0x27
const VK_O = 0x4f
const VK_R = 0x52
const VK_F11 = 0x7a
const SCAN_LSHIFT = 0x2a
const SCAN_LALT = 0x38
const SCAN_LEFT = 0x4b
const SCAN_RIGHT = 0x4d
const SCAN_O = 0x18
const SCAN_R = 0x13

let cachedBindings: Win32Bindings | null | undefined

function loadWin32Bindings(): Win32Bindings | null {
  if (process.platform !== 'win32') return null
  if (cachedBindings !== undefined) return cachedBindings

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const koffi = require('koffi') as typeof import('koffi')
    const user32 = koffi.load('user32.dll')

    const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t lParam)')
    const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *lpEnumFunc, intptr_t lParam)')
    const GetWindowThreadProcessId = user32.func(
      'uint32 __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32 *lpdwProcessId)'
    )
    const GetWindowTextW = user32.func(
      'int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint8 *lpString, int nMaxCount)'
    )
    const IsWindow = user32.func('bool __stdcall IsWindow(intptr_t hwnd)')
    const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t hwnd)')
    const IsIconic = user32.func('bool __stdcall IsIconic(intptr_t hwnd)')
    const GetWindowRect = user32.func(
      'bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ int32 *lpRect)'
    )
    const GetCursorPos = user32.func(
      'bool __stdcall GetCursorPos(_Out_ int32 *lpPoint)'
    )
    const GetAsyncKeyState = user32.func(
      'int16 __stdcall GetAsyncKeyState(int vKey)'
    )
    const SetWindowPos = user32.func(
      'bool __stdcall SetWindowPos(intptr_t hwnd, intptr_t hWndInsertAfter, int X, int Y, int cx, int cy, uint32 uFlags)'
    )
    const PostMessageW = user32.func(
      'bool __stdcall PostMessageW(intptr_t hwnd, uint32 Msg, uintptr_t wParam, intptr_t lParam)'
    )
    const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)')
    const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr_t hwnd, int nCmdShow)')

    cachedBindings = {
      EnumWindows,
      GetWindowThreadProcessId,
      GetWindowTextW,
      IsWindow,
      IsWindowVisible,
      IsIconic,
      GetWindowRect,
      GetCursorPos,
      GetAsyncKeyState,
      SetWindowPos,
      PostMessageW,
      SetForegroundWindow,
      ShowWindow,
      registerEnumCb: (fn) => koffi.register(fn, koffi.pointer(EnumWindowsProc)),
      unregisterEnumCb: (cb) => koffi.unregister(cb as never),
      hwndToNum: (hwnd) => hwnd as bigint | number
    }
    return cachedBindings
  } catch (err) {
    console.warn('[Win32WindowTracker] Failed to load koffi user32 bindings:', err)
    cachedBindings = null
    return null
  }
}

interface ManipulationState {
  mode: WindowManipulationMode
  startCursorX: number
  startCursorY: number
  startRect: RectBounds
  timer: NodeJS.Timeout
}

interface TrackedWindowState {
  hwnd: bigint | number | null
  timer: NodeJS.Timeout | null
  lastRectKey: string
  lastEdgeKey: string
  dockHiddenByIconic: boolean
  isBorderless: boolean
  lockAspectRatio: boolean
  canonicalAspectRatio: number | null
  isFullscreen: boolean
  attachedSide: 'left' | 'right'
  lastActivityAt: number
  autoHidden: boolean
  manualHideCooldownUntil: number
  lastWinDipRect: { x: number; y: number; width: number; height: number } | null
  manipulating: ManipulationState | null
  options: TrackOptions
}

function hideEdgeWindows(edges: Record<EdgeSide, BrowserWindow> | null): void {
  if (!edges) return
  for (const w of Object.values(edges)) {
    if (!w.isDestroyed() && w.isVisible()) {
      w.hide()
    }
  }
}

export class Win32WindowTracker {
  private readonly tracks = new Map<string, TrackedWindowState>()

  isSupported(): boolean {
    return loadWin32Bindings() !== null
  }

  findWindowByPidAndTitle(pid: number, expectedTitle: string): bigint | number | null {
    const win32 = loadWin32Bindings()
    if (!win32) return null

    let matched: bigint | number | null = null
    let fallbackByPid: bigint | number | null = null
    const pidOut = new Uint32Array(1)
    const titleBuf = Buffer.alloc(512)

    const cb = win32.registerEnumCb((hwnd) => {
      if (!win32.IsWindowVisible(hwnd)) return true
      win32.GetWindowThreadProcessId(hwnd, pidOut)
      if (pidOut[0] !== pid) return true

      const len = win32.GetWindowTextW(hwnd, titleBuf, 255)
      const title = len > 0 ? titleBuf.subarray(0, len * 2).toString('utf16le') : ''

      if (expectedTitle && title.includes(expectedTitle)) {
        matched = win32.hwndToNum(hwnd)
        return false
      }
      if (!fallbackByPid && title.length > 0) {
        fallbackByPid = win32.hwndToNum(hwnd)
      }
      return true
    })

    try {
      win32.EnumWindows(cb, 0)
    } finally {
      win32.unregisterEnumCb(cb)
    }
    return matched ?? fallbackByPid
  }

  startTracking(options: TrackOptions): void {
    this.stopTracking(options.sessionId)

    const state: TrackedWindowState = {
      hwnd: null,
      timer: null,
      lastRectKey: '',
      lastEdgeKey: '',
      dockHiddenByIconic: false,
      isBorderless: options.isBorderless,
      lockAspectRatio: options.lockAspectRatio,
      canonicalAspectRatio: null,
      isFullscreen: false,
      attachedSide: 'right',
      lastActivityAt: Date.now(),
      autoHidden: false,
      manualHideCooldownUntil: 0,
      lastWinDipRect: null,
      manipulating: null,
      options
    }
    this.tracks.set(options.sessionId, state)

    const win32 = loadWin32Bindings()
    if (!win32) return

    const rectBuf = new Int32Array(4)
    const ptBuf = new Int32Array(2)

    state.timer = setInterval(() => {
      const dockWin = options.getDockWindow()
      const edges = options.getEdgeWindows()
      if (!dockWin || dockWin.isDestroyed()) return

      if (!state.hwnd || !win32.IsWindow(state.hwnd)) {
        state.hwnd = this.findWindowByPidAndTitle(options.pid, options.expectedTitle)
        if (!state.hwnd) return
      }

      if (win32.IsIconic(state.hwnd)) {
        if (dockWin.isVisible()) {
          state.dockHiddenByIconic = true
          dockWin.hide()
        }
        hideEdgeWindows(edges)
        return
      }

      if (!win32.GetWindowRect(state.hwnd, rectBuf)) return
      const [left, top, right, bottom] = rectBuf
      if (right <= left || bottom <= top) return

      const physW = right - left
      const physH = bottom - top

      const dipRect = screen.screenToDipRect(dockWin, {
        x: left,
        y: top,
        width: physW,
        height: physH
      })
      state.lastWinDipRect = dipRect

      const display = screen.getDisplayMatching(dipRect)
      const isFs =
        dipRect.width >= display.bounds.width - 8 &&
        dipRect.height >= display.bounds.height - 8
      if (isFs !== state.isFullscreen) {
        state.isFullscreen = isFs
        options.onFullscreenChanged?.(isFs)
        state.lastRectKey = ''
        state.lastEdgeKey = ''
      }

      if (!state.manipulating && !isFs) {
        const obsRatio = physW / physH
        if (
          state.canonicalAspectRatio === null ||
          Math.abs(obsRatio - state.canonicalAspectRatio) / state.canonicalAspectRatio > 0.05
        ) {
          state.canonicalAspectRatio = obsRatio
        }
      }

      // Sync 4 thin edge resize/drag strips around borderless windowed scrcpy
      if (state.isBorderless && !state.isFullscreen && edges) {
        const edgeKey = `${dipRect.x},${dipRect.y},${dipRect.width},${dipRect.height}`
        if (edgeKey !== state.lastEdgeKey) {
          state.lastEdgeKey = edgeKey
          const topBounds = { x: dipRect.x - 8, y: dipRect.y - 10, width: dipRect.width + 16, height: 16 }
          const bottomBounds = {
            x: dipRect.x - 8,
            y: dipRect.y + dipRect.height - 2,
            width: dipRect.width + 16,
            height: 10
          }
          const leftBounds = {
            x: dipRect.x - 8,
            y: dipRect.y + 6,
            width: 10,
            height: Math.max(20, dipRect.height - 8)
          }
          const rightBounds = {
            x: dipRect.x + dipRect.width - 2,
            y: dipRect.y + 6,
            width: 10,
            height: Math.max(20, dipRect.height - 8)
          }
          const pairs: Array<[EdgeSide, typeof topBounds]> = [
            ['top', topBounds],
            ['bottom', bottomBounds],
            ['left', leftBounds],
            ['right', rightBounds]
          ]
          for (const [side, bounds] of pairs) {
            const ew = edges[side]
            if (ew && !ew.isDestroyed()) {
              ew.setBounds(bounds, false)
              if (!ew.isVisible()) ew.showInactive()
            }
          }
        }
      } else {
        hideEdgeWindows(edges)
        state.lastEdgeKey = ''
      }

      // Read cursor in DIPs for auto-hide, edge-hover wake-up, and Alt+Drag move
      let cursorDip: { x: number; y: number } | null = null
      if (win32.GetCursorPos(ptBuf)) {
        cursorDip = screen.screenToDipPoint({ x: ptBuf[0], y: ptBuf[1] })
      }

      // Alt + Left-Click-Drag anywhere on a borderless window to move it
      if (
        state.isBorderless &&
        !state.isFullscreen &&
        !state.manipulating &&
        cursorDip &&
        (win32.GetAsyncKeyState(VK_MENU) & 0x8000) !== 0 &&
        (win32.GetAsyncKeyState(VK_LBUTTON) & 0x8000) !== 0 &&
        isPointInRect(cursorDip.x, cursorDip.y, dipRect, 0)
      ) {
        this.beginManipulation(options.sessionId, 'move')
      }

      const placement = options.getPlacement()
      if (placement === 'disabled' || !options.isUserVisible()) {
        if (dockWin.isVisible()) dockWin.hide()
        return
      }

      if (state.dockHiddenByIconic) {
        state.dockHiddenByIconic = false
        state.lastActivityAt = Date.now()
        if (!state.autoHidden && !dockWin.isVisible()) {
          dockWin.showInactive()
        }
      }

      const dockBounds = dockWin.getBounds()
      const gap = 8
      const work = display.workArea

      let targetX: number
      let side: 'left' | 'right'
      if (state.isFullscreen) {
        side = placement === 'left' ? 'left' : 'right'
        targetX =
          side === 'left'
            ? display.bounds.x + 8
            : display.bounds.x + display.bounds.width - dockBounds.width - 8
      } else if (placement === 'left') {
        side = 'left'
        targetX = dipRect.x - dockBounds.width - gap
        if (targetX < work.x) {
          side = 'right'
          targetX = dipRect.x + dipRect.width + gap
        }
      } else if (placement === 'right') {
        side = 'right'
        targetX = dipRect.x + dipRect.width + gap
        if (targetX + dockBounds.width > work.x + work.width) {
          side = 'left'
          targetX = dipRect.x - dockBounds.width - gap
        }
      } else {
        side = 'right'
        targetX = dipRect.x + dipRect.width + gap
        if (targetX + dockBounds.width > work.x + work.width) {
          side = 'left'
          targetX = dipRect.x - dockBounds.width - gap
        }
      }
      state.attachedSide = side

      targetX = Math.max(work.x, Math.min(targetX, work.x + work.width - dockBounds.width))
      const rawY = dipRect.y + Math.round((dipRect.height - dockBounds.height) / 2)
      const targetY = Math.max(work.y, Math.min(rawY, work.y + work.height - dockBounds.height))

      const now = Date.now()
      const isCursorOnDock =
        cursorDip !== null &&
        dockWin.isVisible() &&
        isPointInRect(cursorDip.x, cursorDip.y, { ...dockBounds, x: targetX, y: targetY }, 10)
      const isCursorInReveal =
        cursorDip !== null &&
        isPointInDockRevealZone(cursorDip.x, cursorDip.y, dipRect, side, state.isFullscreen)

      const rectKey = `${targetX},${targetY},${placement},${state.isFullscreen ? 1 : 0}`
      if (rectKey !== state.lastRectKey) {
        state.lastRectKey = rectKey
        dockWin.setPosition(targetX, targetY, false)
        if (!state.autoHidden) {
          state.lastActivityAt = now
          if (!dockWin.isVisible()) {
            dockWin.showInactive()
          }
        }
      }

      if (isCursorOnDock || state.manipulating) {
        state.lastActivityAt = now
      }

      const autoHide = options.getAutoHideConfig()
      if (state.autoHidden) {
        if (now >= state.manualHideCooldownUntil && isCursorInReveal) {
          state.autoHidden = false
          state.lastActivityAt = now
          if (!dockWin.isVisible()) {
            dockWin.showInactive()
          }
        }
      } else if (
        shouldAutoHideDock(now, state.lastActivityAt, autoHide.delaySec, autoHide.enabled, isCursorOnDock)
      ) {
        state.autoHidden = true
        if (dockWin.isVisible()) {
          dockWin.hide()
        }
      }
    }, 33)
  }

  hideDockTemporarily(sessionId: string): void {
    const state = this.tracks.get(sessionId)
    if (!state) return
    state.autoHidden = true
    state.manualHideCooldownUntil = Date.now() + 1500
    const dockWin = state.options.getDockWindow()
    if (dockWin && !dockWin.isDestroyed() && dockWin.isVisible()) {
      dockWin.hide()
    }
  }

  wakeDock(sessionId: string): void {
    const state = this.tracks.get(sessionId)
    if (!state) return
    state.autoHidden = false
    state.manualHideCooldownUntil = 0
    state.lastActivityAt = Date.now()
    const dockWin = state.options.getDockWindow()
    if (dockWin && !dockWin.isDestroyed() && !dockWin.isVisible()) {
      dockWin.showInactive()
    }
  }

  beginManipulation(sessionId: string, mode: WindowManipulationMode): void {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd) || state.isFullscreen) return

    this.stopManipulation(state)

    const ptBuf = new Int32Array(2)
    const rectBuf = new Int32Array(4)
    if (!win32.GetCursorPos(ptBuf) || !win32.GetWindowRect(state.hwnd, rectBuf)) return

    const startRect: RectBounds = {
      left: rectBuf[0],
      top: rectBuf[1],
      right: rectBuf[2],
      bottom: rectBuf[3]
    }
    const startCursorX = ptBuf[0]
    const startCursorY = ptBuf[1]
    const startW = Math.max(1, startRect.right - startRect.left)
    const startH = Math.max(1, startRect.bottom - startRect.top)
    const aspectRatio = state.lockAspectRatio
      ? (state.canonicalAspectRatio ?? startW / startH)
      : undefined
    state.lastActivityAt = Date.now()

    const timer = setInterval(() => {
      if (!state.hwnd || !win32.IsWindow(state.hwnd)) {
        this.stopManipulation(state)
        return
      }
      if ((win32.GetAsyncKeyState(VK_LBUTTON) & 0x8000) === 0) {
        this.stopManipulation(state)
        state.lastRectKey = ''
        state.lastEdgeKey = ''
        return
      }
      if (!win32.GetCursorPos(ptBuf)) return
      const next = computeManipulatedRect(
        startRect,
        ptBuf[0] - startCursorX,
        ptBuf[1] - startCursorY,
        mode,
        240,
        240,
        aspectRatio
      )
      win32.SetWindowPos(
        state.hwnd,
        0,
        next.left,
        next.top,
        next.right - next.left,
        next.bottom - next.top,
        SWP_NOZORDER | SWP_NOACTIVATE
      )
      state.lastActivityAt = Date.now()
    }, 16)

    state.manipulating = {
      mode,
      startCursorX,
      startCursorY,
      startRect,
      timer
    }
  }

  private stopManipulation(state: TrackedWindowState): void {
    if (!state.manipulating) return
    clearInterval(state.manipulating.timer)
    state.manipulating = null
  }

  toggleFullscreen(sessionId: string): boolean {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd)) return false
    if (win32.IsIconic(state.hwnd)) {
      win32.ShowWindow(state.hwnd, SW_RESTORE)
    }
    win32.SetForegroundWindow(state.hwnd)
    // Post native F11 keydown/keyup so scrcpy v5.2 (SDL3) runs sc_screen_toggle_fullscreen()
    win32.PostMessageW(state.hwnd, WM_KEYDOWN, VK_F11, 0x00570001)
    setTimeout(() => {
      if (state.hwnd && win32.IsWindow(state.hwnd)) {
        win32.PostMessageW(state.hwnd, WM_KEYUP, VK_F11, 0xc0570001)
      }
    }, 30)
    state.lastActivityAt = Date.now()
    return true
  }

  private sendAltShortcut(
    sessionId: string,
    vk: number,
    scanCode: number,
    extended: boolean,
    withShift = false
  ): boolean {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd)) return false
    if (win32.IsIconic(state.hwnd)) {
      win32.ShowWindow(state.hwnd, SW_RESTORE)
    }
    win32.PostMessageW(
      state.hwnd,
      WM_SYSKEYDOWN,
      VK_MENU,
      buildWin32KeyLParam(SCAN_LALT, { altDown: true })
    )
    if (withShift) {
      win32.PostMessageW(
        state.hwnd,
        WM_SYSKEYDOWN,
        VK_SHIFT,
        buildWin32KeyLParam(SCAN_LSHIFT, { altDown: true })
      )
    }
    win32.PostMessageW(
      state.hwnd,
      WM_SYSKEYDOWN,
      vk,
      buildWin32KeyLParam(scanCode, { extended, altDown: true })
    )
    win32.PostMessageW(
      state.hwnd,
      WM_SYSKEYUP,
      vk,
      buildWin32KeyLParam(scanCode, { extended, altDown: true, keyUp: true })
    )
    if (withShift) {
      win32.PostMessageW(
        state.hwnd,
        WM_SYSKEYUP,
        VK_SHIFT,
        buildWin32KeyLParam(SCAN_LSHIFT, { altDown: true, keyUp: true })
      )
    }
    win32.PostMessageW(
      state.hwnd,
      WM_KEYUP,
      VK_MENU,
      buildWin32KeyLParam(SCAN_LALT, { keyUp: true })
    )
    state.lastActivityAt = Date.now()
    return true
  }

  rotateDisplay(sessionId: string, direction: 'left' | 'right' = 'right'): boolean {
    if (direction === 'left') {
      return this.sendAltShortcut(sessionId, VK_LEFT, SCAN_LEFT, true)
    }
    return this.sendAltShortcut(sessionId, VK_RIGHT, SCAN_RIGHT, true)
  }

  rotateDeviceScreen(sessionId: string): boolean {
    return this.sendAltShortcut(sessionId, VK_R, SCAN_R, false)
  }

  setDisplayPower(sessionId: string, powerOn: boolean): boolean {
    return powerOn
      ? this.sendAltShortcut(sessionId, VK_O, SCAN_O, false, true)
      : this.sendAltShortcut(sessionId, VK_O, SCAN_O, false, false)
  }

  stopTracking(sessionId: string): void {
    const state = this.tracks.get(sessionId)
    if (!state) return
    this.stopManipulation(state)
    if (state.timer) clearInterval(state.timer)
    this.tracks.delete(sessionId)
  }

  stopAll(): void {
    for (const id of [...this.tracks.keys()]) {
      this.stopTracking(id)
    }
  }

  setAlwaysOnTop(sessionId: string, enabled: boolean): boolean {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd)) return false
    return win32.SetWindowPos(
      state.hwnd,
      enabled ? HWND_TOPMOST : HWND_NOTOPMOST,
      0,
      0,
      0,
      0,
      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE
    )
  }

  focusWindow(sessionId: string): boolean {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd)) return false
    if (win32.IsIconic(state.hwnd)) {
      win32.ShowWindow(state.hwnd, SW_RESTORE)
    }
    return win32.SetForegroundWindow(state.hwnd)
  }

  closeWindowGracefully(sessionId: string): boolean {
    const win32 = loadWin32Bindings()
    const state = this.tracks.get(sessionId)
    if (!win32 || !state?.hwnd || !win32.IsWindow(state.hwnd)) return false
    return win32.PostMessageW(state.hwnd, WM_CLOSE, 0, 0)
  }
}

export function resolveCtrlCHelperPath(): string {
  if (app.isPackaged) {
    const unpacked = path.join(
      process.resourcesPath,
      'app.asar.unpacked',
      'out',
      'main',
      'ctrlc-helper.cjs'
    )
    if (fs.existsSync(unpacked)) return unpacked
  }
  const devPath = path.join(__dirname, 'ctrlc-helper.cjs')
  if (fs.existsSync(devPath)) return devPath
  return path.join(process.cwd(), 'src', 'main', 'native', 'ctrlc-helper.cjs')
}

export async function sendGracefulCtrlC(pid: number): Promise<boolean> {
  if (process.platform !== 'win32') {
    try {
      process.kill(pid, 'SIGINT')
      return true
    } catch {
      return false
    }
  }

  const helperPath = resolveCtrlCHelperPath()
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [helperPath, String(pid)], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: 'ignore',
      windowsHide: true
    })
    const timer = setTimeout(() => {
      try {
        child.kill()
      } catch {
        // ignore
      }
      resolve(false)
    }, 2500)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve(code === 0)
    })
    child.on('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
  })
}
