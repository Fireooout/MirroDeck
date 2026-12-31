import { useState } from 'react'
import {
  Palette,
  Cpu,
  FolderOpen,
  Sliders,
  RefreshCw,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Sun,
  Moon,
  Monitor
} from 'lucide-react'
import type {
  DockPlacement,
  LocaleCode,
  MirrorPresetId,
  RecordFormat,
  ThemeMode
} from '@shared/types'
import { useAppStore } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Badge, Button, ToggleSwitch } from '../components/ui'

export function SettingsView() {
  const settings = useAppStore((s) => s.settings)
  const engineStatus = useAppStore((s) => s.engineStatus)
  const setEngineStatus = useAppStore((s) => s.setEngineStatus)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t, f } = useI18n()

  const [checking, setChecking] = useState(false)

  if (!settings) return null

  const update = (patch: Partial<typeof settings>) => {
    void window.mirrodeck.updateSettings(patch)
  }

  const handleCheckUpdate = async () => {
    setChecking(true)
    try {
      const info = await window.mirrodeck.checkEngineUpdate()
      if (info.updateAvailable && info.latestVersion) {
        pushToast('info', f(t.settings.engineUpdateFound, { version: info.latestVersion }))
      } else {
        pushToast('success', t.settings.engineUpToDate)
      }
    } finally {
      setChecking(false)
    }
  }

  const handlePickEngineDir = async () => {
    const dir = await window.mirrodeck.pickCustomEngineDir()
    if (dir) {
      const status = await window.mirrodeck.getEngineStatus()
      setEngineStatus(status)
    }
  }

  const handleResetEngineDir = async () => {
    await window.mirrodeck.updateSettings({ customEngineDir: null })
    const status = await window.mirrodeck.getEngineStatus()
    setEngineStatus(status)
  }

  const engineSourceLabel =
    engineStatus?.source === 'custom'
      ? t.settings.engineSourceCustom
      : engineStatus?.source === 'system'
        ? t.settings.engineSourceSystem
        : t.settings.engineSourceBundled

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="pb-5">
        <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.settings.subtitle}</p>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 space-y-4 pb-8 max-w-3xl">
        {/* Appearance & Language */}
        <section className="card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
            <Palette className="h-4 w-4 text-[var(--accent)]" />
            {t.settings.appearanceSection}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1.35fr_1fr] gap-4">
            <div className="space-y-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">{t.settings.theme}</span>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
                {(
                  [
                    { id: 'system', label: t.settings.themeSystem, icon: <Monitor className="h-3.5 w-3.5" /> },
                    { id: 'light', label: t.settings.themeLight, icon: <Sun className="h-3.5 w-3.5" /> },
                    { id: 'dark', label: t.settings.themeDark, icon: <Moon className="h-3.5 w-3.5" /> }
                  ] as const
                ).map((item) => {
                  const active = settings.theme === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => update({ theme: item.id as ThemeMode })}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-all cursor-pointer ${
                        active
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-sm'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                      }`}
                    >
                      {item.icon}
                      <span className="truncate">{item.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            <label className="space-y-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">{t.settings.locale}</span>
              <select
                value={settings.locale}
                onChange={(e) => update({ locale: e.target.value as LocaleCode })}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
              >
                <option value="system">{t.settings.localeSystem}</option>
                <option value="zh-CN">简体中文</option>
                <option value="en-US">English</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-[12px] text-[var(--text-secondary)]">
              {t.settings.dockPlacement}
            </span>
            <select
              value={settings.dockPlacement}
              onChange={(e) => update({ dockPlacement: e.target.value as DockPlacement })}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
            >
              <option value="auto">{t.settings.dockAuto}</option>
              <option value="right">{t.settings.dockRight}</option>
              <option value="left">{t.settings.dockLeft}</option>
              <option value="disabled">{t.settings.dockDisabled}</option>
            </select>
          </label>

          <ToggleSwitch
            checked={settings.dockAutoHide}
            onChange={(v) => update({ dockAutoHide: v })}
            label={t.settings.dockAutoHide}
          />

          <ToggleSwitch
            checked={settings.closeToTray}
            onChange={(v) => update({ closeToTray: v })}
            label={t.settings.closeToTray}
          />
        </section>

        {/* Mirror Defaults */}
        <section className="card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
            <Sliders className="h-4 w-4 text-[var(--accent)]" />
            {t.settings.defaultsSection}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <label className="space-y-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">
                {t.settings.defaultPreset}
              </span>
              <select
                value={settings.defaultPreset}
                onChange={(e) => update({ defaultPreset: e.target.value as MirrorPresetId })}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
              >
                <option value="balanced">{t.presets.balanced}</option>
                <option value="ultra">{t.presets.ultra}</option>
                <option value="power-saver">{t.presets['power-saver']}</option>
                <option value="audio-only">{t.presets['audio-only']}</option>
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-[12px] text-[var(--text-secondary)]">
                {t.settings.recordFormat}
              </span>
              <select
                value={settings.recordFormat}
                onChange={(e) => update({ recordFormat: e.target.value as RecordFormat })}
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 text-[13px] text-[var(--text-primary)]"
              >
                <option value="mp4">MP4 (.mp4)</option>
                <option value="mkv">Matroska (.mkv)</option>
              </select>
            </label>
          </div>
        </section>

        {/* Storage */}
        <section className="card-surface rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
            <FolderOpen className="h-4 w-4 text-[var(--accent)]" />
            {t.settings.storageSection}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                {t.settings.screenshotDir}
              </div>
              <div className="truncate font-mono-tech text-[11.5px] text-[var(--text-primary)]">
                {settings.screenshotDir}
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void window.mirrodeck.pickMediaFolder('screenshot')}
            >
              {t.settings.chooseDir}
            </Button>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3.5 py-2.5">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-[var(--text-secondary)]">
                {t.settings.recordingDir}
              </div>
              <div className="truncate font-mono-tech text-[11.5px] text-[var(--text-primary)]">
                {settings.recordingDir}
              </div>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void window.mirrodeck.pickMediaFolder('recording')}
            >
              {t.settings.chooseDir}
            </Button>
          </div>
        </section>

        {/* Engine */}
        <section className="card-surface rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
              <Cpu className="h-4 w-4 text-[var(--accent)]" />
              {t.settings.engineSection}
            </div>
            {engineStatus?.ready ? (
              <Badge tone="success">
                <CheckCircle2 className="h-3 w-3" />
                {t.settings.engineStatusReady}
              </Badge>
            ) : (
              <Badge tone="warning">
                <AlertTriangle className="h-3 w-3" />
                {t.settings.engineStatusMissing}
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 text-[12px]">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[var(--text-muted)]">scrcpy</div>
              <div className="mt-1 font-mono-tech font-semibold text-[var(--text-primary)]">
                {engineStatus?.scrcpyVersion ?? '—'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[var(--text-muted)]">adb</div>
              <div className="mt-1 font-mono-tech font-semibold text-[var(--text-primary)]">
                {engineStatus?.adbVersion ?? '—'}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[var(--text-muted)]">Source</div>
              <div className="mt-1 font-medium text-[var(--text-primary)] truncate">
                {engineSourceLabel}
              </div>
            </div>
          </div>

          {engineStatus?.scrcpyPath ? (
            <div className="truncate rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2 font-mono-tech text-[11px] text-[var(--text-muted)]">
              {engineStatus.scrcpyPath}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={checking}
              onClick={() => void handleCheckUpdate()}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
              {checking ? t.settings.engineChecking : t.settings.engineCheckUpdate}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handlePickEngineDir()}>
              {t.settings.engineCustomDir}
            </Button>
            {settings.customEngineDir ? (
              <Button variant="ghost" size="sm" onClick={() => void handleResetEngineDir()}>
                {t.settings.engineResetBundled}
              </Button>
            ) : null}
          </div>
        </section>

        {/* About */}
        <section className="card-surface rounded-2xl p-5 space-y-3">
          <div className="text-[13px] font-semibold text-[var(--text-primary)]">
            {t.settings.aboutSection}
          </div>
          <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            {t.settings.aboutDesc}
          </p>
          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void window.mirrodeck.openExternal('https://github.com/Fireooout/MirroDeck')}
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t.settings.viewGithub}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                void window.mirrodeck.openExternal('https://github.com/Genymobile/scrcpy')
              }
            >
              <ExternalLink className="h-3.5 w-3.5" />
              {t.settings.viewScrcpy}
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}
