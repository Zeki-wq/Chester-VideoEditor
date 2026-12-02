import type { Asset, Project, SavedProject } from '../types'
import { serializeProject } from './projectFile'

const KEY = 'chester.autosave.v1'
const MAX_BYTES = 4_200_000

export interface AutosaveSnapshot {
  savedAt: number
  data: SavedProject
}

let timer: number | null = null
let lastJson = ''

function encode(snapshot: AutosaveSnapshot, withThumbs: boolean): string {
  if (!withThumbs) {
    return JSON.stringify({
      ...snapshot,
      data: {
        ...snapshot.data,
        assets: snapshot.data.assets.map((a) => ({ ...a, thumbnail: undefined })),
      },
    })
  }
  return JSON.stringify(snapshot)
}

/** Proje değiştiğinde 2.5 sn sonra otomatik kayıt yazar (debounce). */
export function scheduleAutosave(project: Project, assets: Asset[], onSaved?: () => void): void {
  if (typeof window === 'undefined') return
  if (timer !== null) window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    timer = null
    // Boş proje, iyi bir kurtarma kaydının üzerine yazmasın.
    if (!project.clips.length && !assets.length) return
    if (writeAutosave(project, assets)) onSaved?.()
  }, 2500)
}

export function writeAutosave(project: Project, assets: Asset[]): boolean {
  if (typeof window === 'undefined') return false
  const snapshot: AutosaveSnapshot = { savedAt: Date.now(), data: serializeProject(project, assets) }
  try {
    // Küçük projelerde thumbnail'ları da sakla.
    const full = encode(snapshot, true)
    const json = full.length <= MAX_BYTES ? full : encode(snapshot, false)
    if (json === lastJson) return true
    localStorage.setItem(KEY, json)
    lastJson = json
    return true
  } catch {
    try {
      localStorage.setItem(KEY, encode(snapshot, false))
      return true
    } catch {
      // kota doldu — sessizce vazgeç
      return false
    }
  }
}

export function flushAutosave(): void {
  if (timer !== null) {
    window.clearTimeout(timer)
    timer = null
  }
}

export function readAutosave(): AutosaveSnapshot | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AutosaveSnapshot
    if (!parsed?.data?.project || !Array.isArray(parsed.data.project.clips)) return null
    if (!parsed.data.project.clips.length) return null
    return parsed
  } catch {
    return null
  }
}

export function clearAutosave(): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.removeItem(KEY)
  } catch {}
  lastJson = ''
}

export function formatAutosaveTime(ts: number): string {
  const d = new Date(ts)
  const today = new Date()
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  if (d.toDateString() === today.toDateString()) return `bugün ${hm}`
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')} ${hm}`
}
