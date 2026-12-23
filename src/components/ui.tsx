import { createContext, useContext, useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react'
import { CollapsibleSection, Switch, cx } from './primitives'

export * from './primitives'

/* ------------------------------------------------------------------ */
/* IconButton — 24 / 28 / 32px hedefler, aria-label zorunlu             */
/* ------------------------------------------------------------------ */

export function IconButton({
  children,
  label,
  onClick,
  active,
  danger,
  disabled,
  className = '',
  title,
  size = 'md',
  ariaPressed,
  ariaExpanded,
  ariaHasPopup,
}: {
  children: ReactNode
  label?: string
  onClick?: (e: ReactMouseEvent<HTMLButtonElement>) => void
  active?: boolean
  danger?: boolean
  disabled?: boolean
  className?: string
  title?: string
  size?: 'sm' | 'md' | 'lg'
  ariaPressed?: boolean
  ariaExpanded?: boolean
  ariaHasPopup?: boolean | 'menu' | 'listbox' | 'tree' | 'grid' | 'dialog'
}) {
  const cls = cx(
    'icon-btn',
    size !== 'md' && `icon-btn-${size}`,
    active && 'active',
    danger && 'danger',
    className,
  )
  return (
    <button
      type="button"
      className={cls}
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={label}
      aria-pressed={ariaPressed}
      aria-expanded={ariaExpanded}
      aria-haspopup={ariaHasPopup}
    >
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Button — primary / secondary / soft / ghost / danger                 */
/* ------------------------------------------------------------------ */

export function Button({
  children,
  onClick,
  variant = 'ghost',
  size = 'md',
  disabled,
  className = '',
  title,
  icon,
  type = 'button',
  ariaLabel,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'ghost' | 'primary' | 'secondary' | 'soft' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  className?: string
  title?: string
  icon?: ReactNode
  type?: 'button' | 'submit' | 'reset'
  ariaLabel?: string
}) {
  return (
    <button
      type={type}
      className={cx('btn', variant, size !== 'md' && `btn-${size}`, className)}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
    >
      {icon ? (
        <span className="btn-icon" aria-hidden>
          {icon}
        </span>
      ) : null}
      {children}
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Slider                                                              */
/* ------------------------------------------------------------------ */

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
  hideLabel,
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
  hideLabel?: boolean
}) {
  const text = format ? format(value) : value.toFixed(2)
  return (
    <div className={cx('slider', disabled && 'disabled', className)}>
      <div className="slider-top">
        {!hideLabel ? <span className="slider-label">{label}</span> : <span />}
        <span className="slider-value">{text}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={text}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* NumberField / ColorField                                            */
/* ------------------------------------------------------------------ */

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  disabled,
  hideLabel,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
  disabled?: boolean
  hideLabel?: boolean
}) {
  return (
    <label className={cx('number-field', hideLabel && 'hide-label')}>
      {!hideLabel ? <span>{label}</span> : null}
      <div className="number-wrap">
        <input
          type="number"
          value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          aria-label={hideLabel ? label : undefined}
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

/* ------------------------------------------------------------------ */
/* Inspector sekmeleri: hangi sekme aktifse yalnız o sekmeye ait       */
/* Section'lar render edilir.                                          */
/* ------------------------------------------------------------------ */

export const SectionTabsContext = createContext<string | null>(null)

export function Section({
  title,
  children,
  right,
  tab,
  className = '',
  storageKey,
}: {
  title: string
  children: ReactNode
  right?: ReactNode
  tab?: string
  className?: string
  storageKey?: string
}) {
  const activeTab = useContext(SectionTabsContext)
  if (tab && activeTab !== null && activeTab !== tab) return null
  return (
    <CollapsibleSection
      title={title}
      right={right}
      storageKey={storageKey ?? `section:${title}`}
      defaultOpen
      className={className}
    >
      {children}
    </CollapsibleSection>
  )
}

/* ------------------------------------------------------------------ */
/* Segmented — roving klavye navigasyonu                               */
/* ------------------------------------------------------------------ */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: {
  options: Array<{ value: T; label: string }>
  value: T
  onChange: (v: T) => void
  ariaLabel?: string
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % options.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + options.length) % options.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = options.length - 1
    else return
    e.preventDefault()
    onChange(options[next].value)
    refs.current[next]?.focus()
  }
  return (
    <div className="segmented ui-segmented" role="group" aria-label={ariaLabel}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="button"
          className={value === o.value ? 'active' : ''}
          aria-pressed={value === o.value}
          tabIndex={value === o.value ? 0 : -1}
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Toggle / Switch                                                     */
/* ------------------------------------------------------------------ */

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label: string
}) {
  return <Switch checked={checked} onChange={onChange} label={label} />
}

/* ------------------------------------------------------------------ */
/* Modal (legacy uyumlu)                                               */
/* ------------------------------------------------------------------ */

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
