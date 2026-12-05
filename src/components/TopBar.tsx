import { useEffect, useRef, useState } from 'react'
import {
  Bookmark,
  Bot,
  ChevronDown,
  CircleHelp,
  Download,
  Film,
  FolderOpen,
  History,
  Home,
  LayoutPanelLeft,
  Maximize2,
  Monitor,
  Moon,
  Redo2,
  Save,
  Sliders,
  Sun,
  Undo2,
} from 'lucide-react'
import { useEditor, type AppTheme, type DrawerKind } from '../store'
import { IconButton } from './ui'
import { UpdateBadge } from './UpdateDialog'
import { useAiBridgeUI } from './AIConnectDialog'

export function TopBar({ onExport, onHelp }: { onExport: () => void; onHelp: () => void }) {
  const project = useEditor((s) => s.project)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const workspaceMode = useEditor((s) => s.workspaceMode)
  const setWorkspaceMode = useEditor((s) => s.setWorkspaceMode)
  const theme = useEditor((s) => s.theme)
  const setTheme = useEditor((s) => s.setTheme)
  const drawer = useEditor((s) => s.drawer)
  const maximized = useEditor((s) => s.maximized)
  const canUndo = useEditor((s) => s.history.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const aiEnabled = useAiBridgeUI((s) => !!s.info?.enabled)
  const [winOpen, setWinOpen] = useState(false)
  const winMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!winOpen) return
    const onDown = (e: PointerEvent) => {
      if (winMenuRef.current && !winMenuRef.current.contains(e.target as Node)) {
        setWinOpen(false)
      }
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [winOpen])

  const openPanel = (kind: DrawerKind) => {
    useEditor.getState().toggleDrawer(kind)
    setWinOpen(false)
  }

  const aspects = [
    { label: '16:9', w: 1920, h: 1080 },
    { label: '9:16', w: 1080, h: 1920 },
    { label: '1:1', w: 1080, h: 1080 },
    { label: '4:5', w: 1080, h: 1350 },
  ]

  return (
    <header className="topbar">
      <div className="brand">
        <IconButton
          label="Ana Sayfa"
          title="Ana Sayfaya dön"
          onClick={() => useEditor.getState().setView('home')}
        >
          <Home size={15} />
        </IconButton>
        <div className="logo" aria-hidden>
          <svg viewBox="0 0 32 32" width="17" height="17">
            <rect x="5" y="8" width="22" height="16" rx="3.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
            <path d="M14.4 12.6v6.8l5.6-3.4z" fill="currentColor" />
          </svg>
        </div>
        <div className="brand-name">
          Chester <em>3.1</em>
        </div>
      </div>

      <input
        className="project-name"
        value={project.name}
        spellCheck={false}
        onChange={(e) => useEditor.setState({ project: { ...project, name: e.target.value } })}
        title="Proje adı"
      />

      <div className="topbar-center">
        <div className="workspace-switch" role="group" aria-label="Çalışma Modu">
          <button
            type="button"
            className={workspaceMode === 'express' ? 'active' : ''}
            onClick={() => setWorkspaceMode('express')}
            title="Hızlı kurgu (CapCut modu)"
          >
            Express
          </button>
          <button
            type="button"
            className={workspaceMode === 'pro' ? 'active' : ''}
            onClick={() => setWorkspaceMode('pro')}
            title="Tam profesyonel stüdyo (Premiere modu)"
          >
            Pro
          </button>
        </div>
        <div className="aspect-chips">
          {aspects.map((a) => (
            <button
              key={a.label}
              type="button"
              className={project.width === a.w && project.height === a.h ? 'active' : ''}
              onClick={() => setProjectSettings({ width: a.w, height: a.h })}
              title={`${a.w} × ${a.h}`}
            >
              {a.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="reframe-btn"
          title="Akıllı 9:16 Auto-Reframe — yatay videoları özneyi takip ederek dikey kadraja çevirir"
          onClick={() => void useEditor.getState().autoReframeToVertical()}
        >
          Auto 9:16
        </button>
      </div>

      <div className="topbar-right">
        <div className="win-menu-wrap" ref={winMenuRef}>
          <button
            type="button"
            className={`win-menu-btn ${winOpen || drawer ? 'active' : ''}`}
            onClick={() => setWinOpen((v) => !v)}
            title="Paneller ve Pencere düzeni"
          >
            <LayoutPanelLeft size={13} />
            <span>Pencere</span>
            <ChevronDown size={11} />
          </button>
          {winOpen ? (
            <div className="win-menu" role="menu">
              <button type="button" className={drawer === 'source' ? 'active' : ''} onClick={() => openPanel('source')}>
                <Film size={13} />
                <span>Kaynak Monitörü</span>
                <kbd>Shift+2</kbd>
              </button>
              <button type="button" className={drawer === 'mixer' ? 'active' : ''} onClick={() => openPanel('mixer')}>
                <Sliders size={13} />
                <span>Ses Mikseri</span>
                <kbd>Shift+6</kbd>
              </button>
              <button type="button" className={drawer === 'history' ? 'active' : ''} onClick={() => openPanel('history')}>
                <History size={13} />
                <span>Geçmiş</span>
                <kbd />
              </button>
              <button type="button" className={drawer === 'markers' ? 'active' : ''} onClick={() => openPanel('markers')}>
                <Bookmark size={13} />
                <span>İşaretçiler</span>
                <kbd />
              </button>
              <div className="win-menu-sep" />
              <button
                type="button"
                className={maximized ? 'active' : ''}
                onClick={() => {
                  useEditor.getState().toggleMaximize(maximized ?? 'preview')
                  setWinOpen(false)
                }}
              >
                <Maximize2 size={13} />
                <span>{maximized ? 'Paneli Küçült' : 'Paneli Büyüt'}</span>
                <kbd>Shift+`</kbd>
              </button>
            </div>
          ) : null}
        </div>
        <div className="theme-switch" role="group" aria-label="Arayüz Teması" title="Arayüz Teması">
          {(
            [
              { id: 'studio', label: 'Stüdyo', Icon: Monitor },
              { id: 'light', label: 'Aydınlık', Icon: Sun },
              { id: 'dark', label: 'Gece', Icon: Moon },
            ] as Array<{ id: AppTheme; label: string; Icon: typeof Monitor }>
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={theme === id ? 'active' : ''}
              onClick={() => setTheme(id)}
              title={`${label} teması`}
            >
              <Icon size={12} />
            </button>
          ))}
        </div>
        <UpdateBadge />
        <button
          type="button"
          className={`ai-top-btn ${aiEnabled ? 'on' : ''}`}
          onClick={() => useAiBridgeUI.getState().setOpen(true)}
          title="AI Bağlantısı (Claude, Codex, Antigravity)"
        >
          <Bot size={13} />
          <span>AI</span>
          {aiEnabled ? <i className="ai-top-dot" /> : null}
        </button>
        <IconButton label="Kısayollar" title="Kısayollar (?)" onClick={onHelp}>
          <CircleHelp size={16} />
        </IconButton>
        <IconButton label="Proje aç" title="Proje aç" onClick={() => void useEditor.getState().loadProjectFile()}>
          <FolderOpen size={16} />
        </IconButton>
        <IconButton
          label="Projeyi kaydet"
          title="Projeyi kaydet (Ctrl+S)"
          onClick={() => void useEditor.getState().saveProjectFile()}
        >
          <Save size={16} />
        </IconButton>
        <span className="tl-sep" />
        <IconButton label="Geri al" disabled={!canUndo} onClick={() => useEditor.getState().undo()}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="Yinele" disabled={!canRedo} onClick={() => useEditor.getState().redo()}>
          <Redo2 size={16} />
        </IconButton>
        <button type="button" className="export-btn" onClick={onExport}>
          <Download size={15} />
          Dışa Aktar
        </button>
      </div>
    </header>
  )
}
