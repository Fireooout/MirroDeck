import type { AndroidAppInfo, ConnectionType, RemoteFileEntry } from '@shared/types'

export interface RawDeviceLine {
  serial: string
  state: string
}

export function detectConnectionType(serial: string): ConnectionType {
  if (serial.includes(':') || serial.includes('_adb-tls-connect')) {
    return 'wifi'
  }
  return 'usb'
}

export function parseDevicesListOutput(output: string): RawDeviceLine[] {
  const results: RawDeviceLine[] = []
  const lines = output.split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('List of devices') || line.startsWith('* daemon')) {
      continue
    }
    const parts = line.split(/\s+/)
    if (parts.length >= 2) {
      results.push({
        serial: parts[0],
        state: parts[1]
      })
    }
  }
  return results
}

export function parseBatteryDump(output: string): {
  level: number | null
  isCharging: boolean
} {
  let level: number | null = null
  let acPowered = false
  let usbPowered = false
  let wirelessPowered = false
  let status = 0

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    const levelMatch = line.match(/^level:\s*(\d+)/i)
    if (levelMatch) {
      level = Math.max(0, Math.min(100, parseInt(levelMatch[1], 10)))
      continue
    }
    if (/^AC powered:\s*true/i.test(line)) acPowered = true
    if (/^USB powered:\s*true/i.test(line)) usbPowered = true
    if (/^Wireless powered:\s*true/i.test(line)) wirelessPowered = true
    const statusMatch = line.match(/^status:\s*(\d+)/i)
    if (statusMatch) status = parseInt(statusMatch[1], 10)
  }

  // Android BatteryManager.BATTERY_STATUS_CHARGING = 2, FULL = 5
  const isCharging = status === 2 || acPowered || usbPowered || wirelessPowered
  return { level, isCharging }
}

export function parseWmSize(output: string): {
  width: number | null
  height: number | null
} {
  // Prefer Override size if present, otherwise Physical size
  const overrideMatch = output.match(/Override size:\s*(\d+)x(\d+)/i)
  if (overrideMatch) {
    return {
      width: parseInt(overrideMatch[1], 10),
      height: parseInt(overrideMatch[2], 10)
    }
  }
  const physicalMatch = output.match(/Physical size:\s*(\d+)x(\d+)/i)
  if (physicalMatch) {
    return {
      width: parseInt(physicalMatch[1], 10),
      height: parseInt(physicalMatch[2], 10)
    }
  }
  return { width: null, height: null }
}

export function parseIpRoute(output: string): string | null {
  // Look for wlan0 src <ip> first, then any private IPv4 src
  const lines = output.split(/\r?\n/)
  let fallback: string | null = null
  for (const line of lines) {
    const match = line.match(/\bsrc\s+(\d{1,3}(?:\.\d{1,3}){3})\b/)
    if (!match) continue
    const ip = match[1]
    if (ip === '127.0.0.1') continue
    if (/\bwlan\d*\b/i.test(line)) {
      return ip
    }
    if (!fallback) fallback = ip
  }
  return fallback
}

export function parseListAppsOutput(output: string): AndroidAppInfo[] {
  const apps: AndroidAppInfo[] = []
  const seen = new Set<string>()
  for (const rawLine of output.split(/\r?\n/)) {
    // scrcpy --list-apps format:
    //  * Signal                         org.thoughtcrime.securesms
    //  - Settings                       com.android.settings
    const match = rawLine.match(/^\s*([*-])\s+(.+?)\s+([a-zA-Z][a-zA-Z0-9_]*(?:\.[a-zA-Z0-9_]+)+)\s*$/)
    if (!match) continue
    const isSystem = match[1] === '*'
    const label = match[2].trim()
    const packageName = match[3].trim()
    if (seen.has(packageName)) continue
    seen.add(packageName)
    apps.push({
      packageName,
      label: label || packageName,
      isSystem
    })
  }
  // Wait: in scrcpy --list-apps, `*` is SYSTEM app and `-` is USER (third-party) app!
  // Let's keep that exact convention and sort user apps first, alphabetically by label.
  return apps.sort((a, b) => {
    if (a.isSystem !== b.isSystem) return a.isSystem ? 1 : -1
    return a.label.localeCompare(b.label)
  })
}

