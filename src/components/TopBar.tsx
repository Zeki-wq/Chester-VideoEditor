import { useMemo, useRef, useState } from 'react'
import {
  Bookmark,
  Bot,
  CircleHelp,
  FolderOpen,
  History,
  Home,
  LayoutPanelLeft,
  Maximize2,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Redo2,
  RotateCcw,
  Save,
  Search,
  Sliders,
  Undo2,
} from 'lucide-react'
import { useEditor, type DrawerKind } from '../store'
import { useLayout } from '../lib/layout'
import { IconButton, Kbd, MenuList, Popover, Select, type MenuItem } from './ui'
import { UpdateBadge } from './UpdateDialog'
import { useAiBridgeUI } from './AIConnectDialog'
import { ThemePicker } from './ThemePicker'

const ASPECTS = [
  { label: '16:9', w: 1920, h: 1080 },
  { label: '9:16', w: 1080, h: 1920 },
  { label: '1:1', w: 1080, h: 1080 },
  { label: '4:5', w: 1080, h: 1350 },
]

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a))
  let y = Math.abs(Math.round(b))
  while (y) {
    const t = y
    y = x % y
    x = t
  }
  return x || 1
}

export function TopBar({
  onExport,
  onHelp,
  onCommand,
}: {
  onExport: () => void
  onHelp: () => void
  onCommand: () => void
}) {
  const project = useEditor((s) => s.project)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const workspaceMode = useEditor((s) => s.workspaceMode)
  const setWorkspaceMode = useEditor((s) => s.setWorkspaceMode)
  const drawer = useEditor((s) => s.drawer)
  const maximized = useEditor((s) => s.maximized)
  const canUndo = useEditor((s) => s.history.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)
  const saveStatus = useEditor((s) => s.saveStatus)
  const hasClips = useEditor((s) => s.project.clips.length > 0)
  const aiEnabled = useAiBridgeUI((s) => !!s.info?.enabled)
  const leftCollapsed = useLayout((s) => s.leftCollapsed)
  const rightCollapsed = useLayout((s) => s.rightCollapsed)
  const [winOpen, setWinOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const winRef = useRef<HTMLButtonElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)

  const matchedAspect = ASPECTS.find((a) => project.width === a.w && project.height === a.h)
  const g = gcd(project.width, project.height)
  const ratioLabel = matchedAspect ? matchedAspect.label : `${Math.round(project.width / g)}:${Math.round(project.height / g)}`

  const aspectOptions = useMemo(() => {
    const base = ASPECTS.map((a) => ({ value: `${a.w}x${a.h}`, label: `${a.label} · ${a.w}×${a.h}` }))
    const cur = `${project.width}x${project.height}`
    if (!base.some((o) => o.value === cur)) {
      base.unshift({ value: cur, label: `${ratioLabel} · ${project.width}×${project.height}` })
    }
    return base
  }, [project.width, project.height, ratioLabel])
  const aspectValue = `${project.width}x${project.height}`

  const toggleDrawerPanel = (kind: DrawerKind) => {
    useEditor.getState().toggleDrawer(kind)
    setWinOpen(false)
  }

  const windowItems: MenuItem[] = [
    {
      id: 'source',
      label: 'Kaynak Monitörü',
      icon: <PanelLeftOpen size={14} />,
      shortcut: 'Shift+2',
      checked: drawer === 'source',
      onSelect: () => toggleDrawerPanel('source'),
    },
    {
      id: 'mixer',
      label: 'Ses Mikseri',
      icon: <Sliders size={14} />,
      shortcut: 'Shift+6',
      checked: drawer === 'mixer',
      onSelect: () => toggleDrawerPanel('mixer'),
    },
    {
      id: 'history',
      label: 'Geçmiş',
      icon: <History size={14} />,
      checked: drawer === 'history',
      onSelect: () => toggleDrawerPanel('history'),
    },
    {
      id: 'markers',
      label: 'İşaretçiler',
      icon: <Bookmark size={14} />,
      checked: drawer === 'markers',
      onSelect: () => toggleDrawerPanel('markers'),
    },
    {
      id: 'maximize',
      label: maximized ? 'Paneli Küçült' : 'Paneli Büyüt',
      icon: <Maximize2 size={14} />,
      shortcut: 'Shift+`',
      checked: !!maximized,
      separatorBefore: true,
      onSelect: () => {
        useEditor.getState().toggleMaximize(maximized ?? 'preview')
        setWinOpen(false)
      },
    },
    {
      id: 'toggle-left',
      label: leftCollapsed ? 'Sol Paneli Göster' : 'Sol Paneli Daralt',
      icon: leftCollapsed ? <PanelLeftOpen size={14} /> : <PanelLeftClose size={14} />,
      separatorBefore: true,
      onSelect: () => {
        useLayout.getState().toggleLeft()
        setWinOpen(false)
      },
    },
    {
      id: 'toggle-right',
      label: rightCollapsed ? 'Denetçiyi Göster' : 'Denetçiyi Daralt',
      icon: rightCollapsed ? <PanelRightOpen size={14} /> : <PanelRightClose size={14} />,
      onSelect: () => {
        useLayout.getState().toggleRight()
        setWinOpen(false)
      },
    },
    {
      id: 'reset-layout',
      label: 'Düzeni Sıfırla',
      icon: <RotateCcw size={14} />,
      separatorBefore: true,
      onSelect: () => {
        useLayout.getState().resetLayout()
        setWinOpen(false)
      },
    },
  ]

  const moreItems: MenuItem[] = [
    {
      id: 'ai',
      label: aiEnabled ? 'AI Bağlantısı (bağlı)' : 'AI Bağlantısı',
      icon: <Bot size={14} />,
      onSelect: () => useAiBridgeUI.getState().setOpen(true),
    },
    { id: 'help', label: 'Kısayollar ve İpuçları', icon: <CircleHelp size={14} />, shortcut: 'Shift+?', onSelect: onHelp },
    {
      id: 'open',
      label: 'Proje Aç',
      icon: <FolderOpen size={14} />,
      shortcut: 'Ctrl+O',
      onSelect: () => void useEditor.getState().loadProjectFile(),
    },
    {
      id: 'save',
      label: 'Projeyi Kaydet',
      icon: <Save size={14} />,
      shortcut: 'Ctrl+S',
      onSelect: () => void useEditor.getState().saveProjectFile(),
    },
    {
      id: 'undo',
      label: 'Geri Al',
      icon: <Undo2 size={14} />,
      shortcut: 'Ctrl+Z',
      disabled: !canUndo,
      separatorBefore: true,
      onSelect: () => useEditor.getState().undo(),
    },
    {
      id: 'redo',
      label: 'Yinele',
      icon: <Redo2 size={14} />,
      shortcut: 'Ctrl+Shift+Z',
      disabled: !canRedo,
      onSelect: () => useEditor.getState().redo(),
    },
    { id: 'home', label: 'Ana Sayfa', icon: <Home size={14} />, separatorBefore: true, onSelect: () => useEditor.getState().setView('home') },
  ]

  let saveText = hasClips ? 'Otomatik kayıt açık' : 'Yeni proje'
  let saveTone = 'idle'
  if (saveStatus === 'saving') {
    saveText = 'Kaydediliyor…'
    saveTone = 'saving'
  } else if (saveStatus === 'saved') {
    saveText = 'Kaydedildi'
    saveTone = 'saved'
  } else if (saveStatus === 'error') {
    saveText = 'Kaydedilemedi'
    saveTone = 'error'
  }

  return (
    <header className="topbar ep-topbar">
      <div className="ep-topbar-left">
        <IconButton label="Ana Sayfa" title="Ana Sayfaya dön" onClick={() => useEditor.getState().setView('home')}>
          <Home size={16} />
        </IconButton>
        <div className="logo ep-logo" aria-hidden>
          <svg viewBox="0 0 32 32" width="16" height="16">
            <rect x="5" y="8" width="22" height="16" rx="3.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
            <path d="M14.4 12.6v6.8l5.6-3.4z" fill="currentColor" />
          </svg>
        </div>
        <span className="brand-name ep-brand-name">Chester</span>
        <span className="ep-topbar-slash" aria-hidden>
          /
        </span>
        <input
          className="project-name ep-project-name"
          value={project.name}
          spellCheck={false}
          onChange={(e) => useEditor.setState({ project: { ...project, name: e.target.value } })}
          title="Proje adı — tıklayıp düzenle"
          aria-label="Proje adı"
        />
        <span className={`ep-save-state tone-${saveTone}`} title="Proje kayıt durumu" role="status">
          <i aria-hidden />
          <span className="ep-save-text">{saveText}</span>
        </span>
      </div>

      <div className="ep-topbar-center">
        <div className="workspace-switch ep-mode" role="group" aria-label="Çalışma Modu">
          <button
            type="button"
            className={workspaceMode === 'express' ? 'active' : ''}
            aria-pressed={workspaceMode === 'express'}
            onClick={() => setWorkspaceMode('express')}
            title="Hızlı kurgu (CapCut modu)"
          >
            Express
          </button>
          <button
            type="button"
            className={workspaceMode === 'pro' ? 'active' : ''}
            aria-pressed={workspaceMode === 'pro'}
            onClick={() => setWorkspaceMode('pro')}
            title="Tam profesyonel stüdyo (Premiere modu)"
          >
            Pro
          </button>
        </div>

        <div className="ep-aspect" title={`Proje oranı: ${project.width} × ${project.height}`}>
          <span className="ep-aspect-cap">Oran</span>
          <Select
            value={aspectValue}
            options={aspectOptions}
            onChange={(v) => {
              const [w, h] = v.split('x').map((n) => parseInt(n, 10))
              if (Number.isFinite(w) && Number.isFinite(h)) setProjectSettings({ width: w, height: h })
            }}
            ariaLabel={`Proje oranı ${ratioLabel}`}
            className="ep-aspect-select"
          />
        </div>

        <button
          type="button"
          className="reframe-btn ep-reframe"
          title="Akıllı 9:16 Otomatik Yeniden Kare — yatay videoları özneyi takip ederek dikey kadraja çevirir"
          onClick={() => void useEditor.getState().autoReframeToVertical()}
        >
          <span className="ep-reframe-full">Otomatik 9:16</span>
          <span className="ep-reframe-short" aria-hidden>
            9:16
          </span>
        </button>
      </div>

      <div className="ep-topbar-right">
        <button
          type="button"
          className="ep-cmd-btn"
          onClick={onCommand}
          title="Komut paleti (Ctrl+K)"
          aria-label="Komut paletini aç"
          aria-keyshortcuts="Control+K"
        >
          <Search size={14} />
          <span className="ep-cmd-label">Komut</span>
          <Kbd>Ctrl K</Kbd>
        </button>

        <span className="ep-topbar-sep" aria-hidden />

        <div className="ep-inline-tools">
          <IconButton
            label="AI Bağlantısı"
            title="AI Bağlantısı (Claude, Codex, Antigravity)"
            active={aiEnabled}
            className="ep-ai-btn ep-tool-ai"
            onClick={() => useAiBridgeUI.getState().setOpen(true)}
          >
            <Bot size={16} />
          </IconButton>
          <IconButton label="Kısayollar" title="Kısayollar (Shift+?)" className="ep-tool-help" onClick={onHelp}>
            <CircleHelp size={16} />
          </IconButton>
          <IconButton
            label="Proje aç"
            title="Proje aç (Ctrl+O)"
            className="ep-tool-open"
            onClick={() => void useEditor.getState().loadProjectFile()}
          >
            <FolderOpen size={16} />
          </IconButton>
          <IconButton
            label="Projeyi kaydet"
            title="Projeyi kaydet (Ctrl+S)"
            className="ep-tool-save"
            onClick={() => void useEditor.getState().saveProjectFile()}
          >
            <Save size={16} />
          </IconButton>
          <span className="ep-topbar-sep" aria-hidden />
          <IconButton
            label="Geri al"
            title={`Geri al${canUndo ? '' : ' (geçmiş boş)'}`}
            disabled={!canUndo}
            onClick={() => useEditor.getState().undo()}
          >
            <Undo2 size={16} />
          </IconButton>
          <IconButton
            label="Yinele"
            title={`Yinele${canRedo ? '' : ' (ileri geçmiş boş)'}`}
            disabled={!canRedo}
            onClick={() => useEditor.getState().redo()}
          >
            <Redo2 size={16} />
          </IconButton>
        </div>

        <div className="ep-more-wrap" ref={moreRef}>
          <IconButton
            label="Diğer eylemler"
            title="Diğer eylemler"
            ariaHasPopup
            ariaExpanded={moreOpen}
            active={moreOpen}
            className="ep-more-btn"
            onClick={() => setMoreOpen((v) => !v)}
          >
            <MoreHorizontal size={16} />
          </IconButton>
          <Popover
            open={moreOpen}
            onClose={() => setMoreOpen(false)}
            anchorRef={moreRef}
            placement="bottom-end"
            width={246}
            ariaLabel="Diğer eylemler"
          >
            <MenuList items={moreItems} ariaLabel="Diğer eylemler" onClose={() => setMoreOpen(false)} />
          </Popover>
        </div>

        <button
          type="button"
          ref={winRef}
          className={`ep-window-btn ${winOpen || drawer ? 'active' : ''}`}
          onClick={() => setWinOpen((v) => !v)}
          title="Paneller ve Pencere düzeni"
          aria-haspopup="menu"
          aria-expanded={winOpen}
          aria-label="Paneller ve Pencere"
        >
          <LayoutPanelLeft size={16} />
          <span className="ep-window-label">Pencere</span>
        </button>
        <Popover
          open={winOpen}
          onClose={() => setWinOpen(false)}
          anchorRef={winRef}
          placement="bottom-end"
          width={262}
          ariaLabel="Paneller ve Pencere"
        >
          <MenuList items={windowItems} ariaLabel="Paneller ve Pencere" onClose={() => setWinOpen(false)} />
        </Popover>

        <ThemePicker direction="down" compact />
        <UpdateBadge />

        <button type="button" className="export-btn ep-export-btn" onClick={onExport} title="Dışa aktar (Ctrl+E)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" x2="12" y1="15" y2="3" />
          </svg>
          <span>Dışa Aktar</span>
          <Kbd>Ctrl E</Kbd>
        </button>
      </div>
    </header>
  )
}
