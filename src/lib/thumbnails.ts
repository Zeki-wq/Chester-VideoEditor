import type { Asset } from '../types'
import { bridge } from './media'
import { deleteBlob, getBlob, putBlob } from './blobStore'
import type { RecentItem } from './recents'

const KEY_PREFIX = 'thumb:'
const memUrls = new Map<string, string>()
const pending = new Map<string, Promise<string | null>>()

function keyOf(id: string): string {
  return KEY_PREFIX + id
}

function blobToObjectUrl(id: string, blob: Blob): string {
  const prev = memUrls.get(id)
  if (prev) URL.revokeObjectURL(prev)
  const url = URL.createObjectURL(blob)
  memUrls.set(id, url)
  return url
}

/** Kapak blob'unu IndexedDB'ye yazar; bellekteki eski URL'i geçersiz kılar. */
export async function saveRecentThumbnail(id: string, blob: Blob | null | undefined): Promise<boolean> {
  if (!blob || blob.size === 0) return false
  try {
    await putBlob(keyOf(id), blob)
  } catch {
    return false
  }
  // Mevcut object URL'ler canlı <img> öğeleri tarafından kullanılıyor olabilir;
  // kayıt sırasında iptal etme. Yeni okuma blobToObjectUrl içinde eskisini iptal eder.
  return true
}

/** Önbellekteki kapağı object URL olarak döner; yoksa null. */
export async function loadRecentThumbnailUrl(id: string, fallbackDataUrl?: string): Promise<string | null> {
  const cached = memUrls.get(id)
  if (cached) return cached
  try {
    const blob = await getBlob(keyOf(id))
    if (blob) {
      // Eşzamanlı iki okuma aynı id için URL üretmesin.
      const again = memUrls.get(id)
      return again ?? blobToObjectUrl(id, blob)
    }
  } catch {
    // IndexedDB yoksa küçük veri URL'i varsa kullan
  }
  if (fallbackDataUrl && fallbackDataUrl.startsWith('data:')) return fallbackDataUrl
  return null
}

export async function removeRecentThumbnail(id: string): Promise<void> {
  const prev = memUrls.get(id)
  if (prev) {
    URL.revokeObjectURL(prev)
    memUrls.delete(id)
  }
  try {
    await deleteBlob(keyOf(id))
  } catch {
    // yoksay
  }
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  const m = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl)
  if (!m) return null
  const mime = m[1] || 'application/octet-stream'
  try {
    if (m[2]) {
      const bin = atob(m[3])
      const arr = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
      return new Blob([arr], { type: mime })
    }
    return new Blob([decodeURIComponent(m[3])], { type: mime })
  } catch {
    return null
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/webp', quality = 0.78): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), type, quality)
    } catch {
      canvas.toBlob((b) => resolve(b), 'image/jpeg', quality)
    }
  })
}

/** Verilen görsel kaynağını 480×270 kapak oranında kırpıp WebP blob'a çevirir. */
async function drawCoverToBlob(
  source: CanvasImageSource,
  sw: number,
  sh: number,
  maxW = 480,
  maxH = 270,
): Promise<Blob | null> {
  if (!sw || !sh) return null
  const scale = Math.min(maxW / sw, maxH / sh)
  const cw = Math.max(1, Math.round(maxW))
  const ch = Math.max(1, Math.round(maxH))
  const dw = sw * scale
  const dh = sh * scale
  const canvas = document.createElement('canvas')
  canvas.width = cw
  canvas.height = ch
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.fillStyle = '#0c0d10'
  ctx.fillRect(0, 0, cw, ch)
  try {
    ctx.drawImage(source, (cw - dw) / 2, (ch - dh) / 2, dw, dh)
  } catch {
    return null
  }
  return canvasToBlob(canvas, 'image/webp', 0.78)
}

function loadImage(src: string, timeoutMs = 5000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    let done = false
    const finish = (ok: boolean) => {
      if (done) return
      done = true
      if (ok) resolve(img)
      else reject(new Error('Görsel yüklenemedi'))
    }
    const timer = window.setTimeout(() => finish(false), timeoutMs)
    img.onload = () => {
      window.clearTimeout(timer)
      finish(true)
    }
    img.onerror = () => {
      window.clearTimeout(timer)
      finish(false)
    }
    img.src = src
  })
}

