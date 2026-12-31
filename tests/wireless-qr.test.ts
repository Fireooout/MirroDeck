import { describe, expect, it } from 'vitest'
import {
  buildAdbQrPayload,
  isMatchingPairingService,
  parseMdnsServices
} from '../src/main/adb/parsers'

describe('wireless pairing helpers', () => {
  it('builds valid Android 11+ ADB QR payload with escaping', () => {
    expect(buildAdbQrPayload('MirroDeck-ab12', 'secret:pass;123')).toBe(
      'WIFI:T:ADB;S:MirroDeck-ab12;P:secret\\:pass\\;123;;'
    )
  })

  it('matches mDNS pairing service names', () => {
    expect(isMatchingPairingService('MirroDeck-ab12', 'MirroDeck-ab12')).toBe(true)
    expect(isMatchingPairingService('MirroDeck-ab12-xyz', 'MirroDeck-ab12')).toBe(true)
    expect(isMatchingPairingService('OtherDevice-9999', 'MirroDeck-ab12')).toBe(false)
  })

  it('parses adb mdns services output', () => {
    const raw = `
List of discovered mdns services
MirroDeck-ab12\t_adb-tls-pairing._tcp.\t192.168.1.24:41235
adb-R5CW30ABCDE-kLp09x\t_adb-tls-connect._tcp.\t192.168.1.24:37891
`
    expect(parseMdnsServices(raw)).toEqual([
      {
        name: 'MirroDeck-ab12',
        type: '_adb-tls-pairing._tcp',
        host: '192.168.1.24',
        port: 41235
      },
      {
        name: 'adb-R5CW30ABCDE-kLp09x',
        type: '_adb-tls-connect._tcp',
        host: '192.168.1.24',
        port: 37891
      }
    ])
  })
})
