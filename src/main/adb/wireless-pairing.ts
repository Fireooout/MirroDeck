import crypto from 'node:crypto'
import QRCode from 'qrcode'
import { Bonjour, type Browser } from 'bonjour-service'
import type { WirelessPairingState } from '@shared/types'
import type { AdbService } from './adb-service'
import type { SettingsStore } from '../store/settings-store'
import {
  buildAdbQrPayload,
  isMatchingPairingService,
  parseMdnsServices
} from './parsers'

export class WirelessPairingService {
  private bonjour: Bonjour | null = null
  private pairingBrowser: Browser | null = null
  private connectBrowser: Browser | null = null
  private mdnsPollTimer: NodeJS.Timeout | null = null
  private activeSession: { serviceName: string; password: string; busy: boolean } | null = null
  private state: WirelessPairingState = { phase: 'idle' }
  private readonly listeners = new Set<(state: WirelessPairingState) => void>()

  constructor(
    private readonly adbService: AdbService,
    private readonly settingsStore: SettingsStore
  ) {}

  onStateChanged(cb: (state: WirelessPairingState) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private setState(next: WirelessPairingState): void {
    this.state = next
    for (const cb of this.listeners) cb(next)
  }

  getState(): WirelessPairingState {
    return this.state
  }

  async startQrPairing(): Promise<WirelessPairingState> {
    this.stopQrPairing()

    const serviceName = `MirroDeck-${crypto.randomBytes(4).toString('hex')}`
    const password = crypto.randomBytes(8).toString('hex')
    const qrPayload = buildAdbQrPayload(serviceName, password)
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 2,
      width: 280,
      color: {
        dark: '#0B0D10',
        light: '#FFFFFF'
      }
    })

    this.activeSession = { serviceName, password, busy: false }
    this.setState({
      phase: 'waiting',
      serviceName,
      qrPayload,
      qrDataUrl
    })

    try {
      this.bonjour = new Bonjour()
      this.pairingBrowser = this.bonjour.find({ type: 'adb-tls-pairing' }, (svc) => {
        const host = svc.addresses?.find((a) => !a.includes(':')) ?? svc.referer?.address
        if (!host || !svc.port) return
        if (this.activeSession && isMatchingPairingService(svc.name, this.activeSession.serviceName)) {
          void this.handlePairEndpoint(host, svc.port)
        }
      })
      this.connectBrowser = this.bonjour.find({ type: 'adb-tls-connect' }, () => {
        // Discovered connect services are queried after pairing completes
      })
    } catch (err) {
      console.warn('[WirelessPairing] Bonjour start failed, falling back to adb mdns:', err)
    }

    // Fallback polling via `adb mdns services` every 1.5s
    this.mdnsPollTimer = setInterval(() => {
      void this.pollMdnsFallback()
    }, 1500)