export function normalizeRemotePath(remotePath: string): string {
  const cleaned = remotePath.replace(/\\/g, '/').replace(/\/+/g, '/')
  if (!cleaned || !cleaned.startsWith('/')) return '/sdcard'
  if (cleaned.length > 1 && cleaned.endsWith('/')) return cleaned.slice(0, -1)
  return cleaned
}

export function joinRemotePath(base: string, name: string): string {
  const norm = normalizeRemotePath(base)
  const cleanName = name.replace(/^\/+/, '')
  if (!cleanName) return norm
  if (norm === '/') return `/${cleanName}`
  return `${norm}/${cleanName}`
}

export function parseLsLaOutput(output: string, basePath: string): RemoteFileEntry[] {
  const entries: RemoteFileEntry[] = []
  const normalizedBase = normalizeRemotePath(basePath)

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trimEnd()
    if (!line || line.startsWith('total ')) continue

    // Toybox/GNU Android ls -la format:
    // drwxrwx--x 11 root sdcard_rw 4096 2026-01-12 09:41 Download
    // -rw-rw---- 1 root sdcard_rw 12345 2026-01-12 09:41 my photo.jpg
    // lrwxrwxrwx 1 root root 11 2026-01-12 09:41 sdcard -> /storage/self/primary
    const match = line.match(
      /^([dlbcps-][rwxstST-]{9}[+@.]?)\s+\d+\s+\S+\s+\S+\s+(\d+)\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}|\w{3}\s+\d{1,2}\s+(?:\d{2}:\d{2}|\d{4}))\s+(.+)$/
    )
    if (!match) continue

    const permissions = match[1]
    const size = parseInt(match[2], 10) || 0
    const modified = match[3].trim()
    let rawName = match[4]

    const isDirectory = permissions.startsWith('d')
    const isSymlink = permissions.startsWith('l')
    if (isSymlink) {
      const arrowIdx = rawName.indexOf(' -> ')
      if (arrowIdx !== -1) {
        rawName = rawName.slice(0, arrowIdx)
      }
    }

    if (rawName === '.' || rawName === '..') continue

    // Guard against Android `ls -la /sdcard` returning the symlink entry `/sdcard -> ...`
    // itself, which would otherwise produce `/sdcard/sdcard`.
    let entryPath: string
    let entryName: string
    if (rawName.startsWith('/')) {
      const resolvedAbs = normalizeRemotePath(rawName)
      if (resolvedAbs === normalizedBase) continue
      entryPath = resolvedAbs
      entryName = resolvedAbs.split('/').filter(Boolean).pop() ?? resolvedAbs
    } else {
      entryPath = joinRemotePath(normalizedBase, rawName)
      entryName = rawName
    }

    entries.push({
      name: entryName,
      path: entryPath,
      isDirectory,
      isSymlink,
      size,
      modified,
      permissions
    })
  }

  return entries.sort((a, b) => {
    const aDir = a.isDirectory || a.isSymlink
    const bDir = b.isDirectory || b.isSymlink
    if (aDir !== bDir) return aDir ? -1 : 1
    return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
  })
}

export function parseAdbTransferProgress(chunk: string): number | null {
  // adb push/pull outputs e.g. "[ 42%] /sdcard/file.mp4"
  const matches = [...chunk.matchAll(/\[\s*(\d{1,3})%\]/g)]
  if (matches.length === 0) return null
  const last = parseInt(matches[matches.length - 1][1], 10)
  return Math.max(0, Math.min(100, last))
}