/** buildAsset'in ürettiği data URL küçük resmi kapak blob'una çevirip önbelleğe yazar. */
export async function cacheDataUrlThumbnail(recentId: string, dataUrl: string | undefined): Promise<boolean> {
  if (!dataUrl || !dataUrl.startsWith('data:')) return false
  try {
    const raw = dataUrlToBlob(dataUrl)
    if (!raw) return false
    const url = URL.createObjectURL(raw)
    try {
      const img = await loadImage(url)
      const blob = await drawCoverToBlob(img, img.naturalWidth, img.naturalHeight)
      if (blob) return saveRecentThumbnail(recentId, blob)
      return saveRecentThumbnail(recentId, raw)
    } finally {
      URL.revokeObjectURL(url)
    }
  } catch {
    return false
  }
}

/** Proje varlıklarından ilk görsel kapağı üretir (video veya görsel). */
export async function cacheProjectThumbnail(recentId: string, assets: Asset[]): Promise<boolean> {
  const visual = assets.find((a) => (a.kind === 'video' || a.kind === 'image') && a.thumbnail)
  if (visual?.thumbnail) {
    const ok = await cacheDataUrlThumbnail(recentId, visual.thumbnail)
    if (ok) return true
  }
  // buildAsset küçük resmi yoksa ilk video karesini dene
  const video = assets.find((a) => a.kind === 'video' && (a.proxyUrl || a.url || a.path))
  if (video) {
    const src = video.proxyUrl || video.url || (video.path && bridge?.mediaUrl ? bridge.mediaUrl(video.path) : '')
    if (src) {
      const blob = await captureVideoFrame(src)
      if (blob) return saveRecentThumbnail(recentId, blob)
    }
  }
  return false
}

export function captureVideoFrame(src: string, seekFraction = 0.12, timeoutMs = 8000): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false
    const video = document.createElement('video')
    video.muted = true
    video.preload = 'auto'
    video.playsInline = true
    const cleanup = (blob: Blob | null) => {
      if (settled) return
      settled = true
      window.clearTimeout(timer)
      try {
        video.removeAttribute('src')
        video.load()
      } catch {
        // yoksay
      }
      resolve(blob)
    }
    const timer = window.setTimeout(() => cleanup(null), timeoutMs)
    const grab = async () => {
      try {
        const vw = video.videoWidth
        const vh = video.videoHeight
        if (!vw || !vh) return cleanup(null)
        const blob = await drawCoverToBlob(video, vw, vh)
        cleanup(blob)
      } catch {
        cleanup(null)
      }
    }
    video.onloadeddata = () => {
      try {
        const dur = video.duration
        if (Number.isFinite(dur) && dur > 0.2) {
          video.currentTime = Math.min(Math.max(0.05, dur * seekFraction), 2)
          const seekTimer = window.setTimeout(() => void grab(), 1200)
          video.onseeked = () => {
            window.clearTimeout(seekTimer)
            void grab()
          }
        } else {
          void grab()
        }
      } catch {
        void grab()
      }
    }
    video.onerror = () => cleanup(null)
    video.src = src
  })
}

function mediaSrcFor(item: Pick<RecentItem, 'path'>): string | null {
  if (!item.path) return null
  try {
    return bridge?.mediaUrl ? bridge.mediaUrl(item.path) : null
  } catch {
    return null
  }
}

/**
 * Video son öğesi için kapak URL'ini hazırlar: bellek/IndexedDB önbelleği,
 * yoksa ilk kareden asenkron üretip önbelleğe yazar.
 */
export function ensureVideoThumbnail(item: Pick<RecentItem, 'id' | 'path'>): Promise<string | null> {
  const existing = pending.get(item.id)
  if (existing) return existing
  const task = (async () => {
    const cached = await loadRecentThumbnailUrl(item.id)
    if (cached) return cached
    const src = mediaSrcFor(item)
    if (!src) return null
    const blob = await captureVideoFrame(src)
    if (!blob) return null
    const ok = await saveRecentThumbnail(item.id, blob)
    if (!ok) return null
    return blobToObjectUrl(item.id, blob)
  })()
  pending.set(item.id, task)
  task.finally(() => pending.delete(item.id)).catch(() => undefined)
  return task
}
