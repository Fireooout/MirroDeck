import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { app, clipboard, dialog, nativeImage, shell, type BrowserWindow } from 'electron'
import type { MediaItem } from '@shared/types'
import type { SettingsStore } from '../store/settings-store'
import type { AdbService } from '../adb/adb-service'

function sanitizeFileSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '_').replace(/^_+|_+$/g, '') || 'device'
}

function formatTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

export class MediaGalleryService {
  private readonly indexPath: string
  private items: MediaItem[] = []
  private readonly listeners = new Set<(items: MediaItem[]) => void>()

  constructor(
    private readonly settingsStore: SettingsStore,
    private readonly adbService: AdbService
  ) {
    this.indexPath = path.join(app.getPath('userData'), 'media-index.json')
    this.items = this.loadIndex()
  }

  onMediaChanged(cb: (items: MediaItem[]) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private emit(): void {
    const snapshot = this.listMedia()
    for (const cb of this.listeners) cb(snapshot)
  }

  private loadIndex(): MediaItem[] {
    if (!fs.existsSync(this.indexPath)) return []
    try {
      const parsed = JSON.parse(fs.readFileSync(this.indexPath, 'utf8')) as MediaItem[]
      return Array.isArray(parsed) ? parsed.filter((item) => fs.existsSync(item.filePath)) : []
    } catch {
      return []
    }
  }

  private persist(): void {
    fs.mkdirSync(path.dirname(this.indexPath), { recursive: true })
    const tmp = `${this.indexPath}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.items, null, 2), 'utf8')
    fs.renameSync(tmp, this.indexPath)
  }

  private buildMediaUrl(id: string): string {
    return `mirrodeck-media://item/${encodeURIComponent(id)}`
  }

  getItemFilePath(id: string): string | null {
    const found = this.items.find((i) => i.id === id)
    if (!found || !fs.existsSync(found.filePath)) return null
    const settings = this.settingsStore.get()
    const resolved = path.resolve(found.filePath)
    const allowedRoots = [
      path.resolve(settings.screenshotDir),
      path.resolve(settings.recordingDir)
    ]
    const isAllowed = allowedRoots.some((root) => resolved.startsWith(root + path.sep))
    return isAllowed ? resolved : null
  }

  listMedia(): MediaItem[] {
    const valid = this.items.filter((i) => fs.existsSync(i.filePath))
    if (valid.length !== this.items.length) {
      this.items = valid
      this.persist()
    }
    return [...this.items].sort((a, b) => b.createdAt - a.createdAt)
  }

  createRecordingPath(serial: string, deviceModel: string): string {
    const settings = this.settingsStore.get()
    fs.mkdirSync(settings.recordingDir, { recursive: true })
    const ext = settings.recordFormat === 'mkv' ? 'mkv' : 'mp4'
    const safeModel = sanitizeFileSegment(deviceModel || serial)
    const fileName = `MirroDeck_${safeModel}_${formatTimestamp(new Date())}.${ext}`
    return path.join(settings.recordingDir, fileName)
  }

  async captureScreenshot(serial: string): Promise<MediaItem> {
    const settings = this.settingsStore.get()
    fs.mkdirSync(settings.screenshotDir, { recursive: true })
    const device = this.adbService.getDevice(serial)
    const deviceModel = device?.model ?? serial
    const pngBuffer = await this.adbService.captureScreenshotPng(serial)

    const id = crypto.randomUUID()
    const fileName = `MirroDeck_${sanitizeFileSegment(deviceModel)}_${formatTimestamp(new Date())}.png`
    const filePath = path.join(settings.screenshotDir, fileName)
    fs.writeFileSync(filePath, pngBuffer)

    // Immediately copy to system clipboard
    try {
      const img = nativeImage.createFromBuffer(pngBuffer)
      if (!img.isEmpty()) clipboard.writeImage(img)
    } catch {
      // Non-fatal
    }

    const item: MediaItem = {
      id,
      kind: 'screenshot',
      fileName,
      filePath,
      mediaUrl: this.buildMediaUrl(id),
      serial,
      deviceModel,
      sizeBytes: pngBuffer.byteLength,
      createdAt: Date.now()
    }
    this.items.unshift(item)
    this.persist()
    this.emit()
    return item
  }

  registerRecording(
    filePath: string,
    serial: string,
    deviceModel: string,
    durationSec: number
  ): MediaItem | null {
    if (!fs.existsSync(filePath)) return null
    const stats = fs.statSync(filePath)
    if (stats.size === 0) return null

    const id = crypto.randomUUID()
    const item: MediaItem = {
      id,
      kind: 'recording',
      fileName: path.basename(filePath),
      filePath,
      mediaUrl: this.buildMediaUrl(id),
      serial,
      deviceModel,
      sizeBytes: stats.size,
      durationSec: Math.max(1, Math.round(durationSec)),
      createdAt: Date.now()
    }
    this.items.unshift(item)
    this.persist()
    this.emit()
    return item
  }

  copyScreenshot(id: string): void {
    const filePath = this.getItemFilePath(id)
    if (!filePath) throw new Error('Screenshot file not found')
    const img = nativeImage.createFromPath(filePath)
    if (img.isEmpty()) throw new Error('Failed to load screenshot image')
    clipboard.writeImage(img)
  }

  async openMedia(id: string): Promise<void> {
    const filePath = this.getItemFilePath(id)
    if (!filePath) throw new Error('Media file not found')
    await shell.openPath(filePath)
  }

  revealMedia(id: string): void {
    const filePath = this.getItemFilePath(id)
    if (!filePath) throw new Error('Media file not found')
    shell.showItemInFolder(filePath)
  }

  deleteMedia(id: string): void {
    const found = this.items.find((i) => i.id === id)
    if (!found) return
    const safePath = this.getItemFilePath(id)
    if (safePath && fs.existsSync(safePath)) {
      fs.rmSync(safePath, { force: true })
    }
    this.items = this.items.filter((i) => i.id !== id)
    this.persist()
    this.emit()
  }

  async openMediaFolder(kind: 'screenshot' | 'recording'): Promise<void> {
    const settings = this.settingsStore.get()
    const dir = kind === 'screenshot' ? settings.screenshotDir : settings.recordingDir
    fs.mkdirSync(dir, { recursive: true })
    await shell.openPath(dir)
  }

  async pickMediaFolder(
    win: BrowserWindow | null,
    kind: 'screenshot' | 'recording'
  ): Promise<string | null> {
    const settings = this.settingsStore.get()
    const current = kind === 'screenshot' ? settings.screenshotDir : settings.recordingDir
    const opts: Electron.OpenDialogOptions = {
      defaultPath: current,
      properties: ['openDirectory', 'createDirectory']
    }
    const result = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts)
    if (result.canceled || result.filePaths.length === 0) return null
    const chosen = result.filePaths[0]
    this.settingsStore.update(
      kind === 'screenshot' ? { screenshotDir: chosen } : { recordingDir: chosen }
    )
    return chosen
  }
}
