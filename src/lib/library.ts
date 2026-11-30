import { create } from 'zustand'
import {
  FILTER_MAP,
  normalizeFilterParams,
  registerCustomFilters,
  type FilterDef,
  type OverlayKind,
} from './effects'
import {
  parseCubeLut,
  registerLut,
  registerLuts,
  unregisterLut,
  type CubeLut3D,
} from './lutParser'

export interface CustomFont {
  id: string
  name: string
  family: string
  dataUrl: string
  createdAt: number
}

const DB_NAME = 'kurgu-library'
const DB_VERSION = 1
const FONT_STORE = 'fonts'
const FILTER_KEY = 'kurgu.customFilters'
const LUT_KEY = 'kurgu.customLuts'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB yok'))
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(FONT_STORE)) db.createObjectStore(FONT_STORE, { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function dbAllFonts(): Promise<CustomFont[]> {
  try {
    const db = await openDb()
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, 'readonly')
      const req = tx.objectStore(FONT_STORE).getAll()
      req.onsuccess = () => resolve((req.result as CustomFont[]) ?? [])
      req.onerror = () => reject(req.error)
    })
  } catch {
    return []
  }
}

async function dbPutFont(font: CustomFont): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, 'readwrite')
      tx.objectStore(FONT_STORE).put(font)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch (err) {
    console.warn('Font kaydedilemedi', err)
  }
}

async function dbDeleteFont(id: string): Promise<void> {
  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(FONT_STORE, 'readwrite')
      tx.objectStore(FONT_STORE).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {}
}

const loadedFaces = new Set<string>()

export async function registerFont(font: CustomFont): Promise<boolean> {
  if (loadedFaces.has(font.id)) return true
  try {
    if (typeof FontFace === 'undefined') return false
    const face = new FontFace(font.family, `url(${font.dataUrl})`)
    await face.load()
    document.fonts.add(face)
    loadedFaces.add(font.id)
    return true
  } catch (err) {
    console.warn('Font yüklenemedi', font.name, err)
    return false
  }
}

function fontMime(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (ext === 'woff2') return 'font/woff2'
  if (ext === 'woff') return 'font/woff'
  if (ext === 'otf') return 'font/otf'
  return 'font/ttf'
}

function bufferToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

