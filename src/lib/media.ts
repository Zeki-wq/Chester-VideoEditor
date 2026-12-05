import type { Asset, AssetKind } from '../types'
import { uid } from './time'
import { putBlob } from './blobStore'

export interface Bridge {
  isDesktop: boolean
  platform: string
  mediaUrl(path: string): string
  bundledMediaUrl?(rel: string): string
  pathForFile(file: File): string
  openMedia(): Promise<Array<{ path: string; name: string }>>
  chooseSavePath(name: string): Promise<string | null>
  chooseExportPath(name: string, kind: ExportTarget): Promise<string | null>
  relinkFolder(): Promise<Array<{ name: string; path: string; size?: number }>>
  createProxy?: (sourcePath: string) => Promise<{ path: string; url: string }>
  writeFileBuffer(p: string, data: Uint8Array): Promise<boolean>
  ffmpegAvailable(): Promise<boolean>
  ffmpegStart(opts: FfmpegStartOptions): Promise<string>
  ffmpegFrame(id: string, data: Uint8Array | Uint8ClampedArray): Promise<boolean>
  ffmpegFinish(id: string): Promise<{ ok: boolean; error?: string; size?: number }>
  ffmpegCancel(id: string): Promise<boolean>
  writeStart(p: string): Promise<boolean>
  writeChunk(p: string, chunk: Uint8Array, position?: number): Promise<boolean>
  writeEnd(p: string): Promise<boolean>
  writeAbort(p: string): Promise<boolean>
  saveProject(json: string): Promise<string | null>
  openProject(): Promise<{ path: string; data: string } | null>
  readProject?(p: string): Promise<{ path: string; data: string; size: number; mtimeMs: number } | null>
  fileStat?(p: string): Promise<{ exists: boolean; size: number; mtimeMs: number }>
  showInFolder(p: string): Promise<void>
  version(): Promise<string>
  updateState?: () => Promise<import('./update').UpdateState>
  updateCheck?: () => Promise<{ ok: boolean; reason?: string; state?: import('./update').UpdateState }>
  updateDownload?: () => Promise<{ ok: boolean; reason?: string; state?: import('./update').UpdateState }>
  updateInstall?: () => Promise<boolean>
  onUpdateStatus?: (cb: (state: import('./update').UpdateState) => void) => () => void
  aiInfo?: () => Promise<{ enabled: boolean; port: number; url: string; bridgePath: string; mcpScriptPath: string }>
  aiEnable?: () => Promise<{ enabled: boolean; port: number; url: string; bridgePath: string; mcpScriptPath: string }>
  aiDisable?: () => Promise<{ enabled: boolean; port: number; url: string; bridgePath: string; mcpScriptPath: string }>
  aiProviderConfig?: () => Promise<{ provider: 'openai' | 'anthropic' | 'local'; model: string; baseUrl: string; hasApiKey: boolean }>
  aiProviderSave?: (config: {
    provider: 'openai' | 'anthropic' | 'local'
    model: string
    baseUrl: string
    apiKey?: string
    clearApiKey?: boolean
  }) => Promise<{ provider: 'openai' | 'anthropic' | 'local'; model: string; baseUrl: string; hasApiKey: boolean }>
  aiProviderChat?: (input: { messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> }) => Promise<{ text: string; provider: string; model: string }>
  onAiInvoke?: (cb: (req: { id: string; method: string; params: Record<string, unknown> }) => void) => () => void
  sendAiResult?: (payload: { id: string; ok: boolean; result?: unknown; error?: string }) => void
}

export const bridge: Bridge | undefined = (window as unknown as { kurgu?: Bridge }).kurgu
export const isDesktop = !!bridge?.isDesktop

const VIDEO_EXT = ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi', 'ogv']
const AUDIO_EXT = ['mp3', 'wav', 'm4a', 'aac', 'ogg', 'oga', 'flac', 'opus']
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']

export function kindFromName(name: string): AssetKind {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  if (VIDEO_EXT.includes(ext)) return 'video'
  if (AUDIO_EXT.includes(ext)) return 'audio'
  if (IMAGE_EXT.includes(ext)) return 'image'
  return 'video'
}

function loadVideoMetadata(url: string): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'auto'
    v.muted = true
    v.crossOrigin = 'anonymous'
    const cleanup = () => {
      v.onloadedmetadata = null
      v.onerror = null
    }
    v.onloadedmetadata = async () => {
      try {
        let duration = v.duration
        if (!isFinite(duration) || duration <= 0) {
          duration = await new Promise<number>((res) => {
            let done = false
            const finish = (d: number) => {
              if (done) return
              done = true
              v.ontimeupdate = null
              res(d)
            }
            v.ontimeupdate = () => {
              if (isFinite(v.duration) && v.duration > 0) finish(v.duration)
            }
            try {
              v.currentTime = 1e101
            } catch {
              finish(0)
            }
            setTimeout(() => finish(isFinite(v.duration) ? v.duration : 0), 2500)
          })
        }
        const width = v.videoWidth
        const height = v.videoHeight
        cleanup()
        v.removeAttribute('src')
        v.load()
        resolve({ duration: isFinite(duration) ? duration : 0, width, height })
      } catch (err) {
        reject(err)
      }
    }
    v.onerror = () => {
      cleanup()
      reject(new Error('Video okunamadı'))
    }
    v.src = url
  })
}

