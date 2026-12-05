import { clamp } from './time'

/**
 * Yatay veya farklı oranlı medyayı hedef en-boy oranına siyah boşluk bırakmadan
 * dolduracak cover ölçeğini hesaplar.
 */
export function computeCoverScale(srcW: number, srcH: number, dstW: number, dstH: number): number {
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) return 1
  const srcRatio = srcW / srcH
  const dstRatio = dstW / dstH
  // Renderer fit = min(W/srcW, H/srcH) kullanır; cover için max/min oranı gerekir.
  const cover = srcRatio > dstRatio ? srcRatio / dstRatio : dstRatio / srcRatio
  return clamp(Number(cover.toFixed(2)), 1, 3.2)
}

/**
 * Video karesindeki cilt tonu + kenar yoğunluğu (saliency) ağırlık merkezini bularak
 * dikey 9:16 kadrajda özneyi ortalayacak yatay kaydırma noktaları (-0.32..0.32) üretir.
 */
export async function analyzeClipFocusX(
  url: string,
  duration: number,
  inPoint = 0,
  speed = 1,
): Promise<Array<{ localTime: number; xOffset: number }>> {
  if (typeof document === 'undefined' || !url || duration <= 0.1) return []

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = url

  await new Promise<void>((res) => {
    const done = () => res()
    video.addEventListener('loadeddata', done, { once: true })
    video.addEventListener('error', done, { once: true })
    window.setTimeout(done, 3500)
  })

  if (video.readyState < 2) {
    video.src = ''
    return []
  }

  const W = 96
  const H = 54
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) {
    video.src = ''
    return []
  }

  const sampleCount = duration >= 6 ? 4 : 3
  const out: Array<{ localTime: number; xOffset: number }> = []
  const srcDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : inPoint + duration * speed

  for (let s = 0; s < sampleCount; s++) {
    const frac = s / (sampleCount - 1)
    const localTime = Number((frac * duration).toFixed(2))
    const srcTime = clamp(inPoint + localTime * speed, 0.02, Math.max(0.05, srcDur - 0.05))

    await new Promise<void>((res) => {
      const onSeek = () => res()
      video.addEventListener('seeked', onSeek, { once: true })
      window.setTimeout(onSeek, 800)
      try {
        video.currentTime = srcTime
      } catch {
        res()
      }
    })

    try {
      ctx.drawImage(video, 0, 0, W, H)
      const d = ctx.getImageData(0, 0, W, H).data
      let weightSum = 0
      let xWeighted = 0
      for (let y = 2; y < H - 2; y += 2) {
        for (let x = 2; x < W - 2; x += 2) {
          const i = (y * W + x) * 4
          const r = d[i]
          const g = d[i + 1]
          const b = d[i + 2]
          const lL = d[i - 8] * 0.3 + d[i - 7] * 0.59 + d[i - 6] * 0.11
          const lR = d[i + 8] * 0.3 + d[i + 9] * 0.59 + d[i + 10] * 0.11
          const edge = Math.abs(lR - lL) / 255
          // Basit cilt tonu ağırlığı
          const skin = r > 90 && g > 40 && b > 20 && r > g && r > b && r - g > 12 ? 1.4 : 0
          const w = edge * 0.8 + skin
          if (w > 0.08) {
            weightSum += w
            xWeighted += w * (x / W - 0.5)
          }
        }
      }
      const centerNorm = weightSum > 0.5 ? xWeighted / weightSum : 0
      // Özneyi ekrana getirmek için ters yönde kaydır
      const xOffset = clamp(Number((-centerNorm * 0.85).toFixed(3)), -0.32, 0.32)
      out.push({ localTime, xOffset })
    } catch {
      out.push({ localTime, xOffset: 0 })
    }
  }

  video.src = ''
  return out
}
