import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Bot,
  Captions,
  ChevronRight,
  Clapperboard,
  Clock,
  Film,
  FolderClock,
  FolderOpen,
  LayoutGrid,
  List,
  Play,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react'
import { useEditor, type LeftTab } from '../store'
import { bridge, importFromFiles } from '../lib/media'
import { formatSize, relativeTime, type RecentItem, type RecentKind } from '../lib/recents'
import { formatAutosaveTime } from '../lib/autosave'
import { ensureVideoThumbnail, loadRecentThumbnailUrl } from '../lib/thumbnails'
import { UpdateBadge } from './UpdateDialog'
import { useAiBridgeUI } from './AIConnectDialog'
import { ThemePicker } from './ThemePicker'
import { Badge, EmptyState, IconButton, Select, Tabs, Toast, cx } from './ui'

type SortKey = 'recent' | 'name' | 'size' | 'duration'
type Layout = 'grid' | 'list'

interface FormatChip {
  id: string
  label: string
  w: number
  h: number
  fps: number
}

const FORMAT_CHIPS: FormatChip[] = [
  { id: '16:9', label: '16:9', w: 1920, h: 1080, fps: 30 },
  { id: '9:16', label: '9:16', w: 1080, h: 1920, fps: 30 },
  { id: '1:1', label: '1:1', w: 1080, h: 1080, fps: 30 },
  { id: '4:5', label: '4:5', w: 1080, h: 1350, fps: 30 },
]

const SORT_OPTIONS: Array<{ value: SortKey; label: string }> = [
  { value: 'recent', label: 'Son açılan' },
  { value: 'name', label: 'Ad (A–Z)' },
  { value: 'size', label: 'Boyut' },
  { value: 'duration', label: 'Süre' },
]

/* ------------------------------------------------------------------ */
/* Yardımcılar                                                         */
/* ------------------------------------------------------------------ */

function hashString(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a
}

function aspectLabel(w?: number, h?: number): string | null {
  if (!w || !h) return null
  const d = gcd(w, h)
  const rw = w / d
  const rh = h / d
  if (rw <= 32 && rh <= 32) return `${rw}:${rh}`
  const r = w / h
  if (Math.abs(r - 16 / 9) < 0.03) return '16:9'
  if (Math.abs(r - 9 / 16) < 0.03) return '9:16'
  if (Math.abs(r - 4 / 5) < 0.03) return '4:5'
  if (Math.abs(r - 1) < 0.03) return '1:1'
  return null
}

function formatDuration(sec?: number): string | null {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return null
  const total = Math.round(sec)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function initialsOf(name: string, kind: RecentKind): string {
  const words = name
    .replace(/\.[a-z0-9]{1,5}$/i, '')
    .split(/[\s_\-./]+/)
    .filter(Boolean)
  if (!words.length) return kind === 'project' ? 'PR' : 'VD'
  if (words.length === 1) return words[0].slice(0, 2).toLocaleUpperCase('tr-TR')
  return (words[0][0] + words[1][0]).toLocaleUpperCase('tr-TR')
}

function metaLine(item: RecentItem): string[] {
  const parts: string[] = []
  if (item.width && item.height) parts.push(`${item.width}×${item.height}`)
  const ratio = aspectLabel(item.width, item.height)
  if (ratio) parts.push(ratio)
  if (item.kind === 'project' && typeof item.clipCount === 'number') parts.push(`${item.clipCount} klip`)
  if (item.kind === 'project' && item.fps) parts.push(`${item.fps} fps`)
  return parts
}

/* ------------------------------------------------------------------ */
/* Kapak: önbellek + asenkron üretim + soyut yedek                     */
/* ------------------------------------------------------------------ */

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms))

