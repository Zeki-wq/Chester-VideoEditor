import { createContext, useContext, useEffect, type ReactNode } from 'react'

export function IconButton({
  children,
  label,
  onClick,
  active,
  danger,
  disabled,
  className = '',
  title,
}: {
  children: ReactNode
  label?: string
  onClick?: () => void
  active?: boolean
  danger?: boolean
  disabled?: boolean
  className?: string
  title?: string
}) {
  return (
    <button
      type="button"
      className={`icon-btn ${active ? 'active' : ''} ${danger ? 'danger' : ''} ${className}`}
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
    >
      {children}
    </button>
  )
}

export function Button({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  disabled,
  className = '',
  title,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'ghost' | 'primary' | 'soft' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  className?: string
  title?: string
}) {
  return (
    <button
      type="button"
      className={`btn ${variant} ${size !== 'md' ? `btn-${size}` : ''} ${className}`}
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {children}
    </button>
  )
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  onChange,
  format,
  disabled,
  className = '',
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  onChange: (v: number) => void
  format?: (v: number) => string
  disabled?: boolean
  className?: string
}) {
  return (
    <div className={`slider ${className} ${disabled ? 'disabled' : ''}`}>
      <div className="slider-top">
        <span className="slider-label">{label}</span>
        <span className="slider-value">{format ? format(value) : value.toFixed(2)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
}) {
  return (
    <label className="number-field">
      <span>{label}</span>
      <div className="number-wrap">
        <input
          type="number"
          value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            const v = parseFloat(e.target.value)
            if (!Number.isNaN(v)) onChange(v)
          }}
        />
        {suffix ? <em>{suffix}</em> : null}
      </div>
    </label>
  )
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="color-field">
      <span>{label}</span>
      <div className="color-wrap">
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} />
        <code>{value.toUpperCase()}</code>
      </div>
    </label>
  )
}

export interface SelectOption {
  value: string
  label: string
}

export function Select({
  value,
  options,
  onChange,
  placeholder,
  disabled,
  style,
}: {
  value: string
  options: SelectOption[]
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  style?: React.CSSProperties
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      style={{
        width: '100%',
        padding: '6px 8px',
        fontSize: 11,
        background: 'var(--panel2)',
        border: '1px solid var(--line)',
        borderRadius: 5,
        color: 'var(--text)',
        ...style,
      }}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  )
}

/** Inspector sekmeleri: hangi sekme aktifse yalnız o sekmeye ait Section'lar render edilir. */
export const SectionTabsContext = createContext<string | null>(null)

export function Section({
  title,
  children,
  right,
  tab,
  className = '',
}: {
  title: string
  children: ReactNode
  right?: ReactNode
  tab?: string
  className?: string
}) {
  const activeTab = useContext(SectionTabsContext)
  if (tab && activeTab !== null && activeTab !== tab) return null
  return (
    <section className={`inspector-section ${className}`}>
      <header>
        <h4>{title}</h4>
        {right}
      </header>
      <div className="section-body">{children}</div>
    </section>
  )
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={value === o.value ? 'active' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return (
    <label className="toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="track">
        <span className="thumb" />
      </span>
      <span className="toggle-label">{label}</span>
    </label>
  )
}

export function Modal({
  open,
  onClose,
  title,
  children,
  width = 560,
  closable = true,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  width?: number
  closable?: boolean
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closable) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, closable, onClose])

  if (!open) return null
  return (
    <div className="modal-backdrop" onPointerDown={(e) => e.target === e.currentTarget && closable && onClose()}>
      <div className="modal" style={{ width }}>
        <header className="modal-head">
          <h3>{title}</h3>
          {closable ? (
            <button type="button" className="modal-close" onClick={onClose} aria-label="Kapat">
              ✕
            </button>
          ) : null}
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}
