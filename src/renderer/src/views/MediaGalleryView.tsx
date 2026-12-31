import { useMemo, useState } from 'react'
import {
  Images,
  Camera,
  Film,
  Copy,
  FolderOpen,
  ExternalLink,
  Trash2,
  Play
} from 'lucide-react'
import { useAppStore, formatBytes, formatDuration } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Badge, Button, EmptyState } from '../components/ui'

type MediaFilter = 'all' | 'screenshot' | 'recording'

export function MediaGalleryView() {
  const media = useAppStore((s) => s.media)
  const devices = useAppStore((s) => s.devices)
  const selectedSerial = useAppStore((s) => s.selectedSerial)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t, f } = useI18n()

  const [filter, setFilter] = useState<MediaFilter>('all')

  const onlineDevices = devices.filter((d) => d.state === 'device')
  const activeSerial =
    selectedSerial && onlineDevices.some((d) => d.serial === selectedSerial)
      ? selectedSerial
      : (onlineDevices[0]?.serial ?? null)

  const filtered = useMemo(() => {
    if (filter === 'all') return media
    return media.filter((m) => m.kind === filter)
  }, [media, filter])

  const handleCapture = async () => {
    if (!activeSerial) return
    try {
      await window.mirrodeck.captureScreenshot(activeSerial)
      pushToast('success', t.devices.screenshotSaved)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleCopy = async (id: string) => {
    try {
      await window.mirrodeck.copyScreenshot(id)
      pushToast('success', t.media.copiedImage)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(f(t.media.deleteConfirm, { name }))) return
    await window.mirrodeck.deleteMedia(id)
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
            {t.media.title}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.media.subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void window.mirrodeck.openMediaFolder('screenshot')}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {t.media.openScreenshotsDir}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void window.mirrodeck.openMediaFolder('recording')}
          >
            <FolderOpen className="h-3.5 w-3.5" />
            {t.media.openRecordingsDir}
          </Button>
          {activeSerial ? (
            <Button variant="primary" size="sm" onClick={() => void handleCapture()}>
              <Camera className="h-3.5 w-3.5" />
              {t.media.captureNow}
            </Button>
          ) : null}
        </div>
      </div>

      {/* Filter pills */}
      <div className="mb-4 flex items-center gap-2">
        <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
          {(
            [
              { id: 'all', label: t.common.all },
              { id: 'screenshot', label: t.media.screenshots },
              { id: 'recording', label: t.media.recordings }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-medium cursor-pointer transition-all ${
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

      <div className="flex-1 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Images className="h-6 w-6" />}
            title={t.media.emptyTitle}
            subtitle={t.media.emptySubtitle}
          />
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pb-6">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="card-surface group overflow-hidden rounded-xl flex flex-col"
              >
                {/* Preview */}
                <div
                  className="relative aspect-[4/3] w-full overflow-hidden bg-[var(--bg-subtle)] cursor-pointer flex items-center justify-center"
                  onClick={() => void window.mirrodeck.openMedia(item.id)}
                >
                  {item.kind === 'screenshot' ? (
                    <img
                      src={item.mediaUrl}
                      alt={item.fileName}
                      className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-[var(--text-secondary)]">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      </div>
                      <span className="text-xs font-mono-tech tabular-nums">
                        {item.durationSec ? formatDuration(item.durationSec) : 'MP4'}
                      </span>
                    </div>
                  )}

                  <div className="absolute left-2 top-2">
                    <Badge tone={item.kind === 'screenshot' ? 'accent' : 'danger'}>
                      {item.kind === 'screenshot' ? (
                        <Camera className="h-3 w-3" />
                      ) : (
                        <Film className="h-3 w-3" />
                      )}
                      {item.kind === 'screenshot' ? t.media.screenshots : t.media.recordings}
                    </Badge>
                  </div>
                </div>

                {/* Meta & actions */}
                <div className="p-3 space-y-2">
                  <div>
                    <div className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                      {item.deviceModel}
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>{new Date(item.createdAt).toLocaleString()}</span>
                      <span>{formatBytes(item.sizeBytes)}</span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--border-hairline)] pt-2">
                    <div className="flex items-center gap-1">
                      {item.kind === 'screenshot' ? (
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.id)}
                          title={t.media.copyImage}
                          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => void window.mirrodeck.openMedia(item.id)}
                        title={t.common.open}
                        className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void window.mirrodeck.revealMedia(item.id)}
                        title={t.common.revealInFolder}
                        className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <FolderOpen className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDelete(item.id, item.fileName)}
                      title={t.common.delete}
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
