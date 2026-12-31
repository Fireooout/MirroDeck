import { Minus, Square, Copy, X, Sun, Moon, Monitor } from 'lucide-react'
import type { ThemeMode } from '@shared/types'
import { useAppStore } from '../stores/app-store'
import { useI18n } from '../i18n'

const THEME_CYCLE: ThemeMode[] = ['system', 'light', 'dark']

export function TitleBar() {
  const isMaximized = useAppStore((s) => s.isMaximized)
  const theme = useAppStore((s) => s.settings?.theme ?? 'system')
  const { t, f } = useI18n()

  const handleCycleTheme = () => {
    const idx = THEME_CYCLE.indexOf(theme)
    const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length]
    void window.mirrodeck.updateSettings({ theme: next })
  }

  const themeLabel =
    theme === 'dark'
      ? t.settings.themeDark
      : theme === 'light'
        ? t.settings.themeLight
        : t.settings.themeSystem

  return (
    <header className="drag-region flex h-10 shrink-0 items-center justify-between border-b border-[var(--border-hairline)] bg-[var(--bg-sidebar)] pl-4 pr-0 select-none">
      <div className="flex items-center gap-2.5">
        <div className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-[#7C8CFF] via-[#5E6AD2] to-[#8B5CF6] shadow-sm">
          <div className="h-2.5 w-1.5 rounded-[2px] border border-white/85" />
          <div className="ml-[2px] h-2 w-[2px] rounded-full bg-white/90" />
        </div>
        <span className="text-[12.5px] font-semibold tracking-tight text-[var(--text-primary)]">
          MirroDeck
        </span>
        <span className="text-[11px] font-medium text-[var(--text-muted)]">镜台</span>
      </div>

      <div className="no-drag flex h-full items-center">
        <button
          type="button"
          onClick={handleCycleTheme}
          title={f(t.settings.themeToggleTitle, { mode: themeLabel })}
          className="flex h-full w-10 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? (
            <Moon className="h-3.5 w-3.5" />
          ) : theme === 'light' ? (
            <Sun className="h-3.5 w-3.5" />
          ) : (
            <Monitor className="h-3.5 w-3.5" />
          )}
        </button>
        <div className="h-4 w-px bg-[var(--border-hairline)] mx-0.5" />
        <button
          type="button"
          onClick={() => void window.mirrodeck.minimizeWindow()}
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Minimize"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void window.mirrodeck.maximizeWindow()}
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          aria-label="Maximize"
        >
          {isMaximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={() => void window.mirrodeck.closeWindow()}
          className="flex h-full w-11 items-center justify-center text-[var(--text-secondary)] hover:bg-[#E5484D] hover:text-white transition-colors cursor-pointer"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  )
}
