import { useEffect, useMemo, useState } from 'react'
import { Bot, FolderOpen, Film, LayoutGrid, List, MonitorPlay, Plus, Search, Smartphone, Square, Trash2 } from 'lucide-react'
import { useEditor } from '../store'
import { bridge, importFromFiles } from '../lib/media'
import { formatSize, relativeTime, type RecentKind } from '../lib/recents'
import { formatAutosaveTime } from '../lib/autosave'
import { UpdateBadge } from './UpdateDialog'
import { useAiBridgeUI } from './AIConnectDialog'
import { ThemePicker } from './ThemePicker'

const QUICK_TEMPLATES = [
  { id: 'yt', label: 'YouTube', ratio: '16:9', w: 1920, h: 1080, fps: 30, Icon: MonitorPlay },
  { id: 'reels', label: 'TikTok / Reels', ratio: '9:16', w: 1080, h: 1920, fps: 30, Icon: Smartphone },
  { id: 'square', label: 'Instagram', ratio: '1:1', w: 1080, h: 1080, fps: 30, Icon: Square },
  { id: 'portrait', label: 'Portre Akış', ratio: '4:5', w: 1080, h: 1350, fps: 30, Icon: Smartphone },
]

export function HomeScreen() {
  const recents = useEditor((s) => s.recents)
  const toast = useEditor((s) => s.toast)
  const autosavePending = useEditor((s) => s.autosavePending)
  const [tab, setTab] = useState<RecentKind>('project')
  const [query, setQuery] = useState('')
  const [layout, setLayout] = useState<'grid' | 'list'>('grid')
  const [dragOver, setDragOver] = useState(false)
  const [version, setVersion] = useState('')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    void bridge?.version().then(setVersion).catch(() => undefined)
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return recents.filter((r) => r.kind === tab && (!q || r.name.toLowerCase().includes(q)))
  }, [recents, tab, query])

  const counts = useMemo(
    () => ({
      project: recents.filter((r) => r.kind === 'project').length,
      video: recents.filter((r) => r.kind === 'video').length,
    }),
    [recents],
  )

  const st = useEditor.getState
  const open = (kind: RecentKind, path: string) => {
    if (kind === 'project') void st().openRecentProject(path)
    else void st().openRecentVideo(path)
  }

  const startTemplate = (w: number, h: number, fps: number, label: string) => {
    st().newProject()
    st().setProjectSettings({ width: w, height: h, fps, name: `${label} Proje` })
  }

  return (
    <div
      className={`home${dragOver ? ' home-drag-over' : ''}`}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(true)
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={async (e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragOver(false)
        const files = Array.from(e.dataTransfer.files)
        if (!files.length) return
        st().newProject()
        const imported = await importFromFiles(files)
        for (const a of imported) st().addAsset(a)
      }}
    >
      <aside className="home-side">
        <div className="home-brand">
          <div className="logo" aria-hidden>
            <svg viewBox="0 0 32 32" width="20" height="20">
              <rect x="5" y="8" width="22" height="16" rx="3.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
              <path d="M14.4 12.6v6.8l5.6-3.4z" fill="currentColor" />
            </svg>
          </div>
          <div>
            <strong>Chester</strong>
            <span>video editör</span>
          </div>
        </div>

        <button type="button" className="home-primary" onClick={() => st().newProject()}>
          <Plus size={15} /> Yeni Proje
        </button>
        <button type="button" className="home-link" onClick={() => void st().loadProjectFile()}>
          <FolderOpen size={14} /> Proje Aç
        </button>
        <button type="button" className="home-link" onClick={() => void st().startWithVideos()}>
          <Film size={14} /> Video ile Başla
        </button>
        <button type="button" className="home-link" onClick={() => useAiBridgeUI.getState().setOpen(true)}>
          <Bot size={14} /> AI Bağla (MCP)
        </button>

        <div className="home-side-foot">
          <ThemePicker direction="up" />
          <div className="home-version">
            <span>Chester {version ? `v${version}` : ''}</span>
            <UpdateBadge />
          </div>
        </div>
      </aside>

      <main className="home-main">
        <h1>Projelerim</h1>
        <p className="home-sub">Bir şablonla hemen başla, video sürükleyip bırak ya da eski bir projeye devam et.</p>

        <div className="home-templates">
          {QUICK_TEMPLATES.map(({ id, label, ratio, w, h, fps, Icon }) => (
            <button
              key={id}
              type="button"
              className="home-tpl-card"
              onClick={() => startTemplate(w, h, fps, label)}
              title={`${w}×${h} · ${fps} fps`}
            >
              <div className="home-tpl-icon">
                <Icon size={18} />
              </div>
              <div className="home-tpl-meta">
                <strong>{label}</strong>
                <span>{ratio} · {w}×{h}</span>
              </div>
            </button>
          ))}
        </div>

        {autosavePending ? (
          <div className="home-recovery">
            <div>
              <strong>Kaydedilmemiş çalışma bulundu</strong>
              <span>{formatAutosaveTime(autosavePending.savedAt)}</span>
            </div>
            <div className="home-recovery-actions">
              <button
                type="button"
                className="home-primary small"
                onClick={async () => {
                  const ok = await st().restoreAutosave()
                  if (ok) st().setView('editor')
                }}
              >
                Geri yükle
              </button>
              <button type="button" className="home-link small" onClick={() => st().discardAutosave()}>
                Yoksay
              </button>
            </div>
          </div>
        ) : null}

        <div className="home-toolbar">
          <div className="home-tabs" role="tablist">
            <button type="button" className={tab === 'project' ? 'active' : ''} onClick={() => setTab('project')}>
              Projeler <em>{counts.project}</em>
            </button>
            <button type="button" className={tab === 'video' ? 'active' : ''} onClick={() => setTab('video')}>
              Videolar <em>{counts.video}</em>
            </button>
          </div>
          <div className="home-toolbar-right">
            <label className="home-search">
              <Search size={13} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'project' ? 'Projelerde ara…' : 'Videolarda ara…'}
                spellCheck={false}
              />
            </label>
            <div className="home-layout-toggle" role="group" aria-label="Görünüm">
              <button type="button" className={layout === 'grid' ? 'active' : ''} onClick={() => setLayout('grid')} title="Kart görünümü">
                <LayoutGrid size={13} />
              </button>
              <button type="button" className={layout === 'list' ? 'active' : ''} onClick={() => setLayout('list')} title="Liste görünümü">
                <List size={13} />
              </button>
            </div>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="home-table">
            <div className="home-empty">
              {tab === 'project' ? (
                <>
                  <strong>Henüz proje yok</strong>
                  <span>Yukarıdaki şablonlardan biriyle başla; kaydettiğin projeler burada kart olarak listelenecek.</span>
                </>
              ) : (
                <>
                  <strong>Henüz video yok</strong>
                  <span>İçe aktardığın videolar burada listelenir. Buraya dosya sürükleyip de başlayabilirsin.</span>
                </>
              )}
            </div>
          </div>
        ) : layout === 'grid' ? (
          <div className="home-grid">
            {items.map((r) => (
              <div
                key={r.id}
                className="home-card"
                role="button"
                tabIndex={0}
                title={r.path}
                onClick={() => open(r.kind, r.path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') open(r.kind, r.path)
                }}
              >
                <div className={`home-card-thumb ${r.kind}`}>
                  {r.kind === 'project' ? <FolderOpen size={24} /> : <Film size={24} />}
                  <span className="home-card-badge">{r.kind === 'project' ? 'PROJE' : 'VİDEO'}</span>
                </div>
                <div className="home-card-body">
                  <strong className="home-card-title">{r.name}</strong>
                  <div className="home-card-meta">
                    <span>{relativeTime(r.openedAt, now)}</span>
                    <span>{formatSize(r.size)}</span>
                  </div>
                </div>
                <div className="home-card-actions" onClick={(e) => e.stopPropagation()}>
                  <button type="button" title="Klasörde göster" onClick={() => void bridge?.showInFolder(r.path)}>
                    <FolderOpen size={12} />
                  </button>
                  <button type="button" title="Listeden kaldır" onClick={() => st().forgetRecent(r.id)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="home-table">
            <div className="home-row head">
              <span>Ad</span>
              <span>Tür</span>
              <span>Son açılış</span>
              <span>Boyut</span>
              <span />
            </div>
            {items.map((r) => (
              <div
                key={r.id}
                className="home-row item"
                role="button"
                tabIndex={0}
                title={r.path}
                onClick={() => open(r.kind, r.path)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') open(r.kind, r.path)
                }}
              >
                <span className="home-name">
                  {r.kind === 'project' ? <FolderOpen size={14} /> : <Film size={14} />}
                  {r.name}
                </span>
                <span>{r.kind === 'project' ? 'Chester Projesi' : 'Video'}</span>
                <span>{relativeTime(r.openedAt, now)}</span>
                <span>{formatSize(r.size)}</span>
                <span className="home-row-actions" onClick={(e) => e.stopPropagation()}>
                  <button type="button" title="Klasörde göster" onClick={() => void bridge?.showInFolder(r.path)}>
                    <FolderOpen size={13} />
                  </button>
                  <button type="button" title="Listeden kaldır" onClick={() => st().forgetRecent(r.id)}>
                    <Trash2 size={13} />
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </main>

      {toast ? <div className="toast">{toast.text}</div> : null}
    </div>
  )
}
