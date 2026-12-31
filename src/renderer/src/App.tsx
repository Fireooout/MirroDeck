import { useEffect } from 'react'
import { resolveLocale } from '@shared/presets'
import { useAppStore } from './stores/app-store'
import { TitleBar } from './components/TitleBar'
import { Sidebar } from './components/Sidebar'
import { ToastHost } from './components/ToastHost'
import { DeviceHubView } from './views/DeviceHubView'
import { AppLauncherView } from './views/AppLauncherView'
import { FileManagerView } from './views/FileManagerView'
import { MediaGalleryView } from './views/MediaGalleryView'
import { SettingsView } from './views/SettingsView'
import { WirelessModal } from './views/WirelessModal'

export function App() {
  const init = useAppStore((s) => s.init)
  const route = useAppStore((s) => s.route)
  const theme = useAppStore((s) => s.settings?.theme ?? 'system')
  const locale = useAppStore((s) => s.settings?.locale ?? 'system')

  useEffect(() => {
    let cleanup: (() => void) | undefined
    void init().then((fn) => {
      cleanup = fn
    })
    return () => {
      cleanup?.()
    }
  }, [init])

  useEffect(() => {
    const root = document.documentElement
    const apply = (dark: boolean) => {
      root.classList.toggle('dark', dark)
    }
    if (theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)')
      apply(mq.matches)
      const listener = (e: MediaQueryListEvent) => apply(e.matches)
      mq.addEventListener('change', listener)
      return () => mq.removeEventListener('change', listener)
    }
    apply(theme === 'dark')
    return undefined
  }, [theme])

  useEffect(() => {
    document.documentElement.lang = resolveLocale(locale, navigator.language)
  }, [locale])

  return (
    <div className="flex h-full flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <TitleBar />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-hidden px-7 py-6">
          {route === 'devices' && <DeviceHubView />}
          {route === 'apps' && <AppLauncherView />}
          {route === 'files' && <FileManagerView />}
          {route === 'media' && <MediaGalleryView />}
          {route === 'settings' && <SettingsView />}
        </main>
      </div>
      <WirelessModal />
      <ToastHost />
    </div>
  )
}
