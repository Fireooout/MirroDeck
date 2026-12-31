import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { app } from 'electron'
import type { EngineStatus, EngineUpdateInfo } from '@shared/types'
import type { SettingsStore } from '../store/settings-store'

const execFileAsync = promisify(execFile)

function binaryName(base: string): string {
  return process.platform === 'win32' ? `${base}.exe` : base
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

export class EngineManager {
  private cachedStatus: EngineStatus | null = null

  constructor(private readonly settingsStore: SettingsStore) {}

  private getBundledTarget(): string {
    return `${process.platform}-${process.arch}`
  }

  private getCandidateDirs(): Array<{ source: 'custom' | 'bundled'; dir: string }> {
    const candidates: Array<{ source: 'custom' | 'bundled'; dir: string }> = []
    const customDir = this.settingsStore.get().customEngineDir
    if (customDir && fs.existsSync(customDir)) {
      candidates.push({ source: 'custom', dir: customDir })
    }
    if (app.isPackaged) {
      candidates.push({ source: 'bundled', dir: path.join(process.resourcesPath, 'engine') })
    } else {
      candidates.push({
        source: 'bundled',
        dir: path.join(process.cwd(), 'resources', 'engine', this.getBundledTarget())
      })
    }
    return candidates
  }

  private findInPath(bin: string): string | null {
    const pathEnv = process.env.PATH ?? ''
    const sep = process.platform === 'win32' ? ';' : ':'
    for (const segment of pathEnv.split(sep)) {
      if (!segment) continue
      const candidate = path.join(segment, bin)
      if (fs.existsSync(candidate)) {
        return candidate
      }
    }
    return null
  }

  resolvePaths(): {
    source: EngineStatus['source']
    scrcpyPath: string | null
    adbPath: string | null
  } {
    const scrcpyBin = binaryName('scrcpy')
    const adbBin = binaryName('adb')

    for (const cand of this.getCandidateDirs()) {
      const scrcpyCandidate = path.join(cand.dir, scrcpyBin)
      const adbCandidate = path.join(cand.dir, adbBin)
      if (fs.existsSync(scrcpyCandidate) && fs.existsSync(adbCandidate)) {
        return {
          source: cand.source,
          scrcpyPath: scrcpyCandidate,
          adbPath: adbCandidate
        }
      }
    }

    const sysScrcpy = this.findInPath(scrcpyBin)
    const sysAdb = this.findInPath(adbBin)
    if (sysScrcpy && sysAdb) {
      return {
        source: 'system',
        scrcpyPath: sysScrcpy,
        adbPath: sysAdb
      }
    }

    return {
      source: 'missing',
      scrcpyPath: sysScrcpy,
      adbPath: sysAdb
    }
  }

  private async readScrcpyVersion(scrcpyPath: string): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync(scrcpyPath, ['--version'], {
        timeout: 5000,
        windowsHide: true
      })
      const match = stdout.match(/scrcpy\s+([0-9]+(?:\.[0-9]+)*)/i)
      return match ? `v${match[1]}` : stdout.split('\n')[0]?.trim() || null
    } catch {
      return null
    }
  }

  private async readAdbVersion(adbPath: string): Promise<string | null> {
    try {
      const { stdout } = await execFileAsync(adbPath, ['version'], {
        timeout: 5000,
        windowsHide: true
      })
      const match = stdout.match(/version\s+([0-9]+(?:\.[0-9]+)*)/i)
      return match ? match[1] : stdout.split('\n')[0]?.trim() || null
    } catch {
      return null
    }
  }

  async getStatus(forceRefresh = false): Promise<EngineStatus> {
    if (this.cachedStatus && !forceRefresh) {
      return this.cachedStatus
    }
    const { source, scrcpyPath, adbPath } = this.resolvePaths()
    if (!scrcpyPath || !adbPath) {
      this.cachedStatus = {
        ready: false,
        source: 'missing',
        scrcpyPath,
        adbPath,
        scrcpyVersion: null,
        adbVersion: null,
        bundledTarget: this.getBundledTarget(),
        error: 'scrcpy or adb binary not found. Run `pnpm fetch:engine` or set a custom engine directory.'
      }
      return this.cachedStatus
    }
    const [scrcpyVersion, adbVersion] = await Promise.all([
      this.readScrcpyVersion(scrcpyPath),
      this.readAdbVersion(adbPath)
    ])
    this.cachedStatus = {
      ready: Boolean(scrcpyVersion && adbVersion),
      source,
      scrcpyPath,
      adbPath,
      scrcpyVersion,
      adbVersion,
      bundledTarget: this.getBundledTarget()
    }
    return this.cachedStatus
  }

  invalidateCache(): void {
    this.cachedStatus = null
  }

  async checkForUpdates(): Promise<EngineUpdateInfo> {
    const status = await this.getStatus()
    const checkedAt = new Date().toISOString()
    try {
      const response = await fetch('https://api.github.com/repos/Genymobile/scrcpy/releases/latest', {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'MirroDeck/1.0'
        },
        signal: AbortSignal.timeout(8000)
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const data = (await response.json()) as { tag_name?: string; html_url?: string }
      const latestVersion = data.tag_name ?? null
      const updateAvailable = Boolean(
        latestVersion &&
          status.scrcpyVersion &&
          compareSemver(latestVersion, status.scrcpyVersion) > 0
      )
      return {
        currentVersion: status.scrcpyVersion,
        latestVersion,
        updateAvailable,
        releaseUrl: data.html_url ?? 'https://github.com/Genymobile/scrcpy/releases',
        checkedAt
      }
    } catch {
      return {
        currentVersion: status.scrcpyVersion,
        latestVersion: null,
        updateAvailable: false,
        releaseUrl: 'https://github.com/Genymobile/scrcpy/releases',
        checkedAt
      }
    }
  }
}
