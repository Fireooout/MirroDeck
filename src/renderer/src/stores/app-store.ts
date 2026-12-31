import { create } from 'zustand'
import type {
  AppSettings,
  DeviceInfo,
  EngineStatus,
  MediaItem,
  MirrorSession,
  ToastPayload,
  TransferProgressEvent,
  WirelessPairingState
} from '@shared/types'

export type NavRoute = 'devices' | 'apps' | 'files' | 'media' | 'settings'

export interface ToastItem extends ToastPayload {
  id: string
}

interface AppState {
  route: NavRoute
  engineStatus: EngineStatus | null
  devices: DeviceInfo[]
  selectedSerial: string | null
  sessions: MirrorSession[]
  media: MediaItem[]
  transfers: TransferProgressEvent[]
  settings: AppSettings | null
  wirelessState: WirelessPairingState
  wirelessModalOpen: boolean
  isMaximized: boolean
  toasts: ToastItem[]
  initialized: boolean

  setRoute: (route: NavRoute) => void
  setSelectedSerial: (serial: string | null) => void
  setWirelessModalOpen: (open: boolean) => void
  pushToast: (level: ToastPayload['level'], message: string) => void
  dismissToast: (id: string) => void
  clearCompletedTransfers: () => void
  setEngineStatus: (status: EngineStatus) => void
  setSettings: (settings: AppSettings) => void
  refreshDevices: () => Promise<void>
  init: () => Promise<() => void>
}

export const useAppStore = create<AppState>((set, get) => ({
  route: 'devices',
  engineStatus: null,
  devices: [],
  selectedSerial: null,
  sessions: [],
  media: [],
  transfers: [],
  settings: null,
  wirelessState: { phase: 'idle' },
  wirelessModalOpen: false,
  isMaximized: false,
  toasts: [],
  initialized: false,

  setRoute: (route) => set({ route }),
  setSelectedSerial: (serial) => set({ selectedSerial: serial }),
  setWirelessModalOpen: (open) => set({ wirelessModalOpen: open }),
  setEngineStatus: (engineStatus) => set({ engineStatus }),
  setSettings: (settings) => set({ settings }),

  pushToast: (level, message) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    set((s) => ({ toasts: [...s.toasts.slice(-4), { id, level, message }] }))
    setTimeout(() => {
      get().dismissToast(id)
    }, 3600)
  },

  dismissToast: (id) => {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
  },

  clearCompletedTransfers: () => {
    set((s) => ({ transfers: s.transfers.filter((t) => t.status === 'running') }))
  },

  refreshDevices: async () => {
    const devices = await window.mirrodeck.refreshDevices()
    set((s) => {
      const online = devices.filter((d) => d.state === 'device')
      const keep = s.selectedSerial && online.some((d) => d.serial === s.selectedSerial)
      return {
        devices,
        selectedSerial: keep ? s.selectedSerial : (online[0]?.serial ?? devices[0]?.serial ?? null)
      }
    })
  },

  init: async () => {
    const api = window.mirrodeck
    const [engineStatus, devices, sessions, media, settings, isMaximized] = await Promise.all([
      api.getEngineStatus(),
      api.listDevices(),
      api.listSessions(),
      api.listMedia(),
      api.getSettings(),
      api.isWindowMaximized()
    ])

    const online = devices.filter((d) => d.state === 'device')
    set({
      engineStatus,
      devices,
      selectedSerial: online[0]?.serial ?? devices[0]?.serial ?? null,
      sessions,
      media,
      settings,
      isMaximized,
      initialized: true
    })

    const unsubs = [
      api.onDevicesChanged((nextDevices) => {
        set((s) => {
          const onlineNext = nextDevices.filter((d) => d.state === 'device')
          const keep = s.selectedSerial && onlineNext.some((d) => d.serial === s.selectedSerial)
          return {
            devices: nextDevices,
            selectedSerial: keep
              ? s.selectedSerial
              : (onlineNext[0]?.serial ?? nextDevices[0]?.serial ?? null)
          }
        })
      }),
      api.onSessionsChanged((nextSessions) => set({ sessions: nextSessions })),
      api.onMediaChanged((nextMedia) => set({ media: nextMedia })),
      api.onSettingsChanged((nextSettings) => set({ settings: nextSettings })),
      api.onWirelessState((wirelessState) => set({ wirelessState })),
      api.onMaximizedChanged((max) => set({ isMaximized: max })),
      api.onToast((toast) => get().pushToast(toast.level, toast.message)),
      api.onTransferProgress((evt) => {
        set((s) => {
          const idx = s.transfers.findIndex((t) => t.id === evt.id)
          if (idx === -1) {
            return { transfers: [evt, ...s.transfers].slice(0, 12) }
          }
          const copy = [...s.transfers]
          copy[idx] = evt
          return { transfers: copy }
        })
      })
    ]

    return () => {
      for (const fn of unsubs) fn()
    }
  }
}))

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let idx = 0
  let value = bytes
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx++
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec))
  const m = Math.floor(s / 60)
  const r = s % 60
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
}
