import type { ReactNode } from 'react'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md'
}

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap'
  const sizing = size === 'sm' ? 'h-8 px-2.5 text-xs' : 'h-9 px-3.5 text-[13px]'
  const styles: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--accent)] text-[var(--accent-text)] hover:bg-[var(--accent-hover)] shadow-[0_1px_0_rgba(255,255,255,0.18)_inset]',
    secondary:
      'bg-[var(--bg-subtle)] text-[var(--text-primary)] border border-[var(--border-hairline)] hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)]',
    ghost:
      'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]',
    danger:
      'bg-[var(--danger-soft)] text-[var(--danger)] border border-transparent hover:border-[var(--danger)]/30'
  }
  return <button className={`${base} ${sizing} ${styles[variant]} ${className}`} {...rest} />
}

export function Badge({
  children,
  tone = 'neutral',
  className = ''
}: {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger'
  className?: string
}) {
  const tones: Record<string, string> = {
    neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-hairline)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/20',
    success: 'bg-[var(--success-soft)] text-[var(--success)] border-[var(--success)]/20',
    warning: 'bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/20',
    danger: 'bg-[var(--danger-soft)] text-[var(--danger)] border-[var(--danger)]/20'
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-tight ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  )
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  description
}: {
  checked: boolean
  onChange: (next: boolean) => void
  label: string
  description?: string
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-4 py-2 text-left cursor-pointer group"
    >
      <div className="min-w-0">
        <div className="text-[13px] text-[var(--text-primary)] group-hover:text-[var(--text-primary)]">
          {label}
        </div>
        {description ? (
          <div className="text-[11.5px] text-[var(--text-muted)] mt-0.5">{description}</div>
        ) : null}
      </div>
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border transition-colors duration-150 ${
          checked
            ? 'bg-[var(--accent)] border-transparent'
            : 'bg-[var(--bg-subtle)] border-[var(--border-strong)]'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transform transition-transform duration-150 mt-[2px] ${
            checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
          }`}
        />
      </span>
    </button>
  )
}

export function EmptyState({
  icon,
  title,
  subtitle,
  actions
}: {
  icon: ReactNode
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/60 px-8 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
        {icon}
      </div>
      <h3 className="text-[15px] font-semibold text-[var(--text-primary)]">{title}</h3>
      {subtitle ? (
        <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-[var(--text-secondary)]">
          {subtitle}
        </p>
      ) : null}
      {actions ? <div className="mt-5 flex items-center gap-2.5">{actions}</div> : null}
    </div>
  )
}

export function DeviceSelectorPill({
  devices,
  selectedSerial,
  onSelect
}: {
  devices: Array<{ serial: string; model: string; connectionType: 'usb' | 'wifi'; state: string }>
  selectedSerial: string | null
  onSelect: (serial: string) => void
}) {
  const ready = devices.filter((d) => d.state === 'device')
  if (ready.length === 0) return null
  return (
    <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
      {ready.map((dev) => {
        const active = dev.serial === selectedSerial
        return (
          <button
            key={dev.serial}
            type="button"
            onClick={() => onSelect(dev.serial)}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all cursor-pointer ${
              active
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-hairline)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  dev.connectionType === 'wifi' ? 'bg-[var(--accent)]' : 'bg-[var(--success)]'
                }`}
              />
              {dev.model}
            </span>
          </button>
        )
      })}
    </div>
  )
}
