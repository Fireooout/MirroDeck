import {
  Smartphone,
  LayoutGrid,
  FolderOpen,
  Images,
  Settings,
  Wifi
} from 'lucide-react'
import { useAppStore, type NavRoute } from '../stores/app-store'
import { useI18n } from '../i18n'

export function Sidebar() {
  const route = useAppStore((s) => s.route)
  const setRoute = useAppStore((s) => s.setRoute)
  const devices = useAppStore((s) => s.devices)
  const sessions = useAppStore((s) => s.sessions)
  const engineStatus = useAppStore((s) => s.engineStatus)
  const setWirelessModalOpen = useAppStore((s) => s.setWirelessModalOpen)
  const { t } = useI18n()

  const onlineCount = devices.filter((d) => d.state === 'device').length

  const navItems: Array<{ id: NavRoute; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'devices',
      label: t.nav.devices,
      icon: <Smartphone className="h-4 w-4" />,
      badge: onlineCount > 0 ? onlineCount : undefined
    },
    { id: 'apps', label: t.nav.apps, icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'files', label: t.nav.files, icon: <FolderOpen className="h-4 w-4" /> },
    { id: 'media', label: t.nav.media, icon: <Images className="h-4 w-4" /> },
    { id: 'settings', label: t.nav.settings, icon: <Settings className="h-4 w-4" /> }
  ]

  return (
    <aside className="flex w-[212px] shrink-0 flex-col justify-between border-r border-[var(--border-hairline)] bg-[var(--bg-sidebar)] p-3">
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setWirelessModalOpen(true)}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--accent)]/25 bg-[var(--accent-soft)] px-3 py-2 text-[12.5px] font-medium text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white transition-all duration-150 cursor-pointer"
        >
          <Wifi className="h-3.5 w-3.5" />
          {t.devices.wirelessBtn}
        </button>

        <nav className="space-y-0.5">
          {navItems.map((item) => {
            const active = route === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoute(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all duration-100 cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] border border-[var(--border-hairline)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className={active ? 'text-[var(--accent)]' : ''}>{item.icon}</span>
                  {item.label}
                </span>
                {item.badge !== undefined ? (
                  <span className="rounded-full bg-[var(--success-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--success)] tabular-nums leading-none">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Bottom Engine & Session Status */}
      <div className="space-y-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]/70 p-2.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--text-muted)]">scrcpy engine</span>
          <span
            className={`inline-flex items-center gap-1 font-medium tabular-nums ${
              engineStatus?.ready ? 'text-[var(--success)]' : 'text-[var(--warning)]'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                engineStatus?.ready ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
              }`}
            />
            {engineStatus?.scrcpyVersion ?? '—'}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[var(--text-muted)]">{t.devices.activeSessions}</span>
          <span className="font-medium text-[var(--text-primary)] tabular-nums">
            {sessions.length}
          </span>
        </div>
      </div>
    </aside>
  )
}
