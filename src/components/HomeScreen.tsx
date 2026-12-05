import { useEffect, useMemo, useState } from 'react'
import { Bot, FolderOpen, Film, Plus, Search, Trash2, Monitor, Moon, Sun } from 'lucide-react'
import { useEditor, type AppTheme } from '../store'
import { bridge } from '../lib/media'
import { formatSize, relativeTime, type RecentKind } from '../lib/recents'
import { formatAutosaveTime } from '../lib/autosave'
import { UpdateBadge } from './UpdateDialog'
import { useAiBridgeUI } from './AIConnectDialog'

export function HomeScreen() {
  const recents = useEditor((s) => s.recents)
  const theme = useEditor((s) => s.theme)
  const setTheme = useEditor((s) => s.setTheme)
  const toast = useEditor((s) => s.toast)
  const autosavePending = useEditor((s) => s.autosavePending)
  const [tab, setTab] = useState<RecentKind>('project')
  const [query, setQuery] = useState('')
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

  return (
    <div className="home">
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
          <div className="theme-switch" role="group" aria-label="Arayüz Teması">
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
          <div className="home-version">
            <span>Chester {version ? `v${version}` : ''}</span>
            <UpdateBadge />
          </div>
        </div>
      </aside>

      <main className="home-main">
        <h1>Hoş geldin</h1>
        <p className="home-sub">Bir projeye devam et ya da yeni bir video ile başla.</p>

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
          <label className="home-search">
            <Search size={13} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'project' ? 'Projelerde ara…' : 'Videolarda ara…'}
              spellCheck={false}
            />
          </label>
        </div>

        <div className="home-table">
          <div className="home-row head">
            <span>Ad</span>
            <span>Tür</span>
            <span>Son açılış</span>
            <span>Boyut</span>
            <span />
          </div>
          {items.length === 0 ? (
            <div className="home-empty">
              {tab === 'project' ? (
                <>
                  <strong>Henüz proje yok</strong>
                  <span>Yeni Proje ile başla; kaydettiğin projeler burada görünecek.</span>
                </>
              ) : (
                <>
                  <strong>Henüz video yok</strong>
                  <span>İçe aktardığın videolar burada listelenir. “Video ile Başla” ile hemen dene.</span>
                </>
              )}
            </div>
          ) : (
            items.map((r) => (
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
            ))
          )}
        </div>
      </main>

      {toast ? <div className="toast">{toast.text}</div> : null}
    </div>
  )
}
