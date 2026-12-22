import { useEffect, useRef, useState } from 'react'
import { Check, Palette } from 'lucide-react'
import { APP_THEMES, useEditor, type AppTheme } from '../store'

export function ThemePicker({
  direction = 'down',
  compact = false,
}: {
  direction?: 'down' | 'up'
  compact?: boolean
}) {
  const theme = useEditor((s) => s.theme)
  const setTheme = useEditor((s) => s.setTheme)
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const current = APP_THEMES.find((t) => t.id === theme) ?? APP_THEMES[0]

  useEffect(() => {
    if (!open) return
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        document.documentElement.dataset.theme = useEditor.getState().theme
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        document.documentElement.dataset.theme = useEditor.getState().theme
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', onDocDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDocDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const previewTheme = (id: AppTheme) => {
    document.documentElement.dataset.theme = id
  }

  const restoreTheme = () => {
    document.documentElement.dataset.theme = useEditor.getState().theme
  }

  return (
    <div className="theme-picker" ref={wrapRef}>
      <button
        type="button"
        className={`theme-picker-btn ${open ? 'open' : ''} ${compact ? 'compact' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title={`Arayüz Teması: ${current.label} (VS Code tarzı canlı önizleme)`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="theme-dot" style={{ background: current.accent }} />
        <Palette size={12} />
        {!compact ? <span className="theme-picker-label">{current.label}</span> : null}
      </button>

      {open ? (
        <div
          className={`theme-picker-menu ${direction === 'up' ? 'up' : 'down'}`}
          role="listbox"
          aria-label="Renk Temaları"
          onMouseLeave={restoreTheme}
        >
          <div className="theme-picker-head">
            <span>Renk Teması</span>
            <kbd>Ctrl+K</kbd>
          </div>
          {APP_THEMES.map((item) => {
            const active = item.id === theme
            return (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={active}
                className={`theme-picker-item ${active ? 'active' : ''}`}
                onMouseEnter={() => previewTheme(item.id)}
                onFocus={() => previewTheme(item.id)}
                onClick={() => {
                  setTheme(item.id)
                  setOpen(false)
                }}
              >
                <span className="theme-swatch-pair" style={{ background: item.bg }}>
                  <span style={{ background: item.accent }} />
                </span>
                <span className="theme-item-meta">
                  <strong>{item.label}</strong>
                  <small>{item.desc}</small>
                </span>
                {active ? <Check size={13} className="theme-check" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