export function parseMdnsServices(
  output: string
): Array<{ name: string; type: string; host: string; port: number }> {
  const services: Array<{ name: string; type: string; host: string; port: number }> = []
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('List of discovered')) continue
    // adb-XXXX-YYYY  _adb-tls-connect._tcp.  192.168.1.24:37891
    const match = line.match(/^(\S+)\s+(_adb-tls-(?:pairing|connect)\._tcp\.?)\s+(\d{1,3}(?:\.\d{1,3}){3}):(\d+)$/)
    if (!match) continue
    services.push({
      name: match[1],
      type: match[2].replace(/\.$/, ''),
      host: match[3],
      port: parseInt(match[4], 10)
    })
  }
  return services
}

export function buildAdbQrPayload(serviceName: string, password: string): string {
  const escape = (val: string) => val.replace(/([\\;,:"])/g, '\\$1')
  return `WIFI:T:ADB;S:${escape(serviceName)};P:${escape(password)};;`
}

export function isMatchingPairingService(discoveredName: string, expectedServiceName: string): boolean {
  const norm = discoveredName.toLowerCase()
  const exp = expectedServiceName.toLowerCase()
  return norm === exp || norm.startsWith(`${exp}-`) || norm.includes(exp)
}

export interface DevicePowerState {
  isAwake: boolean
  isLocked: boolean
  wakefulness: string
  lastSleepReason: string
}

const WAKEFULNESS_CODE_MAP: Record<string, string> = {
  '0': 'Asleep',
  '1': 'Awake',
  '2': 'Dreaming',
  '3': 'Dozing'
}

const SLEEP_REASON_CODE_MAP: Record<string, string> = {
  '2': 'timeout',
  '4': 'power_button'
}

export function parseDevicePowerState(output: string): DevicePowerState {
  const wakeNameMatch = output.match(/mWakefulness=(Awake|Asleep|Dozing|Dreaming)/i)
  const wakeCodeMatch = output.match(/mWakefulness=(\d+)/)
  const wakefulness = wakeNameMatch
    ? wakeNameMatch[1]
    : wakeCodeMatch
      ? (WAKEFULNESS_CODE_MAP[wakeCodeMatch[1]] ?? 'Unknown')
      : 'Unknown'
  const isAwake = wakefulness.toLowerCase() === 'awake'

  const sleepNameMatch = output.match(/mLastSleepReason=([a-z_]+)/i)
  const sleepCodeMatch = output.match(/mLastSleepReason=(\d+)/)
  const lastSleepReason = sleepNameMatch
    ? sleepNameMatch[1].toLowerCase()
    : sleepCodeMatch
      ? (SLEEP_REASON_CODE_MAP[sleepCodeMatch[1]] ?? '')
      : ''

  const trustSection = output.includes('---TRUST---')
    ? output.split('---TRUST---')[1].split('---POLICY---')[0]
    : output
  let deviceLocked: boolean | null = null
  const trustLines = trustSection.split(/\r?\n/)
  const preferredTrustLine =
    trustLines.find((l) => /\(current\)/i.test(l) && /deviceLocked=[01]/.test(l)) ??
    trustLines.find((l) => /\bid=0\b/.test(l) && /deviceLocked=[01]/.test(l)) ??
    trustLines.find((l) => /deviceLocked=[01]/.test(l))
  if (preferredTrustLine) {
    const m = preferredTrustLine.match(/deviceLocked=([01])/)
    if (m) deviceLocked = m[1] === '1'
  }

  const policySection = output.includes('---POLICY---')
    ? output.split('---POLICY---')[1]
    : output
  const keyguardShowing = /\b(?:showing|mShowingLockscreen|isStatusBarKeyguard)=true\b/i.test(
    policySection
  )

  return {
    isAwake,
    isLocked: deviceLocked === true || keyguardShowing,
    wakefulness,
    lastSleepReason
  }
}
