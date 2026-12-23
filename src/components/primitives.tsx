import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, ChevronRight, X } from 'lucide-react'

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/* ------------------------------------------------------------------ */
/* Kbd / Badge / Tooltip                                               */
/* ------------------------------------------------------------------ */

export function Kbd({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <kbd className={cx('ui-kbd', className)}>{children}</kbd>
}

export type BadgeTone = 'neutral' | 'accent' | 'ok' | 'warn' | 'danger' | 'info' | 'outline'

export function Badge({
  children,
  tone = 'neutral',
  dot,
  className = '',
}: {
  children: ReactNode
  tone?: BadgeTone
  dot?: boolean
  className?: string
}) {
  return (
    <span className={cx('ui-badge', `tone-${tone}`, className)}>
      {dot ? <i className="ui-badge-dot" aria-hidden /> : null}
      {children}
    </span>
  )
}

export function Tooltip({
  label,
  shortcut,
  side = 'top',
  children,
  className = '',
}: {
  label: string
  shortcut?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  children: ReactNode
  className?: string
}) {
  return (
    <span className={cx('ui-tip', className)} data-tip={label} data-key={shortcut} data-side={side}>
      {children}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Switch                                                              */
/* ------------------------------------------------------------------ */

export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className = '',
}: {
  checked: boolean
  onChange: (v: boolean) => void
  label?: string
  disabled?: boolean
  className?: string
}) {
  return (
    <label className={cx('toggle ui-switch', disabled && 'disabled', className)}>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="track" aria-hidden>
        <span className="thumb" />
      </span>
      {label ? <span className="toggle-label">{label}</span> : null}
    </label>
  )
}

/* ------------------------------------------------------------------ */
/* Select (custom listbox, klavye erişilebilir, portal popover)        */
/* ------------------------------------------------------------------ */

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
  hint?: string
}

