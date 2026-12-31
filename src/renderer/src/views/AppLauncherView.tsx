import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Search,
  RefreshCw,
  Star,
  ExternalLink,
  Smartphone,
  LayoutGrid,
  Monitor
} from 'lucide-react'
import type { AndroidAppInfo } from '@shared/types'
import { VIRTUAL_DISPLAY_SIZE_PRESETS } from '@shared/presets'
import { useAppStore } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Button, DeviceSelectorPill, EmptyState } from '../components/ui'

type AppFilter = 'favorites' | 'user' | 'all' | 'system'

const GRADIENTS = [
  'from-indigo-500 to-violet-500',
  'from-sky-500 to-blue-600',
  'from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-500',
  'from-rose-500 to-pink-600',
  'from-cyan-500 to-indigo-500'
]

function gradientForPackage(pkg: string): string {
  let hash = 0
  for (let i = 0; i < pkg.length; i++) hash = (hash * 31 + pkg.charCodeAt(i)) | 0
  return GRADIENTS[Math.abs(hash) % GRADIENTS.length]
}

export function AppLauncherView() {
  const devices = useAppStore((s) => s.devices)
  const selectedSerial = useAppStore((s) => s.selectedSerial)
  const setSelectedSerial = useAppStore((s) => s.setSelectedSerial)
  const settings = useAppStore((s) => s.settings)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t, f } = useI18n()

  const [apps, setApps] = useState<AndroidAppInfo[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<AppFilter>('user')

  const onlineDevices = devices.filter((d) => d.state === 'device')
  const activeSerial =
    selectedSerial && onlineDevices.some((d) => d.serial === selectedSerial)
      ? selectedSerial
      : (onlineDevices[0]?.serial ?? null)

  const vd = settings?.virtualDisplayDefaults
  const favoriteMap = settings?.favoriteApps
  const favorites = useMemo(
    () => (activeSerial ? (favoriteMap?.[activeSerial] ?? []) : []),
    [activeSerial, favoriteMap]
  )

  const loadApps = useCallback(async (serial: string) => {
    setLoading(true)
    try {
      const list = await window.mirrodeck.listApps(serial)
      setApps(list)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [pushToast])

  useEffect(() => {
    if (activeSerial) {
      void loadApps(activeSerial)
    } else {
      setApps([])
    }
  }, [activeSerial, loadApps])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return apps.filter((app) => {
      if (filter === 'favorites' && !favorites.includes(app.packageName)) return false
      if (filter === 'user' && app.isSystem) return false
      if (filter === 'system' && !app.isSystem) return false
      if (!q) return true
      return (
        app.label.toLowerCase().includes(q) || app.packageName.toLowerCase().includes(q)
      )
    })
  }, [apps, favorites, filter, query])

  const handleLaunch = async (app: AndroidAppInfo) => {
    if (!activeSerial) return
    try {
      await window.mirrodeck.startVirtualApp(activeSerial, app)
      pushToast('success', f(t.apps.launched, { name: app.label }))
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const updateVd = async (patch: Record<string, unknown>) => {
    if (!vd) return
    await window.mirrodeck.updateSettings({
      virtualDisplayDefaults: { ...vd, ...patch }
    })
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
            {t.apps.title}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.apps.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <DeviceSelectorPill
            devices={devices}
            selectedSerial={activeSerial}
            onSelect={setSelectedSerial}
          />
          {activeSerial ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => void loadApps(activeSerial)}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              {t.common.refresh}
            </Button>
          ) : null}
        </div>
      </div>

      {!activeSerial ? (
        <EmptyState icon={<Smartphone className="h-6 w-6" />} title={t.common.noDeviceSelected} />
      ) : (
        <>
          {/* Virtual Display Control Bar */}
          {vd ? (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
              <div className="flex flex-wrap items-center gap-3 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
                  <Monitor className="h-3.5 w-3.5 text-[var(--accent)]" />
                  {f(t.apps.appCount, { count: filtered.length })}
                </span>
                <div className="h-3.5 w-px bg-[var(--border-hairline)]" />
                <select
                  value={
                    vd.useNativeDisplay ||
                    !VIRTUAL_DISPLAY_SIZE_PRESETS.some(
                      (p) => !p.useNativeDisplay && `${p.width}x${p.height}` === `${vd.width}x${vd.height}`
                    )
                      ? 'native'
                      : `${vd.width}x${vd.height}`
                  }
                  title={t.apps.sizePresetTip}
                  onChange={(e) => {
                    if (e.target.value === 'native') {
                      void updateVd({ useNativeDisplay: true, flexDisplay: false })
                      return
                    }
                    const preset = VIRTUAL_DISPLAY_SIZE_PRESETS.find(
                      (p) => !p.useNativeDisplay && `${p.width}x${p.height}` === e.target.value
                    )
                    if (preset) {
                      void updateVd({
                        useNativeDisplay: false,
                        width: preset.width,
                        height: preset.height,
                        dpi: preset.dpi
                      })
                    }
                  }}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-1 text-[12px] text-[var(--text-primary)] tabular-nums"
                >
                  <option value="native">{t.apps.sizeNative}</option>
                  <option value="1080x1920">{t.apps.sizePhone}</option>
                  <option value="1024x768">{t.apps.sizeDesktop}</option>
                  <option value="1280x800">{t.apps.sizeTablet}</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                {(
                  [
                    {
                      key: 'flexDisplay',
                      label: t.apps.flexDisplay,
                      tip: t.apps.flexDisplayTip,
                      val: vd.flexDisplay && !vd.useNativeDisplay
                    },
                    {
                      key: 'preserveOnClose',
                      label: t.apps.preserveOnClose,
                      tip: t.apps.preserveOnCloseTip,
                      val: vd.preserveOnClose
                    },
                    {
                      key: 'desktopMode',
                      label: t.apps.desktopMode,
                      tip: t.apps.desktopModeTip,
                      val: vd.desktopMode
                    },
                    {
                      key: 'forceRestartApp',
                      label: t.apps.forceRestart,
                      tip: t.apps.forceRestartTip,
                      val: vd.forceRestartApp
                    }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    title={opt.tip}
                    onClick={() => {
                      if (opt.key === 'flexDisplay') {
                        if (!opt.val && vd.useNativeDisplay) {
                          const desktop = VIRTUAL_DISPLAY_SIZE_PRESETS.find((p) => p.id === 'desktop')
                          void updateVd({
                            useNativeDisplay: false,
                            width: desktop?.width ?? 1024,
                            height: desktop?.height ?? 768,
                            dpi: desktop?.dpi ?? 180,
                            flexDisplay: true
                          })
                          return
                        }
                        void updateVd({ flexDisplay: !opt.val })
                        return
                      }
                      void updateVd({ [opt.key]: !opt.val })
                    }}
                    className={`rounded-md border px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                      opt.val
                        ? 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {/* Search & filter row */}
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.apps.searchPlaceholder}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  { id: 'favorites', label: t.common.favorites },
                  { id: 'user', label: t.common.user },
                  { id: 'all', label: t.common.all },
                  { id: 'system', label: t.common.system }
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer transition-all ${
                    filter === tab.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            {loading && apps.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center gap-2 text-[13px] text-[var(--text-secondary)]">
                <RefreshCw className="h-5 w-5 animate-spin text-[var(--accent)]" />
                {t.apps.loadingApps}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={<LayoutGrid className="h-6 w-6" />} title={t.apps.empty} />
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 pb-4">
                {filtered.map((app) => {
                  const isFav = favorites.includes(app.packageName)
                  const initial = (app.label || app.packageName).slice(0, 1).toUpperCase()
                  return (
                    <div
                      key={app.packageName}
                      className="card-surface group relative flex items-center gap-3 rounded-xl p-3.5 transition-all hover:border-[var(--accent)]/40 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      onClick={() => void handleLaunch(app)}
                    >
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${gradientForPackage(
                          app.packageName
                        )} text-[15px] font-bold text-white shadow-sm`}
                      >
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                          {app.label}
                        </div>
                        <div className="truncate text-[11px] font-mono-tech text-[var(--text-muted)]">
                          {app.packageName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            void window.mirrodeck.toggleFavoriteApp(activeSerial, app.packageName)
                          }}
                          title={isFav ? t.apps.unfavorite : t.apps.favorite}
                          className={`rounded-md p-1 transition-colors cursor-pointer ${
                            isFav
                              ? 'text-[var(--warning)]'
                              : 'text-[var(--text-muted)] opacity-0 group-hover:opacity-100 hover:text-[var(--warning)]'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${isFav ? 'fill-current' : ''}`} />
                        </button>
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 group-hover:text-[var(--accent)] transition-opacity" />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
