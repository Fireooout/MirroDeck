import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Folder,
  File,
  FileArchive,
  Upload,
  Download,
  FolderPlus,
  Trash2,
  Pencil,
  Package,
  RefreshCw,
  Search,
  ChevronRight,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  X,
  Check,
  Minus
} from 'lucide-react'
import type { RemoteFileEntry } from '@shared/types'
import {
  computeRowSelection,
  getSelectAllState,
  summarizeSelection
} from '@shared/file-selection'
import { useAppStore, formatBytes } from '../stores/app-store'
import { useI18n } from '../i18n'
import { Button, DeviceSelectorPill, EmptyState } from '../components/ui'

const QUICK_PATHS = [
  { key: 'quickStorage', path: '/sdcard' },
  { key: 'quickDownload', path: '/sdcard/Download' },
  { key: 'quickCamera', path: '/sdcard/DCIM/Camera' },
  { key: 'quickScreenshots', path: '/sdcard/Pictures/Screenshots' },
  { key: 'quickDocuments', path: '/sdcard/Documents' }
] as const

export function FileManagerView() {
  const devices = useAppStore((s) => s.devices)
  const selectedSerial = useAppStore((s) => s.selectedSerial)
  const setSelectedSerial = useAppStore((s) => s.setSelectedSerial)
  const transfers = useAppStore((s) => s.transfers)
  const clearCompletedTransfers = useAppStore((s) => s.clearCompletedTransfers)
  const pushToast = useAppStore((s) => s.pushToast)
  const { t, f } = useI18n()

  const [currentPath, setCurrentPath] = useState('/sdcard')
  const [entries, setEntries] = useState<RemoteFileEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [dragOver, setDragOver] = useState(false)
  const [promptMode, setPromptMode] = useState<
    null | { kind: 'mkdir' } | { kind: 'rename'; entry: RemoteFileEntry }
  >(null)
  const [promptValue, setPromptValue] = useState('')
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set())
  const [selectionAnchor, setSelectionAnchor] = useState<string | null>(null)
  const [busyBatch, setBusyBatch] = useState(false)

  const onlineDevices = devices.filter((d) => d.state === 'device')
  const activeSerial =
    selectedSerial && onlineDevices.some((d) => d.serial === selectedSerial)
      ? selectedSerial
      : (onlineDevices[0]?.serial ?? null)

  const loadDir = useCallback(
    async (serial: string, path: string, preserveSelection = false) => {
      setLoading(true)
      try {
        const list = await window.mirrodeck.listFiles(serial, path)
        setEntries(list)
        setCurrentPath(path)
        if (!preserveSelection) {
          setSelectedPaths(new Set())
          setSelectionAnchor(null)
        } else {
          const valid = new Set(list.map((e) => e.path))
          setSelectedPaths((prev) => {
            const next = new Set<string>()
            for (const p of prev) {
              if (valid.has(p)) next.add(p)
            }
            return next
          })
          setSelectionAnchor((prev) => (prev && valid.has(prev) ? prev : null))
        }
      } catch (err) {
        pushToast('error', err instanceof Error ? err.message : String(err))
      } finally {
        setLoading(false)
      }
    },
    [pushToast]
  )

  useEffect(() => {
    if (activeSerial) {
      void loadDir(activeSerial, '/sdcard')
    } else {
      setEntries([])
      setSelectedPaths(new Set())
      setSelectionAnchor(null)
    }
  }, [activeSerial, loadDir])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((e) => e.name.toLowerCase().includes(q))
  }, [entries, query])

  const visiblePaths = useMemo(() => filtered.map((e) => e.path), [filtered])
  const selectAllState = useMemo(
    () => getSelectAllState(visiblePaths, selectedPaths),
    [visiblePaths, selectedPaths]
  )
  const selectedEntries = useMemo(
    () => entries.filter((e) => selectedPaths.has(e.path)),
    [entries, selectedPaths]
  )
  const selectionSummary = useMemo(
    () => summarizeSelection(entries, selectedPaths),
    [entries, selectedPaths]
  )

  const clearSelection = useCallback(() => {
    setSelectedPaths(new Set())
    setSelectionAnchor(null)
  }, [])

  const handleToggleSelectAll = () => {
    if (selectAllState === 'all') {
      clearSelection()
    } else {
      setSelectedPaths(new Set(visiblePaths))
      setSelectionAnchor(visiblePaths[0] ?? null)
    }
  }

  const handleRowSelect = (
    path: string,
    modifiers: { ctrlOrMeta?: boolean; shift?: boolean; checkbox?: boolean }
  ) => {
    const next = computeRowSelection(visiblePaths, selectedPaths, selectionAnchor, path, modifiers)
    setSelectedPaths(next.selected)
    setSelectionAnchor(next.anchor)
  }

  const breadcrumbs = useMemo(() => {
    const parts = currentPath.split('/').filter(Boolean)
    const items: Array<{ label: string; path: string }> = [{ label: '/', path: '/' }]
    let acc = ''
    for (const p of parts) {
      acc += `/${p}`
      items.push({ label: p, path: acc })
    }
    return items
  }, [currentPath])

  const handleUpload = async () => {
    if (!activeSerial) return
    try {
      const count = await window.mirrodeck.pickAndPushFiles(activeSerial, currentPath)
      if (count > 0) {
        pushToast('success', f(t.files.uploadedCount, { count }))
        void loadDir(activeSerial, currentPath)
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleInstallApk = async () => {
    if (!activeSerial) return
    const results = await window.mirrodeck.pickAndInstallApks(activeSerial)
    if (results.length > 0) {
      const ok = results.filter((r) => r.success).length
      pushToast(
        ok === results.length ? 'success' : 'warning',
        f(t.files.installedSummary, { ok, total: results.length })
      )
    }
  }

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    if (!activeSerial) return
    const fileList = Array.from(e.dataTransfer.files)
    const paths = fileList
      .map((file) => window.mirrodeck.getPathForFile(file))
      .filter(Boolean)
    if (paths.length === 0) return

    const apks = paths.filter((p) => p.toLowerCase().endsWith('.apk'))
    const regular = paths.filter((p) => !p.toLowerCase().endsWith('.apk'))

    try {
      if (apks.length > 0) {
        const res = await window.mirrodeck.installApks(activeSerial, apks)
        const ok = res.filter((r) => r.success).length
        pushToast(
          ok === res.length ? 'success' : 'warning',
          f(t.files.installedSummary, { ok, total: res.length })
        )
      }
      if (regular.length > 0) {
        const count = await window.mirrodeck.pushPaths(activeSerial, regular, currentPath)
        pushToast('success', f(t.files.uploadedCount, { count }))
        void loadDir(activeSerial, currentPath)
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handlePull = async (entry: RemoteFileEntry) => {
    if (!activeSerial) return
    try {
      if (entry.isDirectory || entry.isSymlink) {
        const res = await window.mirrodeck.pullEntries(activeSerial, [
          { path: entry.path, name: entry.name, isDirectory: true }
        ])
        if (!res) return
        if (res.failed.length === 0) {
          pushToast('success', f(t.files.batchDownloadDone, { count: res.succeeded }))
        } else {
          pushToast(
            'warning',
            f(t.files.batchDownloadPartial, { ok: res.succeeded, fail: res.failed.length })
          )
        }
        return
      }
      const saved = await window.mirrodeck.pullFile(activeSerial, entry.path, entry.name)
      if (saved) pushToast('success', `${t.files.download}: ${entry.name}`)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleBatchDownload = async () => {
    if (!activeSerial || selectedEntries.length === 0 || busyBatch) return
    setBusyBatch(true)
    try {
      const targets = selectedEntries.map((e) => ({
        path: e.path,
        name: e.name,
        isDirectory: e.isDirectory || e.isSymlink
      }))
      const res = await window.mirrodeck.pullEntries(activeSerial, targets)
      if (!res) return
      if (res.failed.length === 0) {
        pushToast('success', f(t.files.batchDownloadDone, { count: res.succeeded }))
      } else {
        pushToast(
          'warning',
          f(t.files.batchDownloadPartial, { ok: res.succeeded, fail: res.failed.length })
        )
      }
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusyBatch(false)
    }
  }

  const handleDelete = async (entry: RemoteFileEntry) => {
    if (!activeSerial) return
    if (!window.confirm(f(t.files.deleteConfirm, { name: entry.name }))) return
    try {
      await window.mirrodeck.deleteEntry(activeSerial, entry.path)
      void loadDir(activeSerial, currentPath, true)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  const handleBatchDelete = useCallback(async () => {
    if (!activeSerial || selectedEntries.length === 0 || busyBatch) return
    if (!window.confirm(f(t.files.batchDeleteConfirm, { count: selectedEntries.length }))) return
    setBusyBatch(true)
    try {
      const res = await window.mirrodeck.deleteEntries(
        activeSerial,
        selectedEntries.map((e) => e.path)
      )
      if (res.failed.length === 0) {
        pushToast('success', f(t.files.batchDeleteDone, { count: res.deleted }))
      } else {
        pushToast(
          'warning',
          f(t.files.batchDeletePartial, { ok: res.deleted, fail: res.failed.length })
        )
      }
      clearSelection()
      void loadDir(activeSerial, currentPath)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    } finally {
      setBusyBatch(false)
    }
  }, [activeSerial, busyBatch, clearSelection, currentPath, f, loadDir, pushToast, selectedEntries, t.files])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (promptMode) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        if (visiblePaths.length === 0) return
        e.preventDefault()
        setSelectedPaths(new Set(visiblePaths))
        setSelectionAnchor(visiblePaths[0] ?? null)
      } else if (e.key === 'Escape') {
        if (selectedPaths.size > 0) {
          clearSelection()
        }
      } else if (e.key === 'Delete') {
        if (selectedEntries.length > 0 && !busyBatch) {
          e.preventDefault()
          void handleBatchDelete()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busyBatch, clearSelection, handleBatchDelete, promptMode, selectedEntries.length, selectedPaths.size, visiblePaths])

  const handlePromptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeSerial || !promptMode || !promptValue.trim()) return
    const name = promptValue.trim()
    try {
      if (promptMode.kind === 'mkdir') {
        const target = currentPath === '/' ? `/${name}` : `${currentPath}/${name}`
        await window.mirrodeck.createDirectory(activeSerial, target)
      } else {
        const parent = promptMode.entry.path.split('/').slice(0, -1).join('/') || '/'
        const target = parent === '/' ? `/${name}` : `${parent}/${name}`
        await window.mirrodeck.renameEntry(activeSerial, promptMode.entry.path, target)
      }
      setPromptMode(null)
      setPromptValue('')
      void loadDir(activeSerial, currentPath)
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault()
        if (activeSerial) setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragOver(false)
      }}
      onDrop={handleDrop}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div>
          <h1 className="text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
            {t.files.title}
          </h1>
          <p className="mt-1 text-[13px] text-[var(--text-secondary)]">{t.files.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <DeviceSelectorPill
            devices={devices}
            selectedSerial={activeSerial}
            onSelect={setSelectedSerial}
          />
          {activeSerial ? (
            <>
              <Button variant="secondary" size="sm" onClick={() => void handleInstallApk()}>
                <Package className="h-3.5 w-3.5" />
                {t.files.installApk}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPromptMode({ kind: 'mkdir' })
                  setPromptValue('')
                }}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                {t.files.newFolder}
              </Button>
              <Button variant="primary" size="sm" onClick={() => void handleUpload()}>
                <Upload className="h-3.5 w-3.5" />
                {t.files.upload}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {!activeSerial ? (
        <EmptyState icon={<Smartphone className="h-6 w-6" />} title={t.common.noDeviceSelected} />
      ) : (
        <>
          {/* Quick Folders + Search */}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {QUICK_PATHS.map((qp) => {
                const active = currentPath === qp.path
                return (
                  <button
                    key={qp.path}
                    type="button"
                    onClick={() => void loadDir(activeSerial, qp.path)}
                    className={`rounded-lg border px-2.5 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.files[qp.key]}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.common.search}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-2.5 text-[12px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void loadDir(activeSerial, currentPath)}
                disabled={loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {/* Breadcrumb */}
          <div className="mb-3 flex items-center gap-1 overflow-x-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px]">
            {breadcrumbs.map((crumb, idx) => (
              <div key={crumb.path} className="flex items-center gap-1 shrink-0">
                {idx > 0 ? <ChevronRight className="h-3 w-3 text-[var(--text-muted)]" /> : null}
                <button
                  type="button"
                  onClick={() => void loadDir(activeSerial, crumb.path)}
                  className={`rounded px-1.5 py-0.5 font-mono-tech cursor-pointer transition-colors ${
                    idx === breadcrumbs.length - 1
                      ? 'font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {crumb.label}
                </button>
              </div>
            ))}
          </div>

          {/* Batch Action Bar */}
          {selectionSummary.totalCount > 0 ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3.5 py-2 text-[12px]">
              <div className="flex items-center gap-2 font-medium text-[var(--accent)]">
                <span>
                  {selectionSummary.fileCount > 0
                    ? f(t.files.selectedWithSize, {
                        count: selectionSummary.totalCount,
                        size: formatBytes(selectionSummary.totalFileBytes)
                      })
                    : f(t.files.selectedCount, { count: selectionSummary.totalCount })}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={busyBatch}
                  onClick={() => void handleBatchDownload()}
                >
                  <Download className="h-3.5 w-3.5" />
                  {t.files.batchDownload}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busyBatch}
                  onClick={() => void handleBatchDelete()}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t.files.batchDelete}
                </Button>
                <button
                  type="button"
                  onClick={clearSelection}
                  title={t.files.clearSelection}
                  className="ml-1 rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          {/* Table */}
          <div className="card-surface flex-1 overflow-hidden rounded-xl flex flex-col select-none">
            <div className="grid grid-cols-[36px_1fr_100px_140px_112px] items-center border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <button
                type="button"
                title={t.files.selectAll}
                onClick={handleToggleSelectAll}
                className={`flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer ${
                  selectAllState !== 'none'
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)]'
                }`}
              >
                {selectAllState === 'all' ? (
                  <Check className="h-3 w-3 stroke-[3]" />
                ) : selectAllState === 'partial' ? (
                  <Minus className="h-3 w-3 stroke-[3]" />
                ) : null}
              </button>
              <span title={t.files.multiSelectHint}>{t.files.nameCol}</span>
              <span className="text-right">{t.files.sizeCol}</span>
              <span className="text-right">{t.files.modifiedCol}</span>
              <span className="text-right">{t.files.actionsCol}</span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border-hairline)]">
              {loading && entries.length === 0 ? (
                <div className="flex h-36 items-center justify-center text-[13px] text-[var(--text-muted)]">
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin text-[var(--accent)]" />
                  {t.common.loading}
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex h-36 items-center justify-center text-[13px] text-[var(--text-muted)]">
                  {t.files.emptyDir}
                </div>
              ) : (
                filtered.map((entry) => {
                  const isDirLike = entry.isDirectory || entry.isSymlink
                  const isApk = !isDirLike && entry.name.toLowerCase().endsWith('.apk')
                  const isSelected = selectedPaths.has(entry.path)
                  return (
                    <div
                      key={entry.path}
                      onClick={(e) =>
                        handleRowSelect(entry.path, {
                          ctrlOrMeta: e.ctrlKey || e.metaKey,
                          shift: e.shiftKey
                        })
                      }
                      onDoubleClick={() => {
                        if (isDirLike) void loadDir(activeSerial, entry.path)
                      }}
                      className={`group grid grid-cols-[36px_1fr_100px_140px_112px] items-center px-4 py-2.5 text-[12.5px] transition-colors cursor-default ${
                        isSelected
                          ? 'bg-[var(--accent-soft)]/70 hover:bg-[var(--accent-soft)]'
                          : 'hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRowSelect(entry.path, {
                            checkbox: true,
                            shift: e.shiftKey
                          })
                        }}
                        className={`flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] opacity-70 group-hover:opacity-100 hover:border-[var(--accent)]'
                        }`}
                      >
                        {isSelected ? <Check className="h-3 w-3 stroke-[3]" /> : null}
                      </button>
                      <div className="flex items-center gap-2.5 min-w-0">
                        {isDirLike ? (
                          <Folder className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                        ) : isApk ? (
                          <FileArchive className="h-4 w-4 shrink-0 text-[var(--warning)]" />
                        ) : (
                          <File className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span className="truncate text-[var(--text-primary)]">{entry.name}</span>
                      </div>
                      <span className="text-right text-[var(--text-secondary)] tabular-nums">
                        {isDirLike ? '—' : formatBytes(entry.size)}
                      </span>
                      <span className="text-right font-mono-tech text-[11px] text-[var(--text-muted)] tabular-nums">
                        {entry.modified}
                      </span>
                      <div
                        className="flex items-center justify-end gap-1 opacity-75 group-hover:opacity-100"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => void handlePull(entry)}
                          title={isDirLike ? t.files.downloadFolder : t.files.download}
                          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--accent)] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPromptMode({ kind: 'rename', entry })
                            setPromptValue(entry.name)
                          }}
                          title={t.common.rename}
                          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(entry)}
                          title={t.common.delete}
                          className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Transfer queue tray */}
          {transfers.length > 0 ? (
            <div className="mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[11.5px]">
                <span className="font-semibold text-[var(--text-secondary)]">
                  {t.files.transfers} ({transfers.length})
                </span>
                <button
                  type="button"
                  onClick={clearCompletedTransfers}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {t.files.clearCompleted}
                </button>
              </div>
              <div className="space-y-1.5 max-h-24 overflow-y-auto">
                {transfers.slice(0, 4).map((tr) => (
                  <div key={tr.id} className="flex items-center gap-3 text-[12px]">
                    {tr.status === 'completed' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                    ) : tr.status === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--danger)]" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
                    )}
                    <span className="w-44 truncate text-[var(--text-primary)]">{tr.fileName}</span>
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          tr.status === 'error'
                            ? 'bg-[var(--danger)]'
                            : tr.status === 'completed'
                              ? 'bg-[var(--success)]'
                              : 'bg-[var(--accent)]'
                        }`}
                        style={{ width: `${tr.status === 'completed' ? 100 : tr.percent}%` }}
                      />
                    </div>
                    <span className="w-10 text-right tabular-nums text-[var(--text-muted)]">
                      {tr.status === 'error' ? 'ERR' : `${tr.percent}%`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}

      {/* Drag & drop overlay */}
      {dragOver ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[var(--accent)]/12 backdrop-blur-[2px]">
          <div className="rounded-2xl border-2 border-dashed border-[var(--accent)] bg-[var(--bg-elevated)]/95 px-10 py-8 text-center shadow-[var(--shadow-overlay)]">
            <Upload className="mx-auto mb-3 h-8 w-8 text-[var(--accent)]" />
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t.files.dropHint}
            </div>
          </div>
        </div>
      ) : null}

      {/* Inline Mkdir / Rename Modal */}
      {promptMode ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handlePromptSubmit}
            className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-overlay)]"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                {promptMode.kind === 'mkdir' ? t.files.folderNamePrompt : t.files.renamePrompt}
              </h3>
              <button
                type="button"
                onClick={() => setPromptMode(null)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              autoFocus
              value={promptValue}
              onChange={(e) => setPromptValue(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setPromptMode(null)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" variant="primary" size="sm">
                {t.common.confirm}
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  )
}
