import { useEffect, useState } from 'react'
import {
  Camera,
  Circle,
  Moon,
  Sun,
  Pin,
  RotateCw,
  MonitorSmartphone,
  Volume2,
  Volume1,
  Bell,
  ChevronLeft,
  Home,
  Square,
  Upload,
  X,
  ChevronUp,
  ChevronDown,
  GripHorizontal,
  Maximize2,
  Minimize2,
  PanelRightClose
} from 'lucide-react'
import type { AppSettings, MirrorSession } from '@shared/types'
import { getDict } from '../i18n'
import { formatDuration } from '../stores/app-store'

function DockButton({
  title,
  active,
  danger,
  onClick,
  onContextMenu,
  children
}: {
  title: string
  active?: boolean
  danger?: boolean
  onClick: () => void
  onContextMenu?: (e: React.MouseEvent) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      onContextMenu={onContextMenu}
      className={`flex h-7 w-7 items-center justify-center rounded-lg transition-all cursor-pointer ${
        danger
          ? 'text-[var(--danger)] hover:bg-[var(--danger-soft)]'
          : active
            ? 'bg-[var(--accent)] text-white shadow-sm'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
      }`}
    >
      {children}
    </button>
  )
}

export function FloatingDockApp() {
  const [sessionId, setSessionId] = useState('')
  const [session, setSession] = useState<MirrorSession | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const [shotFlash, setShotFlash] = useState(false)

  useEffect(() => {
    const api = window.mirrodeck
    let activeId = ''
    void api.getDockContext().then((ctx) => {
      activeId = ctx.sessionId
      setSessionId(ctx.sessionId)
      setSession(ctx.session)
      setSettings(ctx.settings)
    })

    const unsubSessions = api.onSessionsChanged((sessions) => {
      const found = sessions.find((s) => s.id === activeId) ?? null
      setSession(found)
    })
    const unsubSettings = api.onSettingsChanged((next) => setSettings(next))

    return () => {
      unsubSessions()
      unsubSettings()
    }
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const theme = settings?.theme ?? 'system'
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      root.classList.toggle('dark', mq.matches)
      const listener = (e: MediaQueryListEvent) => root.classList.toggle('dark', e.matches)
      mq.addEventListener('change', listener)
      return () => mq.removeEventListener('change', listener)
    }
    root.classList.toggle('dark', theme === 'dark')
    return undefined
  }, [settings?.theme])

  const t = getDict(settings?.locale ?? 'system')
  const serial = session?.serial

  const handleCollapseToggle = () => {
    const next = !collapsed
    setCollapsed(next)
    if (sessionId) void window.mirrodeck.setDockCollapsed(sessionId, next)
  }

  const handleScreenshot = async () => {
    if (!serial) return
    await window.mirrodeck.captureScreenshot(serial)
    setShotFlash(true)
    setTimeout(() => setShotFlash(false), 650)
  }

  const handleRecordToggle = async () => {
    if (!serial) return
    if (session?.isRecording) {
      await window.mirrodeck.stopRecording(serial)
    } else {
      await window.mirrodeck.startRecording(serial, true)
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (!serial) return
    const paths = Array.from(e.dataTransfer.files)
      .map((f) => window.mirrodeck.getPathForFile(f))
      .filter(Boolean)
    if (paths.length === 0) return
    const apks = paths.filter((p) => p.toLowerCase().endsWith('.apk'))
    const files = paths.filter((p) => !p.toLowerCase().endsWith('.apk'))
    if (apks.length > 0) await window.mirrodeck.installApks(serial, apks)
    if (files.length > 0) await window.mirrodeck.pushPaths(serial, files, '/sdcard/Download')
  }

  return (
    <div
      className="flex h-full w-full items-center justify-center p-1"
      onDragOver={(e) => {
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div
        className={`dock-pill flex flex-col items-center rounded-[14px] py-1.5 px-1 transition-all duration-150 ${
          dragOver ? 'ring-2 ring-[var(--accent)] scale-[1.03]' : ''
        }`}
      >
        {/* Drag handle (moves mirror window) / collapse toggle when collapsed */}
        {collapsed ? (
          <button
            type="button"
            onClick={handleCollapseToggle}
            title={t.dock.expand}
            className="flex h-6 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        ) : (
          <div
            onMouseDown={(e) => {
              if (e.button !== 0 || !sessionId) return
              e.preventDefault()
              void window.mirrodeck.beginWindowManipulation(sessionId, 'move')
            }}
            title={t.dock.dragWindow}
            className="flex h-6 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-grab active:cursor-grabbing"
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </div>
        )}

        {!collapsed ? (
          <div className="flex flex-col items-center gap-0.5 pt-0.5">
            <DockButton
              title={t.dock.screenshot}
              active={shotFlash}
              onClick={() => void handleScreenshot()}
            >
              <Camera className="h-4 w-4" />
            </DockButton>

            <DockButton
              title={session?.isRecording ? t.dock.stopRecord : t.dock.record}
              danger={session?.isRecording}
              onClick={() => void handleRecordToggle()}
            >
              <Circle
                className={`h-4 w-4 ${session?.isRecording ? 'fill-current animate-pulse' : ''}`}
              />
            </DockButton>

            {session?.isRecording ? (
              <span className="text-[9px] font-mono-tech font-semibold text-[var(--danger)] tabular-nums leading-none pb-0.5">
                {formatDuration(session.recordingElapsedSec)}
              </span>
            ) : null}

            <div className="my-0.5 h-px w-5 bg-[var(--border-hairline)]" />

            <DockButton
              title={t.dock.screenOff}
              active={session?.isScreenOff}
              onClick={() => {
                if (sessionId) void window.mirrodeck.toggleSessionScreenOff(sessionId)
              }}
            >
              {session?.isScreenOff ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </DockButton>

            <DockButton
              title={session?.isFullscreen ? t.dock.exitFullscreen : t.dock.fullscreen}
              active={session?.isFullscreen}
              onClick={() => {
                if (sessionId) void window.mirrodeck.toggleSessionFullscreen(sessionId)
              }}
            >
              {session?.isFullscreen ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </DockButton>

            <DockButton
              title={t.dock.topmost}
              active={session?.isAlwaysOnTop}
              onClick={() => {
                if (sessionId) void window.mirrodeck.toggleSessionTop(sessionId)
              }}
            >
              <Pin className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.rotateView}
              onClick={() => {
                if (sessionId) void window.mirrodeck.rotateSessionView(sessionId, 'right')
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                if (sessionId) void window.mirrodeck.rotateSessionView(sessionId, 'left')
              }}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.rotateDevice}
              onClick={() => {
                if (sessionId) void window.mirrodeck.rotateSessionDevice(sessionId)
              }}
            >
              <MonitorSmartphone className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.volUp}
              onClick={() => {
                if (serial) void window.mirrodeck.sendKey(serial, 'volume_up')
              }}
            >
              <Volume2 className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.volDown}
              onClick={() => {
                if (serial) void window.mirrodeck.sendKey(serial, 'volume_down')
              }}
            >
              <Volume1 className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.notifications}
              onClick={() => {
                if (serial) void window.mirrodeck.expandNotifications(serial)
              }}
            >
              <Bell className="h-3.5 w-3.5" />
            </DockButton>

            <div className="my-0.5 h-px w-5 bg-[var(--border-hairline)]" />

            <DockButton
              title={t.dock.back}
              onClick={() => {
                if (serial) void window.mirrodeck.sendKey(serial, 'back')
              }}
            >
              <ChevronLeft className="h-4 w-4" />
            </DockButton>

            <DockButton
              title={t.dock.home}
              onClick={() => {
                if (serial) void window.mirrodeck.sendKey(serial, 'home')
              }}
            >
              <Home className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.recents}
              onClick={() => {
                if (serial) void window.mirrodeck.sendKey(serial, 'recents')
              }}
            >
              <Square className="h-3 w-3" />
            </DockButton>

            <div className="my-0.5 h-px w-5 bg-[var(--border-hairline)]" />

            <DockButton
              title={t.dock.upload}
              onClick={() => {
                if (serial) void window.mirrodeck.pickAndPushFiles(serial, '/sdcard/Download')
              }}
            >
              <Upload className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.hideDock}
              onClick={() => {
                if (sessionId) void window.mirrodeck.hideDockTemporarily(sessionId)
              }}
            >
              <PanelRightClose className="h-3.5 w-3.5" />
            </DockButton>

            <DockButton
              title={t.dock.close}
              danger
              onClick={() => {
                if (sessionId) void window.mirrodeck.stopSession(sessionId)
              }}
            >
              <X className="h-4 w-4" />
            </DockButton>

            <button
              type="button"
              onClick={handleCollapseToggle}
              title={t.dock.collapse}
              className="mt-0.5 flex h-4 w-8 items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <ChevronUp className="h-3 w-3" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  )
}
