import { clamp } from './time'

/**
 * Video karesindeki renk/parlaklık histogram farklarını analiz ederek
 * otomatik sahne değişim (scene cut) zamanlarını (klip içi saniye) döner.
 */
export async function detectSceneCuts(
  url: string,
  duration: number,
  inPoint = 0,
  speed = 1,
  threshold = 0.34,
): Promise<number[]> {
  if (typeof document === 'undefined' || !url || duration < 1.2) return []

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.crossOrigin = 'anonymous'
  video.src = url

  await new Promise<void>((res) => {
    const done = () => res()
    video.addEventListener('loadeddata', done, { once: true })
    video.addEventListener('error', done, { once: true })
    window.setTimeout(done, 4000)
  })

  if (video.readyState < 2) {
    video.removeAttribute('src')
    video.load()
    return []
  }

  const W = 64
  const H = 36
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    video.removeAttribute('src')
    video.load()
    return []
  }

  const srcDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : inPoint + duration * speed
  const step = clamp(duration / 45, 0.35, 1.5)
  const cuts: number[] = []
  let prevHist: Float32Array | null = null
  let lastCut = -10

  const calcHist = (data: Uint8ClampedArray): Float32Array => {
    const bins = new Float32Array(48) // 16 R + 16 G + 16 B
    const n = data.length / 4
    for (let i = 0; i < data.length; i += 4) {
      bins[data[i] >> 4] += 1
      bins[16 + (data[i + 1] >> 4)] += 1
      bins[32 + (data[i + 2] >> 4)] += 1
    }
    const norm = Math.max(1, n * 3)
    for (let i = 0; i < bins.length; i++) bins[i] /= norm
    return bins
  }

  for (let local = 0.25; local < duration - 0.25; local += step) {
    const srcTime = clamp(inPoint + local * speed, 0.02, Math.max(0.05, srcDur - 0.05))
    await new Promise<void>((res) => {
      const onSeek = () => res()
      video.addEventListener('seeked', onSeek, { once: true })
      window.setTimeout(onSeek, 600)
      try {
        video.currentTime = srcTime
      } catch {
        res()
      }
    })

    try {
      ctx.drawImage(video, 0, 0, W, H)
      const img = ctx.getImageData(0, 0, W, H).data
      const hist = calcHist(img)
      if (prevHist) {
        let diff = 0
        for (let i = 0; i < hist.length; i++) diff += Math.abs(hist[i] - prevHist[i])
        if (diff >= threshold && local - lastCut >= 0.75) {
          cuts.push(Number(local.toFixed(2)))
          lastCut = local
        }
      }
      prevHist = hist
    } catch {
      break
    }
  }

  video.removeAttribute('src')
  video.load()
  return cuts
}