export async function fontFromFile(file: File): Promise<CustomFont> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const dataUrl = `data:${fontMime(file.name)};base64,${bufferToBase64(bytes)}`
  const id = `font_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28) || 'Font'
  const family = `Kurgu_${base}_${id.slice(-4)}`
  return { id, name: base, family, dataUrl, createdAt: Date.now() }
}

export interface FilterPack {
  name?: string
  filters: Array<{
    id?: string
    name: string
    params?: Record<string, number>
    overlay?: OverlayKind
    swatch?: string
  }>
}

function loadFilterStore(): FilterDef[] {
  try {
    const raw = localStorage.getItem(FILTER_KEY)
    if (!raw) return []
    const data = JSON.parse(raw) as FilterDef[]
    if (!Array.isArray(data)) return []
    return data.map((f) => ({
      ...f,
      id: f.id || `custom-${Math.random().toString(36).slice(2, 8)}`,
      custom: true,
      params: normalizeFilterParams(f.params),
    }))
  } catch {
    return []
  }
}

function saveFilterStore(filters: FilterDef[]): void {
  try {
    localStorage.setItem(FILTER_KEY, JSON.stringify(filters))
  } catch {}
}

interface StoredLut {
  id: string
  title: string
  size: number
  domainMin: [number, number, number]
  domainMax: [number, number, number]
  data: number[]
}

function loadLutStore(): CubeLut3D[] {
  try {
    const raw = localStorage.getItem(LUT_KEY)
    if (!raw) return []
    const data = JSON.parse(raw) as StoredLut[]
    if (!Array.isArray(data)) return []
    return data
      .filter((l) => l && l.size > 1 && Array.isArray(l.data))
      .map((l) => ({
        id: l.id,
        title: l.title || 'Özel LUT',
        size: l.size,
        domainMin: l.domainMin ?? [0, 0, 0],
        domainMax: l.domainMax ?? [1, 1, 1],
        data: new Float32Array(l.data),
      }))
  } catch {
    return []
  }
}

function saveLutStore(luts: CubeLut3D[]): void {
  try {
    const serialized: StoredLut[] = luts.map((l) => ({
      id: l.id,
      title: l.title,
      size: l.size,
      domainMin: l.domainMin,
      domainMax: l.domainMax,
      data: Array.from(l.data),
    }))
    localStorage.setItem(LUT_KEY, JSON.stringify(serialized))
  } catch (err) {
    console.warn('LUT kaydedilemedi', err)
  }
}

interface LibraryState {
  ready: boolean
  fonts: CustomFont[]
  customFilters: FilterDef[]
  luts: CubeLut3D[]
  load: () => Promise<void>
  addFont: (file: File) => Promise<CustomFont | null>
  removeFont: (id: string) => Promise<void>
  importFilterPack: (text: string, fileName?: string) => number
  removeFilter: (id: string) => void
  exportSamplePack: () => string
  importLut: (text: string, fileName?: string) => CubeLut3D
  removeLut: (id: string) => void
}

export const useLibrary = create<LibraryState>((set, get) => ({
  ready: false,
  fonts: [],
  customFilters: [],
  luts: [],

  load: async () => {
    if (get().ready) return
    const filters = loadFilterStore()
    registerCustomFilters(filters)
    const luts = loadLutStore()
    registerLuts(luts)
    const fonts = await dbAllFonts()
    for (const f of fonts) await registerFont(f)
    set({ fonts, customFilters: filters, luts, ready: true })
  },

  addFont: async (file) => {
    const font = await fontFromFile(file)
    const ok = await registerFont(font)
    if (!ok) return null
    await dbPutFont(font)
    set({ fonts: [...get().fonts, font] })
    return font
  },

  removeFont: async (id) => {
    await dbDeleteFont(id)
    set({ fonts: get().fonts.filter((f) => f.id !== id) })
  },

  importFilterPack: (text, fileName) => {
    let pack: FilterPack | FilterDef[]
    try {
      pack = JSON.parse(text) as FilterPack | FilterDef[]
    } catch {
      throw new Error('JSON okunamadı')
    }
    const list = Array.isArray(pack) ? pack : pack.filters
    if (!Array.isArray(list) || !list.length) throw new Error('Paket içinde "filters" dizisi yok')
    const packName = Array.isArray(pack) ? fileName?.replace(/\.[^.]+$/, '') : pack.name || fileName?.replace(/\.[^.]+$/, '')
    const existing = new Set([...Object.keys(FILTER_MAP), ...get().customFilters.map((f) => f.id)])
    const added: FilterDef[] = []
    for (const raw of list) {
      if (!raw || typeof raw.name !== 'string') continue
      let id = raw.id || `custom-${raw.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
      if (existing.has(id)) id = `${id}-${Math.random().toString(36).slice(2, 5)}`
      existing.add(id)
      added.push({
        id,
        name: raw.name,
        params: normalizeFilterParams(raw.params),
        overlay: raw.overlay,
        swatch: raw.swatch || 'linear-gradient(135deg,#475569,#0f172a)',
        custom: true,
        pack: packName,
      })
    }
    if (!added.length) throw new Error('Geçerli filtre bulunamadı')
    const filters = [...get().customFilters, ...added]
    registerCustomFilters(filters)
    saveFilterStore(filters)
    set({ customFilters: filters })
    return added.length
  },

  removeFilter: (id) => {
    const filters = get().customFilters.filter((f) => f.id !== id)
    registerCustomFilters(filters)
    saveFilterStore(filters)
    set({ customFilters: filters })
  },

  importLut: (text, fileName) => {
    const lut = parseCubeLut(text, fileName ?? 'Özel LUT')
    registerLut(lut)
    const luts = [...get().luts, lut]
    saveLutStore(luts)
    set({ luts })
    return lut
  },

  removeLut: (id) => {
    unregisterLut(id)
    const luts = get().luts.filter((l) => l.id !== id)
    saveLutStore(luts)
    set({ luts })
  },

  exportSamplePack: () =>
    JSON.stringify(
      {
        name: 'Örnek Paket',
        filters: [
          {
            id: 'ornek-sicak-film',
            name: 'Sıcak Film',
            params: { brightness: 1.04, contrast: 1.12, saturate: 0.96, sepia: 0.18, hue: -6 },
            overlay: 'film',
            swatch: 'linear-gradient(135deg,#fbbf24,#7c2d12)',
          },
          {
            id: 'ornek-gece',
            name: 'Gece Mavisi',
            params: { brightness: 0.92, contrast: 1.2, saturate: 1.05, hue: 14 },
            overlay: 'night',
            swatch: 'linear-gradient(135deg,#1d4ed8,#020617)',
          },
        ],
      },
      null,
      2,
    ),
}))
