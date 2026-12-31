import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react'
import { useAppStore } from '../stores/app-store'

export function ToastHost() {
  const toasts = useAppStore((s) => s.toasts)
  const dismissToast = useAppStore((s) => s.dismissToast)

  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((toast) => {
        const icon =
          toast.level === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--success)] shrink-0" />
          ) : toast.level === 'error' ? (
            <AlertCircle className="h-4 w-4 text-[var(--danger)] shrink-0" />
          ) : toast.level === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-[var(--warning)] shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-[var(--accent)] shrink-0" />
          )
        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-[12.5px] text-[var(--text-primary)] shadow-[var(--shadow-overlay)]"
          >
            {icon}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