export function captureThumbnail(url: string, duration: number, kind: AssetKind): Promise<string | undefined> {
  return new Promise((resolve) => {
    const W = 320
    const H = 180
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext('2d')
    if (!ctx) return resolve(undefined)

    const finish = (src: CanvasImageSource | null, sw: number, sh: number) => {
      if (!src || !sw || !sh) return resolve(undefined)
      const scale = Math.min(W / sw, H / sh)
      const dw = sw * scale
      const dh = sh * scale
      ctx.fillStyle = '#0b0d12'
      ctx.fillRect(0, 0, W, H)
      try {
        ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh)
        resolve(canvas.toDataURL('image/jpeg', 0.72))
      } catch {
        resolve(undefined)
      }
    }

    if (kind === 'image') {
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.onload = () => finish(img, img.naturalWidth, img.naturalHeight)
      img.onerror = () => resolve(undefined)
      img.src = url
      return
    }

    const v = document.createElement('video')
    v.preload = 'auto'
    v.muted = true
    v.crossOrigin = 'anonymous'
    let settled = false
    const done = () => {
      if (settled) return
      settled = true
      finish(v, v.videoWidth, v.videoHeight)
    }
    v.onloadeddata = () => {
      const target = Math.min(Math.max(0.05, duration * 0.1), Math.max(0.05, duration - 0.05))
      v.onseeked = () => done()
      try {
        v.currentTime = target
      } catch {
        done()
      }
      setTimeout(done, 2000)
    }
    v.onerror = () => resolve(undefined)
    v.src = url
  })
}

function loadAudioDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const a = document.createElement('audio')
    a.preload = 'metadata'
    a.onloadedmetadata = () => resolve(isFinite(a.duration) ? a.duration : 0)
    a.onerror = () => resolve(0)
    a.src = url
  })
}

export interface ImportSource {
  name: string
  path?: string
  url?: string
  size?: number
}

/** Dışa aktarma hedef türü — kaydetme diyaloğunun filtresini belirler. */
export type ExportTarget = 'mp4' | 'mov' | 'wav' | 'pngseq'

export interface FfmpegStartOptions {
  outputPath: string
  width: number
  height: number
  fps: number
  format: 'prores422' | 'prores4444' | 'pngseq'
  audioData?: ArrayBuffer | Uint8Array
}

export async function buildAsset(source: ImportSource): Promise<Asset> {
  const kind = kindFromName(source.name)
  const url = source.url ?? (source.path && bridge ? bridge.mediaUrl(source.path) : '')
  if (!url) throw new Error('Kaynak yolu yok')

  let duration = 0
  let width = 0
  let height = 0

  if (kind === 'video') {
    const meta = await loadVideoMetadata(url)
    duration = meta.duration
    width = meta.width
    height = meta.height
  } else if (kind === 'audio') {
    duration = await loadAudioDuration(url)
  } else {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.crossOrigin = 'anonymous'
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('Görsel okunamadı'))
      i.src = url
    })
    width = img.naturalWidth
    height = img.naturalHeight
    duration = 0
  }

  const thumbnail = await captureThumbnail(url, duration, kind)

  return {
    id: uid('asset'),
    name: source.name,
    kind,
    url,
    path: source.path,
    duration,
    width,
    height,
    thumbnail,
    hasAudio: kind === 'video' || kind === 'audio',
    size: source.size ?? 0,
  }
}

export async function importFromDialog(): Promise<Asset[]> {
  if (!bridge) return []
  const files = await bridge.openMedia()
  const out: Asset[] = []
  for (const f of files) {
    try {
      out.push(await buildAsset({ name: f.name, path: f.path }))
    } catch (err) {
      console.warn('Medya yüklenemedi', f.path, err)
    }
  }
  return out
}

export async function createProxyForAsset(asset: Asset): Promise<{ path: string; url: string } | null> {
  if (!bridge?.createProxy) return null
  if (asset.kind !== 'video' || !asset.path) return null
  return bridge.createProxy(asset.path)
}

export async function importFromFiles(files: File[]): Promise<Asset[]> {
  const out: Asset[] = []
  for (const file of files) {
    try {
      const path = bridge ? bridge.pathForFile(file) : ''
      if (path) {
        out.push(await buildAsset({ name: file.name, path, size: file.size }))
      } else {
        const asset = await buildAsset({ name: file.name, url: URL.createObjectURL(file), size: file.size })
        void putBlob(asset.id, file)
        out.push(asset)
      }
    } catch (err) {
      console.warn('Medya yüklenemedi', file.name, err)
    }
  }
  return out
}