    return this.state
  }

  private async pollMdnsFallback(): Promise<void> {
    const session = this.activeSession
    if (!session || session.busy) return
    try {
      const output = await this.adbService.runAdb(['mdns', 'services'], 4000)
      const services = parseMdnsServices(output)
      const pairingSvc = services.find(
        (s) =>
          s.type === '_adb-tls-pairing._tcp' &&
          isMatchingPairingService(s.name, session.serviceName)
      )
      if (pairingSvc) {
        await this.handlePairEndpoint(pairingSvc.host, pairingSvc.port)
      }
    } catch {
      // Ignore transient mdns errors
    }
  }

  private async handlePairEndpoint(host: string, port: number): Promise<void> {
    const session = this.activeSession
    if (!session || session.busy) return
    session.busy = true
    const pairEndpoint = `${host}:${port}`

    this.setState({
      ...this.state,
      phase: 'pairing',
      targetEndpoint: pairEndpoint
    })

    try {
      const pairResult = await this.adbService.runAdb(
        ['pair', pairEndpoint, session.password],
        12000
      )
      if (!/successfully paired/i.test(pairResult)) {
        throw new Error(pairResult.trim() || 'Pairing failed')
      }

      this.setState({
        ...this.state,
        phase: 'connecting',
        targetEndpoint: host
      })

      // Wait briefly for Android to advertise _adb-tls-connect._tcp on the new port
      const connectedSerial = await this.waitAndConnectByHost(host, 10000)
      await this.adbService.refreshDevices()
      if (connectedSerial) {
        const dev = this.adbService.getDevice(connectedSerial)
        this.settingsStore.saveWirelessDevice({
          endpoint: connectedSerial,
          model: dev?.model ?? connectedSerial,
          lastConnectedAt: Date.now()
        })
      }

      this.setState({
        ...this.state,
        phase: 'connected',
        connectedSerial: connectedSerial ?? host,
        message: pairResult.trim()
      })
      this.cleanupListeners()
    } catch (err) {
      session.busy = false
      this.setState({
        ...this.state,
        phase: 'error',
        message: err instanceof Error ? err.message : String(err)
      })
    }
  }

  private async waitAndConnectByHost(host: string, timeoutMs: number): Promise<string | null> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      try {
        const mdnsOut = await this.adbService.runAdb(['mdns', 'services'], 4000)
        const connectSvc = parseMdnsServices(mdnsOut).find(
          (s) => s.type === '_adb-tls-connect._tcp' && s.host === host
        )
        if (connectSvc) {
          const endpoint = `${connectSvc.host}:${connectSvc.port}`
          await this.adbService.runAdb(['connect', endpoint], 8000)
          return endpoint
        }
      } catch {
        // retry until deadline
      }
      await new Promise((r) => setTimeout(r, 800))
    }
    return null
  }

  private cleanupListeners(): void {
    if (this.mdnsPollTimer) {
      clearInterval(this.mdnsPollTimer)
      this.mdnsPollTimer = null
    }
    if (this.pairingBrowser) {
      try {
        this.pairingBrowser.stop()
      } catch {
        // ignore
      }
      this.pairingBrowser = null
    }
    if (this.connectBrowser) {
      try {
        this.connectBrowser.stop()
      } catch {
        // ignore
      }
      this.connectBrowser = null
    }
    if (this.bonjour) {
      try {
        this.bonjour.destroy()
      } catch {
        // ignore
      }
      this.bonjour = null
    }
  }

  stopQrPairing(): void {
    this.cleanupListeners()
    this.activeSession = null
    this.setState({ phase: 'idle' })
  }

  async pairWithCode(
    hostPort: string,
    code: string
  ): Promise<{ success: boolean; message: string; serial?: string }> {
    const trimmedTarget = hostPort.trim()
    const trimmedCode = code.trim()
    try {
      const pairOut = await this.adbService.runAdb(['pair', trimmedTarget, trimmedCode], 12000)
      if (!/successfully paired/i.test(pairOut)) {
        return { success: false, message: pairOut.trim() || 'Pairing failed' }
      }
      const host = trimmedTarget.split(':')[0]
      const connectedSerial = await this.waitAndConnectByHost(host, 6000)
      await this.adbService.refreshDevices()
      if (connectedSerial) {
        const dev = this.adbService.getDevice(connectedSerial)
        this.settingsStore.saveWirelessDevice({
          endpoint: connectedSerial,
          model: dev?.model ?? connectedSerial,
          lastConnectedAt: Date.now()
        })
      }
      return {
        success: true,
        message: pairOut.trim(),
        serial: connectedSerial ?? undefined
      }
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : String(err)
      }
    }
  }

  async connectWireless(
    hostPort: string,
    model?: string
  ): Promise<{ success: boolean; message: string }> {
    const endpoint = hostPort.trim().includes(':') ? hostPort.trim() : `${hostPort.trim()}:5555`
    try {
      const out = await this.adbService.runAdb(['connect', endpoint], 10000)
      const ok = /connected to|already connected/i.test(out)
      if (ok) {
        await this.adbService.refreshDevices()
        const dev = this.adbService.getDevice(endpoint)
        this.settingsStore.saveWirelessDevice({
          endpoint,
          model: model || dev?.model || endpoint,
          lastConnectedAt: Date.now()
        })
      }
      return { success: ok, message: out.trim() }
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err) }
    }
  }

  async disconnectWireless(hostPort: string): Promise<void> {
    await this.adbService.runAdb(['disconnect', hostPort.trim()], 6000).catch(() => '')
    await this.adbService.refreshDevices()
  }

  async enableTcpIpFromUsb(
    serial: string
  ): Promise<{ success: boolean; endpoint?: string; message: string }> {
    try {
      await this.adbService.refreshDevices()
      const dev = this.adbService.getDevice(serial)
      const ip = dev?.ipAddress
      if (!ip) {
        return {
          success: false,
          message: 'Could not detect device Wi-Fi IP address. Please connect the phone to the same Wi-Fi network.'
        }
      }
      await this.adbService.runAdb(['-s', serial, 'tcpip', '5555'], 8000)
      await new Promise((r) => setTimeout(r, 1200))
      const endpoint = `${ip}:5555`
      const conn = await this.connectWireless(endpoint, dev?.model)
      if (!conn.success) {
        return { success: false, message: conn.message }
      }
      return { success: true, endpoint, message: conn.message }
    } catch (err) {
      return { success: false, message: err instanceof Error ? err.message : String(err) }
    }
  }
}
