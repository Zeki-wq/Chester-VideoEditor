import type { Asset, Clip, ClipEffect, ChromaKey, Project, TextProps, Transition } from '../types'
import { evaluateKeyframes } from './keyframes'
import { applyMaskToCanvas } from './masks'
import { applyLutToImageData, getLut } from './lutParser'
import { evaluateSpeedAt, mapTimelineToSourceTime } from './speedRamp'
import {
  filterCss,
  getFilter,
  overlayStyle,
  effectParam,
  hexToRgb,
  type OverlayKind,
} from './effects'
import { clamp } from './time'

export class MediaStore {
  private videos = new Map<string, HTMLVideoElement>()
  private images = new Map<string, HTMLImageElement>()
  private ready = new Map<string, Promise<void>>()

  ensure(asset: Asset): void {
    if (!asset.url) return
    if (asset.kind === 'image') {
      if (this.images.has(asset.id)) return
      const img = new Image()
      img.crossOrigin = 'anonymous'
      img.decoding = 'async'
      img.src = asset.url
      this.images.set(asset.id, img)
      this.ready.set(
        asset.id,
        new Promise((resolve) => {
          if (img.complete && img.naturalWidth) return resolve()
          img.onload = () => resolve()
          img.onerror = () => resolve()
          setTimeout(resolve, 8000)
        }),
      )
      return
    }
    if (asset.kind === 'video') {
      if (this.videos.has(asset.id)) return
      const v = document.createElement('video')
      v.crossOrigin = 'anonymous'
      v.muted = true
      v.defaultMuted = true
      v.playsInline = true
      v.preload = 'auto'
      v.src = asset.url
      v.load()
      this.videos.set(asset.id, v)
      this.ready.set(
        asset.id,
        new Promise((resolve) => {
          if (v.readyState >= 2) return resolve()
          const done = () => {
            v.removeEventListener('loadeddata', done)
            v.removeEventListener('error', done)
            resolve()
          }
          v.addEventListener('loadeddata', done)
          v.addEventListener('error', done)
          setTimeout(done, 12000)
        }),
      )
    }
  }

  ensureAll(assets: Asset[]): void {
    for (const a of assets) this.ensure(a)
  }

  async whenReady(assets: Asset[]): Promise<void> {
    const jobs: Promise<void>[] = []
    for (const a of assets) {
      const p = this.ready.get(a.id)
      if (p) jobs.push(p)
    }
    await Promise.all(jobs)
  }

  video(id: string): HTMLVideoElement | undefined {
    return this.videos.get(id)
  }

  image(id: string): HTMLImageElement | undefined {
    return this.images.get(id)
  }

  drawable(asset: Asset): CanvasImageSource | null {
    if (asset.kind === 'video') {
      const v = this.videos.get(asset.id)
      if (!v || v.readyState < 2 || !v.videoWidth) return null
      return v
    }
    if (asset.kind === 'image') {
      const img = this.images.get(asset.id)
      if (!img || !img.complete || !img.naturalWidth) return null
      return img
    }
    return null
  }

  pauseInactive(used: Set<string>): void {
    for (const [id, v] of this.videos) {
      if (!used.has(id) && !v.paused) v.pause()
    }
  }

  pauseAll(): void {
    for (const v of this.videos.values()) {
      if (!v.paused) v.pause()
    }
  }

  dispose(): void {
    for (const v of this.videos.values()) {
      try {
        v.pause()
        v.removeAttribute('src')
        v.load()
      } catch {}
    }
    this.videos.clear()
    this.images.clear()
    this.ready.clear()
  }
}

