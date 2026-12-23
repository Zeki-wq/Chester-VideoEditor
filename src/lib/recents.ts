export type RecentKind = 'project' | 'video'

export interface RecentItem {
  id: string
  kind: RecentKind
  name: string
  path: string
  size?: number
  openedAt: number
  /** blobStore'daki kapak önbelleğine işaret eder (veri URL'i localStorage'a yazılmaz). */
  thumbnail?: string
  duration?: number
  width?: number
  height?: number
  fps?: number
  clipCount?: number
  updatedAt?: number
}

export interface RecentMeta {
  size?: number
  thumbnail?: string
  duration?: number
  width?: number
  height?: number
  fps?: number
  clipCount?: number
  updatedAt?: number
}

const KEY = 'chester.recents.v2'
const LEGACY_KEY = 'chester.recents.v1'
const MAX = 40

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    return window.localStorage
  } catch {
    return null
  }
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function normalizeItem(r: Record<string, unknown>): RecentItem | null {
  if (!r || typeof r.path !== 'string' || (r.kind !== 'project' && r.kind !== 'video')) return null
  const kind = r.kind as RecentKind
  const path = r.path as string
  const item: RecentItem = {
    id: String(r.id ?? `${kind}:${path.toLowerCase()}`),
    kind,
    name: String(r.name ?? path),
    path,
    openedAt: num(r.openedAt) ?? Date.now(),
  }
  const size = num(r.size)
  if (size !== undefined) item.size = size
  // Yalnız kısa blob referanslarını sakla; büyük data URL'leri asla localStorage'a yazma.
  if (typeof r.thumbnail === 'string' && r.thumbnail.length <= 64 && !r.thumbnail.startsWith('data:')) {
    item.thumbnail = r.thumbnail
  }
  for (const key of ['duration', 'width', 'height', 'fps', 'clipCount', 'updatedAt'] as const) {
    const v = num(r[key])
    if (v !== undefined) item[key] = v
  }
  return item
}

function parseList(raw: string | null): RecentItem[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map((r) => (r && typeof r === 'object' ? normalizeItem(r as Record<string, unknown>) : null))
      .filter((r): r is RecentItem => r !== null)
      .sort((a, b) => b.openedAt - a.openedAt)
  } catch {
    return []
  }
}

export function loadRecents(): RecentItem[] {
  const store = storage()
  if (!store) return []
  try {
    const rawV2 = store.getItem(KEY)
    if (rawV2) return parseList(rawV2)
    // v1 → v2 göçü
    const rawV1 = store.getItem(LEGACY_KEY)
    if (!rawV1) return []
    const migrated = parseList(rawV1)
    store.setItem(KEY, JSON.stringify(migrated.slice(0, MAX)))
    store.removeItem(LEGACY_KEY)
    return migrated
  } catch {
    return []
  }
}

function save(list: RecentItem[]): void {
  const store = storage()
  if (!store) return
  try {
    store.setItem(KEY, JSON.stringify(list.slice(0, MAX)))
  } catch {
    // kota dolu ya da depolama kapalı — yoksay
  }
}

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

function metaFields(meta: RecentMeta): Partial<RecentItem> {
  const out: Partial<RecentItem> = {}
  if (meta.size !== undefined && Number.isFinite(meta.size)) out.size = meta.size
  if (meta.thumbnail !== undefined) out.thumbnail = meta.thumbnail
  for (const key of ['duration', 'width', 'height', 'fps', 'clipCount', 'updatedAt'] as const) {
    const v = meta[key]
    if (v !== undefined && Number.isFinite(v)) out[key] = v
  }
  return out
}

export function addRecent(
  kind: RecentKind,
  path: string,
  sizeOrMeta?: number | RecentMeta,
  name?: string,
  extraMeta?: RecentMeta,
): RecentItem[] {
  if (!path) return loadRecents()
  const list = loadRecents()
  const id = `${kind}:${path.toLowerCase()}`
  const prev = list.find((r) => r.id === id)
  const meta: RecentMeta = {
    ...(typeof sizeOrMeta === 'number' ? { size: sizeOrMeta } : sizeOrMeta ?? {}),
    ...(extraMeta ?? {}),
  }
  const fields = metaFields(meta)
  const now = Date.now()
  const stripped = (name ?? baseName(path)).replace(/\.(chester|kurgu|json)$/i, '')
  const next: RecentItem = {
    ...prev,
    id,
    kind,
    name: kind === 'project' ? stripped : name ?? baseName(path),
    path,
    openedAt: now,
    ...fields,
  }
  // Meta geldiyse güncelleme zamanını tazele; sadece açılışta eski değeri koru.
  if (Object.keys(fields).length > 0 || prev?.updatedAt === undefined) {
    next.updatedAt = fields.updatedAt ?? now
  }
  const rest = list.filter((r) => r.id !== id)
  const out = [next, ...rest].slice(0, MAX)
  save(out)
  return out
}

/** Açılış zamanını değiştirmeden meta veriyi günceller. */
export function updateRecent(kind: RecentKind, path: string, meta: RecentMeta): RecentItem[] {
  if (!path) return loadRecents()
  const list = loadRecents()
  const id = `${kind}:${path.toLowerCase()}`
  const idx = list.findIndex((r) => r.id === id)
  if (idx < 0) return addRecent(kind, path, meta)
  const fields = metaFields(meta)
  const next: RecentItem = {
    ...list[idx],
    ...fields,
    updatedAt: fields.updatedAt ?? Date.now(),
  }
  const out = [...list.slice(0, idx), next, ...list.slice(idx + 1)]
  save(out)
  return out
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