function useRecentThumb(item: RecentItem): string | null {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setUrl(null)
    const run = async () => {
      // Kapak önbelleğe asenkron yazılır; kart hemen açıldıysa kısa aralıklarla yokla.
      const delays = [0, 220, 420, 700, 1100]
      for (const ms of delays) {
        if (ms) await sleep(ms)
        if (!alive) return
        try {
          const cached = await loadRecentThumbnailUrl(item.id)
          if (!alive) return
          if (cached) {
            setUrl(cached)
            return
          }
        } catch {
          // önbellek okunamadı — sonraki denemeye geç
        }
        if (item.kind === 'project' || item.thumbnail !== 'idb') break
      }
      if (!alive || item.kind !== 'video') return
      // Önbellekte yok: ilk kareden üret (bellek/IDB'ye yazar).
      try {
        const made = await ensureVideoThumbnail(item)
        if (alive && made) setUrl(made)
      } catch {
        // kapak üretilemediyse soyut yedek kapak kalır
      }
    }
    void run()
    return () => {
      alive = false
    }
  }, [item.id, item.kind, item.thumbnail, item.path])

  return url
}

function FallbackCover({ item }: { item: RecentItem }) {
  const seed = useMemo(() => hashString(item.id || item.name), [item.id, item.name])
  const bar = (shift: number) => 24 + ((seed >> shift) % 58)
  const playhead = 24 + (seed % 70)
  const clauses = (seed % 3) - 1
  return (
    <div className="hx-fallback" aria-hidden>
      <svg viewBox="0 0 320 180" preserveAspectRatio="none">
        <line x1="0" y1="54" x2="320" y2="54" className="hx-fb-rule" />
        <line x1="0" y1="90" x2="320" y2="90" className="hx-fb-rule" />
        <line x1="0" y1="126" x2="320" y2="126" className="hx-fb-rule" />
        <rect x="24" y="36" width={bar(2)} height="20" rx="4" className="hx-fb-clip" />
        <rect x={30 + bar(2)} y="36" width={bar(5)} height="20" rx="4" className="hx-fb-clip dim" />
        <rect x="24" y="72" width={bar(8)} height="20" rx="4" className="hx-fb-clip dim" />
        <rect x={30 + bar(8)} y="72" width={bar(11)} height="20" rx="4" className="hx-fb-clip" />
        <rect x="24" y="108" width={bar(13) + clauses * 4} height="20" rx="4" className="hx-fb-clip" />
        <rect x={30 + bar(13) + clauses * 4} y="108" width={bar(16)} height="20" rx="4" className="hx-fb-clip dim" />
        <line x1={playhead * 3.2} y1="18" x2={playhead * 3.2} y2="162" className="hx-fb-playhead" />
      </svg>
      <span className="hx-fb-initials">{initialsOf(item.name, item.kind)}</span>
    </div>
  )
}