export function seekVideo(v: HTMLVideoElement, time: number): Promise<void> {
  const target = clamp(time, 0, Math.max(0, (v.duration || 0) - 0.001))
  if (Math.abs(v.currentTime - target) < 0.0008 && v.readyState >= 2) return Promise.resolve()
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      v.removeEventListener('seeked', finish)
      requestAnimationFrame(() => resolve())
    }
    v.addEventListener('seeked', finish)
    try {
      v.currentTime = target
    } catch {
      finish()
    }
    setTimeout(finish, 2000)
  })
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3)
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function easeOutBack(t: number): number {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

export function clipAlpha(clip: Clip, all: Clip[], time: number): number {
  const local = time - clip.start
  let a = 1
  if (clip.fadeIn > 0) a = Math.min(a, local / clip.fadeIn)
  if (clip.fadeOut > 0) a = Math.min(a, (clip.duration - local) / clip.fadeOut)
  const prev = all.find(
    (c) => c.id !== clip.id && c.start < clip.start - 1e-6 && c.start + c.duration > clip.start + 1e-6,
  )
  if (prev) {
    const ov = prev.start + prev.duration - clip.start
    if (ov > 0.02 && local < ov) a = Math.min(a, local / ov)
  }
  const next = all.find(
    (c) => c.id !== clip.id && c.start > clip.start + 1e-6 && c.start < clip.start + clip.duration - 1e-6,
  )
  if (next) {
    const ov = clip.start + clip.duration - next.start
    const rem = clip.duration - local
    if (ov > 0.02 && rem < ov) a = Math.min(a, rem / ov)
  }
  return clamp(a, 0, 1)
}

/* ------------------------------------------------------------------ */
/*  Geçişler                                                           */
/* ------------------------------------------------------------------ */

type WipeDir = 'left' | 'right' | 'up' | 'down'

interface TransitionState {
  alpha: number
  tx: number
  ty: number
  scale: number
  rotation: number
  blur: number
  wipe: { dir: WipeDir; p: number } | null
  circle: number | null
  flashColor: string | null
  flashAmount: number
  leak: number
  glitch: number
  luma: number
  roll: number
}

function transitionProgress(t: Transition, local: number, duration: number): number {
  if (t.kind === 'none' || t.duration <= 0.001) return 1
  return clamp(local / t.duration, 0, 1)
}

function transitionOutProgress(t: Transition, local: number, duration: number): number {
  if (t.kind === 'none' || t.duration <= 0.001) return 1
  return clamp((duration - local) / t.duration, 0, 1)
}

function applyTransitionToState(state: TransitionState, kind: Transition['kind'], rawP: number, w: number, h: number) {
  if (kind === 'none') return
  const p = easeInOutCubic(clamp(rawP, 0, 1))
  switch (kind) {
    case 'fade':
      state.alpha *= p
      break
    case 'slideLeft':
      state.tx += -(1 - p) * w
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideRight':
      state.tx += (1 - p) * w
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideUp':
      state.ty += (1 - p) * h
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideDown':
      state.ty += -(1 - p) * h
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'wipeLeft':
      state.wipe = { dir: 'left', p }
      break
    case 'wipeRight':
      state.wipe = { dir: 'right', p }
      break
    case 'wipeUp':
      state.wipe = { dir: 'up', p }
      break
    case 'wipeDown':
      state.wipe = { dir: 'down', p }
      break
    case 'zoomIn':
      state.scale *= 1 + (1 - p) * 0.4
      state.alpha *= p
      break
    case 'zoomOut':
      state.scale *= 1 - (1 - p) * 0.35
      state.alpha *= p
      break
    case 'blur':
      state.blur += (1 - p) * 26
      state.alpha *= p
      break
    case 'circle':
      state.circle = state.circle === null ? p : Math.min(state.circle, p)
      break
    case 'spin':
      state.rotation += (1 - p) * 140
      state.scale *= 0.55 + 0.45 * p
      state.alpha *= p
      break
    case 'dissolve':
      state.alpha *= p
      break
    case 'whipLeft':
      state.tx += -(1 - p) * w * 1.25
      state.blur += (1 - p) * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'whipRight':
      state.tx += (1 - p) * w * 1.25
      state.blur += (1 - p) * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'flashWhite':
    case 'flashBlack':
      state.flashColor = kind === 'flashWhite' ? '#ffffff' : '#000000'
      state.flashAmount = Math.max(state.flashAmount, 1 - p)
      state.alpha *= p
      break
    case 'glitchCut':
      state.glitch = Math.max(state.glitch, 1 - p)
      state.alpha *= p
      break
    case 'lightLeak':
      state.leak = Math.max(state.leak, 1 - p)
      state.alpha *= p
      break
    case 'crossZoom':
      state.scale *= 1 + (1 - p) * 0.85
      state.blur += (1 - p) * 7
      state.alpha *= p
      break
    case 'lumaFade':
      state.luma = Math.max(state.luma, 1 - p)
      state.alpha *= p * p
      break
    case 'filmRoll':
      state.ty += (1 - p) * h * 0.24
      state.rotation += (1 - p) * 9
      state.alpha *= p
      break
  }
}

function transitionState(clip: Clip, local: number, w: number, h: number): TransitionState {
  const state: TransitionState = {
    alpha: 1,
    tx: 0,
    ty: 0,
    scale: 1,
    rotation: 0,
    blur: 0,
    wipe: null,
    circle: null,
    flashColor: null,
    flashAmount: 0,
    leak: 0,
    glitch: 0,
    luma: 0,
    roll: 0,
  }
  applyTransitionToState(
    state,
    clip.transitionIn.kind,
    transitionProgress(clip.transitionIn, local, clip.duration),
    w,
    h,
  )
  applyTransitionToState(
    state,
    clip.transitionOut.kind,
    transitionOutProgress(clip.transitionOut, local, clip.duration),
    w,
    h,
  )
  return state
}

function applyClipMask(ctx: CanvasRenderingContext2D, ts: TransitionState, w: number, h: number): void {
  if (ts.wipe) {
    const p = ts.wipe.p
    ctx.beginPath()
    switch (ts.wipe.dir) {
      case 'left':
        ctx.rect(-w / 2, -h / 2, w * p, h)
        break
      case 'right':
        ctx.rect(w / 2 - w * p, -h / 2, w * p, h)
        break
      case 'up':
        ctx.rect(-w / 2, -h / 2, w, h * p)
        break
      case 'down':
        ctx.rect(-w / 2, h / 2 - h * p, w, h * p)
        break
    }
    ctx.clip()
  }
  if (ts.circle !== null) {
    const r = Math.hypot(w, h) * 0.5 * ts.circle
    ctx.beginPath()
    ctx.arc(0, 0, Math.max(0.1, r), 0, Math.PI * 2)
    ctx.clip()
  }
}

/* ------------------------------------------------------------------ */
/*  Renk / efekt yardımcıları                                          */
/* ------------------------------------------------------------------ */

function compositeFor(blend: Clip['blendMode']): GlobalCompositeOperation {
  return blend === 'normal' ? 'source-over' : (blend as GlobalCompositeOperation)
}

function adjustmentCss(clip: Clip): string {
  const a = clip.adjust
  const exposure = 1 + a.exposure * 0.55
  const brightness = clamp(a.brightness * exposure, 0.02, 4)
  const contrast = clamp(a.contrast, 0, 4)
  const saturate = clamp(a.saturation, 0, 4)
  const parts = [`brightness(${brightness.toFixed(3)})`, `contrast(${contrast.toFixed(3)})`, `saturate(${saturate.toFixed(3)})`]
  return parts.join(' ')
}

function effectFilterCss(effects: ClipEffect[]): string {
  const parts: string[] = []
  for (const e of effects) {
    if (!e.enabled) continue
    switch (e.type) {
      case 'blur':
        parts.push(`blur(${Number(effectParam(e, 'amount', 6)).toFixed(2)}px)`)
        break
      case 'motionBlur':
        parts.push(`blur(${(Number(effectParam(e, 'amount', 8)) * 0.45).toFixed(2)}px)`)
        break
      case 'dream':
        parts.push(`blur(${(Number(effectParam(e, 'amount', 0.45)) * 5).toFixed(2)}px)`)
        parts.push(`brightness(${(1 + Number(effectParam(e, 'amount', 0.45)) * 0.12).toFixed(3)})`)
        break
      case 'vhs':
        parts.push(`blur(${(Number(effectParam(e, 'amount', 0.5)) * 1.2).toFixed(2)}px)`)
        break
      case 'bw':
        parts.push(`grayscale(${Number(effectParam(e, 'amount', 1)).toFixed(3)})`)
        break
      case 'neon':
        parts.push(`saturate(${(1 + Number(effectParam(e, 'amount', 0.5)) * 0.7).toFixed(3)})`)
        break
    }
  }
  return parts.join(' ')
}

function buildFilter(clip: Clip, ts: TransitionState): string {
  const parts: string[] = []
  const base = filterCss(clip.filterId, clip.filterAmount)
  if (base !== 'none') parts.push(base)
  parts.push(adjustmentCss(clip))
  const fx = effectFilterCss(clip.effects)
  if (fx) parts.push(fx)
  if (ts.blur > 0.1) parts.push(`blur(${ts.blur.toFixed(2)}px)`)
  return parts.join(' ') || 'none'
}

function paintOverlay(ctx: CanvasRenderingContext2D, kind: OverlayKind, amount: number, w: number, h: number): void {
  const ov = overlayStyle(kind, amount)
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.globalCompositeOperation = ov.composite
  ctx.fillStyle = typeof ov.fill === 'string' ? ov.fill : ov.fill(ctx, w, h)
  ctx.fillRect(-w / 2, -h / 2, w, h)
  ctx.restore()
}

function paintColorOverlays(ctx: CanvasRenderingContext2D, clip: Clip, w: number, h: number): void {
  const def = getFilter(clip.filterId)
  if (def.overlay && clip.filterAmount > 0.001) {
    paintOverlay(ctx, def.overlay, clip.filterAmount, w, h)
  }
  const a = clip.adjust
  if (Math.abs(a.temperature) > 0.01) {
    const t = clamp(Math.abs(a.temperature), 0, 1)
    const color = a.temperature > 0 ? `rgba(255,145,50,${(0.24 * t).toFixed(3)})` : `rgba(60,145,255,${(0.24 * t).toFixed(3)})`
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }
  if (Math.abs(a.tint) > 0.01) {
    const t = clamp(Math.abs(a.tint), 0, 1)
    const color = a.tint > 0 ? `rgba(255,0,210,${(0.18 * t).toFixed(3)})` : `rgba(0,255,140,${(0.18 * t).toFixed(3)})`
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
  }
  if (a.vignette > 0.001) {
    paintOverlay(ctx, 'vignette', a.vignette, w, h)
  }
  if (a.grain > 0.001) {
    paintGrain(ctx, w, h, a.grain, 2, 0)
  }
}

let noiseTile: HTMLCanvasElement | null = null
function getNoiseTile(): HTMLCanvasElement {
  if (noiseTile) return noiseTile
  const c = document.createElement('canvas')
  c.width = 180
  c.height = 180
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(c.width, c.height)
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255
    img.data[i] = v
    img.data[i + 1] = v
    img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseTile = c
  return c
}

function paintGrain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, size: number, seed: number): void {
  const tile = getNoiseTile()
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = clamp(amount * 0.55, 0, 1)
  const pattern = ctx.createPattern(tile, 'repeat')
  if (pattern) {
    const scale = Math.max(1, size)
    if (typeof DOMMatrix !== 'undefined') {
      pattern.setTransform(new DOMMatrix().scale(scale, scale).translate(seed % 37, seed % 23))
    }
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, w, h)
  }
  ctx.restore()
}

