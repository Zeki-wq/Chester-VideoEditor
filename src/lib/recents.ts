export type RecentKind = 'project' | 'video'

export interface RecentItem {
  id: string
  kind: RecentKind
  name: string
  path: string
  size?: number
  openedAt: number
}

const KEY = 'chester.recents.v1'
const MAX = 40

export function loadRecents(): RecentItem[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return []
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((r) => r && typeof r.path === 'string' && (r.kind === 'project' || r.kind === 'video'))
      .map((r) => ({
        id: String(r.id ?? `${r.kind}:${r.path}`),
        kind: r.kind as RecentKind,
        name: String(r.name ?? r.path),
        path: r.path as string,
        size: typeof r.size === 'number' ? r.size : undefined,
        openedAt: typeof r.openedAt === 'number' ? r.openedAt : Date.now(),
      }))
      .sort((a, b) => b.openedAt - a.openedAt)
  } catch {
    return []
  }
}

function save(list: RecentItem[]): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
    }
  } catch {
    // yoksay
  }
}

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export function addRecent(kind: RecentKind, path: string, size?: number, name?: string): RecentItem[] {
  if (!path) return loadRecents()
  const id = `${kind}:${path.toLowerCase()}`
  const list = loadRecents().filter((r) => r.id !== id)
  const stripped = (name ?? baseName(path)).replace(/\.(chester|kurgu|json)$/i, '')
  list.unshift({ id, kind, name: kind === 'project' ? stripped : name ?? baseName(path), path, size, openedAt: Date.now() })
  save(list)
  return list.slice(0, MAX)
}

export function removeRecent(id: string): RecentItem[] {
  const list = loadRecents().filter((r) => r.id !== id)
  save(list)
  return list
}

export function clearRecents(kind?: RecentKind): RecentItem[] {
  const list = kind ? loadRecents().filter((r) => r.kind !== kind) : []
  save(list)
  return list
}

export function relativeTime(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts)
  const min = Math.floor(diff / 60_000)
  if (min < 1) return 'az önce'
  if (min < 60) return `${min} dakika önce`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} saat önce`
  const day = Math.floor(hr / 24)
  if (day < 30) return `${day} gün önce`
  const mon = Math.floor(day / 30)
  if (mon < 12) return `${mon} ay önce`
  return `${Math.floor(mon / 12)} yıl önce`
}

export function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}