export function Select({
  value,
  options,
  onChange,
  placeholder = 'Seç…',
  disabled,
  style,
  className = '',
  ariaLabel,
}: {
  value: string
  options: SelectOption[]
  onChange: (v: string) => void
  placeholder?: string
  disabled?: boolean
  style?: CSSProperties
  className?: string
  ariaLabel?: string
}) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ left: number; top: number; width: number; maxHeight: number; up: boolean } | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const listId = useId()
  const selectedIndex = options.findIndex((o) => o.value === value)
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null

  const openMenu = useCallback(() => {
    if (disabled) return
    setActive(selectedIndex >= 0 ? selectedIndex : Math.max(0, options.findIndex((o) => !o.disabled)))
    setOpen(true)
  }, [disabled, options, selectedIndex])

  const close = useCallback((focus = true) => {
    setOpen(false)
    setPos(null)
    if (focus) requestAnimationFrame(() => triggerRef.current?.focus())
  }, [])

  const choose = useCallback(
    (opt: SelectOption) => {
      if (opt.disabled) return
      onChange(opt.value)
      close()
    },
    [close, onChange],
  )

  const updatePos = useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const width = Math.max(r.width, 160)
    const left = Math.min(Math.max(8, r.left), Math.max(8, window.innerWidth - width - 8))
    const spaceBelow = window.innerHeight - r.bottom - 12
    const spaceAbove = r.top - 12
    const wanted = Math.min(300, options.length * 30 + 10)
    const up = spaceBelow < Math.min(wanted, 180) && spaceAbove > spaceBelow
    const maxHeight = Math.max(120, Math.min(300, up ? spaceAbove : spaceBelow))
    const top = up ? Math.max(8, r.top - Math.min(wanted, maxHeight) - 4) : r.bottom + 4
    setPos({ left, top, width, maxHeight, up })
  }, [options.length])

  useLayoutEffect(() => {
    if (!open) return
    updatePos()
    const onScroll = () => close(false)
    window.addEventListener('resize', onScroll)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onScroll)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, updatePos, close])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (triggerRef.current?.contains(t) || menuRef.current?.contains(t)) return
      close(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [open, close])

  useEffect(() => {
    if (!open) return
    const el = menuRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  const move = (dir: 1 | -1 | 'first' | 'last') => {
    if (!options.length) return
    let idx = active
    if (dir === 'first') idx = 0
    else if (dir === 'last') idx = options.length - 1
    else {
      for (let i = 0; i < options.length; i++) {
        idx = (idx + dir + options.length) % options.length
        if (!options[idx]?.disabled) break
      }
    }
    setActive(idx)
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) openMenu()
      else move(e.key === 'ArrowDown' ? 1 : -1)
    } else if (e.key === 'Home' && open) {
      e.preventDefault()
      move('first')
    } else if (e.key === 'End' && open) {
      e.preventDefault()
      move('last')
    } else if ((e.key === 'Enter' || e.key === ' ') && open) {
      e.preventDefault()
      const opt = options[active]
      if (opt) choose(opt)
    } else if (e.key === 'Escape' && open) {
      e.preventDefault()
      e.stopPropagation()
      close()
    } else if (e.key === 'Tab' && open) {
      close(false)
    } else if ((e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') && !open) {
      e.preventDefault()
      openMenu()
    }
  }

  return (
    <div
      className={cx('ui-select', open && 'is-open', disabled && 'disabled', className)}
      style={style}
      data-value={value}
    >
      <button
        ref={triggerRef}
        type="button"
        className="ui-select-btn"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-opt-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onKeyDown}
      >
        <span className={cx('ui-select-value', !selected && 'placeholder')}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={13} className="ui-select-chevron" aria-hidden />
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              className={cx('ui-select-menu', pos.up && 'up')}
              role="listbox"
              aria-label={ariaLabel}
              style={{ position: 'fixed', left: pos.left, top: pos.top, width: pos.width, maxHeight: pos.maxHeight }}
            >
              {options.map((o, i) => {
                const isSel = o.value === value
                return (
                  <div
                    key={o.value}
                    id={`${listId}-opt-${i}`}
                    data-idx={i}
                    data-value={o.value}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    className={cx(
                      'ui-select-option',
                      i === active && 'is-active',
                      isSel && 'is-selected',
                      o.disabled && 'is-disabled',
                    )}
                    onMouseEnter={() => !o.disabled && setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => choose(o)}
                  >
                    <span className="ui-select-option-label">{o.label}</span>
                    {o.hint ? <span className="ui-select-option-hint">{o.hint}</span> : null}
                    {isSel ? <Check size={13} className="ui-select-check" aria-hidden /> : null}
                  </div>
                )
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tabs (roving tabindex, arrow/Home/End)                              */
/* ------------------------------------------------------------------ */

export interface TabItem<T extends string = string> {
  id: T
  label: string
  icon?: ReactNode
  count?: number
  disabled?: boolean
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className = '',
  ariaLabel,
  size = 'md',
}: {
  items: Array<TabItem<T>>
  value: T
  onChange: (v: T) => void
  className?: string
  ariaLabel?: string
  size?: 'sm' | 'md'
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const baseId = useId()
  const select = (index: number) => {
    const item = items[index]
    if (!item || item.disabled) return
    onChange(item.id)
    refs.current[index]?.focus()
  }
  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (index + 1) % items.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (index - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    else return
    e.preventDefault()
    // disabled olanları atla
    let guard = 0
    while (items[next]?.disabled && guard++ < items.length) {
      next = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'End' ? (next - 1 + items.length) % items.length : (next + 1) % items.length
    }
    select(next)
  }
  return (
    <div className={cx('ui-tabs', `size-${size}`, className)} role="tablist" aria-label={ariaLabel}>
      {items.map((item, i) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${item.id}`}
            aria-selected={active}
            aria-controls={`${baseId}-panel-${item.id}`}
            tabIndex={active ? 0 : -1}
            disabled={item.disabled}
            className={cx('ui-tab', active && 'active')}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            {item.icon ? (
              <span className="ui-tab-icon" aria-hidden>
                {item.icon}
              </span>
            ) : null}
            <span className="ui-tab-label">{item.label}</span>
            {typeof item.count === 'number' ? <span className="ui-tab-count">{item.count}</span> : null}
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Popover (portal, fixed positioning, outside/Escape close)           */
/* ------------------------------------------------------------------ */

type Placement = 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end' | 'bottom' | 'top' | 'right-start'

export function Popover({
  open,
  onClose,
  anchorRef,
  children,
  placement = 'bottom-start',
  offset = 6,
  className = '',
  width,
  ariaLabel,
}: {
  open: boolean
  onClose: () => void
  anchorRef: RefObject<HTMLElement | null>
  children: ReactNode
  placement?: Placement
  offset?: number
  className?: string
  width?: number | string
  ariaLabel?: string
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)

  const update = useCallback(() => {
    const anchor = anchorRef.current
    const panel = panelRef.current
    if (!anchor || !panel) return
    const a = anchor.getBoundingClientRect()
    const p = panel.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    let left = a.left
    if (placement === 'bottom-end' || placement === 'top-end') left = a.right - p.width
    else if (placement === 'bottom' || placement === 'top') left = a.left + (a.width - p.width) / 2
    else if (placement === 'right-start') left = a.right + offset
    left = Math.min(Math.max(8, left), Math.max(8, vw - p.width - 8))
    let top: number
    if (placement === 'top-start' || placement === 'top-end') top = a.top - p.height - offset
    else if (placement === 'right-start') top = a.top
    else top = a.bottom + offset
    if (top + p.height > vh - 8 && placement.startsWith('bottom')) {
      top = Math.max(8, a.top - p.height - offset)
    } else if (top < 8) {
      top = Math.min(vh - p.height - 8, a.bottom + offset)
    }
    setPos({ left: Math.round(left), top: Math.round(top) })
  }, [anchorRef, placement, offset])

  useLayoutEffect(() => {
    if (!open) {
      setPos(null)
      return
    }
    update()
    const onResize = () => update()
    const onScroll = (e: Event) => {
      if (panelRef.current && e.target instanceof Node && panelRef.current.contains(e.target)) return
      update()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, update])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || anchorRef.current?.contains(t)) return
      onClose()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose, anchorRef])

  if (!open) return null
  return createPortal(
    <div
      ref={panelRef}
      className={cx('ui-popover', className)}
      role="dialog"
      aria-label={ariaLabel}
      style={{
        position: 'fixed',
        left: pos?.left ?? -9999,
        top: pos?.top ?? -9999,
        width,
        visibility: pos ? 'visible' : 'hidden',
        zIndex: 'var(--z-popover)',
      }}
    >
      {children}
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

export interface MenuItem {
  id: string
  label: string
  icon?: ReactNode
  shortcut?: string
  hint?: string
  danger?: boolean
  disabled?: boolean
  checked?: boolean
  separatorBefore?: boolean
  onSelect?: () => void
}

export function MenuList({
  items,
  onClose,
  className = '',
  ariaLabel,
}: {
  items: MenuItem[]
  onClose: () => void
  className?: string
  ariaLabel?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const enabledButtons = () =>
    Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])

  useEffect(() => {
    const first = enabledButtons()[0]
    first?.focus()
  }, [])

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Home' && e.key !== 'End') return
    e.preventDefault()
    const list = enabledButtons()
    if (!list.length) return
    const cur = list.indexOf(document.activeElement as HTMLButtonElement)
    let next = cur
    if (e.key === 'ArrowDown') next = (cur + 1) % list.length
    else if (e.key === 'ArrowUp') next = (cur - 1 + list.length) % list.length
    else if (e.key === 'Home') next = 0
    else next = list.length - 1
    list[next]?.focus()
  }

  return (
    <div ref={ref} className={cx('ui-menu', className)} role="menu" aria-label={ariaLabel} onKeyDown={onKeyDown}>
      {items.map((item) => (
        <div key={item.id} className="ui-menu-row">
          {item.separatorBefore ? <div className="ui-menu-sep" role="separator" /> : null}
          <button
            type="button"
            role="menuitem"
            className={cx('ui-menu-item', item.danger && 'danger', item.checked && 'checked')}
            disabled={item.disabled}
            onClick={() => {
              item.onSelect?.()
              onClose()
            }}
          >
            {item.icon ? (
              <span className="ui-menu-icon" aria-hidden>
                {item.icon}
              </span>
            ) : (
              <span className="ui-menu-icon">{item.checked ? <Check size={13} /> : null}</span>
            )}
            <span className="ui-menu-label">{item.label}</span>
            {item.hint ? <span className="ui-menu-hint">{item.hint}</span> : null}
            {item.shortcut ? <Kbd className="ui-menu-kbd">{item.shortcut}</Kbd> : null}
          </button>
        </div>
      ))}
    </div>
  )
}

export function Menu({
  trigger,
  items,
  placement = 'bottom-start',
  ariaLabel,
  className = '',
  triggerClassName = '',
  width,
}: {
  trigger: ReactNode
  items: MenuItem[]
  placement?: Placement
  ariaLabel?: string
  className?: string
  triggerClassName?: string
  width?: number
}) {
  const [open, setOpen] = useState(false)
  const btnRef = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className={cx('ui-menu-trigger', triggerClassName)}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {trigger}
      </button>
      <Popover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={btnRef}
        placement={placement}
        className={cx('ui-menu-panel', className)}
        width={width}
        ariaLabel={ariaLabel}
      >
        <MenuList items={items} onClose={() => setOpen(false)} ariaLabel={ariaLabel} />
      </Popover>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Dialog                                                              */
/* ------------------------------------------------------------------ */

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = 560,
  closable = true,
  className = '',
  icon,
  headerExtra,
}: {
  open: boolean
  onClose: () => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  width?: number
  closable?: boolean
  className?: string
  icon?: ReactNode
  headerExtra?: ReactNode
}) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const descId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const closableRef = useRef(closable)
  closableRef.current = closable

  useEffect(() => {
    if (!open) return
    const prev = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const focusables = () =>
      Array.from(
        panel?.querySelectorAll<HTMLElement>(
          'a[href], button:not(:disabled), textarea:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null)
    const t = window.setTimeout(() => {
      const list = focusables()
      const autofocus = panel?.querySelector<HTMLElement>('[data-autofocus]')
      ;(autofocus ?? list[0] ?? panel)?.focus()
    }, 20)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closableRef.current) {
        e.stopPropagation()
        onCloseRef.current()
      } else if (e.key === 'Tab') {
        const list = focusables()
        if (!list.length) return
        const first = list[0]
        const last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [open])

  if (!open) return null
  return createPortal(
    <div
      className="ui-dialog-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget && closable) onClose()
      }}
    >
      <div
        ref={panelRef}
        className={cx('ui-dialog', className)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        style={{ width: `min(${width}px, calc(100vw - 32px))` }}
      >
        <header className="ui-dialog-head">
          {icon ? <div className="ui-dialog-icon">{icon}</div> : null}
          <div className="ui-dialog-title-wrap">
            <h3 id={titleId} className="ui-dialog-title">
              {title}
            </h3>
            {description ? (
              <p id={descId} className="ui-dialog-desc">
                {description}
              </p>
            ) : null}
          </div>
          {headerExtra ? <div className="ui-dialog-head-extra">{headerExtra}</div> : null}
          {closable ? (
            <button type="button" className="ui-dialog-close" onClick={onClose} aria-label="Kapat">
              <X size={16} />
            </button>
          ) : null}
        </header>
        <div className="ui-dialog-body">{children}</div>
        {footer ? <footer className="ui-dialog-foot">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------------------------------------------ */
/* CollapsibleSection / EmptyState / Skeleton / Toast                  */
/* ------------------------------------------------------------------ */

const COLLAPSE_PREFIX = 'chester.collapse.v1:'

function readCollapsed(key: string | undefined, fallback: boolean): boolean {
  if (!key) return !fallback
  try {
    const raw = window.localStorage.getItem(COLLAPSE_PREFIX + key)
    if (raw === '1') return true
    if (raw === '0') return false
  } catch {
    // yoksay
  }
  return !fallback
}

export function CollapsibleSection({
  title,
  children,
  right,
  icon,
  defaultOpen = true,
  storageKey,
  className = '',
  id,
}: {
  title: string
  children: ReactNode
  right?: ReactNode
  icon?: ReactNode
  defaultOpen?: boolean
  storageKey?: string
  className?: string
  id?: string
}) {
  const [collapsed, setCollapsed] = useState(() => readCollapsed(storageKey, defaultOpen))
  useEffect(() => {
    setCollapsed(readCollapsed(storageKey, defaultOpen))
  }, [storageKey, defaultOpen])
  useEffect(() => {
    const onReset = () => setCollapsed(readCollapsed(storageKey, defaultOpen))
    window.addEventListener('chester:layout-reset', onReset)
    return () => window.removeEventListener('chester:layout-reset', onReset)
  }, [storageKey, defaultOpen])
  const toggle = () => {
    setCollapsed((v) => {
      const next = !v
      if (storageKey) {
        try {
          window.localStorage.setItem(COLLAPSE_PREFIX + storageKey, next ? '1' : '0')
        } catch {
          // yoksay
        }
      }
      return next
    })
  }
  return (
    <section id={id} className={cx('ui-collapsible inspector-section', collapsed && 'is-collapsed', className)}>
      <header>
        <button
          type="button"
          className="ui-collapsible-head"
          aria-expanded={!collapsed}
          onClick={toggle}
          title={collapsed ? 'Bölümü aç' : 'Bölümü daralt'}
        >
          <ChevronRight size={13} className="ui-collapsible-chevron" aria-hidden />
          {icon ? (
            <span className="ui-collapsible-icon" aria-hidden>
              {icon}
            </span>
          ) : null}
          <h4>{title}</h4>
        </button>
        {right ? <div className="ui-collapsible-right">{right}</div> : null}
      </header>
      {!collapsed ? <div className="section-body">{children}</div> : null}
    </section>
  )
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
  compact,
}: {
  icon?: ReactNode
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div className={cx('ui-empty', compact && 'compact', className)}>
      {icon ? <div className="ui-empty-icon">{icon}</div> : null}
      <strong className="ui-empty-title">{title}</strong>
      {description ? <p className="ui-empty-desc">{description}</p> : null}
      {action ? <div className="ui-empty-action">{action}</div> : null}
    </div>
  )
}

export function Skeleton({
  width,
  height = 12,
  radius,
  className = '',
  style,
}: {
  width?: number | string
  height?: number | string
  radius?: number | string
  className?: string
  style?: CSSProperties
}) {
  return (
    <span
      className={cx('ui-skeleton', className)}
      aria-hidden
      style={{ width, height, borderRadius: radius, ...style }}
    />
  )
}

export function Spinner({ size = 14, className = '' }: { size?: number; className?: string }) {
  return <span className={cx('ui-spinner', className)} style={{ width: size, height: size }} role="status" aria-label="Yükleniyor" />
}

export function Toast({
  text,
  tone = 'neutral',
  icon,
  action,
  onDismiss,
  className = '',
}: {
  text: ReactNode
  tone?: 'neutral' | 'ok' | 'warn' | 'danger'
  icon?: ReactNode
  action?: ReactNode
  onDismiss?: () => void
  className?: string
}) {
  return (
    <div className={cx('ui-toast', `tone-${tone}`, className)} role="status" aria-live="polite">
      {icon ? <span className="ui-toast-icon">{icon}</span> : null}
      <span className="ui-toast-text">{text}</span>
      {action}
      {onDismiss ? (
        <button type="button" className="ui-toast-close" onClick={onDismiss} aria-label="Bildirimi kapat">
          <X size={13} />
        </button>
      ) : null}
    </div>
  )
}