function paintLightLeak(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, hue: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const g = ctx.createRadialGradient(w * 0.35, -h * 0.15, 0, w * 0.35, -h * 0.15, Math.hypot(w, h) * 0.9)
  g.addColorStop(0, `hsla(${hue}, 95%, 62%, ${(0.42 * amount).toFixed(3)})`)
  g.addColorStop(0.45, `hsla(${(hue + 40) % 360}, 90%, 55%, ${(0.14 * amount).toFixed(3)})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

function paintScanlines(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, spacing: number): void {
  ctx.save()
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = `rgba(0,0,0,${(0.28 * amount).toFixed(3)})`
  for (let y = 0; y < h; y += Math.max(2, spacing)) ctx.fillRect(0, y, w, 1)
  ctx.restore()
}

function paintGlow(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, radius: number, color: string): void {
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = clamp(amount, 0, 1)
  ctx.filter = `blur(${Math.max(1, radius).toFixed(1)}px)`
  ctx.drawImage(ctx.canvas, 0, 0, w, h)
  ctx.filter = 'none'
  if (color && color !== '#ffffff') {
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = clamp(amount * 0.35, 0, 1)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, w, h)
  }
  ctx.restore()
}

function chromaKey(ctx: CanvasRenderingContext2D, w: number, h: number, chroma: ChromaKey): void {
  if (!chroma.enabled || w < 1 || h < 1) return
  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  const [kr, kg, kb] = hexToRgb(chroma.color)
  const sim = clamp(chroma.similarity, 0.01, 1)
  const smooth = clamp(chroma.smoothness, 0.005, 0.6)
  const spill = clamp(chroma.spill, 0, 1)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const dist = Math.sqrt((r - kr) ** 2 + (g - kg) ** 2 + (b - kb) ** 2) / 441.673
    if (dist < sim) {
      data[i + 3] = 0
    } else if (dist < sim + smooth) {
      data[i + 3] = Math.round(data[i + 3] * ((dist - sim) / smooth))
    }
    if (spill > 0 && g > r && g > b) {
      const limit = Math.max(r, b) * (1 + (1 - spill) * 0.6)
      if (g > limit) data[i + 1] = Math.round(limit)
    }
  }
  ctx.putImageData(img, 0, 0)
}

function pixelEffects(ctx: CanvasRenderingContext2D, w: number, h: number, effects: ClipEffect[]): void {
  const active = effects.filter((e) => e.enabled)
  if (!active.length) return
  let img: ImageData
  try {
    img = ctx.getImageData(0, 0, w, h)
  } catch {
    return
  }
  const data = img.data
  const src = new Uint8ClampedArray(data)

  for (const e of active) {
    switch (e.type) {
      case 'posterize': {
        const levels = Math.max(2, Math.round(Number(effectParam(e, 'levels', 5))))
        const step = 255 / (levels - 1)
        for (let i = 0; i < data.length; i += 4) {
          data[i] = Math.round(data[i] / step) * step
          data[i + 1] = Math.round(data[i + 1] / step) * step
          data[i + 2] = Math.round(data[i + 2] / step) * step
        }
        break
      }
      case 'duotone': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.8)), 0, 1)
        const [r1, g1, b1] = hexToRgb(String(effectParam(e, 'color1', '#0f172a')))
        const [r2, g2, b2] = hexToRgb(String(effectParam(e, 'color2', '#f97316')))
        for (let i = 0; i < data.length; i += 4) {
          const lum = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255
          const nr = r1 + (r2 - r1) * lum
          const ng = g1 + (g2 - g1) * lum
          const nb = b1 + (b2 - b1) * lum
          data[i] = data[i] + (nr - data[i]) * amount
          data[i + 1] = data[i + 1] + (ng - data[i + 1]) * amount
          data[i + 2] = data[i + 2] + (nb - data[i + 2]) * amount
        }
        break
      }
      case 'invert': {
        const amount = clamp(Number(effectParam(e, 'amount', 1)), 0, 1)
        for (let i = 0; i < data.length; i += 4) {
          data[i] = data[i] + (255 - data[i] * 2) * amount
          data[i + 1] = data[i + 1] + (255 - data[i + 1] * 2) * amount
          data[i + 2] = data[i + 2] + (255 - data[i + 2] * 2) * amount
        }
        break
      }
      case 'sharpen': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1) * 0.9
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4
            for (let c = 0; c < 3; c++) {
              const center = src[i + c]
              const up = src[i - w * 4 + c]
              const down = src[i + w * 4 + c]
              const left = src[i - 4 + c]
              const right = src[i + 4 + c]
              const sharp = center * (1 + 4 * amount) - amount * (up + down + left + right)
              data[i + c] = sharp
            }
          }
        }
        break
      }
      case 'chromatic': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.35)), 0, 1)
        const offset = Math.round(Number(effectParam(e, 'offset', 5)) * amount)
        if (offset < 1) break
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4
            const rx = Math.min(w - 1, Math.max(0, x - offset))
            const bx = Math.min(w - 1, Math.max(0, x + offset))
            data[i] = src[(y * w + rx) * 4]
            data[i + 2] = src[(y * w + bx) * 4 + 2]
          }
        }
        break
      }
    }
  }
  ctx.putImageData(img, 0, 0)
}

function seeded(seed: number): () => number {
  let s = Math.floor(seed) % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

export class Renderer {
  private ctx: CanvasRenderingContext2D
  private canvas: HTMLCanvasElement
  private layer = document.createElement('canvas')
  private layerCtx: CanvasRenderingContext2D
  private scratch = document.createElement('canvas')
  private scratchCtx: CanvasRenderingContext2D

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) throw new Error('Canvas 2D bağlamı oluşturulamadı')
    this.ctx = ctx
    const lctx = this.layer.getContext('2d')
    if (!lctx) throw new Error('Katman bağlamı oluşturulamadı')
    this.layerCtx = lctx
    const sctx = this.scratch.getContext('2d')
    if (!sctx) throw new Error('Geçici katman bağlamı oluşturulamadı')
    this.scratchCtx = sctx
  }

  resize(w: number, h: number): void {
    if (this.canvas.width !== w) this.canvas.width = w
    if (this.canvas.height !== h) this.canvas.height = h
  }

  private ensureLayer(w: number, h: number): CanvasRenderingContext2D {
    if (this.layer.width !== w) this.layer.width = w
    if (this.layer.height !== h) this.layer.height = h
    this.layerCtx.setTransform(1, 0, 0, 1, 0, 0)
    this.layerCtx.globalAlpha = 1
    this.layerCtx.globalCompositeOperation = 'source-over'
    this.layerCtx.filter = 'none'
    this.layerCtx.clearRect(0, 0, w, h)
    return this.layerCtx
  }

  private copyToScratch(src: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
    if (this.scratch.width !== w) this.scratch.width = w
    if (this.scratch.height !== h) this.scratch.height = h
    this.scratchCtx.setTransform(1, 0, 0, 1, 0, 0)
    this.scratchCtx.globalAlpha = 1
    this.scratchCtx.globalCompositeOperation = 'source-over'
    this.scratchCtx.filter = 'none'
    this.scratchCtx.clearRect(0, 0, w, h)
    this.scratchCtx.drawImage(src, 0, 0, w, h)
    return this.scratchCtx
  }

  draw(project: Project, assets: Asset[], media: MediaStore, time: number): void {
    const ctx = this.ctx
    const W = project.width
    const H = project.height
    const scale = this.canvas.width / W

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.fillStyle = project.background || '#000000'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    const assetMap = new Map(assets.map((a) => [a.id, a]))

    const videoTracks = project.tracks.filter((t) => t.type === 'video').reverse()
    for (const track of videoTracks) {
      if (track.hidden) continue
      const trackClips = project.clips
        .filter((c) => c.trackId === track.id && (c.type === 'video' || c.type === 'image'))
        .sort((a, b) => a.start - b.start)
      const active = trackClips.filter((c) => time >= c.start && time < c.start + c.duration)
      for (const clip of active) {
        this.drawMediaClip(ctx, project, assetMap, media, clip, trackClips, time)
      }
    }

    const textTracks = project.tracks.filter((t) => t.type === 'text')
    for (const track of textTracks) {
      if (track.hidden) continue
      const trackClips = project.clips
        .filter((c) => c.trackId === track.id && c.type === 'text')
        .sort((a, b) => a.start - b.start)
      const active = trackClips.filter((c) => time >= c.start && time < c.start + c.duration)
      for (const clip of active) {
        this.drawTextClip(ctx, project, clip, trackClips, time)
      }
    }
  }

  private drawMediaClip(
    ctx: CanvasRenderingContext2D,
    project: Project,
    assetMap: Map<string, Asset>,
    media: MediaStore,
    clip: Clip,
    siblings: Clip[],
    time: number,
  ): void {
    if (!clip.assetId) return
    const asset = assetMap.get(clip.assetId)
    if (!asset) return
    const el = media.drawable(asset)
    if (!el) return

    const W = project.width
    const H = project.height
    let sw = asset.width
    let sh = asset.height
    if (el instanceof HTMLVideoElement) {
      sw = el.videoWidth || sw
      sh = el.videoHeight || sh
    } else if (el instanceof HTMLImageElement) {
      sw = el.naturalWidth || sw
      sh = el.naturalHeight || sh
    }
    if (!sw || !sh) return

    const local = time - clip.start
    const ts = transitionState(clip, local, W, H)
    const kf = clip.keyframes
    const kx = evaluateKeyframes(kf?.x, local, clip.x)
    const ky = evaluateKeyframes(kf?.y, local, clip.y)
    const kScale = evaluateKeyframes(kf?.scale, local, clip.scale)
    const kRotation = evaluateKeyframes(kf?.rotation, local, clip.rotation)
    const kOpacity = evaluateKeyframes(kf?.opacity, local, clip.opacity)
    let alpha = clipAlpha(clip, siblings, time) * kOpacity * ts.alpha

    // Sarsıntı efektini kompozisyon aşamasında uygula.
    let shakeX = 0
    let shakeY = 0
    for (const e of clip.effects) {
      if (e.enabled && e.type === 'shake') {
        const amt = clamp(Number(effectParam(e, 'amount', 0.25)), 0, 1)
        const rnd = seeded(Math.floor(time * 28) + 7)
        shakeX += (rnd() - 0.5) * W * 0.05 * amt
        shakeY += (rnd() - 0.5) * H * 0.05 * amt
      }
    }

    if (alpha <= 0.002) return

    const crop = clip.crop
    const left = clamp(crop.left, 0, 0.45)
    const right = clamp(crop.right, 0, 0.45)
    const top = clamp(crop.top, 0, 0.45)
    const bottom = clamp(crop.bottom, 0, 0.45)
    const srcW = Math.max(1, sw * (1 - left - right))
    const srcH = Math.max(1, sh * (1 - top - bottom))
    const sx = sw * left
    const sy = sh * top

    const fit = Math.min(W / srcW, H / srcH)
    const dw = srcW * fit
    const dh = srcH * fit
    const cx = W / 2 + kx * W + ts.tx + shakeX
    const cy = H / 2 + ky * H + ts.ty + shakeY

    const filter = buildFilter(clip, ts)
    const shapeMask = clip.mask && clip.mask.shape !== 'none'
    const lut = clip.lutId ? getLut(clip.lutId) : undefined
    const needsLayer =
      clip.chroma.enabled ||
      clip.effects.some((e) => e.enabled) ||
      clip.adjust.sharpness > 0.001 ||
      !!shapeMask ||
      !!lut

    const totalScale = kScale * ts.scale

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx, cy)
    if (kRotation || ts.rotation) ctx.rotate(((kRotation + ts.rotation) * Math.PI) / 180)
    if (totalScale !== 1) ctx.scale(totalScale, totalScale)
    if (clip.flipH || clip.flipV) ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1)
    applyClipMask(ctx, ts, dw, dh)
    ctx.globalCompositeOperation = compositeFor(clip.blendMode)

    if (!needsLayer) {
      ctx.filter = filter
      try {
        ctx.drawImage(el, sx, sy, srcW, srcH, -dw / 2, -dh / 2, dw, dh)
      } catch {
        // kare henüz hazır değil
      }
      ctx.filter = 'none'
      ctx.save()
      ctx.translate(-dw / 2, -dh / 2)
      paintColorOverlays(ctx, clip, dw, dh)
      ctx.restore()
    } else {
      const lw = Math.max(1, Math.min(4096, Math.round(dw * totalScale)))
      const lh = Math.max(1, Math.min(4096, Math.round(dh * totalScale)))
      const lctx = this.ensureLayer(lw, lh)
      lctx.filter = filter
      try {
        lctx.drawImage(el, sx, sy, srcW, srcH, 0, 0, lw, lh)
      } catch {
        lctx.filter = 'none'
      }
      lctx.filter = 'none'
      paintColorOverlays(lctx, clip, lw, lh)
      if (clip.chroma.enabled) chromaKey(lctx, lw, lh, clip.chroma)
      pixelEffects(lctx, lw, lh, clip.effects)
      this.applyEffectOverlays(lctx, clip, lw, lh, time)
      if (lut) {
        try {
          const image = lctx.getImageData(0, 0, lw, lh)
          applyLutToImageData(image, lut, clip.lutAmount ?? 1)
          lctx.putImageData(image, 0, 0)
        } catch (err) {
          // Canvas tainted (yerel dosya) ise LUT uygulanamaz; sessizce devam et.
          console.warn('LUT uygulanamadı', err)
        }
      }
      if (shapeMask && clip.mask) {
        applyMaskToCanvas(lctx, this.layer, clip.mask, lw, lh)
      }
      ctx.filter = 'none'
      ctx.drawImage(this.layer, -dw / 2, -dh / 2, dw, dh)
    }

    ctx.restore()

    if (ts.flashColor && ts.flashAmount > 0.002) {
      ctx.save()
      ctx.globalAlpha = clamp(ts.flashAmount, 0, 1) * 0.92
      ctx.fillStyle = ts.flashColor
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
    if (ts.leak > 0.002) {
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      ctx.globalAlpha = clamp(ts.leak, 0, 1) * 0.65
      const g = ctx.createRadialGradient(W * 0.82, H * 0.12, 0, W * 0.82, H * 0.12, Math.hypot(W, H) * 0.7)
      g.addColorStop(0, 'rgba(255,214,140,0.95)')
      g.addColorStop(0.45, 'rgba(255,138,76,0.55)')
      g.addColorStop(1, 'rgba(255,80,40,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
    if (ts.glitch > 0.002) {
      const rnd = seeded(Math.floor(time * 20) + 31)
      const cw = this.canvas.width
      const ch = this.canvas.height
      ctx.save()
      for (let i = 0; i < 8; i++) {
        const y = rnd() * H
        const hh = Math.max(2, rnd() * H * 0.05)
        const dx = (rnd() - 0.5) * W * 0.1 * ts.glitch
        ctx.globalAlpha = 0.55 * ts.glitch
        ctx.drawImage(this.canvas, 0, (y / H) * ch, cw, (hh / H) * ch, dx, y, W, hh)
      }
      ctx.restore()
    }
    if (ts.luma > 0.002) {
      ctx.save()
      ctx.globalAlpha = clamp(ts.luma, 0, 1)
      ctx.fillStyle = '#000000'
      ctx.fillRect(0, 0, W, H)
      ctx.restore()
    }
  }

  private applyEffectOverlays(
    ctx: CanvasRenderingContext2D,
    clip: Clip,
    w: number,
    h: number,
    time: number,
  ): void {
    for (const e of clip.effects) {
      if (!e.enabled) continue
      const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
      switch (e.type) {
        case 'glow':
          paintGlow(
            ctx,
            w,
            h,
            amount * 0.9,
            Number(effectParam(e, 'radius', 14)),
            String(effectParam(e, 'color', '#ffffff')),
          )
          break
        case 'bloom':
          paintGlow(ctx, w, h, amount * 0.65, Number(effectParam(e, 'radius', 22)), '#ffffff')
          break
        case 'neon':
          paintGlow(ctx, w, h, amount * 0.7, 20, String(effectParam(e, 'color', '#22d3ee')))
          break
        case 'vignette': {
          const size = clamp(Number(effectParam(e, 'size', 0.55)), 0.1, 1)
          ctx.save()
          ctx.globalCompositeOperation = 'source-over'
          const r = Math.hypot(w, h) / 2
          const g = ctx.createRadialGradient(w / 2, h / 2, r * size * 0.55, w / 2, h / 2, r)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(1, `rgba(0,0,0,${(0.72 * amount).toFixed(3)})`)
          ctx.fillStyle = g
          ctx.fillRect(0, 0, w, h)
          ctx.restore()
          break
        }
        case 'lightLeak':
          paintLightLeak(ctx, w, h, amount, Number(effectParam(e, 'hue', 30)))
          break
        case 'grain':
          paintGrain(ctx, w, h, amount, Number(effectParam(e, 'size', 2)), Math.floor(time * 12))
          break
        case 'oldFilm': {
          paintOverlay(ctx, 'film', amount, w, h)
          paintGrain(ctx, w, h, amount * 0.8, 3, Math.floor(time * 15))
          const rnd = seeded(Math.floor(time * 8) + 3)
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.fillStyle = `rgba(255,255,255,${(0.05 * amount).toFixed(3)})`
          for (let i = 0; i < 3; i++) {
            const x = rnd() * w
            ctx.fillRect(x, 0, Math.max(1, rnd() * 2), h)
          }
          ctx.restore()
          break
        }
        case 'scanlines':
          paintScanlines(ctx, w, h, amount, Number(effectParam(e, 'spacing', 5)))
          break
        case 'vhs': {
          paintScanlines(ctx, w, h, amount * 0.7, 4)
          paintGrain(ctx, w, h, amount * 0.5, 2, Math.floor(time * 20))
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = amount * 0.18
          ctx.fillStyle = '#4be1ff'
          ctx.fillRect(0, h * 0.12, w, h * 0.06)
          ctx.restore()
          break
        }
        case 'pixelate': {
          const amt = clamp(amount, 0, 1)
          const factor = 1 + Math.round(amt * 42)
          const sw = Math.max(1, Math.round(w / factor))
          const sh = Math.max(1, Math.round(h / factor))
          const tmp = this.copyToScratch(this.layer, w, h)
          ctx.save()
          ctx.clearRect(0, 0, w, h)
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(this.scratch, 0, 0, sw, sh)
          ctx.drawImage(this.scratch, 0, 0, sw, sh, 0, 0, w, h)
          ctx.restore()
          void tmp
          break
        }
        case 'mirror': {
          const mode = Number(effectParam(e, 'mode', '0'))
          this.copyToScratch(this.layer, w, h)
          ctx.save()
          ctx.clearRect(0, 0, w, h)
          if (mode === 0 || mode === 1) {
            const half = Math.floor(w / 2)
            if (mode === 0) {
              ctx.drawImage(this.scratch, 0, 0, half, h, 0, 0, half, h)
              ctx.save()
              ctx.translate(w, 0)
              ctx.scale(-1, 1)
              ctx.drawImage(this.scratch, 0, 0, half, h, 0, 0, half, h)
              ctx.restore()
            } else {
              ctx.drawImage(this.scratch, half, 0, w - half, h, half, 0, w - half, h)
              ctx.save()
              ctx.translate(half, 0)
              ctx.scale(-1, 1)
              ctx.drawImage(this.scratch, half, 0, w - half, h, 0, 0, w - half, h)
              ctx.restore()
            }
          } else {
            const half = Math.floor(h / 2)
            if (mode === 2) {
              ctx.drawImage(this.scratch, 0, 0, w, half, 0, 0, w, half)
              ctx.save()
              ctx.translate(0, h)
              ctx.scale(1, -1)
              ctx.drawImage(this.scratch, 0, 0, w, half, 0, 0, w, half)
              ctx.restore()
            } else {
              ctx.drawImage(this.scratch, 0, half, w, h - half, 0, half, w, h - half)
              ctx.save()
              ctx.translate(0, half)
              ctx.scale(1, -1)
              ctx.drawImage(this.scratch, 0, half, w, h - half, 0, 0, w, h - half)
              ctx.restore()
            }
          }
          ctx.restore()
          break
        }
        case 'glitch': {
          const rnd = seeded(Math.floor(time * 16) + 11)
          this.copyToScratch(this.layer, w, h)
          ctx.save()
          for (let i = 0; i < 7; i++) {
            const y = rnd() * h
            const hh = Math.max(2, rnd() * h * 0.06)
            const dx = (rnd() - 0.5) * w * 0.08 * amount
            ctx.drawImage(this.scratch, 0, y, w, hh, dx, y, w, hh)
          }
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = amount * 0.25
          ctx.fillStyle = rnd() > 0.5 ? '#ff2d95' : '#22d3ee'
          ctx.fillRect(0, rnd() * h, w, Math.max(2, rnd() * h * 0.03))
          ctx.restore()
          break
        }
        default:
          break
      }
    }
  }

  private drawTextClip(
    ctx: CanvasRenderingContext2D,
    project: Project,
    clip: Clip,
    siblings: Clip[],
    time: number,
  ): void {
    const tx = clip.text
    if (!tx || !tx.content) return
    const W = project.width
    const H = project.height
    const local = time - clip.start
    const ts = transitionState(clip, local, W, H)
    const alpha = clipAlpha(clip, siblings, time) * clip.opacity * ts.alpha
    if (alpha <= 0.002) return

    const animDur = Math.max(0.06, tx.animationDuration || 0.55)
    const inP = easeOutCubic(clamp(local / animDur, 0, 1))
    const outP = easeOutCubic(clamp((clip.duration - local) / animDur, 0, 1))

    let content = tx.uppercase ? tx.content.toUpperCase() : tx.content
    if (tx.animation === 'typewriter') {
      const n = Math.ceil(content.length * clamp(local / Math.max(0.35, content.length * 0.045), 0, 1))
      content = content.slice(0, n)
    }
    const lines = content.split('\n')
    const font = `${tx.italic ? 'italic ' : ''}${tx.bold ? 700 : 400} ${tx.fontSize}px ${tx.fontFamily}`

    const anim = { alpha: 1, tx: 0, ty: 0, scale: 1, rotation: 0, blur: 0, neon: 0 }
    applyTextAnimation(anim, tx, tx.animation, inP, tx.fontSize)
    if (tx.animationOut !== 'none') applyTextAnimation(anim, tx, tx.animationOut, outP, tx.fontSize)

    ctx.save()
    ctx.globalAlpha = alpha * anim.alpha
    const txX = evaluateKeyframes(clip.keyframes?.x, local, clip.x)
    const txY = evaluateKeyframes(clip.keyframes?.y, local, clip.y)
    const txScale = evaluateKeyframes(clip.keyframes?.scale, local, clip.scale)
    const txRotation = evaluateKeyframes(clip.keyframes?.rotation, local, clip.rotation)
    const cx = W / 2 + txX * W + ts.tx + anim.tx
    const cy = H / 2 + txY * H + ts.ty + anim.ty
    ctx.translate(cx, cy)
    if (txRotation || ts.rotation || anim.rotation) {
      ctx.rotate(((txRotation + ts.rotation + anim.rotation) * Math.PI) / 180)
    }
    const totalScale = txScale * ts.scale * anim.scale
    if (totalScale !== 1) ctx.scale(totalScale, totalScale)
    if (clip.flipH || clip.flipV) ctx.scale(clip.flipH ? -1 : 1, clip.flipV ? -1 : 1)
    applyClipMask(ctx, ts, W / Math.max(0.01, totalScale), H / Math.max(0.01, totalScale))

    const blur = ts.blur + anim.blur
    if (blur > 0.1) ctx.filter = `blur(${blur.toFixed(2)}px)`

    ctx.font = font
    ctx.textBaseline = 'middle'
    ctx.textAlign = tx.align
    ;(ctx as unknown as { letterSpacing: string }).letterSpacing = `${tx.letterSpacing}px`

    const lineH = tx.fontSize * tx.lineHeight
    const totalH = lines.length * lineH
    let maxW = 1
    for (const line of lines) maxW = Math.max(maxW, ctx.measureText(line).width)

    const padX = tx.fontSize * 0.3
    const padY = tx.fontSize * 0.16
    let blockX = 0
    if (tx.align === 'center') blockX = -maxW / 2
    else if (tx.align === 'right') blockX = -maxW

    if (tx.bgOpacity > 0.001) {
      ctx.save()
      ctx.globalAlpha = alpha * anim.alpha * tx.bgOpacity
      ctx.fillStyle = tx.bgColor
      const r = Math.min(tx.bgRadius, Math.min(maxW, totalH) * 0.45)
      const bx = blockX - padX
      const by = -totalH / 2 - padY
      const bw = maxW + padX * 2
      const bh = totalH + padY * 2
      ctx.beginPath()
      if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, bw, bh, r)
      else ctx.rect(bx, by, bw, bh)
      ctx.fill()
      ctx.restore()
    }

    if (tx.shadow || anim.neon > 0) {
      if (anim.neon > 0) {
        ctx.shadowColor = tx.color
        ctx.shadowBlur = tx.fontSize * 0.35 * anim.neon
        ctx.shadowOffsetX = 0
        ctx.shadowOffsetY = 0
      } else {
        ctx.shadowColor = hexWithAlpha(tx.shadowColor, 0.65)
        ctx.shadowBlur = tx.shadowBlur
        ctx.shadowOffsetX = tx.shadowOffsetX
        ctx.shadowOffsetY = tx.shadowOffsetY
      }
    }

    let fill: string | CanvasGradient = tx.color
    if (tx.gradient) {
      const g = ctx.createLinearGradient(-maxW / 2, 0, maxW / 2, 0)
      g.addColorStop(0, tx.color)
      g.addColorStop(1, tx.gradientColor)
      fill = g
    }

    const wave = tx.animation === 'wave' || tx.animationOut === 'wave'
    const karaoke = tx.karaoke && tx.content.trim().length > 0
    for (let i = 0; i < lines.length; i++) {
      const y = -totalH / 2 + lineH / 2 + i * lineH
      if (wave) {
        drawWaveLine(ctx, lines[i], y, tx, fill, local, i)
        continue
      }
      if (karaoke) {
        const parts = lines[i].split(/(\s+)/).filter(Boolean)
        const progress = clamp(local / Math.max(0.4, clip.duration), 0, 1)
        const activeIndex = Math.floor(progress * parts.length)
        let x = blockX
        const prevAlign: CanvasTextAlign = ctx.textAlign
        ctx.textAlign = 'left'
        for (let p = 0; p < parts.length; p++) {
          const part = parts[p]
          const w = ctx.measureText(part).width
          if (tx.strokeWidth > 0) {
            ctx.lineWidth = tx.strokeWidth
            ctx.strokeStyle = tx.strokeColor
            ctx.lineJoin = 'round'
            ctx.strokeText(part, x, y)
          }
          ctx.fillStyle = p <= activeIndex ? tx.karaokeColor : fill
          ctx.fillText(part, x, y)
          x += w
        }
        ctx.textAlign = prevAlign
        continue
      }
      if (tx.strokeWidth > 0) {
        ctx.lineWidth = tx.strokeWidth
        ctx.strokeStyle = tx.strokeColor
        ctx.lineJoin = 'round'
        ctx.strokeText(lines[i], 0, y)
      }
      ctx.fillStyle = fill
      ctx.fillText(lines[i], 0, y)
    }
    ctx.restore()
  }
}

function hexWithAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex)
  return `rgba(${r},${g},${b},${alpha})`
}

interface TextAnimState {
  alpha: number
  tx: number
  ty: number
  scale: number
  rotation: number
  blur: number
  neon: number
}

function applyTextAnimation(
  state: TextAnimState,
  tx: TextProps,
  kind: TextProps['animation'],
  p: number,
  fontSize: number,
): void {
  switch (kind) {
    case 'fade':
      state.alpha *= p
      break
    case 'slideUp':
      state.ty += (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideDown':
      state.ty -= (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideLeft':
      state.tx += (1 - p) * fontSize * 2.2
      state.alpha *= p
      break
    case 'slideRight':
      state.tx -= (1 - p) * fontSize * 2.2
      state.alpha *= p
      break
    case 'pop':
      state.scale *= 0.7 + 0.3 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 1.8)
      break
    case 'blur':
      state.blur += (1 - p) * 18
      state.alpha *= p
      break
    case 'bounce':
      state.scale *= 0.55 + 0.45 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'neon':
      state.neon = Math.max(state.neon, p)
      state.alpha *= p
      break
    case 'wave':
    case 'typewriter':
    case 'none':
    default:
      break
  }
}

function drawWaveLine(
  ctx: CanvasRenderingContext2D,
  line: string,
  y: number,
  tx: TextProps,
  fill: string | CanvasGradient,
  time: number,
  lineIndex: number,
): void {
  const chars = Array.from(line)
  const widths = chars.map((ch) => ctx.measureText(ch).width + tx.letterSpacing)
  const total = widths.reduce((a, b) => a + b, 0)
  let x = 0
  if (tx.align === 'center') x = -total / 2
  else if (tx.align === 'right') x = -total
  ctx.fillStyle = fill
  ctx.textAlign = 'left'
  for (let i = 0; i < chars.length; i++) {
    const offset = Math.sin(time * 6 + i * 0.65 + lineIndex) * tx.fontSize * 0.08
    if (tx.strokeWidth > 0) {
      ctx.lineWidth = tx.strokeWidth
      ctx.strokeStyle = tx.strokeColor
      ctx.strokeText(chars[i], x, y + offset)
    }
    ctx.fillText(chars[i], x, y + offset)
    x += widths[i]
  }
  ctx.textAlign = tx.align
}

export function activeVideoClips(project: Project, time: number): Array<{ clip: Clip; assetId: string }> {
  const out: Array<{ clip: Clip; assetId: string }> = []
  for (const clip of project.clips) {
    if (clip.type !== 'video' || !clip.assetId) continue
    if (time < clip.start || time >= clip.start + clip.duration) continue
    out.push({ clip, assetId: clip.assetId })
  }
  return out
}

/** Klip içi zamanı (hız eğrisi dahil) kaynak video zamanına çevirir. */
export function sourceTimeAt(clip: Clip, time: number): number {
  const local = clamp(time - clip.start, 0, clip.duration)
  if (clip.speedRamp && clip.speedRamp.length > 1) {
    return clip.inPoint + mapTimelineToSourceTime(clip.speedRamp, local, clip.duration)
  }
  return clip.inPoint + local * clip.speed
}

/** Verilen anda geçerli oynatma hızı. */
export function playbackRateAt(clip: Clip, time: number): number {
  if (clip.speedRamp && clip.speedRamp.length > 1) {
    const p = clamp((time - clip.start) / Math.max(0.001, clip.duration), 0, 1)
    return clamp(evaluateSpeedAt(clip.speedRamp, p), 0.0625, 16)
  }
  return clamp(clip.speed, 0.0625, 16)
}

export async function syncMediaAt(
  media: MediaStore,
  project: Project,
  assets: Asset[],
  time: number,
): Promise<void> {
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const used = new Set<string>()
  const jobs: Promise<void>[] = []
  for (const clip of project.clips) {
    if (clip.type !== 'video' || !clip.assetId) continue
    const asset = assetMap.get(clip.assetId)
    if (!asset) continue
    const v = media.video(asset.id)
    if (!v) continue
    const active = time >= clip.start && time < clip.start + clip.duration
    if (!active) continue
    used.add(asset.id)
    if (!v.paused) v.pause()
    const src = sourceTimeAt(clip, time)
    jobs.push(seekVideo(v, src))
  }
  media.pauseInactive(used)
  await Promise.all(jobs)
}

export function playMediaAt(
  media: MediaStore,
  project: Project,
  assets: Asset[],
  time: number,
): void {
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const used = new Set<string>()
  for (const clip of project.clips) {
    if (clip.type !== 'video' || !clip.assetId) continue
    const asset = assetMap.get(clip.assetId)
    if (!asset) continue
    const v = media.video(asset.id)
    if (!v) continue
    if (time < clip.start || time >= clip.start + clip.duration) continue
    used.add(asset.id)
    const src = sourceTimeAt(clip, time)
    v.playbackRate = playbackRateAt(clip, time)
    if (Math.abs(v.currentTime - src) > 0.28) {
      try {
        v.currentTime = src
      } catch {}
    }
    if (v.paused) void v.play().catch(() => {})
  }
  media.pauseInactive(used)
}