function RecentCover({ item, mini = false }: { item: RecentItem; mini?: boolean }) {
  const url = useRecentThumb(item)
  const [failed, setFailed] = useState<string | null>(null)
  const show = Boolean(url) && failed !== url
  const dur = formatDuration(item.duration)
  return (
    <div className={cx('hx-cover', mini && 'hx-cover-mini')}>
      <FallbackCover item={item} />
      {show ? (
        <img
          className="hx-cover-img"
          src={url!}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailed(url)}
        />
      ) : null}
      {!mini ? (
        <span className={cx('hx-cover-kind', item.kind)}>
          {item.kind === 'project' ? <Clapperboard size={14} /> : <Film size={14} />}
          {item.kind === 'project' ? 'Proje' : 'Video'}
        </span>
      ) : null}
      {dur ? <span className="hx-cover-dur">{dur}</span> : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* İş akışı mini illüstrasyonları (özgün SVG)                          */
/* ------------------------------------------------------------------ */

function FlowArt({ kind }: { kind: 'wide' | 'tall' | 'wave' | 'captions' | 'color' | 'ai' }) {
  return (
    <svg className="hx-flow-art" viewBox="0 0 128 36" fill="none" aria-hidden>
      {kind === 'wide' ? (
        <>
          <rect x="4" y="6" width="92" height="24" rx="4" stroke="currentColor" strokeWidth="1.4" />
          <path d="M44 13.5v9l8-4.5z" fill="var(--accent)" />
          <rect x="100" y="14" width="24" height="8" rx="2" fill="currentColor" opacity=".3" />
          <circle cx="112" cy="18" r="2.2" fill="var(--accent)" />
        </>
      ) : null}
      {kind === 'tall' ? (
        <>
          <rect x="34" y="3" width="22" height="30" rx="4" stroke="currentColor" strokeWidth="1.4" />
          <path d="M42.5 13v10l7.5-5z" fill="var(--accent)" />
          <line x1="66" y1="10" x2="118" y2="10" stroke="currentColor" strokeWidth="1.4" opacity=".45" />
          <line x1="66" y1="18" x2="106" y2="18" stroke="currentColor" strokeWidth="1.4" opacity=".3" />
          <line x1="66" y1="26" x2="112" y2="26" stroke="currentColor" strokeWidth="1.4" opacity=".22" />
          <rect x="8" y="10" width="14" height="6" rx="2" fill="var(--accent)" opacity=".75" />
          <rect x="8" y="20" width="14" height="6" rx="2" fill="currentColor" opacity=".28" />
        </>
      ) : null}
      {kind === 'wave' ? (
        <>
          {[6, 12, 20, 30, 22, 14, 8, 16, 28, 34, 20, 12, 6, 10, 18, 26, 16, 8].map((h, i) => (
            <rect
              key={i}
              x={8 + i * 6.5}
              y={18 - h / 2}
              width="3.2"
              height={h}
              rx="1.6"
              fill={i > 7 && i < 12 ? 'var(--accent)' : 'currentColor'}
              opacity={i > 7 && i < 12 ? 0.9 : 0.35}
            />
          ))}
        </>
      ) : null}
      {kind === 'captions' ? (
        <>
          <rect x="10" y="5" width="108" height="26" rx="4" stroke="currentColor" strokeWidth="1.3" opacity=".55" />
          <rect x="22" y="13" width="46" height="4" rx="2" fill="currentColor" opacity=".4" />
          <rect x="22" y="21" width="66" height="4" rx="2" fill="currentColor" opacity=".28" />
          <rect x="76" y="13" width="26" height="4" rx="2" fill="var(--accent)" />
        </>
      ) : null}
      {kind === 'color' ? (
        <>
          <rect x="10" y="8" width="34" height="20" rx="4" fill="currentColor" opacity=".3" />
          <rect x="48" y="8" width="34" height="20" rx="4" fill="var(--accent)" opacity=".85" />
          <rect x="86" y="8" width="34" height="20" rx="4" stroke="currentColor" strokeWidth="1.3" opacity=".5" />
          <path d="M96 18h14M108 15l4 3-4 3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" opacity=".7" />
        </>
      ) : null}
      {kind === 'ai' ? (
        <>
          <path d="M26 10h22M26 26h22M94 18h18M52 13l36 8M52 24l36-8" stroke="currentColor" strokeWidth="1.3" opacity=".45" />
          <circle cx="22" cy="10" r="4.5" fill="currentColor" opacity=".5" />
          <circle cx="22" cy="26" r="4.5" fill="currentColor" opacity=".5" />
          <circle cx="70" cy="18" r="7" fill="var(--accent)" opacity=".9" />
          <circle cx="118" cy="18" r="4.5" fill="currentColor" opacity=".5" />
        </>
      ) : null}
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* HomeScreen                                                          */
/* ------------------------------------------------------------------ */

export function HomeScreen() {
  const recents = useEditor((s) => s.recents)
  const toast = useEditor((s) => s.toast)
  const autosavePending = useEditor((s) => s.autosavePending)
  const aiOn = useAiBridgeUI((s) => Boolean(s.info?.enabled))
  const [tab, setTab] = useState<RecentKind>('project')
  const [query, setQuery] = useState('')
  const [layout, setLayout] = useState<Layout>('grid')
  const [sort, setSort] = useState<SortKey>('recent')
  const [dragOver, setDragOver] = useState(false)
  const dragDepth = useRef(0)
  const [now, setNow] = useState(() => Date.now())
  const libraryRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  const counts = useMemo(
    () => ({
      project: recents.filter((r) => r.kind === 'project').length,
      video: recents.filter((r) => r.kind === 'video').length,
    }),
    [recents],
  )

  const tabItems = useMemo(
    () => [
      { id: 'project' as RecentKind, label: 'Projeler', icon: <FolderClock size={14} />, count: counts.project },
      { id: 'video' as RecentKind, label: 'Videolar', icon: <Film size={14} />, count: counts.video },
    ],
    [counts],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR')
    return recents.filter((r) => r.kind === tab && (!q || r.name.toLocaleLowerCase('tr-TR').includes(q)))
  }, [recents, tab, query])

  const items = useMemo(() => {
    const list = [...filtered]
    list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name, 'tr')
      if (sort === 'size') return (b.size ?? 0) - (a.size ?? 0)
      if (sort === 'duration') return (b.duration ?? 0) - (a.duration ?? 0)
      return (b.updatedAt ?? b.openedAt) - (a.updatedAt ?? a.openedAt) || b.openedAt - a.openedAt
    })
    return list
  }, [filtered, sort])

  const st = useEditor.getState
  const open = (kind: RecentKind, path: string) => {
    if (kind === 'project') void st().openRecentProject(path)
    else void st().openRecentVideo(path)
  }

  const startTemplate = (w: number, h: number, fps: number, label: string, after?: () => void) => {
    const s = useEditor.getState()
    s.newProject()
    s.setProjectSettings({ width: w, height: h, fps, name: `${label} Proje` })
    after?.()
  }

  const startWorkflow = (w: number, h: number, fps: number, label: string, tabId?: LeftTab) => {
    startTemplate(w, h, fps, label, tabId ? () => useEditor.getState().setLeftTab(tabId) : undefined)
  }

  const goTab = (next: RecentKind) => {
    if (next !== tab) {
      setTab(next)
      setQuery('')
    }
    requestAnimationFrame(() => libraryRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }))
  }

  const clearQuery = () => setQuery('')

  return (
    <div
      className={cx('home', 'hx-home', dragOver && 'hx-drag')}
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        dragDepth.current += 1
        setDragOver(true)
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDragOver(false)
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={async (e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        dragDepth.current = 0
        setDragOver(false)
        const files = Array.from(e.dataTransfer.files)
        if (!files.length) return
        st().newProject()
        try {
          const imported = await importFromFiles(files)
          for (const a of imported) useEditor.getState().addAsset(a)
          if (!imported.length) useEditor.getState().notify('Dosyalar açılamadı')
        } catch (err) {
          console.warn(err)
          useEditor.getState().notify('Dosyalar açılamadı')
        }
      }}
    >
      {/* ---------------- Sidebar ---------------- */}
      <aside className="hx-side" aria-label="Çalışma alanı">
        <div className="hx-brand">
          <div className="hx-logo" aria-hidden>
            <svg viewBox="0 0 32 32" width="18" height="18">
              <rect x="5" y="8" width="22" height="16" rx="3.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
              <path d="M14.4 12.6v6.8l5.6-3.4z" fill="currentColor" />
            </svg>
          </div>
          <div className="hx-brand-text">
            <strong>Chester</strong>
            <span>Studio Grade</span>
          </div>
        </div>

        <div className="hx-side-scroll">
          <button type="button" className="hx-cta" onClick={() => st().newProject()} title="Yeni Proje">
            <Plus size={16} />
            <span>Yeni Proje</span>
          </button>

          <nav className="hx-nav" aria-label="Gezinme">
            <div className="hx-nav-group">
              <span className="hx-nav-title">Çalışma</span>
              <button
                type="button"
                className={cx('hx-nav-item', tab === 'project' && 'is-active')}
                aria-current={tab === 'project' ? 'page' : undefined}
                onClick={() => goTab('project')}
                title="Projeler"
              >
                <FolderClock size={16} />
                <span className="hx-nav-label">Projeler</span>
                <em className="hx-nav-count">{counts.project}</em>
              </button>
              <button
                type="button"
                className={cx('hx-nav-item', tab === 'video' && 'is-active')}
                aria-current={tab === 'video' ? 'page' : undefined}
                onClick={() => goTab('video')}
                title="Videolar"
              >
                <Film size={16} />
                <span className="hx-nav-label">Videolar</span>
                <em className="hx-nav-count">{counts.video}</em>
              </button>
              <button
                type="button"
                className="hx-nav-item"
                onClick={() => void st().loadProjectFile()}
                title="Proje Aç"
              >
                <FolderOpen size={16} />
                <span className="hx-nav-label">Proje Aç</span>
              </button>
            </div>

            <div className="hx-nav-group">
              <span className="hx-nav-title">Araçlar</span>
              <button
                type="button"
                className="hx-nav-item"
                onClick={() => void st().startWithVideos()}
                title="Video ile Başla"
              >
                <Upload size={16} />
                <span className="hx-nav-label">Video ile Başla</span>
              </button>
              <button
                type="button"
                className="hx-nav-item"
                onClick={() => useAiBridgeUI.getState().setOpen(true)}
                title="AI Bağla (MCP)"
              >
                <Bot size={16} />
                <span className="hx-nav-label">AI Bağla (MCP)</span>
                <i className={cx('hx-nav-dot', aiOn && 'on')} aria-hidden />
              </button>
            </div>
          </nav>
        </div>

        <div className="hx-side-foot">
          <div className="hx-side-theme">
            <ThemePicker direction="up" />
          </div>
          <div className="hx-side-version">
            <span className="hx-ver-label">Sürüm</span>
            <UpdateBadge />
          </div>
        </div>
      </aside>

      {/* ---------------- Çalışma alanı ---------------- */}
      <div className="hx-stage">
        <header className="hx-topbar">
          <div className="hx-topbar-left">
            <span className="hx-crumb">Çalışma Alanı</span>
            <ChevronRight size={14} className="hx-crumb-sep" aria-hidden />
            <strong>Proje Merkezi</strong>
            <Badge tone="outline">Studio Grade</Badge>
          </div>
          <div className="hx-topbar-right">
            <span className="hx-topbar-stat">
              <FolderClock size={14} /> {counts.project} proje
            </span>
            <span className="hx-topbar-stat">
              <Film size={14} /> {counts.video} video
            </span>
            <span className="hx-topbar-hint">
              <Upload size={14} /> Medyayı sürükle bırak
            </span>
          </div>
        </header>

        <div className="hx-scroll">
          <div className="hx-inner">
            {/* Hero */}
            <section className="hx-hero" aria-label="Hızlı başlangıç">
              <div className="hx-start">
                <svg className="hx-start-art" viewBox="0 0 240 120" fill="none" aria-hidden>
                  <rect x="130" y="14" width="86" height="20" rx="4" className="hx-start-clip dim" />
                  <rect x="110" y="42" width="68" height="20" rx="4" className="hx-start-clip" />
                  <rect x="186" y="42" width="40" height="20" rx="4" className="hx-start-clip dim" />
                  <rect x="146" y="70" width="82" height="20" rx="4" className="hx-start-clip dim" />
                  <line x1="168" y1="4" x2="168" y2="116" className="hx-start-playhead" />
                  <circle cx="168" cy="4" r="3" className="hx-start-knob" />
                </svg>
                <div className="hx-start-eyebrow">
                  <Badge tone="accent" dot>
                    Yeni Proje
                  </Badge>
                  <span>Boş zaman çizelgesi</span>
                </div>
                <h1>Kurguya hazır bir tuval aç</h1>
                <p>Formatını seç, medyanı ekle; gerisini zaman çizelgesi halleder.</p>
                <div className="hx-start-actions">
                  <button type="button" className="hx-primary" onClick={() => st().newProject()}>
                    <Plus size={16} /> Yeni Proje Oluştur
                  </button>
                  <div className="hx-chips" role="group" aria-label="Hızlı format seçimi">
                    {FORMAT_CHIPS.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className="hx-chip"
                        onClick={() => startTemplate(f.w, f.h, f.fps, f.id === '9:16' ? 'Dikey' : f.id === '1:1' ? 'Kare' : f.id === '4:5' ? 'Portre' : 'YouTube')}
                        title={`${f.label} · ${f.w}×${f.h} · ${f.fps} fps`}
                        aria-label={`${f.label} oranında yeni proje (${f.w}×${f.h})`}
                      >
                        <span className="hx-chip-ratio">{f.label}</span>
                        <span className="hx-chip-dim">{f.w}×{f.h}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="hx-import"
                onClick={() => void st().startWithVideos()}
                title="Medya içe aktar"
              >
                <span className="hx-import-icon" aria-hidden>
                  <Upload size={18} />
                </span>
                <span className="hx-import-text">
                  <strong>Medya içe aktar</strong>
                  <span>Videoyu sürükle veya seç</span>
                </span>
                <span className="hx-import-formats">MP4 · MOV · WebM · WAV · MP3</span>
              </button>
            </section>

            {/* İş akışları */}
            <section className="hx-section" aria-label="İş akışları">
              <div className="hx-section-head">
                <h2>İş akışları</h2>
                <span>Hazır başlangıçlar</span>
              </div>
              <div className="hx-flows">
                <button type="button" className="hx-flow" onClick={() => startWorkflow(1920, 1080, 30, 'YouTube')}>
                  <FlowArt kind="wide" />
                  <strong>YouTube</strong>
                  <span>16:9 · 1080p</span>
                </button>
                <button type="button" className="hx-flow" onClick={() => startWorkflow(1080, 1920, 30, 'Shorts')}>
                  <FlowArt kind="tall" />
                  <strong>Shorts / Reels</strong>
                  <span>9:16 · dikey</span>
                </button>
                <button type="button" className="hx-flow" onClick={() => startWorkflow(1920, 1080, 30, 'Podcast', 'sfx')}>
                  <FlowArt kind="wave" />
                  <strong>Podcast / Ses</strong>
                  <span>Ses öncelikli</span>
                </button>
                <button type="button" className="hx-flow" onClick={() => startWorkflow(1920, 1080, 30, 'Altyazı', 'text')}>
                  <FlowArt kind="captions" />
                  <strong>Altyazı</strong>
                  <span>Metin & altyazı</span>
                </button>
                <button type="button" className="hx-flow" onClick={() => startWorkflow(1920, 1080, 30, 'Renk', 'library')}>
                  <FlowArt kind="color" />
                  <strong>Renk / LUT</strong>
                  <span>Renk kütüphanesi</span>
                </button>
                <button type="button" className="hx-flow" onClick={() => useAiBridgeUI.getState().setOpen(true)}>
                  <FlowArt kind="ai" />
                  <strong>AI Bağla</strong>
                  <span>{aiOn ? 'MCP bağlı' : 'MCP · otomasyon'}</span>
                </button>
              </div>
            </section>

            {/* Kurtarma bildirimi */}
            {autosavePending ? (
              <div className="hx-recovery" role="status">
                <span className="hx-recovery-icon" aria-hidden>
                  <RotateCcw size={16} />
                </span>
                <div className="hx-recovery-text">
                  <strong>Kaydedilmemiş çalışma bulundu</strong>
                  <span>{formatAutosaveTime(autosavePending.savedAt)} · kaldığın yerden devam edebilirsin</span>
                </div>
                <div className="hx-recovery-actions">
                  <button
                    type="button"
                    className="hx-soft-btn"
                    onClick={async () => {
                      const ok = await st().restoreAutosave()
                      if (ok) st().setView('editor')
                    }}
                  >
                    Geri yükle
                  </button>
                  <button type="button" className="hx-ghost-btn" onClick={() => st().discardAutosave()}>
                    Yoksay
                  </button>
                </div>
              </div>
            ) : null}

            {/* Kütüphane */}
            <section className="hx-lib" aria-label="Son projeler ve videolar" ref={libraryRef}>
              <div className="hx-lib-tabs">
                <Tabs items={tabItems} value={tab} onChange={goTab} ariaLabel="Proje ve video listesi" />
                <span className="hx-lib-count">
                  {items.length}
                  {query.trim() ? ` / ${tab === 'project' ? counts.project : counts.video}` : ''} kayıt
                </span>
              </div>

              <div className="hx-lib-bar">
                <h2>{tab === 'project' ? 'Son Projeler' : 'Videolar'}</h2>
                <div className="hx-lib-tools">
                  <label className="hx-search">
                    <Search size={14} aria-hidden />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={tab === 'project' ? 'Projelerde ara…' : 'Videolarda ara…'}
                      spellCheck={false}
                      aria-label={tab === 'project' ? 'Projelerde ara' : 'Videolarda ara'}
                    />
                    {query ? (
                      <button type="button" className="hx-search-clear" onClick={clearQuery} aria-label="Aramayı temizle">
                        <X size={14} />
                      </button>
                    ) : null}
                  </label>
                  <div className="hx-sort">
                    <Select
                      value={sort}
                      options={SORT_OPTIONS}
                      onChange={(v) => setSort(v as SortKey)}
                      ariaLabel="Sıralama"
                      className="hx-sort-select"
                    />
                  </div>
                  <div className="hx-view-toggle" role="group" aria-label="Görünüm">
                    <button
                      type="button"
                      className={cx('hx-view-btn', layout === 'grid' && 'is-active')}
                      aria-pressed={layout === 'grid'}
                      aria-label="Kart görünümü"
                      title="Kart görünümü"
                      onClick={() => setLayout('grid')}
                    >
                      <LayoutGrid size={14} />
                    </button>
                    <button
                      type="button"
                      className={cx('hx-view-btn', layout === 'list' && 'is-active')}
                      aria-pressed={layout === 'list'}
                      aria-label="Liste görünümü"
                      title="Liste görünümü"
                      onClick={() => setLayout('list')}
                    >
                      <List size={14} />
                    </button>
                  </div>
                </div>
              </div>

              {items.length === 0 ? (
                query.trim() ? (
                  <div className="hx-empty-card">
                    <EmptyState
                      icon={<Search size={18} />}
                      title="Eşleşen kayıt yok"
                      description={`"${query.trim()}" aramasıyla eşleşen ${tab === 'project' ? 'proje' : 'video'} bulunamadı.`}
                      action={
                        <button type="button" className="hx-soft-btn" onClick={clearQuery}>
                          Aramayı temizle
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="hx-empty-card">
                    <div className="hx-empty-head">
                      <span className="hx-empty-badge" aria-hidden>
                        {tab === 'project' ? <Clapperboard size={18} /> : <Film size={18} />}
                      </span>
                      <div>
                        <h3>{tab === 'project' ? 'Henüz proje yok' : 'Henüz video yok'}</h3>
                        <p>Üç adımda ilk kurguna başla; kaydettiğin projeler burada kapaklarıyla listelenir.</p>
                      </div>
                    </div>
                    <ol className="hx-steps">
                      <li>
                        <span className="hx-step-no">01</span>
                        <strong>Proje oluştur</strong>
                        <p>Bir format seç veya boş bir zaman çizelgesiyle başla.</p>
                        <button type="button" className="hx-soft-btn" onClick={() => st().newProject()}>
                          <Clapperboard size={14} /> Yeni Proje
                        </button>
                      </li>
                      <li>
                        <span className="hx-step-no">02</span>
                        <strong>Medya ekle</strong>
                        <p>Video, ses ve görselleri içe aktar ya da pencereye sürükle.</p>
                        <button type="button" className="hx-soft-btn" onClick={() => void st().startWithVideos()}>
                          <Upload size={14} /> Medya içe aktar
                        </button>
                      </li>
                      <li>
                        <span className="hx-step-no">03</span>
                        <strong>Zaman çizelgesine sürükle</strong>
                        <p>Klipleri düzenle, geçiş ve renk ekle, dışa aktar.</p>
                      </li>
                    </ol>
                    <p className="hx-empty-tip">İpucu: Medya dosyalarını pencerenin herhangi bir yerine sürükleyip bırakabilirsin.</p>
                  </div>
                )
              ) : layout === 'grid' ? (
                <div className="hx-grid">
                  {items.map((r) => (
                    <article key={r.id} className="hx-card" title={r.path}>
                      <div
                        className="hx-card-hit"
                        role="button"
                        tabIndex={0}
                        aria-label={`${r.kind === 'project' ? 'Projeyi' : 'Videoyu'} aç: ${r.name}`}
                        onClick={() => open(r.kind, r.path)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            open(r.kind, r.path)
                          }
                        }}
                      >
                        <div className="hx-card-thumb">
                          <RecentCover item={r} />
                          <span className="hx-card-open" aria-hidden>
                            <Play size={14} /> Aç
                          </span>
                        </div>
                        <div className="hx-card-body">
                          <strong className="hx-card-title">{r.name}</strong>
                          <div className="hx-card-meta">
                            <span>{relativeTime(r.updatedAt ?? r.openedAt, now)}</span>
                            <i aria-hidden>·</i>
                            <span>{formatSize(r.size)}</span>
                          </div>
                          {metaLine(r).length ? (
                            <div className="hx-card-chips">
                              {metaLine(r).map((m) => (
                                <span key={m}>{m}</span>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </div>
                      <div className="hx-card-actions">
                        <IconButton
                          size="sm"
                          label="Klasörde göster"
                          onClick={() => void bridge?.showInFolder(r.path)}
                        >
                          <FolderOpen size={14} />
                        </IconButton>
                        <IconButton size="sm" label="Listeden kaldır" onClick={() => st().forgetRecent(r.id)}>
                          <Trash2 size={14} />
                        </IconButton>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="hx-table" role="table" aria-label={tab === 'project' ? 'Son projeler' : 'Videolar'}>
                  <div className="hx-row hx-row-head" role="row">
                    <span role="columnheader" className="hx-col-thumb" />
                    <span role="columnheader">Ad</span>
                    <span role="columnheader">Tür</span>
                    <span role="columnheader">Son açılış</span>
                    <span role="columnheader">Boyut</span>
                    <span role="columnheader" className="hx-col-actions" />
                  </div>
                  {items.map((r) => (
                    <div key={r.id} className="hx-row" role="row" title={r.path}>
                      <div
                        className="hx-row-hit"
                        role="button"
                        tabIndex={0}
                        aria-label={`${r.kind === 'project' ? 'Projeyi' : 'Videoyu'} aç: ${r.name}`}
                        onClick={() => open(r.kind, r.path)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            open(r.kind, r.path)
                          }
                        }}
                      >
                        <span className="hx-col-thumb">
                          <RecentCover item={r} mini />
                        </span>
                        <span className="hx-row-name">
                          <strong>{r.name}</strong>
                          {metaLine(r).length ? <small>{metaLine(r).join(' · ')}</small> : null}
                        </span>
                        <span className="hx-row-type">
                          {r.kind === 'project' ? <Clapperboard size={14} /> : <Film size={14} />}
                          {r.kind === 'project' ? 'Chester Projesi' : 'Video'}
                        </span>
                        <span className="hx-row-time">
                          <Clock size={14} />
                          {relativeTime(r.updatedAt ?? r.openedAt, now)}
                        </span>
                        <span className="hx-row-size">{formatSize(r.size)}</span>
                      </div>
                      <span className="hx-row-actions">
                        <IconButton size="sm" label="Klasörde göster" onClick={() => void bridge?.showInFolder(r.path)}>
                          <FolderOpen size={14} />
                        </IconButton>
                        <IconButton size="sm" label="Listeden kaldır" onClick={() => st().forgetRecent(r.id)}>
                          <Trash2 size={14} />
                        </IconButton>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Sürükle-bırak katmanı */}
      {dragOver ? (
        <div className="hx-drop" aria-hidden>
          <div className="hx-drop-card">
            <span className="hx-drop-icon">
              <Upload size={20} />
            </span>
            <strong>Medyayı buraya bırak</strong>
            <span>Yeni bir proje açılır ve dosyalar zaman çizelgesine eklenir</span>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="hx-toast-wrap">
          <Toast text={toast.text} />
        </div>
      ) : null}
    </div>
  )
}
