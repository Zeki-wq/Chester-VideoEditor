const filmstripCache = new Map<string, string[]>()
const pendingJobs = new Map<string, Promise<string[]>>()
const queue: Array<() => void> = []
let active = false

function pump() {
  if (active || queue.length === 0) return
  active = true
  const job = queue.shift()!
  job()
}

export function getCachedFilmstrip(assetId: string): string[] | null {
  return filmstripCache.get(assetId) ?? null
}

/**
 * Video dosyası için arka planda sırayla en fazla 6 adet küçük (96x54) JPEG
 * film şeridi karesi üretir. Ana iş parçacığını boğmamak için tek tek işlenir.
 */
export function requestFilmstrip(assetId: string, url: string, duration: number): Promise<string[]> {
  const cached = filmstripCache.get(assetId)
  if (cached) return Promise.resolve(cached)
  const existing = pendingJobs.get(assetId)
  if (existing) return existing

  const promise = new Promise<string[]>((resolve) => {
    queue.push(async () => {
      try {
        const frames = await extractFrames(url, duration)
        if (frames.length) filmstripCache.set(assetId, frames)
        resolve(frames)
      } catch {
        resolve([])
      } finally {
        pendingJobs.delete(assetId)
        active = false
        pump()
      }
    })
    pump()
  })

  pendingJobs.set(assetId, promise)
  return promise
}

async function extractFrames(url: string, duration: number): Promise<string[]> {
  if (typeof document === 'undefined' || !url || duration <= 0.05) return []
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url

  await new Promise<void>((res) => {
    const done = () => res()
    video.addEventListener('loadeddata', done, { once: true })
    video.addEventListener('error', done, { once: true })
    window.setTimeout(done, 4000)
  })

  if (video.readyState < 2) {
    video.src = ''
    return []
  }

  const canvas = document.createElement('canvas')
  canvas.width = 96
  canvas.height = 54
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    video.src = ''
    return []
  }

  const count = 6
  const out: string[] = []
  const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : duration

  for (let i = 0; i < count; i++) {
    const t = Math.min(Math.max(0.02, dur - 0.05), ((i + 0.5) / count) * dur)
    await new Promise<void>((res) => {
      const onSeek = () => res()
      video.addEventListener('seeked', onSeek, { once: true })
      window.setTimeout(onSeek, 900)
      try {
        video.currentTime = t
      } catch {
        res()
      }
    })
    try {
      ctx.drawImage(video, 0, 0, 96, 54)
      out.push(canvas.toDataURL('image/jpeg', 0.55))
    } catch {
      break
    }
  }

  video.src = ''
  return out
}
