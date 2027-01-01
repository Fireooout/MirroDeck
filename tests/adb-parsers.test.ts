import { describe, expect, it } from 'vitest'
import {
  detectConnectionType,
  joinRemotePath,
  parseAdbTransferProgress,
  parseBatteryDump,
  parseDevicePowerState,
  parseDevicesListOutput,
  parseIpRoute,
  parseListAppsOutput,
  parseLsLaOutput,
  parseWmSize
} from '../src/main/adb/parsers'

describe('adb parsers', () => {
  it('parses adb devices output and skips headers', () => {
    const raw = `
* daemon not running; starting now at tcp:5037
* daemon started successfully
List of devices attached
R5CW30ABCDE\tdevice
192.168.1.24:37891\tunauthorized
adb-12345._adb-tls-connect._tcp\tdevice
`
    const parsed = parseDevicesListOutput(raw)
    expect(parsed).toEqual([
      { serial: 'R5CW30ABCDE', state: 'device' },
      { serial: '192.168.1.24:37891', state: 'unauthorized' },
      { serial: 'adb-12345._adb-tls-connect._tcp', state: 'device' }
    ])
    expect(detectConnectionType('R5CW30ABCDE')).toBe('usb')
    expect(detectConnectionType('192.168.1.24:37891')).toBe('wifi')
    expect(detectConnectionType('adb-12345._adb-tls-connect._tcp')).toBe('wifi')
  })

  it('parses battery dump', () => {
    const raw = `
Current Battery Service state:
  AC powered: false
  USB powered: true
  Wireless powered: false
  status: 2
  level: 84
`
    expect(parseBatteryDump(raw)).toEqual({ level: 84, isCharging: true })
  })

  it('parses wm size preferring override over physical', () => {
    expect(parseWmSize('Physical size: 1080x2400')).toEqual({ width: 1080, height: 2400 })
    expect(parseWmSize('Physical size: 1440x3200\nOverride size: 1080x2400')).toEqual({
      width: 1080,
      height: 2400
    })
  })

  it('parses ip route preferring wlan0 src', () => {
    const raw = `
10.0.0.0/8 dev rmnet0 proto kernel scope link src 10.22.33.44
192.168.31.0/24 dev wlan0 proto kernel scope link src 192.168.31.112
`
    expect(parseIpRoute(raw)).toBe('192.168.31.112')
  })

  it('parses scrcpy --list-apps distinguishing system (*) and user (-)', () => {
    const raw = `
List of apps:
 * Settings                       com.android.settings
 * Camera                         com.android.camera
 - WeChat                         com.tencent.mm
 - Bilibili                       tv.danmaku.bili
`
    const apps = parseListAppsOutput(raw)
    expect(apps).toHaveLength(4)
    expect(apps[0]).toEqual({ label: 'Bilibili', packageName: 'tv.danmaku.bili', isSystem: false })
    expect(apps[1]).toEqual({ label: 'WeChat', packageName: 'com.tencent.mm', isSystem: false })
    expect(apps[2].isSystem).toBe(true)
    expect(apps[3].isSystem).toBe(true)
  })

  it('parses Android toybox ls -la including symlinks and spaces in names', () => {
    const raw = `
total 24
drwxrwx--x 11 root sdcard_rw 4096 2026-12-01 09:41 .
drwxrwx--x 11 root sdcard_rw 4096 2026-12-01 09:41 ..
drwxrwx--x  3 root sdcard_rw 4096 2026-12-20 15:20 Download
-rw-rw----  1 root sdcard_rw 204800 2026-12-29 21:05 vacation photo.jpg
lrwxrwxrwx  1 root root 21 2026-12-01 09:41 latest -> /sdcard/Download/a.apk
`
    const entries = parseLsLaOutput(raw, '/sdcard')
    expect(entries).toHaveLength(3)
    expect(entries[0]).toMatchObject({ name: 'Download', path: '/sdcard/Download', isDirectory: true })
    expect(entries[1]).toMatchObject({ name: 'latest', path: '/sdcard/latest', isSymlink: true })
    expect(entries[2]).toMatchObject({
      name: 'vacation photo.jpg',
      path: '/sdcard/vacation photo.jpg',
      size: 204800,
      isDirectory: false
    })
  })

  it('parses adb push/pull progress percentages', () => {
    expect(parseAdbTransferProgress('[  3%] /sdcard/video.mp4')).toBe(3)
    expect(parseAdbTransferProgress('[ 42%] a\n[ 87%] b')).toBe(87)
    expect(parseAdbTransferProgress('no progress yet')).toBeNull()
  })

  it('prevents /sdcard/sdcard when ls -la returns a symlink matching basePath', () => {
    const raw = `lrw-r--r-- 1 root root 21 2009-01-01 08:00 /sdcard -> /storage/self/primary`
    expect(parseLsLaOutput(raw, '/sdcard')).toEqual([])
    expect(joinRemotePath('/sdcard', '/Download')).toBe('/sdcard/Download')
    expect(joinRemotePath('/', '/sdcard')).toBe('/sdcard')
  })

  it('parses setgid drwxrws--- directory entries from real Android /sdcard/', () => {
    const raw = `
total 511
drwxrws---  3 u0_a234  media_rw  3452 2024-08-21 14:09 Download
drwxrws---  3 u0_a234  media_rw  3452 2025-06-13 19:03 DCIM
-rw-rw----  1 u0_a234  media_rw  9 2024-08-11 23:55 test.txt
`
    const parsed = parseLsLaOutput(raw, '/sdcard')
    expect(parsed.map((e) => e.path)).toEqual(['/sdcard/DCIM', '/sdcard/Download', '/sdcard/test.txt'])
  })

  it('parses device power & lockscreen state across Android/HyperOS variants', () => {
    const awakeUnlocked = `
  mWakefulness=Awake
  mLastSleepReason=timeout
mWakefulness=1
---TRUST---
 User "Owner" (id=0, flags=0x4c13) (current): trustState=UNTRUSTED, deviceLocked=0
 User "XSpace" (id=999): deviceLocked=1
---POLICY---
      showing=false
      screenState=SCREEN_STATE_ON
`
    expect(parseDevicePowerState(awakeUnlocked)).toEqual({
      isAwake: true,
      isLocked: false,
      wakefulness: 'Awake',
      lastSleepReason: 'timeout'
    })

    const dozingLocked = `
  mWakefulness=Dozing
  mLastSleepReason=power_button
mLastSleepReason=4
mWakefulness=3
---TRUST---
 User "Owner" (id=0, flags=0x4c13) (current): trustState=UNTRUSTED, deviceLocked=1
---POLICY---
      showing=true
`
    expect(parseDevicePowerState(dozingLocked)).toEqual({
      isAwake: false,
      isLocked: true,
      wakefulness: 'Dozing',
      lastSleepReason: 'power_button'
    })

    const numericFallback = `
mWakefulness=0
mLastSleepReason=4
---TRUST---
 User "Work" (id=10): deviceLocked=0
---POLICY---
      isStatusBarKeyguard=true
`
    expect(parseDevicePowerState(numericFallback)).toEqual({
      isAwake: false,
      isLocked: true,
      wakefulness: 'Asleep',
      lastSleepReason: 'power_button'
    })
  })
})
