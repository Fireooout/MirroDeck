import { useEffect, useState } from 'react'
import { QrCode, Wifi, Usb, RefreshCw, X, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react'
import { useAppStore } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Badge, Button } from '../components/ui'

type Tab = 'qr' | 'code' | 'saved'

export function WirelessModal() {
  const open = useAppStore((s) => s.wirelessModalOpen)
  const setOpen = useAppStore((s) => s.setWirelessModalOpen)
  const wirelessState = useAppStore((s) => s.wirelessState)
  const devices = useAppStore((s) => s.devices)
  const settings = useAppStore((s) => s.settings)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t } = useI18n()

  const [tab, setTab] = useState<Tab>('qr')
  const [pairEndpoint, setPairEndpoint] = useState('')
  const [pairCode, setPairCode] = useState('')
  const [manualEndpoint, setManualEndpoint] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    if (tab === 'qr') {
      void window.mirrodeck.startWirelessQr()
    }
    return () => {
      void window.mirrodeck.stopWirelessQr()
    }
  }, [open, tab])

  if (!open) return null

  const usbDevices = devices.filter((d) => d.connectionType === 'usb' && d.state === 'device')
  const savedDevices = settings?.savedWirelessDevices ?? []

  const handleClose = () => {
    void window.mirrodeck.stopWirelessQr()
    setOpen(false)
  }

  const handlePairCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pairEndpoint.trim() || !pairCode.trim()) return
    setBusy(true)
    try {
      const res = await window.mirrodeck.pairWithCode(pairEndpoint, pairCode)
      pushToast(res.success ? 'success' : 'error', res.message)
      if (res.success) {
        setPairCode('')
        handleClose()
      }
    } finally {
      setBusy(false)
    }
  }

  const handleManualConnect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualEndpoint.trim()) return
    setBusy(true)
    try {
      const res = await window.mirrodeck.connectWireless(manualEndpoint)
      pushToast(res.success ? 'success' : 'error', res.message)
      if (res.success) handleClose()
    } finally {
      setBusy(false)
    }
  }

  const handleUsbToWifi = async (serial: string) => {
    setBusy(true)
    try {
      const res = await window.mirrodeck.enableTcpIpFromUsb(serial)
      pushToast(res.success ? 'success' : 'error', res.message)
      if (res.success) handleClose()
    } finally {
      setBusy(false)
    }
  }

  const handleReconnectSaved = async (endpoint: string, model: string) => {
    setBusy(true)
    try {
      const res = await window.mirrodeck.connectWireless(endpoint, model)
      pushToast(res.success ? 'success' : 'error', res.message)
      if (res.success) handleClose()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-[520px] rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] shadow-[var(--shadow-overlay)] overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[var(--border-hairline)] px-6 py-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
              {t.wireless.title}
            </h2>
            <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
              {t.wireless.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-6 py-2">
          {(
            [
              { id: 'qr', label: t.wireless.tabQr, icon: <QrCode className="h-3.5 w-3.5" /> },
              { id: 'code', label: t.wireless.tabCode, icon: <Wifi className="h-3.5 w-3.5" /> },
              { id: 'saved', label: t.wireless.tabSaved, icon: <Usb className="h-3.5 w-3.5" /> }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium transition-all cursor-pointer ${
                tab === item.id
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-6">
          {tab === 'qr' ? (
            <div className="flex flex-col items-center text-center">
              <div className="rounded-2xl border border-[var(--border-hairline)] bg-white p-3 shadow-sm">
                {wirelessState.qrDataUrl ? (
                  <img
                    src={wirelessState.qrDataUrl}
                    alt="ADB Wireless QR"
                    className="h-52 w-52 rounded-lg"
                  />
                ) : (
                  <div className="flex h-52 w-52 items-center justify-center text-slate-400">
                    <RefreshCw className="h-6 w-6 animate-spin" />
                  </div>
                )}
              </div>

              <div className="mt-4">
                {wirelessState.phase === 'connected' ? (
                  <Badge tone="success">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t.wireless.qrConnected} {wirelessState.connectedSerial}
                  </Badge>
                ) : wirelessState.phase === 'error' ? (
                  <Badge tone="danger">
                    <AlertCircle className="h-3.5 w-3.5" />
                    {t.wireless.qrError}: {wirelessState.message}
                  </Badge>
                ) : wirelessState.phase === 'pairing' ? (
                  <Badge tone="accent">
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    {t.wireless.qrPairing}
                  </Badge>
                ) : wirelessState.phase === 'connecting' ? (
                  <Badge tone="accent">
                    <RefreshCw className="h-3 w-3 animate-spin" />
                    {t.wireless.qrConnecting}
                  </Badge>
                ) : (
                  <Badge tone="neutral">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] animate-pulse" />
                    {t.wireless.qrWaiting}
                  </Badge>
                )}
              </div>

              <div className="mt-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-4 py-3 text-[12px] text-[var(--text-secondary)]">
                <div className="font-medium text-[var(--text-primary)]">
                  {t.wireless.qrHintTitle}
                </div>
                <div className="mt-1">{t.wireless.qrHintStep}</div>
              </div>

              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => void window.mirrodeck.startWirelessQr()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t.wireless.refreshQr}
              </Button>
            </div>
          ) : tab === 'code' ? (
            <div className="space-y-5">
              <form onSubmit={handlePairCode} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {t.wireless.hostPortLabel}
                  </span>
                  <input
                    value={pairEndpoint}
                    onChange={(e) => setPairEndpoint(e.target.value)}
                    placeholder={t.wireless.hostPortPlaceholder}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] font-mono-tech text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                    {t.wireless.pairCodeLabel}
                  </span>
                  <input
                    value={pairCode}
                    onChange={(e) => setPairCode(e.target.value)}
                    placeholder={t.wireless.pairCodePlaceholder}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] font-mono-tech tracking-widest text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                </label>
                <Button type="submit" variant="primary" className="w-full" disabled={busy}>
                  {t.wireless.pairBtn}
                </Button>
              </form>

              <div className="border-t border-[var(--border-hairline)] pt-4">
                <div className="mb-2 text-[12px] font-medium text-[var(--text-secondary)]">
                  {t.wireless.manualConnectTitle}
                </div>
                <form onSubmit={handleManualConnect} className="flex gap-2">
                  <input
                    value={manualEndpoint}
                    onChange={(e) => setManualEndpoint(e.target.value)}
                    placeholder={t.wireless.manualConnectPlaceholder}
                    className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] font-mono-tech text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  <Button type="submit" variant="secondary" disabled={busy}>
                    {t.wireless.connectBtn}
                  </Button>
                </form>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div>
                <h3 className="mb-2 text-[12.5px] font-semibold text-[var(--text-primary)]">
                  {t.wireless.usbConvertTitle}
                </h3>
                {usbDevices.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] px-4 py-4 text-center text-[12px] text-[var(--text-muted)]">
                    {t.wireless.usbConvertEmpty}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {usbDevices.map((dev) => (
                      <div
                        key={dev.serial}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5"
                      >
                        <div>
                          <div className="text-[13px] font-medium text-[var(--text-primary)]">
                            {dev.model}
                          </div>
                          <div className="text-[11px] font-mono-tech text-[var(--text-muted)]">
                            {dev.ipAddress ?? dev.serial}
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={busy}
                          onClick={() => void handleUsbToWifi(dev.serial)}
                        >
                          <Wifi className="h-3.5 w-3.5" />
                          {t.wireless.usbConvertBtn}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2 text-[12.5px] font-semibold text-[var(--text-primary)]">
                  {t.wireless.savedTitle}
                </h3>
                {savedDevices.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--border-hairline)] px-4 py-4 text-center text-[12px] text-[var(--text-muted)]">
                    {t.wireless.savedEmpty}
                  </p>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {savedDevices.map((item) => (
                      <div
                        key={item.endpoint}
                        className="flex items-center justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5"
                      >
                        <div>
                          <div className="text-[13px] font-medium text-[var(--text-primary)]">
                            {item.model}
                          </div>
                          <div className="text-[11px] font-mono-tech text-[var(--text-muted)]">
                            {item.endpoint}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void handleReconnectSaved(item.endpoint, item.model)}
                          >
                            {t.wireless.connectBtn}
                          </Button>
                          <button
                            type="button"
                            onClick={() => void window.mirrodeck.removeSavedWireless(item.endpoint)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
