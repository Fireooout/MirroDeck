import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { app, screen, type BrowserWindow } from 'electron'
import type { DockPlacement } from '@shared/types'

interface Win32Bindings {
  EnumWindows: (cb: unknown, lParam: number) => boolean
  GetWindowThreadProcessId: (hwnd: unknown, lpdwProcessId: Uint32Array) => number
  GetWindowTextW: (hwnd: unknown, buf: Buffer, maxCount: number) => number
  IsWindow: (hwnd: unknown) => boolean
  IsWindowVisible: (hwnd: unknown) => boolean
  IsIconic: (hwnd: unknown) => boolean
  GetWindowRect: (hwnd: unknown, rect: Int32Array) => boolean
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
const SWP_NOACTIVATE = 0x0010
const HWND_TOPMOST = -1
const HWND_NOTOPMOST = -2
const WM_CLOSE = 0x0010
const SW_RESTORE = 9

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

export interface TrackedWindowState {
  hwnd: bigint | number | null
  timer: NodeJS.Timeout | null
  lastRectKey: string
  dockHiddenByIconic: boolean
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

  startTracking(
    sessionId: string,
    pid: number,
    expectedTitle: string,
    getDockWindow: () => BrowserWindow | null,
    getPlacement: () => DockPlacement,
    isUserVisible: () => boolean
  ): void {
    this.stopTracking(sessionId)

    const state: TrackedWindowState = {
      hwnd: null,
      timer: null,
      lastRectKey: '',
      dockHiddenByIconic: false
    }
    this.tracks.set(sessionId, state)

    const win32 = loadWin32Bindings()
    if (!win32) return

    const rectBuf = new Int32Array(4)

    state.timer = setInterval(() => {
      const dockWin = getDockWindow()
      if (!dockWin || dockWin.isDestroyed()) return

      if (!state.hwnd || !win32.IsWindow(state.hwnd)) {
        state.hwnd = this.findWindowByPidAndTitle(pid, expectedTitle)
        if (!state.hwnd) return
      }

      const placement = getPlacement()
      if (placement === 'disabled' || !isUserVisible()) {
        if (dockWin.isVisible()) dockWin.hide()
        return
      }

      if (win32.IsIconic(state.hwnd)) {
        if (dockWin.isVisible()) {
          state.dockHiddenByIconic = true
          dockWin.hide()
        }
        return
      }

      if (state.dockHiddenByIconic) {
        state.dockHiddenByIconic = false
        if (!dockWin.isVisible()) dockWin.showInactive()
      }

      if (!win32.GetWindowRect(state.hwnd, rectBuf)) return
      const [left, top, right, bottom] = rectBuf
      if (right <= left || bottom <= top) return

      const dipRect = screen.screenToDipRect(dockWin, {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top
      })

      const dockBounds = dockWin.getBounds()
      const gap = 8
      const display = screen.getDisplayMatching(dipRect)
      const work = display.workArea

      let targetX: number
      if (placement === 'left') {
        targetX = dipRect.x - dockBounds.width - gap
        if (targetX < work.x) targetX = dipRect.x + dipRect.width + gap
      } else if (placement === 'right') {
        targetX = dipRect.x + dipRect.width + gap
      } else {
        // Auto: prefer right, flip to left when overflowing workArea
        targetX = dipRect.x + dipRect.width + gap
        if (targetX + dockBounds.width > work.x + work.width) {
          targetX = dipRect.x - dockBounds.width - gap
        }
      }

      targetX = Math.max(work.x, Math.min(targetX, work.x + work.width - dockBounds.width))
      const rawY = dipRect.y + Math.round((dipRect.height - dockBounds.height) / 2)
      const targetY = Math.max(work.y, Math.min(rawY, work.y + work.height - dockBounds.height))

      const rectKey = `${targetX},${targetY},${placement}`
      if (rectKey !== state.lastRectKey) {
        state.lastRectKey = rectKey
        dockWin.setPosition(targetX, targetY, false)
        if (!dockWin.isVisible()) {
          dockWin.showInactive()
        }
      }
    }, 33)
  }

  stopTracking(sessionId: string): void {
    const state = this.tracks.get(sessionId)
    if (!state) return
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
