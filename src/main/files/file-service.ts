import crypto from 'node:crypto'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { dialog, type BrowserWindow } from 'electron'
import type {
  ApkInstallResult,
  BatchDeleteResult,
  BatchPullResult,
  PullEntryTarget,
  RemoteFileEntry,
  TransferProgressEvent
} from '@shared/types'
import type { AdbService } from '../adb/adb-service'
import {
  normalizeRemotePath,
  parseAdbTransferProgress,
  parseLsLaOutput
} from '../adb/parsers'

const PROTECTED_ROOTS = new Set([
  '/',
  '/system',
  '/vendor',
  '/product',
  '/data',
  '/proc',
  '/dev',
  '/sys',
  '/sdcard',
  '/storage',
  '/storage/emulated',
  '/storage/emulated/0'
])

function quoteSh(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}

export class FileManagerService {
  private readonly progressListeners = new Set<(evt: TransferProgressEvent) => void>()

  constructor(private readonly adbService: AdbService) {}

  onTransferProgress(cb: (evt: TransferProgressEvent) => void): () => void {
    this.progressListeners.add(cb)
    return () => this.progressListeners.delete(cb)
  }

  private emitProgress(evt: TransferProgressEvent): void {
    for (const cb of this.progressListeners) cb(evt)
  }

  async listDirectory(serial: string, remotePath: string): Promise<RemoteFileEntry[]> {
    const normalized = normalizeRemotePath(remotePath)
    // Append trailing '/' so Android symlinked roots (e.g. /sdcard -> /storage/self/primary)
    // are dereferenced into directory listings instead of echoing the symlink entry itself.
    const lsTarget = normalized === '/' ? '/' : `${normalized}/`
    const output = await this.adbService.runAdb(
      ['-s', serial, 'shell', `ls -la ${quoteSh(lsTarget)}`],
      10000
    )
    return parseLsLaOutput(output, normalized)
  }

  async createDirectory(serial: string, remotePath: string): Promise<void> {
    const normalized = normalizeRemotePath(remotePath)
    await this.adbService.runAdb(['-s', serial, 'shell', `mkdir -p ${quoteSh(normalized)}`], 8000)
  }

  async renameEntry(serial: string, oldPath: string, newPath: string): Promise<void> {
    const normOld = normalizeRemotePath(oldPath)
    const normNew = normalizeRemotePath(newPath)
    if (PROTECTED_ROOTS.has(normOld)) {
      throw new Error(`Refusing to rename protected path: ${normOld}`)
    }
    await this.adbService.runAdb(
      ['-s', serial, 'shell', `mv ${quoteSh(normOld)} ${quoteSh(normNew)}`],
      8000
    )
  }

  async deleteEntry(serial: string, remotePath: string): Promise<void> {
    const normalized = normalizeRemotePath(remotePath)
    if (PROTECTED_ROOTS.has(normalized)) {
      throw new Error(`Refusing to delete protected path: ${normalized}`)
    }
    await this.adbService.runAdb(['-s', serial, 'shell', `rm -rf ${quoteSh(normalized)}`], 12000)
  }

