import { useState } from 'react'
import {
  Smartphone,
  Wifi,
  Usb,
  BatteryCharging,
  Battery,
  Play,
  Square,
  SlidersHorizontal,
  Camera,
  Circle,
  LayoutGrid,
  FolderOpen,
  RefreshCw,
  AlertTriangle,
  X,
  PanelRight,
  Monitor,
  Volume2,
  Cpu
} from 'lucide-react'
import type {
  DeviceInfo,
  MirrorOptions,
  MirrorPresetId,
  MirrorSession,
  VideoCodec,
  AudioCodec,
  AudioSource
} from '@shared/types'
import { MIRROR_PRESETS, resolveMirrorOptions } from '@shared/presets'
import { useAppStore, formatDuration } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Badge, Button, ToggleSwitch } from '../components/ui'

const PRESET_ORDER: Array<Exclude<MirrorPresetId, 'custom'>> = [
  'balanced',
  'ultra',
  'power-saver',
  'audio-only'
]

export function DeviceHubView() {
  const devices = useAppStore((s) => s.devices)
  const sessions = useAppStore((s) => s.sessions)
  const settings = useAppStore((s) => s.settings)
  const engineStatus = useAppStore((s) => s.engineStatus)
  const refreshDevices = useAppStore((s) => s.refreshDevices)
  const setRoute = useAppStore((s) => s.setRoute)
  const setSelectedSerial = useAppStore((s) => s.setSelectedSerial)
  const setWirelessModalOpen = useAppStore((s) => s.setWirelessModalOpen)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t, f } = useI18n()

  const [refreshing, setRefreshing] = useState(false)
  const [drawerSerial, setDrawerSerial] = useState<string | null>(null)
  const [startingSerial, setStartingSerial] = useState<string | null>(null)

  const handleRefresh = async () => {
    setRefreshing(true)
    try {
      await refreshDevices()
    } finally {
      setRefreshing(false)
    }
  }

  const handleStartMirror = async (device: DeviceInfo) => {
    setStartingSerial(device.serial)
    try {
      await window.mirrodeck.startMirror(device.serial)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setStartingSerial(null)
    }
  }

  const handleStopDeviceSessions = async (deviceSessions: MirrorSession[]) => {
    await Promise.all(deviceSessions.map((s) => window.mirrodeck.stopSession(s.id)))
  }

  const handlePresetChange = async (serial: string, presetId: MirrorPresetId) => {
    await window.mirrodeck.updateDeviceOverride(serial, presetId)
  }

  const handleScreenshot = async (serial: string) => {
    try {
      await window.mirrodeck.captureScreenshot(serial)
      pushToast('success', t.devices.screenshotSaved)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleToggleRecording = async (serial: string, isRecording: boolean) => {
    try {
      if (isRecording) {
        const item = await window.mirrodeck.stopRecording(serial)
        if (item) pushToast('success', t.devices.recordingStopped)
      } else {
        await window.mirrodeck.startRecording(serial, true)
        pushToast('info', t.devices.recordingStarted)
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleToWireless = async (serial: string) => {
    const res = await window.mirrodeck.enableTcpIpFromUsb(serial)
    pushToast(res.success ? 'success' : 'error', res.message)
  }

  const drawerDevice = drawerSerial ? devices.find((d) => d.serial === drawerSerial) ?? null : null
  const drawerOptions =
    drawerDevice && settings ? resolveMirrorOptions(settings, drawerDevice.serial) : null

  const updateDrawerField = async <K extends keyof MirrorOptions>(
    field: K,
    value: MirrorOptions[K]
  ) => {
    if (!drawerDevice || !settings) return
    const currentPreset = settings.devicePresets[drawerDevice.serial] ?? settings.defaultPreset
    await window.mirrodeck.updateDeviceOverride(drawerDevice.serial, currentPreset, {
      [field]: value
    })
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Page Header */}
      <div className="flex items-start justify-between gap-4 pb-5">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
            {t.devices.title}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.devices.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          {sessions.length > 0 ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => void window.mirrodeck.stopAllSessions()}
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              {t.devices.stopAll} ({sessions.length})
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => setWirelessModalOpen(true)}>
            <Wifi className="h-3.5 w-3.5" />
            {t.devices.wirelessBtn}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {t.common.refresh}
          </Button>
        </div>
      </div>

      {/* Engine missing warning */}
      {engineStatus && !engineStatus.ready ? (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[var(--warning)]/30 bg-[var(--warning-soft)] px-4 py-3 text-[12.5px]">
          <div className="flex items-center gap-2.5 text-[var(--warning)]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <div>
              <div className="font-semibold">{t.devices.engineMissingTitle}</div>
              <div className="text-[var(--text-secondary)]">{t.devices.engineMissingDesc}</div>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => setRoute('settings')}>
            {t.devices.goSettings}
          </Button>
        </div>
      ) : null}

      {/* Device List or Empty State */}
      <div className="flex-1 overflow-y-auto pr-1 space-y-4">
        {devices.length === 0 ? (
          <div className="space-y-4">
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/60 px-8 py-12 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7C8CFF]/20 via-[#5E6AD2]/15 to-[#8B5CF6]/20 border border-[var(--accent)]/25 text-[var(--accent)]">
                <Smartphone className="h-7 w-7" />
              </div>
              <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                {t.devices.emptyTitle}
              </h2>
              <p className="mt-1.5 max-w-md text-[13px] text-[var(--text-secondary)]">
                {t.devices.emptySubtitle}
              </p>
              <div className="mt-6 flex items-center gap-2.5">
                <Button variant="primary" onClick={() => setWirelessModalOpen(true)}>
                  <Wifi className="h-4 w-4" />
                  {t.devices.wirelessBtn}
                </Button>
                <Button variant="secondary" onClick={handleRefresh}>
                  <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                  {t.common.refresh}
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { title: t.devices.guideStep1Title, desc: t.devices.guideStep1Desc },
                { title: t.devices.guideStep2Title, desc: t.devices.guideStep2Desc },
                { title: t.devices.guideStep3Title, desc: t.devices.guideStep3Desc }
              ].map((step) => (
                <div
                  key={step.title}
                  className="card-surface rounded-xl p-4"
                >
                  <div className="text-[13px] font-semibold text-[var(--text-primary)]">
                    {step.title}
                  </div>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                    {step.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          devices.map((device) => {
            const devSessions = sessions.filter((s) => s.serial === device.serial)
            const screenSession = devSessions.find((s) => s.kind !== 'virtual-app')
            const isRecording = devSessions.some((s) => s.isRecording)
            const recElapsed = devSessions.find((s) => s.isRecording)?.recordingElapsedSec ?? 0
            const activePreset =
              settings?.devicePresets[device.serial] ?? settings?.defaultPreset ?? 'balanced'
            const isReady = device.state === 'device'
            const hasCustomOverride = Boolean(
              settings?.deviceOverrides[device.serial] &&
                Object.keys(settings.deviceOverrides[device.serial]).length > 0
            )

            return (
              <div
                key={device.serial}
                className="card-surface rounded-2xl p-5 transition-colors hover:border-[var(--border-strong)]"
              >
                {/* Top row: identity + primary action */}
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4 min-w-0">
                    <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#636EE0]/18 to-[#8B5CF6]/12 border border-[var(--accent)]/20 text-[var(--accent)]">
                      <Smartphone className="h-6 w-6" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--bg-surface)] ${
                          isReady ? 'bg-[var(--success)]' : 'bg-[var(--warning)]'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-[16px] font-semibold tracking-tight text-[var(--text-primary)] truncate">
                          {device.model}
                        </h2>
                        <Badge tone={device.connectionType === 'wifi' ? 'accent' : 'success'}>
                          {device.connectionType === 'wifi' ? (
                            <Wifi className="h-3 w-3" />
                          ) : (
                            <Usb className="h-3 w-3" />
                          )}
                          {device.connectionType === 'wifi' ? t.common.wifi : t.common.usb}
                        </Badge>
                        {!isReady ? (
                          <Badge tone="warning">{device.state}</Badge>
                        ) : null}
                        {devSessions.length > 0 ? (
                          <Badge tone="accent">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                            {t.common.active} ({devSessions.length})
                          </Badge>
                        ) : null}
                        {isRecording ? (
                          <Badge tone="danger">
                            <span className="h-1.5 w-1.5 rounded-full bg-[var(--danger)] animate-pulse" />
                            {t.common.recording} {formatDuration(recElapsed)}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--text-secondary)] tabular-nums">
                        {device.manufacturer ? (
                          <span className="capitalize">{device.manufacturer}</span>
                        ) : null}
                        {device.androidVersion ? <span>Android {device.androidVersion}</span> : null}
                        {device.screenWidth && device.screenHeight ? (
                          <span>
                            {device.screenWidth}×{device.screenHeight}
                          </span>
                        ) : null}
                        {device.batteryLevel !== null ? (
                          <span className="inline-flex items-center gap-1">
                            {device.isCharging ? (
                              <BatteryCharging className="h-3.5 w-3.5 text-[var(--success)]" />
                            ) : (
                              <Battery className="h-3.5 w-3.5" />
                            )}
                            {device.batteryLevel}%
                          </span>
                        ) : null}
                        <span className="font-mono-tech text-[11px] text-[var(--text-muted)]">
                          {device.serial}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Primary CTA */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setDrawerSerial(device.serial)}
                      disabled={!isReady}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      {t.devices.advanced}
                      {hasCustomOverride ? (
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                      ) : null}
                    </Button>
                    {screenSession ? (
                      <Button
                        variant="danger"
                        onClick={() => void handleStopDeviceSessions([screenSession])}
                      >
                        <Square className="h-3.5 w-3.5 fill-current" />
                        {t.devices.stopMirror}
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        disabled={!isReady || !engineStatus?.ready || startingSerial === device.serial}
                        onClick={() => void handleStartMirror(device)}
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {t.devices.startMirror}
                      </Button>
                    )}
                  </div>
                </div>

                {!isReady ? (
                  <div className="mt-4 rounded-xl border border-[var(--warning)]/25 bg-[var(--warning-soft)] px-3.5 py-2.5 text-[12.5px] text-[var(--warning)]">
                    {t.devices.unauthorizedHint}
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
                    {/* Preset segmented control */}
                    <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-1">
                      {PRESET_ORDER.map((presetId) => {
                        const active = activePreset === presetId
                        const desc = t.presets[`${presetId}Desc` as keyof typeof t.presets]
                        return (
                          <button
                            key={presetId}
                            type="button"
                            title={desc}
                            onClick={() => void handlePresetChange(device.serial, presetId)}
                            className={`rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all cursor-pointer ${
                              active
                                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-sm'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                            }`}
                          >
                            {t.presets[presetId]}
                          </button>
                        )
                      })}
                    </div>

                    {/* Quick tools */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void handleScreenshot(device.serial)}
                      >
                        <Camera className="h-3.5 w-3.5" />
                        {t.devices.screenshot}
                      </Button>
                      <Button
                        variant={isRecording ? 'danger' : 'ghost'}
                        size="sm"
                        onClick={() => void handleToggleRecording(device.serial, isRecording)}
                      >
                        <Circle
                          className={`h-3.5 w-3.5 ${isRecording ? 'fill-current animate-pulse' : ''}`}
                        />
                        {isRecording ? t.devices.stopRecord : t.devices.record}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedSerial(device.serial)
                          setRoute('apps')
                        }}
                      >
                        <LayoutGrid className="h-3.5 w-3.5" />
                        {t.devices.openApps}
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSelectedSerial(device.serial)
                          setRoute('files')
                        }}
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                        {t.devices.openFiles}
                      </Button>
                      {device.connectionType === 'usb' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleToWireless(device.serial)}
                        >
                          <Wifi className="h-3.5 w-3.5" />
                          {t.devices.toWireless}
                        </Button>
                      ) : null}
                      {screenSession && screenSession.kind !== 'audio' ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void window.mirrodeck.setDockVisible(
                              screenSession.id,
                              !screenSession.dockVisible
                            )
                          }
                        >
                          <PanelRight className="h-3.5 w-3.5" />
                          {t.devices.dockToggle}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* Active virtual display app windows */}
                {devSessions.filter((s) => s.kind === 'virtual-app').length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {devSessions
                      .filter((s) => s.kind === 'virtual-app')
                      .map((vs) => (
                        <div
                          key={vs.id}
                          className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11.5px]"
                        >
                          <Monitor className="h-3 w-3 text-[var(--accent)]" />
                          <span className="font-medium text-[var(--text-primary)]">
                            {vs.appName ?? vs.appPackage}
                          </span>
                          <button
                            type="button"
                            onClick={() => void window.mirrodeck.stopSession(vs.id)}
                            className="text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                  </div>
                ) : null}
              </div>
            )
          })
        )}

        {/* Active preset quick legend */}
        {devices.length > 0 ? (
          <div className="flex flex-wrap items-center gap-4 px-1 pt-1 text-[11.5px] text-[var(--text-muted)]">
            {PRESET_ORDER.map((id) => (
              <span key={id}>
                <strong className="font-medium text-[var(--text-secondary)]">
                  {t.presets[id]}
                </strong>{' '}
                · {t.presets[`${id}Desc` as keyof typeof t.presets]}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Advanced Options Slide-over Drawer */}
      {drawerDevice && drawerOptions ? (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/45 backdrop-blur-[2px]">
          <div
            className="flex-1"
            onClick={() => setDrawerSerial(null)}
          />
          <div className="flex h-full w-[400px] max-w-[92vw] flex-col border-l border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)]">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
              <div>
                <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {t.devices.advancedTitle}
                </h3>
                <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                  {drawerDevice.model} · {f('{serial}', { serial: drawerDevice.serial })}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerSerial(null)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
              {/* Video */}
              <section className="space-y-3">
                <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Cpu className="h-3.5 w-3.5" />
                  {t.devices.videoSection}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-[12px] text-[var(--text-secondary)]">{t.devices.codec}</span>
                    <select
                      value={drawerOptions.videoCodec}
                      onChange={(e) =>
                        void updateDrawerField('videoCodec', e.target.value as VideoCodec)
                      }
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                    >
                      <option value="h264">H.264</option>
                      <option value="h265">H.265 (HEVC)</option>
                      <option value="av1">AV1</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      {t.devices.bitrate} (Mbps)
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={64}
                      value={drawerOptions.videoBitRateMbps}
                      onChange={(e) =>
                        void updateDrawerField(
                          'videoBitRateMbps',
                          Math.max(1, Math.min(64, Number(e.target.value) || 8))
                        )
                      }
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      {t.devices.maxSize}
                    </span>
                    <select
                      value={drawerOptions.maxSize}
                      onChange={(e) => void updateDrawerField('maxSize', Number(e.target.value))}
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] tabular-nums"
                    >
                      <option value={0}>{t.devices.nativeRes}</option>
                      <option value={1080}>1080 px</option>
                      <option value={1280}>1280 px</option>
                      <option value={1600}>1600 px</option>
                      <option value={1920}>1920 px</option>
                      <option value={2560}>2560 px</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[12px] text-[var(--text-secondary)]">
                      {t.devices.maxFps}
                    </span>
                    <select
                      value={drawerOptions.maxFps}
                      onChange={(e) => void updateDrawerField('maxFps', Number(e.target.value))}
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] tabular-nums"
                    >
                      <option value={30}>30 fps</option>
                      <option value={60}>60 fps</option>
                      <option value={90}>90 fps</option>
                      <option value={120}>120 fps</option>
                      <option value={144}>144 fps</option>
                    </select>
                  </label>
                </div>
              </section>

              {/* Audio */}
              <section className="space-y-2 border-t border-[var(--border-hairline)] pt-4">
                <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Volume2 className="h-3.5 w-3.5" />
                  {t.devices.audioSection}
                </div>
                <ToggleSwitch
                  checked={!drawerOptions.noAudio}
                  onChange={(v) => void updateDrawerField('noAudio', !v)}
                  label={t.devices.enableAudio}
                />
                {!drawerOptions.noAudio ? (
                  <div className="space-y-2.5 pt-1">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          {t.devices.audioSource}
                        </span>
                        <select
                          value={drawerOptions.audioSource}
                          onChange={(e) =>
                            void updateDrawerField('audioSource', e.target.value as AudioSource)
                          }
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                        >
                          <option value="output">{t.devices.audioOutput}</option>
                          <option value="playback">{t.devices.audioPlayback}</option>
                          <option value="mic">{t.devices.audioMic}</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[12px] text-[var(--text-secondary)]">
                          {t.devices.audioCodec}
                        </span>
                        <select
                          value={drawerOptions.audioCodec}
                          onChange={(e) =>
                            void updateDrawerField('audioCodec', e.target.value as AudioCodec)
                          }
                          className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)]"
                        >
                          <option value="opus">Opus</option>
                          <option value="aac">AAC</option>
                          <option value="flac">FLAC</option>
                          <option value="raw">RAW PCM</option>
                        </select>
                      </label>
                    </div>
                    <ToggleSwitch
                      checked={drawerOptions.audioDup}
                      onChange={(v) => void updateDrawerField('audioDup', v)}
                      label={t.devices.audioDup}
                    />
                  </div>
                ) : null}
              </section>

              {/* Behavior */}
              <section className="space-y-1 border-t border-[var(--border-hairline)] pt-4">
                <div className="mb-1 flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <Monitor className="h-3.5 w-3.5" />
                  {t.devices.behaviorSection}
                </div>
                <ToggleSwitch
                  checked={drawerOptions.turnScreenOff}
                  onChange={(v) => void updateDrawerField('turnScreenOff', v)}
                  label={t.devices.turnScreenOff}
                />
                <ToggleSwitch
                  checked={drawerOptions.stayAwake}
                  onChange={(v) => void updateDrawerField('stayAwake', v)}
                  label={t.devices.stayAwake}
                />
                <ToggleSwitch
                  checked={drawerOptions.powerOffOnClose}
                  onChange={(v) => void updateDrawerField('powerOffOnClose', v)}
                  label={t.devices.powerOffOnClose}
                />
                <ToggleSwitch
                  checked={drawerOptions.alwaysOnTop}
                  onChange={(v) => void updateDrawerField('alwaysOnTop', v)}
                  label={t.devices.alwaysOnTop}
                />
                <ToggleSwitch
                  checked={drawerOptions.windowBorderless}
                  onChange={(v) => void updateDrawerField('windowBorderless', v)}
                  label={t.devices.windowBorderless}
                />
                <ToggleSwitch
                  checked={drawerOptions.showTouches}
                  onChange={(v) => void updateDrawerField('showTouches', v)}
                  label={t.devices.showTouches}
                />
                <ToggleSwitch
                  checked={drawerOptions.uhidKeyboard}
                  onChange={(v) => void updateDrawerField('uhidKeyboard', v)}
                  label={t.devices.uhidKeyboard}
                />
                <ToggleSwitch
                  checked={drawerOptions.uhidMouse}
                  onChange={(v) => void updateDrawerField('uhidMouse', v)}
                  label={t.devices.uhidMouse}
                />
                <ToggleSwitch
                  checked={!drawerOptions.disableClipboardSync}
                  onChange={(v) => void updateDrawerField('disableClipboardSync', !v)}
                  label={t.devices.clipboardSync}
                />
              </section>
            </div>

            <div className="flex items-center justify-between border-t border-[var(--border-hairline)] px-5 py-3.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  const preset =
                    settings?.devicePresets[drawerDevice.serial] ??
                    settings?.defaultPreset ??
                    'balanced'
                  const basePreset = preset === 'custom' ? 'balanced' : preset
                  void window.mirrodeck.updateDeviceOverride(
                    drawerDevice.serial,
                    basePreset,
                    MIRROR_PRESETS[basePreset]
                  )
                }}
              >
                {t.devices.resetPreset}
              </Button>
              <Button variant="primary" size="sm" onClick={() => setDrawerSerial(null)}>
                {t.common.confirm}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
