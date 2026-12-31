import { pathToFileURL } from 'node:url'
import { app, net, protocol } from 'electron'
import { SettingsStore } from './store/settings-store'
import { EngineManager } from './engine/engine-manager'
import { AdbService } from './adb/adb-service'
import { WirelessPairingService } from './adb/wireless-pairing'
import { FileManagerService } from './files/file-service'
import { MediaGalleryService } from './media/media-service'
import { Win32WindowTracker } from './native/win32-tracker'
import { ScrcpySessionManager } from './scrcpy/session-manager'
import { WindowManager } from './windows/window-manager'
import { registerIpcHandlers } from './ipc/register-ipc'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mirrodeck-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true
    }
  }
])

const isSmokeTest = process.argv.includes('--smoke-test')
const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  app.quit()
} else {
  const settingsStore = new SettingsStore()
  const engineManager = new EngineManager(settingsStore)
  const adbService = new AdbService(engineManager)
  const wirelessService = new WirelessPairingService(adbService, settingsStore)
  const fileService = new FileManagerService(adbService)
  const mediaService = new MediaGalleryService(settingsStore, adbService)
  const tracker = new Win32WindowTracker()

  const cleanup = () => {
    wirelessService.stopQrPairing()
    adbService.stop()
    tracker.stopAll()
    windowManager.destroyAllDocks()
    windowManager.destroyTray()
  }

  const windowManager = new WindowManager(settingsStore, tracker, cleanup)
  const sessionManager = new ScrcpySessionManager(
    engineManager,
    adbService,
    settingsStore,
    mediaService,
    tracker,
    {
      onCreateDock: (sessionId, pid, title, isBorderless, lockAspectRatio, onFullscreenChanged) =>
        windowManager.createDockForSession(
          sessionId,
          pid,
          title,
          isBorderless,
          lockAspectRatio,
          onFullscreenChanged
        ),
      onDestroyDock: (sessionId) => windowManager.destroyDockForSession(sessionId),
      onUpdateVisibility: (sessionId, visible) =>
        windowManager.setDockVisible(sessionId, visible)
    }
  )

  app.on('second-instance', () => {
    windowManager.showMainWindow()
  })

  app.whenReady().then(async () => {
    protocol.handle('mirrodeck-media', (request) => {
      try {
        const parsed = new URL(request.url)
        const id = decodeURIComponent(parsed.pathname.replace(/^\/+/, ''))
        const safePath = mediaService.getItemFilePath(id)
        if (!safePath) {
          return new Response('Not Found', { status: 404 })
        }
        return net.fetch(pathToFileURL(safePath).toString())
      } catch {
        return new Response('Bad Request', { status: 400 })
      }
    })

    registerIpcHandlers({
      engineManager,
      adbService,
      wirelessService,
      sessionManager,
      fileService,
      mediaService,
      settingsStore,
      windowManager
    })

    windowManager.createMainWindow()
    windowManager.createTray()

    const engineStatus = await engineManager.getStatus()
    console.log(
      `[MirroDeck] Engine ready=${engineStatus.ready} source=${engineStatus.source} scrcpy=${engineStatus.scrcpyVersion ?? 'n/a'} adb=${engineStatus.adbVersion ?? 'n/a'} win32Tracker=${tracker.isSupported()}`
    )

    await adbService.start()

    if (isSmokeTest) {
      setTimeout(() => {
        console.log('[MirroDeck] Smoke test completed cleanly.')
        windowManager.setQuitting(true)
        cleanup()
        app.quit()
      }, 1500)
    }
  })

  app.on('before-quit', () => {
    windowManager.setQuitting(true)
    void sessionManager.stopAllSessions()
    cleanup()
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && !settingsStore.get().closeToTray) {
      app.quit()
    }
  })
}