  async deleteEntries(serial: string, remotePaths: string[]): Promise<BatchDeleteResult> {
    let deleted = 0
    const failed: Array<{ path: string; error: string }> = []
    for (const remotePath of remotePaths) {
      try {
        await this.deleteEntry(serial, remotePath)
        deleted++
      } catch (err) {
        failed.push({
          path: remotePath,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }
    return { deleted, failed }
  }

  private async runTransferWithProgress(
    serial: string,
    direction: 'push' | 'pull',
    localPath: string,
    remotePath: string,
    fileName: string
  ): Promise<void> {
    const adbPath = this.adbService.getAdbPath()
    const id = crypto.randomUUID()
    const args =
      direction === 'push'
        ? ['-s', serial, 'push', '-p', localPath, remotePath]
        : ['-s', serial, 'pull', '-p', remotePath, localPath]

    this.emitProgress({
      id,
      serial,
      direction,
      fileName,
      remotePath,
      localPath,
      percent: 0,
      status: 'running',
      updatedAt: Date.now()
    })

    await new Promise<void>((resolve, reject) => {
      const child = spawn(adbPath, args, { windowsHide: true })
      let stderrBuf = ''

      const handleChunk = (chunk: Buffer) => {
        const text = chunk.toString('utf8')
        const pct = parseAdbTransferProgress(text)
        if (pct !== null) {
          this.emitProgress({
            id,
            serial,
            direction,
            fileName,
            remotePath,
            localPath,
            percent: pct,
            status: 'running',
            updatedAt: Date.now()
          })
        }
      }

      child.stdout?.on('data', handleChunk)
      child.stderr?.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString('utf8')
        handleChunk(chunk)
      })

      child.on('exit', (code) => {
        if (code === 0) {
          this.emitProgress({
            id,
            serial,
            direction,
            fileName,
            remotePath,
            localPath,
            percent: 100,
            status: 'completed',
            updatedAt: Date.now()
          })
          resolve()
        } else {
          const message = stderrBuf.trim() || `adb ${direction} exited with code ${code}`
          this.emitProgress({
            id,
            serial,
            direction,
            fileName,
            remotePath,
            localPath,
            percent: 0,
            status: 'error',
            error: message,
            updatedAt: Date.now()
          })
          reject(new Error(message))
        }
      })

      child.on('error', (err) => {
        this.emitProgress({
          id,
          serial,
          direction,
          fileName,
          remotePath,
          localPath,
          percent: 0,
          status: 'error',
          error: err.message,
          updatedAt: Date.now()
        })
        reject(err)
      })
    })
  }

  async pushPaths(serial: string, localPaths: string[], remoteDir: string): Promise<number> {
    const normalizedDir = normalizeRemotePath(remoteDir)
    let count = 0
    for (const localPath of localPaths) {
      const fileName = path.basename(localPath)
      const target = normalizedDir === '/' ? `/${fileName}` : `${normalizedDir}/${fileName}`
      await this.runTransferWithProgress(serial, 'push', localPath, target, fileName)
      count++
    }
    return count
  }

  async pickAndPushFiles(
    win: BrowserWindow | null,
    serial: string,
    remoteDir: string
  ): Promise<number> {
    const result = win
      ? await dialog.showOpenDialog(win, {
          properties: ['openFile', 'multiSelections']
        })
      : await dialog.showOpenDialog({
          properties: ['openFile', 'multiSelections']
        })
    if (result.canceled || result.filePaths.length === 0) return 0
    return this.pushPaths(serial, result.filePaths, remoteDir)
  }

  async pullFile(
    win: BrowserWindow | null,
    serial: string,
    remotePath: string,
    fileName: string
  ): Promise<string | null> {
    const opts = { defaultPath: fileName }
    const result = win
      ? await dialog.showSaveDialog(win, opts)
      : await dialog.showSaveDialog(opts)
    if (result.canceled || !result.filePath) return null
    await this.runTransferWithProgress(serial, 'pull', result.filePath, remotePath, fileName)
    return result.filePath
  }

  async pullEntries(
    win: BrowserWindow | null,
    serial: string,
    entries: PullEntryTarget[]
  ): Promise<BatchPullResult | null> {
    if (entries.length === 0) return null
    const opts: Electron.OpenDialogOptions = {
      properties: ['openDirectory', 'createDirectory']
    }
    const result = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts)
    if (result.canceled || result.filePaths.length === 0) return null

    const targetDir = result.filePaths[0]
    let succeeded = 0
    const failed: Array<{ name: string; error: string }> = []

    for (const entry of entries) {
      try {
        await this.runTransferWithProgress(
          serial,
          'pull',
          targetDir,
          normalizeRemotePath(entry.path),
          entry.name
        )
        succeeded++
      } catch (err) {
        failed.push({
          name: entry.name,
          error: err instanceof Error ? err.message : String(err)
        })
      }
    }

    return { targetDir, succeeded, failed }
  }

  async installApks(serial: string, localApkPaths: string[]): Promise<ApkInstallResult[]> {
    const results: ApkInstallResult[] = []
    for (const localPath of localApkPaths) {
      const fileName = path.basename(localPath)
      const id = crypto.randomUUID()
      this.emitProgress({
        id,
        serial,
        direction: 'apk',
        fileName,
        localPath,
        percent: 30,
        status: 'running',
        updatedAt: Date.now()
      })
      try {
        const out = await this.adbService.runAdb(['-s', serial, 'install', '-r', localPath], 120000)
        const success = /success/i.test(out)
        this.emitProgress({
          id,
          serial,
          direction: 'apk',
          fileName,
          localPath,
          percent: success ? 100 : 0,
          status: success ? 'completed' : 'error',
          error: success ? undefined : out.trim(),
          updatedAt: Date.now()
        })
        results.push({
          localPath,
          fileName,
          success,
          message: out.trim() || (success ? 'Success' : 'Install failed')
        })
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        this.emitProgress({
          id,
          serial,
          direction: 'apk',
          fileName,
          localPath,
          percent: 0,
          status: 'error',
          error: message,
          updatedAt: Date.now()
        })
        results.push({ localPath, fileName, success: false, message })
      }
    }
    return results
  }

  async pickAndInstallApks(win: BrowserWindow | null, serial: string): Promise<ApkInstallResult[]> {
    const opts: Electron.OpenDialogOptions = {
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: 'Android Package', extensions: ['apk'] }]
    }
    const result = win
      ? await dialog.showOpenDialog(win, opts)
      : await dialog.showOpenDialog(opts)
    if (result.canceled || result.filePaths.length === 0) return []
    return this.installApks(serial, result.filePaths)
  }
}
