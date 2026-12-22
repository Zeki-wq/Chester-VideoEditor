import type { Asset, Clip, ClipEffect, ChromaKey, ColorGrade, Project, TextProps, Transition } from '../types'
import type { HoverPreview } from '../store'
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
  makeEffect,
  type OverlayKind,
} from './effects'
import { clamp } from './time'
import { WebGLEngine, GPU_EFFECT_TYPES, buildCurveLutData, hasActiveCurves } from './webglEngine'

export class MediaStore {
  private videos = new Map<string, HTMLVideoElement>()
  private videoSrcs = new Map<string, string>()
  private images = new Map<string, HTMLImageElement>()
  private ready = new Map<string, Promise<void>>()

  constructor(private useOriginals = false) {}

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
      const targetUrl = this.useOriginals ? asset.url : asset.proxyUrl || asset.url
      if (!targetUrl) return
      const existing = this.videos.get(asset.id)
      if (existing) {
        if (this.videoSrcs.get(asset.id) !== targetUrl) {
          const prevTime = existing.currentTime || 0
          const wasPlaying = !existing.paused
          this.videoSrcs.set(asset.id, targetUrl)
          existing.src = targetUrl
          existing.load()
          this.ready.set(
            asset.id,
            new Promise((resolve) => {
              const done = () => {
                existing.removeEventListener('loadeddata', done)
                existing.removeEventListener('error', done)
                if (prevTime > 0 && Number.isFinite(existing.duration)) {
                  try {
                    existing.currentTime = clamp(prevTime, 0, Math.max(0, existing.duration - 0.001))
                  } catch {}
                }
                if (wasPlaying) void existing.play().catch(() => {})
                resolve()
              }
              existing.addEventListener('loadeddata', done)
              existing.addEventListener('error', done)
              setTimeout(done, 12000)
            }),
          )
        }
        return
      }
      const v = document.createElement('video')
      v.crossOrigin = 'anonymous'
      v.muted = true
      v.defaultMuted = true
      v.playsInline = true
      v.preload = 'auto'
      v.src = targetUrl
      v.load()
      this.videos.set(asset.id, v)
      this.videoSrcs.set(asset.id, targetUrl)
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
    this.videoSrcs.clear()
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
  rect: number | null
  ellipse: number | null
  diamond: number | null
  heart: number | null
  star: number | null
  clock: number | null
  spiral: number | null
  flashColor: string | null
  flashAmount: number
  leak: number
  glitch: number
  luma: number
  roll: number
  shutter: number | null
  venetian: number | null
  bars: { dir: WipeDir; p: number; count: number } | null
  mosaic: { p: number; cells: number } | null
  pixelate: { p: number; size: number } | null
  shatter: { p: number; pieces: number } | null
  explode: { p: number; pieces: number } | null
  implode: { p: number; pieces: number } | null
  displace: { p: number; amount: number } | null
  liquid: { p: number; freq: number } | null
  wave: { p: number; amp: number; freq: number } | null
  flag: { p: number; freq: number } | null
  curl: { p: number; dir: 'left' | 'right' | 'up' | 'down' } | null
  peel: { p: number; dir: 'left' | 'right' | 'up' | 'down' } | null
  pageTurn: { p: number; dir: 'left' | 'right' } | null
  cube: { p: number; axis: 'x' | 'y'; dir: number } | null
  flip: { p: number; axis: 'x' | 'y'; dir: number } | null
  fold: { p: number; axis: 'x' | 'y'; dir: number } | null
  prism: { p: number; angle: number } | null
  chromaticAberration: { p: number; offset: number } | null
  rgbShift: { p: number; r: number; g: number; b: number } | null
  colorChannel: { p: number; channel: 'r' | 'g' | 'b' } | null
  sepiaTone: { p: number } | null
  duotone: { p: number; c1: string; c2: string } | null
  tritone: { p: number; c1: string; c2: string; c3: string } | null
  gradientMap: { p: number; stops: string[] } | null
  threshold: { p: number; level: number } | null
  posterize: { p: number; levels: number } | null
  solarize: { p: number; threshold: number } | null
  invert: { p: number } | null
  xray: { p: number } | null
  thermal: { p: number } | null
  nightVision: { p: number } | null
  matrix: { p: number; speed: number } | null
  hologram: { p: number; scanline: number } | null
  scanlines: { p: number; spacing: number } | null
  vhs: { p: number; noise: number } | null
  filmLeader: { p: number; count: number } | null
  filmBurn: { p: number; intensity: number } | null
  filmScratches: { p: number; density: number } | null
  filmDirt: { p: number; density: number } | null
  filmGate: number | null
  filmWeave: { p: number; amount: number } | null
  filmFlicker: { p: number; speed: number } | null
  cinemaCrop: { p: number; ratio: number } | null
  letterbox: { p: number; bars: number } | null
  pillarbox: { p: number; bars: number } | null
  anamorphic: { p: number; squeeze: number } | null
  splitScreen: { p: number; layout: 'h' | 'v' | 'grid' } | null
  pictureInPicture: { p: number; scale: number } | null
  collage: { p: number; count: number } | null
  mosaicTransition: { p: number; cells: number } | null
  brickWall: { p: number; rows: number; cols: number } | null
  venetianBlinds: { p: number; slats: number } | null
  blinds: { p: number; slats: number; dir: 'h' | 'v' } | null
  curtains: { p: number; panels: number } | null
  curtainsVertical: { p: number; panels: number } | null
  iris: { p: number; shape: 'round' | 'square' | 'diamond' | 'heart' | 'star' } | null
  clockGeom: { p: number; reverse: boolean } | null
  sundial: number | null
  radial: { p: number; segments: number } | null
  radialBars: { p: number; bars: number } | null
  radialWedge: { p: number; wedge: number } | null
  spiralTransition: { p: number; turns: number; dir: number } | null
  swirl: { p: number; strength: number; dir: number } | null
  twist: { p: number; turns: number } | null
  pinch: { p: number; amount: number } | null
  bulge: { p: number; amount: number } | null
  magnify: { p: number; factor: number } | null
  fishEye: { p: number; strength: number } | null
  spherize: { p: number; amount: number } | null
  cylinder: { p: number; axis: 'x' | 'y' } | null
  plane3d: { p: number; rotX: number; rotY: number } | null
  cube3d: { p: number; rotX: number; rotY: number; rotZ: number } | null
  sphere3d: number | null
  torus3d: number | null
  mobius3d: number | null
  klein3d: number | null
  waveWarp: { p: number; amp: number; freq: number } | null
  sineWave: { p: number; amp: number; freq: number } | null
  cosineWave: { p: number; amp: number; freq: number } | null
  triangleWave: { p: number; amp: number; freq: number } | null
  squareWave: { p: number; amp: number; freq: number } | null
  sawtoothWave: { p: number; amp: number; freq: number } | null
  noise: { p: number; scale: number; octaves: number } | null
  fractalNoise: { p: number; scale: number; octaves: number } | null
  turbulence: { p: number; scale: number; octaves: number } | null
  marble: { p: number; scale: number; veins: number } | null
  wood: { p: number; scale: number; rings: number } | null
  plasma: { p: number; speed: number } | null
  fire: { p: number; intensity: number } | null
  water: { p: number; ripple: number } | null
  smoke: { p: number; density: number } | null
  clouds: { p: number; scale: number } | null
  lightning: { p: number; bolts: number } | null
  electric: { p: number; arcs: number } | null
  plasmaBall: { p: number; intensity: number } | null
  tesla: { p: number; arcs: number } | null
  aurora: { p: number; bands: number } | null
  northernLights: { p: number; bands: number } | null
  starfield: { p: number; stars: number } | null
  warpDrive: { p: number; streaks: number } | null
  hyperspaceTunnel: { p: number; rings: number } | null
  wormhole: { p: number; rings: number } | null
  blackHole: { p: number; eventHorizon: number } | null
  whiteHole: { p: number; eventHorizon: number } | null
  bigBang: { p: number; expansion: number } | null
  supernova: { p: number; flash: number } | null
  nebula: { p: number; clouds: number } | null
  galaxy: { p: number; arms: number } | null
  universe: { p: number; scale: number } | null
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
  const pInv = 1 - p
  const diag = Math.hypot(w, h)

  switch (kind) {
    /* ── Temel Geçişler ── */
    case 'fade':
      state.alpha *= p
      break
    case 'fadeColor':
      state.alpha *= p
      break

    /* ── Kaydırma (Slide) ── */
    case 'slideLeft':
      state.tx += -pInv * w
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideRight':
      state.tx += pInv * w
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideUp':
      state.ty += pInv * h
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideDown':
      state.ty += -pInv * h
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'slideLeftFade':
      state.tx += -pInv * w * 0.5
      state.alpha *= p
      break
    case 'slideRightFade':
      state.tx += pInv * w * 0.5
      state.alpha *= p
      break
    case 'slideUpFade':
      state.ty += pInv * h * 0.5
      state.alpha *= p
      break
    case 'slideDownFade':
      state.ty += -pInv * h * 0.5
      state.alpha *= p
      break

    /* ── Silme (Wipe) ── */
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
    case 'wipeTL':
      state.wipe = { dir: 'left', p }
      break
    case 'wipeTR':
      state.wipe = { dir: 'right', p }
      break
    case 'wipeBL':
      state.wipe = { dir: 'left', p }
      break
    case 'wipeBR':
      state.wipe = { dir: 'right', p }
      break

    /* ── Zoom ── */
    case 'zoomIn':
      state.scale *= 1 + pInv * 0.4
      state.alpha *= p
      break
    case 'zoomOut':
      state.scale *= 1 - pInv * 0.35
      state.alpha *= p
      break
    case 'zoomInFade':
      state.scale *= 1 + pInv * 0.5
      state.alpha *= p
      break
    case 'zoomOutFade':
      state.scale *= 1 - pInv * 0.4
      state.alpha *= p
      break

    /* ── Bulanıklık ── */
    case 'blur':
      state.blur += pInv * 26
      state.alpha *= p
      break
    case 'blurFade':
      state.blur += pInv * 18
      state.alpha *= p
      break

    /* ── Şekil (Shape) ── */
    case 'circle':
      state.circle = state.circle === null ? p : Math.min(state.circle, p)
      break
    case 'circleOpen':
      state.circle = state.circle === null ? p : Math.min(state.circle, p)
      break
    case 'circleClose':
      state.circle = state.circle === null ? 1 - p : Math.max(state.circle, 1 - p)
      break
    case 'ellipse':
      state.ellipse = state.ellipse === null ? p : Math.min(state.ellipse, p)
      break
    case 'rect':
      state.rect = state.rect === null ? p : Math.min(state.rect, p)
      break
    case 'rectOpen':
      state.rect = state.rect === null ? p : Math.min(state.rect, p)
      break
    case 'rectClose':
      state.rect = state.rect === null ? 1 - p : Math.max(state.rect, 1 - p)
      break

    /* ── Dönüş (Spin) ── */
    case 'spin':
      state.rotation += pInv * 140
      state.scale *= 0.55 + 0.45 * p
      state.alpha *= p
      break
    case 'spinCW':
      state.rotation += pInv * 180
      state.scale *= 0.5 + 0.5 * p
      state.alpha *= p
      break
    case 'spinCCW':
      state.rotation -= pInv * 180
      state.scale *= 0.5 + 0.5 * p
      state.alpha *= p
      break
    case 'spinZoom':
      state.rotation += pInv * 720
      state.scale *= 0.2 + 0.8 * p
      state.alpha *= p
      break

    /* ── Çözülme (Dissolve) ── */
    case 'dissolve':
      state.alpha *= p
      break
    case 'dissolveFilm':
      state.alpha *= p
      state.luma = Math.max(state.luma, pInv * 0.3)
      break
    case 'dissolvePixel':
      state.alpha *= p
      state.pixelate = { p, size: Math.max(2, Math.floor(pInv * 20)) }
      break

    /* ── Whip / Savurma ── */
    case 'whipLeft':
      state.tx += -pInv * w * 1.25
      state.blur += pInv * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'whipRight':
      state.tx += pInv * w * 1.25
      state.blur += pInv * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'whipUp':
      state.ty += pInv * h * 1.25
      state.blur += pInv * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'whipDown':
      state.ty += -pInv * h * 1.25
      state.blur += pInv * 18
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'whipPanLeft':
      state.tx += -pInv * w * 2
      state.blur += pInv * 24
      state.alpha *= Math.min(1, p * 2)
      break
    case 'whipPanRight':
      state.tx += pInv * w * 2
      state.blur += pInv * 24
      state.alpha *= Math.min(1, p * 2)
      break
    case 'whipZoom':
      state.scale *= 1 + pInv * 2
      state.blur += pInv * 30
      state.alpha *= Math.min(1, p * 2)
      break
    case 'whipSpin':
      state.rotation += pInv * 360
      state.scale *= 0.3 + 0.7 * p
      state.blur += pInv * 15
      state.alpha *= p
      break

    /* ── Flaş (Flash) ── */
    case 'flashWhite':
    case 'flashBlack':
    case 'flashColor':
      state.flashColor = kind === 'flashWhite' ? '#ffffff' : kind === 'flashBlack' ? '#000000' : '#ffff00'
      state.flashAmount = Math.max(state.flashAmount, pInv)
      state.alpha *= p
      break

    /* ── Glitch ── */
    case 'glitchCut':
      state.glitch = Math.max(state.glitch, pInv)
      state.alpha *= p
      break
    case 'glitchBlocks':
      state.glitch = Math.max(state.glitch, pInv)
      state.mosaic = { p: pInv, cells: Math.max(4, Math.floor(pInv * 30)) }
      state.alpha *= p
      break
    case 'glitchSlice':
      state.glitch = Math.max(state.glitch, pInv)
      state.bars = { dir: 'left', p: pInv, count: Math.max(5, Math.floor(pInv * 20)) }
      state.alpha *= p
      break
    case 'glitchRGB':
      state.chromaticAberration = { p: pInv, offset: pInv * 20 }
      state.alpha *= p
      break
    case 'glitchWave':
      state.wave = { p: pInv, amp: pInv * 30, freq: 5 }
      state.alpha *= p
      break

    /* ── Işık Sızıntısı ── */
    case 'lightLeak':
      state.leak = Math.max(state.leak, pInv)
      state.alpha *= p
      break
    case 'lightLeakWarm':
      state.leak = Math.max(state.leak, pInv)
      state.flashColor = '#ff8800'
      state.flashAmount = Math.max(state.flashAmount, pInv * 0.5)
      state.alpha *= p
      break
    case 'lightLeakCool':
      state.leak = Math.max(state.leak, pInv)
      state.flashColor = '#0088ff'
      state.flashAmount = Math.max(state.flashAmount, pInv * 0.5)
      state.alpha *= p
      break

    /* ── Cross Zoom ── */
    case 'crossZoom':
      state.scale *= 1 + pInv * 0.85
      state.blur += pInv * 7
      state.alpha *= p
      break
    case 'crossZoomBlur':
      state.scale *= 1 + pInv * 1.2
      state.blur += pInv * 15
      state.alpha *= p
      break

    /* ── Luma Fade ── */
    case 'lumaFade':
      state.luma = Math.max(state.luma, pInv)
      state.alpha *= p * p
      break
    case 'lumaFadeSoft':
      state.luma = Math.max(state.luma, pInv * 0.7)
      state.alpha *= p * 0.8
      break

    /* ── Film Roll ── */
    case 'filmRoll':
      state.ty += pInv * h * 0.24
      state.rotation += pInv * 9
      state.alpha *= p
      break
    case 'filmRollVertical':
      state.tx += pInv * w * 0.24
      state.rotation += pInv * 9
      state.alpha *= p
      break

    /* ── Push / Cover / Reveal ── */
    case 'pushLeft':
      state.tx += -pInv * w
      break
    case 'pushRight':
      state.tx += pInv * w
      break
    case 'pushUp':
      state.ty += pInv * h
      break
    case 'pushDown':
      state.ty += -pInv * h
      break
    case 'pushLeftFade':
      state.tx += -pInv * w
      state.alpha *= p
      break
    case 'pushRightFade':
      state.tx += pInv * w
      state.alpha *= p
      break
    case 'pushUpFade':
      state.ty += pInv * h
      state.alpha *= p
      break
    case 'pushDownFade':
      state.ty += -pInv * h
      state.alpha *= p
      break
    case 'coverLeft':
      state.tx += -pInv * w
      break
    case 'coverRight':
      state.tx += pInv * w
      break
    case 'coverUp':
      state.ty += pInv * h
      break
    case 'coverDown':
      state.ty += -pInv * h
      break
    case 'revealLeft':
      state.tx += -pInv * w * 0.5
      break
    case 'revealRight':
      state.tx += pInv * w * 0.5
      break
    case 'revealUp':
      state.ty += pInv * h * 0.5
      break
    case 'revealDown':
      state.ty += -pInv * h * 0.5
      break

    /* ── Kapı (Door) ── */
    case 'doorLeft':
      state.wipe = { dir: 'left', p }
      break
    case 'doorRight':
      state.wipe = { dir: 'right', p }
      break
    case 'doorUp':
      state.wipe = { dir: 'up', p }
      break
    case 'doorDown':
      state.wipe = { dir: 'down', p }
      break
    case 'doorVertical':
      state.wipe = { dir: 'left', p }
      break
    case 'doorHorizontal':
      state.wipe = { dir: 'up', p }
      break
    case 'barnDoor':
      state.wipe = { dir: 'left', p }
      break
    case 'barnDoorVertical':
      state.wipe = { dir: 'up', p }
      break

    /* ── Kutu / Şekil Geçişleri ── */
    case 'boxIn':
      state.rect = state.rect === null ? p : Math.min(state.rect, p)
      state.alpha *= p
      break
    case 'boxOut':
      state.rect = state.rect === null ? 1 - p : Math.max(state.rect, 1 - p)
      state.alpha *= p
      break
    case 'diamondIn':
      state.diamond = state.diamond === null ? p : Math.min(state.diamond, p)
      state.alpha *= p
      break
    case 'diamondOut':
      state.diamond = state.diamond === null ? 1 - p : Math.max(state.diamond, 1 - p)
      state.alpha *= p
      break
    case 'heartIn':
      state.heart = state.heart === null ? p : Math.min(state.heart, p)
      state.alpha *= p
      break
    case 'heartOut':
      state.heart = state.heart === null ? 1 - p : Math.max(state.heart, 1 - p)
      state.alpha *= p
      break
    case 'starIn':
      state.star = state.star === null ? p : Math.min(state.star, p)
      state.alpha *= p
      break
    case 'starOut':
      state.star = state.star === null ? 1 - p : Math.max(state.star, 1 - p)
      state.alpha *= p
      break

    /* ── Saat / Spiral ── */
    case 'clockWipe':
      state.clock = state.clock === null ? p : Math.min(state.clock, p)
      break
    case 'clockWipeCCW':
      state.clock = state.clock === null ? 1 - p : Math.max(state.clock, 1 - p)
      break
    case 'spiralIn':
      state.spiral = state.spiral === null ? p : Math.min(state.spiral, p)
      break
    case 'spiralOut':
      state.spiral = state.spiral === null ? 1 - p : Math.max(state.spiral, 1 - p)
      break

    /* ── Su / Dalga ── */
    case 'waterDrop':
      state.ellipse = state.ellipse === null ? p * p : Math.min(state.ellipse, p * p)
      break
    case 'ripple':
      state.wave = { p, amp: p * 10, freq: 8 }
      break

    /* ── Sayfa Dönüş ── */
    case 'pageTurn':
      state.pageTurn = { p, dir: 'left' }
      break
    case 'pageTurn3D':
      state.pageTurn = { p, dir: 'left' }
      state.cube = { p, axis: 'y', dir: -1 }
      break

    /* ── Küp / 3D ── */
    case 'cubeLeft':
      state.cube = { p, axis: 'y', dir: -1 }
      state.alpha *= p
      break
    case 'cubeRight':
      state.cube = { p, axis: 'y', dir: 1 }
      state.alpha *= p
      break
    case 'cubeUp':
      state.cube = { p, axis: 'x', dir: -1 }
      state.alpha *= p
      break
    case 'cubeDown':
      state.cube = { p, axis: 'x', dir: 1 }
      state.alpha *= p
      break

    /* ── Flip ── */
    case 'flipLeft':
      state.flip = { p, axis: 'y', dir: -1 }
      state.alpha *= p
      break
    case 'flipRight':
      state.flip = { p, axis: 'y', dir: 1 }
      state.alpha *= p
      break
    case 'flipUp':
      state.flip = { p, axis: 'x', dir: -1 }
      state.alpha *= p
      break
    case 'flipDown':
      state.flip = { p, axis: 'x', dir: 1 }
      state.alpha *= p
      break

    /* ── Katlama (Fold) ── */
    case 'foldLeft':
      state.fold = { p, axis: 'y', dir: -1 }
      state.alpha *= p
      break
    case 'foldRight':
      state.fold = { p, axis: 'y', dir: 1 }
      state.alpha *= p
      break
    case 'foldUp':
      state.fold = { p, axis: 'x', dir: -1 }
      state.alpha *= p
      break
    case 'foldDown':
      state.fold = { p, axis: 'x', dir: 1 }
      state.alpha *= p
      break

    /* ── Jaluzi / Perde ── */
    case 'shutter':
      state.shutter = state.shutter === null ? p : Math.min(state.shutter, p)
      break
    case 'shutterVertical':
      state.shutter = state.shutter === null ? p : Math.min(state.shutter, p)
      break
    case 'venetian':
      state.venetian = state.venetian === null ? p : Math.min(state.venetian, p)
      break
    case 'venetianVertical':
      state.venetian = state.venetian === null ? p : Math.min(state.venetian, p)
      break
    case 'blinds':
      state.blinds = { p, slats: 12, dir: 'h' }
      break
    case 'venetianBlinds':
      state.venetianBlinds = { p, slats: 16 }
      break
    case 'curtains':
      state.curtains = { p, panels: 2 }
      break
    case 'curtainsVertical':
      state.curtainsVertical = { p, panels: 2 }
      break

    /* ── Çubuklar (Bars) ── */
    case 'barsLeft':
      state.bars = { dir: 'left', p, count: 20 }
      break
    case 'barsRight':
      state.bars = { dir: 'right', p, count: 20 }
      break
    case 'barsUp':
      state.bars = { dir: 'up', p, count: 20 }
      break
    case 'barsDown':
      state.bars = { dir: 'down', p, count: 20 }
      break
    case 'barsRandom':
      state.bars = { dir: 'left', p, count: 30 }
      break

    /* ── Mozaik / Piksel ── */
    case 'mosaicIn':
      state.mosaic = { p, cells: Math.max(4, Math.floor(p * 30)) }
      state.alpha *= p
      break
    case 'mosaicOut':
      state.mosaic = { p: 1 - p, cells: Math.max(4, Math.floor((1 - p) * 30)) }
      state.alpha *= p
      break
    case 'pixelateIn':
      state.pixelate = { p, size: Math.max(2, Math.floor(p * 30)) }
      state.alpha *= p
      break
    case 'pixelateOut':
      state.pixelate = { p: 1 - p, size: Math.max(2, Math.floor((1 - p) * 30)) }
      state.alpha *= p
      break
    case 'mosaicTransition':
      state.mosaicTransition = { p, cells: Math.max(4, Math.floor(p * 20)) }
      break

    /* ── Parçalama / Patlama ── */
    case 'shatter':
      state.shatter = { p, pieces: 50 }
      state.alpha *= p
      break
    case 'shatterFade':
      state.shatter = { p, pieces: 50 }
      state.alpha *= p
      break
    case 'explode':
      state.explode = { p, pieces: 100 }
      state.scale *= 1 + p * 2
      state.alpha *= p
      break
    case 'implode':
      state.implode = { p, pieces: 100 }
      state.scale *= 1 - p * 0.8
      state.alpha *= p
      break

    /* ── Yer Değiştirme ── */
    case 'displace':
      state.displace = { p, amount: p * 50 }
      break
    case 'liquid':
      state.liquid = { p, freq: 3 }
      break
    case 'wave':
      state.wave = { p, amp: p * 20, freq: 5 }
      break
    case 'flag':
      state.flag = { p, freq: 4 }
      break
    case 'curl':
      state.curl = { p, dir: 'right' }
      break
    case 'peel':
      state.peel = { p, dir: 'right' }
      break

    /* ── Prisma / Renk ── */
    case 'prism':
      state.prism = { p, angle: p * 60 }
      break
    case 'chromaticAberration':
      state.chromaticAberration = { p, offset: p * 20 }
      break
    case 'rgbShift':
      state.rgbShift = { p, r: p * 10, g: 0, b: -p * 10 }
      break
    case 'colorChannel':
      state.colorChannel = { p, channel: 'r' }
      break
    case 'sepiaTone':
      state.sepiaTone = { p }
      break
    case 'duotone':
      state.duotone = { p, c1: '#0f172a', c2: '#f97316' }
      break
    case 'tritone':
      state.tritone = { p, c1: '#0f172a', c2: '#fbbf24', c3: '#fff' }
      break
    case 'gradientMap':
      state.gradientMap = { p, stops: ['#000', '#f97316', '#fff'] }
      break
    case 'threshold':
      state.threshold = { p, level: 128 }
      break
    case 'posterize':
      state.posterize = { p, levels: Math.max(2, Math.floor(2 + p * 14)) }
      break
    case 'solarize':
      state.solarize = { p, threshold: 0.5 }
      break
    case 'invert':
      state.invert = { p }
      break
    case 'xray':
      state.xray = { p }
      break
    case 'thermal':
      state.thermal = { p }
      break
    case 'nightVision':
      state.nightVision = { p }
      break

    /* ── Dijital / Teknoloji ── */
    case 'matrix':
      state.matrix = { p, speed: 2 }
      break
    case 'hologram':
      state.hologram = { p, scanline: p * 0.5 }
      break
    case 'scanlines':
      state.scanlines = { p, spacing: 4 }
      break
    case 'static':
      state.noise = { p, scale: 0.01, octaves: 3 }
      break
    case 'staticColor':
      state.noise = { p, scale: 0.01, octaves: 3 }
      break
    case 'tvOff':
      state.ellipse = 1 - p
      state.alpha *= p
      break
    case 'tvOn':
      state.ellipse = p
      state.alpha *= p
      break
    case 'interference':
      state.noise = { p, scale: 0.005, octaves: 2 }
      state.scanlines = { p: p * 0.5, spacing: 3 }
      break
    case 'datamosh':
      state.mosaic = { p: p * 0.5, cells: 20 }
      state.displace = { p: p * 0.3, amount: 30 }
      break
    case 'datamoshBlocks':
      state.mosaic = { p, cells: 16 }
      break

    /* ── Morph / Kesme ── */
    case 'morph':
      state.alpha *= p
      state.scale *= 0.9 + 0.1 * p
      break
    case 'morphCut':
      state.alpha *= p
      state.scale *= 0.95 + 0.05 * p
      break
    case 'smoothCut':
      state.alpha *= p
      break
    case 'jumpCut':
      state.alpha *= p
      break
    case 'matchCut':
      state.alpha *= p
      break
    case 'invisibleCut':
      state.alpha *= p
      break

    /* ── Directional Blur ── */
    case 'directionalBlur':
      state.blur += pInv * 20
      state.alpha *= p
      break
    case 'radialBlur':
      state.blur += pInv * 15
      state.alpha *= p
      break
    case 'zoomBlur':
      state.blur += pInv * 25
      state.scale *= 1 + pInv * 0.5
      state.alpha *= p
      break
    case 'spinBlur':
      state.blur += pInv * 15
      state.rotation += pInv * 45
      state.alpha *= p
      break

    /* ── Stretch / Squeeze ── */
    case 'stretch':
      state.scale *= 1 + pInv * 0.5
      state.alpha *= p
      break
    case 'squeeze':
      state.scale *= 1 - pInv * 0.3
      state.alpha *= p
      break

    /* ── Easing Tabanlı ── */
    case 'bounceIn':
      state.scale *= 0.5 + 0.5 * easeOutBounce(p)
      state.alpha *= p
      break
    case 'bounceOut':
      state.scale *= 1 + 0.3 * easeInBounce(pInv)
      state.alpha *= p
      break
    case 'elasticIn':
      state.scale *= 0.8 + 0.2 * easeOutElastic(p)
      state.alpha *= p
      break
    case 'elasticOut':
      state.scale *= 1 + 0.2 * easeInElastic(pInv)
      state.alpha *= p
      break
    case 'backIn':
      state.scale *= 0.8 + 0.2 * easeOutBack(p)
      state.alpha *= p
      break
    case 'backOut':
      state.scale *= 1 + 0.2 * easeInBack(pInv)
      state.alpha *= p
      break

    /* ── Super Zoom / Warp ── */
    case 'superZoom':
      state.scale *= 1 + pInv * 5
      state.blur += pInv * 40
      state.alpha *= p
      break
    case 'warpSpeed':
      state.scale *= 1 + pInv * 10
      state.blur += pInv * 50
      state.alpha *= p
      break
    case 'hyperspace':
      state.scale *= 1 + pInv * 20
      state.blur += pInv * 60
      state.rotation += pInv * 720
      state.alpha *= p
      break
    case 'tunnel':
      state.ellipse = p
      state.scale *= 1 - pInv * 0.9
      state.alpha *= p
      break
    case 'vortex':
      state.swirl = { p, strength: p * 10, dir: 1 }
      state.alpha *= p
      break
    case 'swirl':
      state.swirl = { p, strength: p * 8, dir: 1 }
      state.alpha *= p
      break

    /* ── Kaleidoskop / Ayna ── */
    case 'kaleido':
      state.radial = { p, segments: 8 }
      break
    case 'kaleidoSpin':
      state.radial = { p, segments: 12 }
      state.rotation += p * 360
      break
    case 'mirrorSplit':
      state.wipe = { dir: 'left', p }
      break
    case 'mirrorJoin':
      state.wipe = { dir: 'left', p }
      break

    /* ── Bölme (Split) ── */
    case 'splitVertical':
      state.wipe = { dir: 'left', p }
      break
    case 'splitHorizontal':
      state.wipe = { dir: 'up', p }
      break
    case 'splitDiagonalTL':
      state.wipe = { dir: 'left', p }
      break
    case 'splitDiagonalTR':
      state.wipe = { dir: 'right', p }
      break
    case 'splitDiagonalBL':
      state.wipe = { dir: 'left', p }
      break
    case 'splitDiagonalBR':
      state.wipe = { dir: 'right', p }
      break
    case 'quadSplit':
      state.mosaic = { p, cells: 4 }
      break
    case 'hexSplit':
      state.mosaic = { p, cells: 6 }
      break
    case 'gridFlip':
      state.flip = { p, axis: 'y', dir: 1 }
      break
    case 'gridRotate':
      state.rotation += p * 90
      break

    /* ── Parçalama ── */
    case 'brickWall':
      state.brickWall = { p, rows: 8, cols: 12 }
      break

    /* ── Iris ── */
    case 'irisRound':
      state.iris = { p, shape: 'round' }
      break
    case 'irisSquare':
      state.iris = { p, shape: 'square' }
      break
    case 'irisDiamond':
      state.iris = { p, shape: 'diamond' }
      break
    case 'irisHeart':
      state.iris = { p, shape: 'heart' }
      break
    case 'irisStar':
      state.iris = { p, shape: 'star' }
      break

    /* ── Saat / Radial ── */
    case 'clock':
      state.clockGeom = { p, reverse: false }
      break
    case 'clockReverse':
      state.clockGeom = { p, reverse: true }
      break
    case 'sundial':
      state.sundial = p
      break
    case 'radial':
      state.radial = { p, segments: 12 }
      break
    case 'radialBars':
      state.radialBars = { p, bars: 16 }
      break
    case 'radialWedge':
      state.radialWedge = { p, wedge: 1 }
      break

    /* ── Spiral ── */
    case 'spiral':
      state.spiralTransition = { p, turns: 2, dir: 1 }
      break
    case 'spiralDouble':
      state.spiralTransition = { p, turns: 4, dir: 1 }
      break
    case 'swirlIn':
      state.swirl = { p, strength: p * 10, dir: 1 }
      break
    case 'swirlOut':
      state.swirl = { p, strength: (1 - p) * 10, dir: -1 }
      break

    /* ── Twist / Pinch / Bulge ── */
    case 'twist':
      state.twist = { p, turns: 2 }
      break
    case 'twistIn':
      state.twist = { p, turns: 2 }
      break
    case 'twistOut':
      state.twist = { p: 1 - p, turns: 2 }
      break
    case 'pinch':
      state.pinch = { p, amount: p * 0.5 }
      break
    case 'bulge':
      state.bulge = { p, amount: p * 0.5 }
      break
    case 'magnify':
      state.magnify = { p, factor: 1 + p * 2 }
      break
    case 'demagnify':
      state.magnify = { p, factor: 1 - p * 0.5 }
      break

    /* ── Lens Distorsiyon ── */
    case 'fishEye':
      state.fishEye = { p, strength: p * 0.8 }
      break
    case 'spherize':
      state.spherize = { p, amount: p * 0.8 }
      break
    case 'cylinder':
      state.cylinder = { p, axis: 'x' }
      break

    /* ── 3D ── */
    case 'plane':
      state.plane3d = { p, rotX: 0, rotY: p * 90 }
      break
    case 'cube':
      state.cube3d = { p, rotX: p * 45, rotY: p * 45, rotZ: 0 }
      break
    case 'sphere':
      state.sphere3d = p
      break
    case 'torus':
      state.torus3d = p
      break
    case 'mobius':
      state.mobius3d = p
      break
    case 'klein':
      state.klein3d = p
      break

    /* ── Dalga Formları ── */
    case 'waveWarp':
      state.waveWarp = { p, amp: p * 30, freq: 3 }
      break
    case 'sineWave':
      state.sineWave = { p, amp: p * 20, freq: 5 }
      break
    case 'cosineWave':
      state.cosineWave = { p, amp: p * 20, freq: 5 }
      break
    case 'triangleWave':
      state.triangleWave = { p, amp: p * 20, freq: 5 }
      break
    case 'squareWave':
      state.squareWave = { p, amp: p * 20, freq: 5 }
      break
    case 'sawtoothWave':
      state.sawtoothWave = { p, amp: p * 20, freq: 5 }
      break

    /* ── Gürültü / Procedural ── */
    case 'noise':
      state.noise = { p, scale: 0.02, octaves: 4 }
      break
    case 'fractalNoise':
      state.fractalNoise = { p, scale: 0.02, octaves: 6 }
      break
    case 'turbulence':
      state.turbulence = { p, scale: 0.02, octaves: 6 }
      break
    case 'marble':
      state.marble = { p, scale: 0.01, veins: 8 }
      break
    case 'wood':
      state.wood = { p, scale: 0.01, rings: 12 }
      break
    case 'plasma':
      state.plasma = { p, speed: 2 }
      break
    case 'fire':
      state.fire = { p, intensity: p }
      break
    case 'water':
      state.water = { p, ripple: p * 0.5 }
      break
    case 'smoke':
      state.smoke = { p, density: p }
      break
    case 'clouds':
      state.clouds = { p, scale: 0.02 }
      break
    case 'lightning':
      state.lightning = { p, bolts: Math.max(1, Math.floor(p * 8)) }
      break
    case 'electric':
      state.electric = { p, arcs: Math.max(1, Math.floor(p * 10)) }
      break
    case 'plasmaBall':
      state.plasmaBall = { p, intensity: p }
      break
    case 'tesla':
      state.tesla = { p, arcs: Math.max(1, Math.floor(p * 12)) }
      break
    case 'aurora':
      state.aurora = { p, bands: 5 }
      break
    case 'northernLights':
      state.northernLights = { p, bands: 7 }
      break
    case 'starfield':
      state.starfield = { p, stars: 200 }
      break
    case 'warpDrive':
      state.warpDrive = { p, streaks: 100 }
      break
    case 'hyperspaceTunnel':
      state.hyperspaceTunnel = { p, rings: 20 }
      break
    case 'wormhole':
      state.wormhole = { p, rings: 15 }
      break
    case 'blackHole':
      state.blackHole = { p, eventHorizon: p * 0.5 }
      break
    case 'whiteHole':
      state.whiteHole = { p, eventHorizon: p * 0.5 }
      break
    case 'bigBang':
      state.bigBang = { p, expansion: p }
      break
    case 'supernova':
      state.supernova = { p, flash: p }
      break
    case 'nebula':
      state.nebula = { p, clouds: 10 }
      break
    case 'galaxy':
      state.galaxy = { p, arms: 4 }
      break
    case 'universe':
      state.universe = { p, scale: p * 100 }
      break

    /* ── Film / Analog ── */
    case 'vhs':
      state.vhs = { p, noise: p * 0.5 }
      state.scanlines = { p: p * 0.3, spacing: 3 }
      state.chromaticAberration = { p: p * 0.3, offset: p * 8 }
      break
    case 'betamax':
      state.vhs = { p, noise: p * 0.6 }
      state.scanlines = { p: p * 0.4, spacing: 2 }
      state.chromaticAberration = { p: p * 0.4, offset: p * 10 }
      state.noise = { p: p * 0.2, scale: 0.01, octaves: 3 }
      break
    case 'filmLeader':
      state.filmLeader = { p, count: Math.max(1, Math.floor(p * 10)) }
      break
    case 'filmBurn':
      state.filmBurn = { p, intensity: p }
      state.flashColor = '#ff8800'
      state.flashAmount = p * 0.8
      break
    case 'filmScratches':
      state.filmScratches = { p, density: p * 0.5 }
      break
    case 'filmDirt':
      state.filmDirt = { p, density: p * 0.5 }
      break
    case 'filmGate':
      state.filmGate = p
      break
    case 'filmWeave':
      state.filmWeave = { p, amount: p * 0.02 }
      break
    case 'filmFlicker':
      state.filmFlicker = { p, speed: 10 }
      state.alpha *= 0.8 + 0.2 * Math.sin(p * 20)
      break
    case 'cinemaCrop':
      state.cinemaCrop = { p, ratio: 2.39 }
      break
    case 'letterbox':
      state.letterbox = { p, bars: 2 }
      break
    case 'pillarbox':
      state.pillarbox = { p, bars: 2 }
      break
    case 'anamorphic':
      state.anamorphic = { p, squeeze: p * 0.5 }
      break

    /* ── Çoklu Ekran ── */
    case 'splitScreen':
      state.splitScreen = { p, layout: 'h' }
      break
    case 'pictureInPicture':
      state.pictureInPicture = { p, scale: 0.3 + 0.7 * p }
      break
    case 'pictureOutPicture':
      state.pictureInPicture = { p: 1 - p, scale: 1 - 0.7 * p }
      break
    case 'multiScreen':
      state.collage = { p, count: 4 }
      break
    case 'collage':
      state.collage = { p, count: 9 }
      break

    /* ── Paper / Origami ── */
    case 'burn':
      state.ellipse = 1 - p
      state.flashColor = '#ff4400'
      state.flashAmount = p * 0.5
      break
    case 'burnFilm':
      state.filmBurn = { p, intensity: p }
      state.flashColor = '#ff8800'
      state.flashAmount = p * 0.6
      break
    case 'inkBleed':
      state.displace = { p, amount: p * 10 }
      state.blur += p * 5
      break
    case 'inkSpread':
      state.liquid = { p, freq: 2 }
      state.blur += p * 3
      break
    case 'paperTear':
      state.shatter = { p, pieces: 20 }
      break
    case 'crumple':
      state.displace = { p, amount: p * 30 }
      state.noise = { p: p * 0.3, scale: 0.01, octaves: 4 }
      break
    case 'origami':
      state.fold = { p, axis: 'x', dir: 1 }
      break
    case 'paperFold':
      state.fold = { p, axis: 'y', dir: 1 }
      break

    /* ── Spunkram / ATOM paketi ── */
    case 'bokehDissolve':
      state.alpha *= Math.min(1, p * 1.25)
      state.blur = Math.max(state.blur, pInv * 10)
      state.leak = Math.max(state.leak, pInv * 0.55)
      break
    case 'bokehBlur':
      state.alpha *= Math.min(1, p * 1.4)
      state.blur = Math.max(state.blur, pInv * 18)
      state.scale *= 1 + pInv * 0.08
      break
    case 'bokehLeak':
      state.alpha *= p
      state.leak = Math.max(state.leak, pInv)
      state.blur = Math.max(state.blur, pInv * 4)
      break
    case 'filmBurnSimple':
      state.alpha *= Math.min(1, p * 1.15)
      state.leak = Math.max(state.leak, pInv * 1.1)
      state.flashColor = '#ff7a1a'
      state.flashAmount = Math.max(state.flashAmount, pInv * 0.32)
      break
    case 'filmBurnHeavy':
      state.alpha *= p
      state.filmBurn = { p, intensity: pInv }
      state.leak = Math.max(state.leak, pInv * 1.2)
      state.scale *= 0.94 + 0.06 * p
      break
    case 'badTV':
      state.alpha *= Math.min(1, p * 1.8)
      state.glitch = Math.max(state.glitch, pInv)
      state.blur = Math.max(state.blur, pInv * 2)
      break
    case 'digitalGlitch':
      state.alpha *= p
      state.glitch = Math.max(state.glitch, pInv * 1.15)
      break
    case 'noiseDisplace':
      state.alpha *= Math.min(1, p * 1.5)
      state.glitch = Math.max(state.glitch, pInv * 0.9)
      state.displace = { p, amount: pInv * 26 }
      break
    case 'vhsGlitch':
      state.alpha *= Math.min(1, p * 1.5)
      state.glitch = Math.max(state.glitch, pInv * 0.8)
      state.vhs = { p, noise: pInv }
      break
    case 'panHitLeft':
      state.tx += -pInv * w * 1.15
      state.blur = Math.max(state.blur, pInv * 16)
      state.alpha *= Math.min(1, p * 1.7)
      break
    case 'panHitRight':
      state.tx += pInv * w * 1.15
      state.blur = Math.max(state.blur, pInv * 16)
      state.alpha *= Math.min(1, p * 1.7)
      break
    case 'panHitUp':
      state.ty += -pInv * h * 1.15
      state.blur = Math.max(state.blur, pInv * 16)
      state.alpha *= Math.min(1, p * 1.7)
      break
    case 'panHitDown':
      state.ty += pInv * h * 1.15
      state.blur = Math.max(state.blur, pInv * 16)
      state.alpha *= Math.min(1, p * 1.7)
      break
    case 'panRollLeft':
      state.tx += -pInv * w * 0.9
      state.rotation += -pInv * 0.18
      state.blur = Math.max(state.blur, pInv * 10)
      state.alpha *= p
      break
    case 'panRollRight':
      state.tx += pInv * w * 0.9
      state.rotation += pInv * 0.18
      state.blur = Math.max(state.blur, pInv * 10)
      state.alpha *= p
      break
    case 'panRollUp':
      state.ty += -pInv * h * 0.9
      state.rotation += -pInv * 0.14
      state.blur = Math.max(state.blur, pInv * 10)
      state.alpha *= p
      break
    case 'panRollDown':
      state.ty += pInv * h * 0.9
      state.rotation += pInv * 0.14
      state.blur = Math.max(state.blur, pInv * 10)
      state.alpha *= p
      break
    case 'panWarpShortLeft':
    case 'panWarpShortRight':
    case 'panWarpShortUp':
    case 'panWarpShortDown': {
      if (kind.endsWith('Left')) state.tx += -pInv * w * 0.75
      if (kind.endsWith('Right')) state.tx += pInv * w * 0.75
      if (kind.endsWith('Up')) state.ty += -pInv * h * 0.75
      if (kind.endsWith('Down')) state.ty += pInv * h * 0.75
      state.blur = Math.max(state.blur, pInv * 9)
      state.scale *= 1 + pInv * 0.08
      state.alpha *= Math.min(1, p * 1.5)
      break
    }
    case 'panWarpLongLeft':
    case 'panWarpLongRight':
    case 'panWarpLongUp':
    case 'panWarpLongDown': {
      if (kind.endsWith('Left')) state.tx += -pInv * w * 1.6
      if (kind.endsWith('Right')) state.tx += pInv * w * 1.6
      if (kind.endsWith('Up')) state.ty += -pInv * h * 1.6
      if (kind.endsWith('Down')) state.ty += pInv * h * 1.6
      state.blur = Math.max(state.blur, pInv * 20)
      state.scale *= 1 + pInv * 0.18
      state.alpha *= Math.min(1, p * 1.5)
      break
    }
    case 'zoomBasicIn':
      state.scale *= 0.35 + 0.65 * p
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'zoomBasicOut':
      state.scale *= 1.8 - 0.8 * p
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'directionalHitLeft':
      state.tx += -pInv * w * 0.35
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= Math.min(1, p * 2)
      break
    case 'directionalHitRight':
      state.tx += pInv * w * 0.35
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= Math.min(1, p * 2)
      break
    case 'directionalHitUp':
      state.ty += -pInv * h * 0.35
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= Math.min(1, p * 2)
      break
    case 'directionalHitDown':
      state.ty += pInv * h * 0.35
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= Math.min(1, p * 2)
      break
    case 'opticHardIn':
      state.scale *= 0.12 + 0.88 * p
      state.blur = Math.max(state.blur, pInv * 26)
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'opticHardOut':
      state.scale *= 2.4 - 1.4 * p
      state.blur = Math.max(state.blur, pInv * 26)
      state.alpha *= Math.min(1, p * 1.4)
      break
    case 'opticLiteIn':
      state.scale *= 0.6 + 0.4 * p
      state.blur = Math.max(state.blur, pInv * 12)
      state.alpha *= p
      break
    case 'opticLiteOut':
      state.scale *= 1.5 - 0.5 * p
      state.blur = Math.max(state.blur, pInv * 12)
      state.alpha *= p
      break
    case 'calloutReveal':
      state.tx += -pInv * w * 0.28
      state.scale *= 0.86 + 0.14 * p
      state.alpha *= Math.min(1, p * 1.8)
      break
    case 'lowerThirdSweep':
      state.tx += -pInv * w * 0.5
      state.wipe = { dir: 'left', p }
      break
    case 'socialSweep':
      state.tx += pInv * w * 0.4
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= Math.min(1, p * 1.8)
      break
  }

  // Yalnızca gelişmiş alanları dolduran geçişler için görünür bir taban
  // animasyon sağla: aksi halde bu geçişler hiçbir şey yapmıyormuş gibi görünür.
  const adv =
    state.mosaic?.p ??
    state.pixelate?.p ??
    state.shatter?.p ??
    state.explode?.p ??
    state.implode?.p ??
    state.displace?.p ??
    state.liquid?.p ??
    state.wave?.p ??
    state.flag?.p ??
    state.pageTurn?.p ??
    state.cube?.p ??
    state.flip?.p ??
    state.fold?.p ??
    state.prism?.p ??
    state.rgbShift?.p ??
    state.colorChannel?.p ??
    state.sepiaTone?.p ??
    state.duotone?.p ??
    state.tritone?.p ??
    state.gradientMap?.p ??
    state.threshold?.p ??
    state.posterize?.p ??
    state.invert?.p ??
    state.xray?.p ??
    state.thermal?.p ??
    state.nightVision?.p ??
    state.matrix?.p ??
    state.hologram?.p ??
    state.scanlines?.p ??
    state.vhs?.p ??
    state.filmLeader?.p ??
    state.filmBurn?.p ??
    state.filmScratches?.p ??
    state.filmDirt?.p ??
    state.filmWeave?.p ??
    state.filmFlicker?.p ??
    state.cinemaCrop?.p ??
    state.letterbox?.p ??
    state.anamorphic?.p ??
    state.splitScreen?.p ??
    state.pictureInPicture?.p ??
    state.collage?.p ??
    state.mosaicTransition?.p ??
    state.brickWall?.p ??
    state.curtains?.p ??
    state.curtainsVertical?.p ??
    state.spiralTransition?.p ??
    state.swirl?.p ??
    state.twist?.p ??
    state.pinch?.p ??
    state.bulge?.p ??
    state.magnify?.p ??
    state.fishEye?.p ??
    state.spherize?.p ??
    state.cylinder?.p ??
    state.plane3d?.p ??
    state.cube3d?.p ??
    state.waveWarp?.p ??
    state.sineWave?.p ??
    state.noise?.p ??
    state.turbulence?.p ??
    state.marble?.p ??
    state.wood?.p ??
    state.plasma?.p ??
    state.fire?.p ??
    state.water?.p ??
    state.smoke?.p ??
    state.clouds?.p ??
    state.lightning?.p ??
    state.electric?.p ??
    state.aurora?.p ??
    state.starfield?.p ??
    state.warpDrive?.p ??
    state.wormhole?.p ??
    state.blackHole?.p ??
    state.universe?.p ??
    state.sundial ??
    state.sphere3d ??
    state.torus3d ??
    state.mobius3d ??
    state.klein3d ??
    state.filmGate ??
    null
  const basicVisual =
    state.alpha !== 1 ||
    state.scale !== 1 ||
    state.rotation !== 0 ||
    state.tx !== 0 ||
    state.ty !== 0 ||
    state.blur > 0.01 ||
    !!state.wipe ||
    state.circle !== null ||
    state.rect !== null ||
    state.ellipse !== null ||
    state.diamond !== null ||
    state.heart !== null ||
    state.star !== null ||
    !!state.iris ||
    state.clock !== null ||
    !!state.clockGeom ||
    !!state.radial ||
    state.shutter !== null ||
    state.venetian !== null
  if (!basicVisual && adv !== null && adv > 0.001) {
    const ap = clamp(adv, 0, 1)
    state.alpha *= 0.05 + 0.95 * ap
    state.scale *= 0.86 + 0.14 * ap
    state.blur = Math.max(state.blur, (1 - ap) * 6)
  }
}

/* ── Yardımcı Easing Fonksiyonları ── */
function easeOutBounce(t: number): number {
  const n1 = 7.5625, d1 = 2.75
  if (t < 1 / d1) return n1 * t * t
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375
  return n1 * (t -= 2.625 / d1) * t + 0.984375
}
function easeInBounce(t: number): number {
  return 1 - easeOutBounce(1 - t)
}
function easeOutElastic(t: number): number {
  const c4 = (2 * Math.PI) / 3
  return t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * c4) + 1
}
function easeInElastic(t: number): number {
  return 1 - easeOutElastic(1 - t)
}
function easeOutBack(t: number): number {
  const c1 = 1.70158, c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}
function easeInBack(t: number): number {
  const c1 = 1.70158, c3 = c1 + 1
  return c3 * t * t * t - c1 * t * t
}

function transitionState(
  clip: Clip,
  local: number,
  w: number,
  h: number,
  opts?: { skipIn?: boolean; skipOut?: boolean },
): TransitionState {
  const state: TransitionState = {
    alpha: 1,
    tx: 0,
    ty: 0,
    scale: 1,
    rotation: 0,
    blur: 0,
    wipe: null,
    circle: null,
    rect: null,
    ellipse: null,
    diamond: null,
    heart: null,
    star: null,
    clock: null,
    spiral: null,
    flashColor: null,
    flashAmount: 0,
    leak: 0,
    glitch: 0,
    luma: 0,
    roll: 0,
    shutter: null,
    venetian: null,
    bars: null,
    mosaic: null,
    pixelate: null,
    shatter: null,
    explode: null,
    implode: null,
    displace: null,
    liquid: null,
    wave: null,
    flag: null,
    curl: null,
    peel: null,
    pageTurn: null,
    cube: null,
    flip: null,
    fold: null,
    prism: null,
    chromaticAberration: null,
    rgbShift: null,
    colorChannel: null,
    sepiaTone: null,
    duotone: null,
    tritone: null,
    gradientMap: null,
    threshold: null,
    posterize: null,
    solarize: null,
    invert: null,
    xray: null,
    thermal: null,
    nightVision: null,
    matrix: null,
    hologram: null,
    scanlines: null,
    vhs: null,
    filmLeader: null,
    filmBurn: null,
    filmScratches: null,
    filmDirt: null,
    filmGate: null,
    filmWeave: null,
    filmFlicker: null,
    cinemaCrop: null,
    letterbox: null,
    pillarbox: null,
    anamorphic: null,
    splitScreen: null,
    pictureInPicture: null,
    collage: null,
    mosaicTransition: null,
    brickWall: null,
    venetianBlinds: null,
    blinds: null,
    curtains: null,
    curtainsVertical: null,
    iris: null,
    clockGeom: null,
    sundial: null,
    radial: null,
    radialBars: null,
    radialWedge: null,
    spiralTransition: null,
    swirl: null,
    twist: null,
    pinch: null,
    bulge: null,
    magnify: null,
    fishEye: null,
    spherize: null,
    cylinder: null,
    plane3d: null,
    cube3d: null,
    sphere3d: null,
    torus3d: null,
    mobius3d: null,
    klein3d: null,
    waveWarp: null,
    sineWave: null,
    cosineWave: null,
    triangleWave: null,
    squareWave: null,
    sawtoothWave: null,
    noise: null,
    fractalNoise: null,
    turbulence: null,
    marble: null,
    wood: null,
    plasma: null,
    fire: null,
    water: null,
    smoke: null,
    clouds: null,
    lightning: null,
    electric: null,
    plasmaBall: null,
    tesla: null,
    aurora: null,
    northernLights: null,
    starfield: null,
    warpDrive: null,
    hyperspaceTunnel: null,
    wormhole: null,
    blackHole: null,
    whiteHole: null,
    bigBang: null,
    supernova: null,
    nebula: null,
    galaxy: null,
    universe: null,
  }
  if (!opts?.skipIn) {
    applyTransitionToState(
      state,
      clip.transitionIn.kind,
      transitionProgress(clip.transitionIn, local, clip.duration),
      w,
      h,
    )
  }
  if (!opts?.skipOut) {
    applyTransitionToState(
      state,
      clip.transitionOut.kind,
      transitionOutProgress(clip.transitionOut, local, clip.duration),
      w,
      h,
    )
  }
  return state
}

function polyPath(ctx: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
  if (!pts.length) return
  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1])
  ctx.closePath()
}

function starPoints(cx: number, cy: number, outer: number, inner: number, spikes = 5): Array<[number, number]> {
  const pts: Array<[number, number]> = []
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / spikes) * i - Math.PI / 2
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return pts
}

function heartPath(ctx: CanvasRenderingContext2D, size: number): void {
  const s = Math.max(0.1, size)
  ctx.beginPath()
  ctx.moveTo(0, s * 0.3)
  ctx.bezierCurveTo(s * 0.2, -s * 0.08, s * 0.58, -s * 0.08, s * 0.58, s * 0.22)
  ctx.bezierCurveTo(s * 0.58, s * 0.52, s * 0.16, s * 0.76, 0, s * 0.96)
  ctx.bezierCurveTo(-s * 0.16, s * 0.76, -s * 0.58, s * 0.52, -s * 0.58, s * 0.22)
  ctx.bezierCurveTo(-s * 0.58, -s * 0.08, -s * 0.2, -s * 0.08, 0, s * 0.3)
  ctx.closePath()
}

function piePath(ctx: CanvasRenderingContext2D, r: number, from: number, to: number): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, Math.max(0.1, r), from, to)
  ctx.closePath()
}

function applyClipMask(ctx: CanvasRenderingContext2D, ts: TransitionState, w: number, h: number): void {
  const hw = w / 2
  const hh = h / 2
  if (ts.wipe) {
    const p = ts.wipe.p
    ctx.beginPath()
    switch (ts.wipe.dir) {
      case 'left':
        ctx.rect(-hw, -hh, w * p, h)
        break
      case 'right':
        ctx.rect(hw - w * p, -hh, w * p, h)
        break
      case 'up':
        ctx.rect(-hw, -hh, w, h * p)
        break
      case 'down':
        ctx.rect(-hw, hh - h * p, w, h * p)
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
  if (ts.rect !== null) {
    const p = Math.max(0.001, ts.rect)
    ctx.beginPath()
    ctx.rect(-hw * p, -hh * p, w * p, h * p)
    ctx.clip()
  }
  if (ts.ellipse !== null) {
    const p = Math.max(0.001, ts.ellipse)
    ctx.beginPath()
    ctx.ellipse(0, 0, hw * p, hh * p, 0, 0, Math.PI * 2)
    ctx.clip()
  }
  if (ts.diamond !== null) {
    const p = Math.max(0.001, ts.diamond)
    polyPath(ctx, [
      [0, -hh * p],
      [hw * p, 0],
      [0, hh * p],
      [-hw * p, 0],
    ])
    ctx.clip()
  }
  if (ts.heart !== null) {
    heartPath(ctx, Math.max(w, h) * 0.5 * Math.max(0.001, ts.heart))
    ctx.clip()
  }
  if (ts.star !== null) {
    const p = Math.max(0.001, ts.star)
    polyPath(ctx, starPoints(0, 0, Math.max(w, h) * 0.55 * p, Math.max(w, h) * 0.24 * p, 5))
    ctx.clip()
  }
  if (ts.iris) {
    const p = Math.max(0.001, Math.min(1, ts.iris.p))
    ctx.beginPath()
    switch (ts.iris.shape) {
      case 'square':
        ctx.rect(-hw * p, -hh * p, w * p, h * p)
        break
      case 'diamond':
        polyPath(ctx, [
          [0, -hh * p],
          [hw * p, 0],
          [0, hh * p],
          [-hw * p, 0],
        ])
        break
      case 'heart':
        heartPath(ctx, Math.max(w, h) * 0.5 * p)
        break
      case 'star':
        polyPath(ctx, starPoints(0, 0, Math.max(w, h) * 0.55 * p, Math.max(w, h) * 0.24 * p, 5))
        break
      default:
        ctx.arc(0, 0, Math.max(0.1, Math.hypot(w, h) * 0.5 * p), 0, Math.PI * 2)
        break
    }
    ctx.clip()
  }
  if (ts.clock !== null) {
    piePath(ctx, Math.hypot(w, h) * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(ts.clock, 0, 1))
    ctx.clip()
  }
  if (ts.clockGeom) {
    const p = clamp(ts.clockGeom.p, 0, 1)
    if (ts.clockGeom.reverse) piePath(ctx, Math.hypot(w, h) * 0.7, -Math.PI / 2, -Math.PI / 2 - Math.PI * 2 * p)
    else piePath(ctx, Math.hypot(w, h) * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p)
    ctx.clip()
  }
  if (ts.spiral !== null) {
    piePath(ctx, Math.hypot(w, h) * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(ts.spiral, 0, 1))
    ctx.clip()
  }
  if (ts.spiralTransition) {
    piePath(ctx, Math.hypot(w, h) * 0.7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(ts.spiralTransition.p, 0, 1))
    ctx.clip()
  }
  if (ts.radial) {
    const p = clamp(ts.radial.p, 0, 1)
    const n = Math.max(2, Math.round(ts.radial.segments))
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      if (i / n > p) continue
      const a0 = (Math.PI * 2 * i) / n
      const a1 = (Math.PI * 2 * (i + 0.85)) / n
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, Math.hypot(w, h) * 0.7, a0, a1)
      ctx.closePath()
    }
    ctx.clip()
  }
  if (ts.radialWedge) {
    const p = clamp(ts.radialWedge.p, 0, 1)
    const n = Math.max(2, Math.round(ts.radialWedge.wedge) * 4)
    ctx.beginPath()
    for (let i = 0; i < n; i += 2) {
      if (i / n > p) continue
      const a0 = (Math.PI * 2 * i) / n
      const a1 = (Math.PI * 2 * (i + 1)) / n
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, Math.hypot(w, h) * 0.7, a0, a1)
      ctx.closePath()
    }
    ctx.clip()
  }
  if (ts.shutter !== null) {
    const p = clamp(ts.shutter, 0, 1)
    const n = 12
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const y0 = -hh + (h * i) / n
      ctx.rect(-hw, y0, w, (h / n) * p)
    }
    ctx.clip()
  }
  if (ts.venetian !== null) {
    const p = clamp(ts.venetian, 0, 1)
    const n = 14
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const x0 = -hw + (w * i) / n
      ctx.rect(x0, -hh, (w / n) * p, h)
    }
    ctx.clip()
  }
  if (ts.venetianBlinds) {
    const p = clamp(ts.venetianBlinds.p, 0, 1)
    const n = Math.max(2, Math.round(ts.venetianBlinds.slats))
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const y0 = -hh + (h * i) / n
      ctx.rect(-hw, y0, w, (h / n) * p)
    }
    ctx.clip()
  }
  if (ts.blinds) {
    const p = clamp(ts.blinds.p, 0, 1)
    const n = Math.max(2, Math.round(ts.blinds.slats))
    ctx.beginPath()
    if (ts.blinds.dir === 'h') {
      for (let i = 0; i < n; i++) ctx.rect(-hw, -hh + (h * i) / n, w, (h / n) * p)
    } else {
      for (let i = 0; i < n; i++) ctx.rect(-hw + (w * i) / n, -hh, (w / n) * p, h)
    }
    ctx.clip()
  }
  if (ts.bars) {
    const p = clamp(ts.bars.p, 0, 1)
    const n = Math.max(1, Math.round(ts.bars.count))
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const f = i / n
      const seg = 1 / n
      switch (ts.bars.dir) {
        case 'left':
          ctx.rect(-hw, -hh + h * f, w * p, h * seg)
          break
        case 'right':
          ctx.rect(-hw, -hh + h * f, w * p, h * seg)
          break
        case 'up':
          ctx.rect(-hw + w * f, -hh, w * seg, h * p)
          break
        case 'down':
          ctx.rect(-hw + w * f, -hh, w * seg, h * p)
          break
      }
    }
    ctx.clip()
  }
  if (ts.brickWall) {
    const p = clamp(ts.brickWall.p, 0, 1)
    const rows = Math.max(2, Math.round(ts.brickWall.rows))
    const cols = Math.max(2, Math.round(ts.brickWall.cols))
    ctx.beginPath()
    let idx = 0
    const total = rows * cols
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        idx++
        if (idx / total > p) continue
        const bw = w / cols
        const bh = h / rows
        const off = r % 2 === 0 ? 0 : bw / 2
        ctx.rect(-hw + c * bw + off, -hh + r * bh, bw, bh)
      }
    }
    ctx.clip()
  }
  if (ts.curtains) {
    const p = clamp(ts.curtains.p, 0, 1)
    const panels = Math.max(2, Math.round(ts.curtains.panels))
    ctx.beginPath()
    for (let i = 0; i < panels; i++) {
      const pw = w / panels
      ctx.rect(-hw + i * pw + (pw * (1 - p)) / 2, -hh, pw * p, h)
    }
    ctx.clip()
  }
  if (ts.curtainsVertical) {
    const p = clamp(ts.curtainsVertical.p, 0, 1)
    const panels = Math.max(2, Math.round(ts.curtainsVertical.panels))
    ctx.beginPath()
    for (let i = 0; i < panels; i++) {
      const ph = h / panels
      ctx.rect(-hw, -hh + i * ph + (ph * (1 - p)) / 2, w, ph * p)
    }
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
  const tonalLift = a.shadows * 0.16 + a.highlights * 0.06 + a.whites * 0.08 + a.blacks * 0.05
  const brightness = clamp(a.brightness * exposure * (1 + tonalLift), 0.02, 4)
  const contrast = clamp(a.contrast * (1 + (a.whites - a.blacks) * 0.12), 0, 4)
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
      case 'bw':
        parts.push(`grayscale(${Number(effectParam(e, 'amount', 1)).toFixed(3)})`)
        break
      case 'exposure': {
        const ev = Number(effectParam(e, 'amount', 0))
        parts.push(`brightness(${clamp(Math.pow(2, ev), 0.1, 4).toFixed(3)})`)
        break
      }
      case 'exposureCompensation': {
        const ev = Number(effectParam(e, 'ev', 0))
        parts.push(`brightness(${clamp(Math.pow(2, ev), 0.1, 4).toFixed(3)})`)
        break
      }
      case 'contrast':
        parts.push(`contrast(${clamp(Number(effectParam(e, 'amount', 1)), 0, 4).toFixed(3)})`)
        break
      case 'dehaze': {
        const d = Number(effectParam(e, 'amount', 0.3))
        parts.push(`contrast(${clamp(1 + d * 0.42, 0.2, 3).toFixed(3)})`)
        parts.push(`saturate(${clamp(1 + d * 0.28, 0, 3).toFixed(3)})`)
        break
      }
      case 'selectiveColor': {
        const hue = Number(effectParam(e, 'hue', 0))
        const sat = Number(effectParam(e, 'saturation', 0))
        if (Math.abs(hue) > 0.01) parts.push(`hue-rotate(${hue.toFixed(1)}deg)`)
        if (Math.abs(sat) > 0.01) parts.push(`saturate(${clamp(1 + sat, 0, 3).toFixed(3)})`)
        break
      }
      case 'softFocus': {
        const amt = Number(effectParam(e, 'amount', 0.3))
        parts.push(`blur(${(amt * 4.5).toFixed(2)}px)`)
        parts.push(`brightness(${(1 + amt * 0.06).toFixed(3)})`)
        break
      }
      case 'vhsChroma':
        parts.push(`saturate(${(1 + Number(effectParam(e, 'amount', 0.5)) * 0.5).toFixed(3)})`)
        break
    }
  }
  return parts.join(' ')
}

function resolveAnimatedEffects(effects: ClipEffect[], localTime: number): ClipEffect[] {
  let changed = false
  const resolved = effects.map((e) => {
    if (!e.enabled || !e.keyframes) return e
    const kfKeys = Object.keys(e.keyframes)
    if (!kfKeys.length) return e
    let nextParams: Record<string, number | string | boolean> | null = null
    for (const key of kfKeys) {
      const track = e.keyframes[key]
      if (!track || !track.length) continue
      const fallback = Number(e.params[key] ?? 0)
      const val = evaluateKeyframes(track, localTime, Number.isFinite(fallback) ? fallback : 0)
      if (!nextParams) nextParams = { ...e.params }
      nextParams[key] = val
    }
    if (!nextParams) return e
    changed = true
    return { ...e, params: nextParams }
  })
  return changed ? resolved : effects
}

function buildFilter(clip: Clip, ts: TransitionState, effects?: ClipEffect[]): string {
  const parts: string[] = []
  const base = filterCss(clip.filterId, clip.filterAmount)
  if (base !== 'none') parts.push(base)
  parts.push(adjustmentCss(clip))
  const fx = effectFilterCss(effects ?? clip.effects)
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

function applyColorGradeCpu(ctx: CanvasRenderingContext2D, w: number, h: number, grade: ColorGrade): void {
  const lr = grade.lift.r + grade.lift.luma
  const lg = grade.lift.g + grade.lift.luma
  const lb = grade.lift.b + grade.lift.luma
  const gr = Math.max(0.05, 1 + (grade.gain.r + grade.gain.luma) * 0.65)
  const gg = Math.max(0.05, 1 + (grade.gain.g + grade.gain.luma) * 0.65)
  const gb = Math.max(0.05, 1 + (grade.gain.b + grade.gain.luma) * 0.65)
  const mr = 1 / Math.max(0.2, 1 + (grade.gamma.r + grade.gamma.luma) * 0.55)
  const mg = 1 / Math.max(0.2, 1 + (grade.gamma.g + grade.gamma.luma) * 0.55)
  const mb = 1 / Math.max(0.2, 1 + (grade.gamma.b + grade.gamma.luma) * 0.55)
  const curvesActive = hasActiveCurves(grade.curves)
  if (
    !curvesActive &&
    Math.abs(lr) < 0.001 &&
    Math.abs(lg) < 0.001 &&
    Math.abs(lb) < 0.001 &&
    Math.abs(gr - 1) < 0.001 &&
    Math.abs(gg - 1) < 0.001 &&
    Math.abs(gb - 1) < 0.001 &&
    Math.abs(mr - 1) < 0.001 &&
    Math.abs(mg - 1) < 0.001 &&
    Math.abs(mb - 1) < 0.001
  ) {
    return
  }
  const curveLut = curvesActive ? buildCurveLutData(grade.curves) : null
  let img: ImageData
  try {
    img = ctx.getImageData(0, 0, w, h)
  } catch {
    return
  }
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i] / 255
    let g = d[i + 1] / 255
    let b = d[i + 2] / 255
    r = (r + lr * (1 - r) * 0.45) * gr
    g = (g + lg * (1 - g) * 0.45) * gg
    b = (b + lb * (1 - b) * 0.45) * gb
    r = Math.pow(Math.max(0, r), mr)
    g = Math.pow(Math.max(0, g), mg)
    b = Math.pow(Math.max(0, b), mb)
    let ri = clamp(Math.round(r * 255), 0, 255)
    let gi = clamp(Math.round(g * 255), 0, 255)
    let bi = clamp(Math.round(b * 255), 0, 255)
    if (curveLut) {
      ri = curveLut[curveLut[ri * 4] * 4 + 3]
      gi = curveLut[curveLut[gi * 4 + 1] * 4 + 3]
      bi = curveLut[curveLut[bi * 4 + 2] * 4 + 3]
    }
    d[i] = ri
    d[i + 1] = gi
    d[i + 2] = bi
  }
  ctx.putImageData(img, 0, 0)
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
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')!
  const img = ctx.createImageData(c.width, c.height)
  const d = img.data
  for (let i = 0; i < d.length; i += 4) {
    // Gauss'a yakın dağılım (4 düzgün dağılımın toplamı): düz random'dan
    // daha yumuşak, gerçek film grenine yakın bir doku verir.
    const n = (Math.random() + Math.random() + Math.random() + Math.random() - 2) / 4
    const v = 128 + n * 255
    d[i] = v
    d[i + 1] = v
    d[i + 2] = v
    d[i + 3] = 255
  }
  ctx.putImageData(img, 0, 0)
  noiseTile = c
  return c
}

function paintGrain(ctx: CanvasRenderingContext2D, w: number, h: number, amount: number, size: number, seed: number): void {
  const tile = getNoiseTile()
  ctx.save()
  ctx.globalCompositeOperation = 'overlay'
  ctx.globalAlpha = clamp(amount * 0.48, 0, 1)
  const pattern = ctx.createPattern(tile, 'repeat')
  if (pattern) {
    const scale = Math.max(1, size)
    if (typeof DOMMatrix !== 'undefined') {
      pattern.setTransform(new DOMMatrix().scale(scale, scale).translate(seed % 97, seed % 61))
    }
    ctx.fillStyle = pattern
    ctx.fillRect(0, 0, w, h)
  }
  ctx.restore()
  // Dither: 8-bit çıkışta banding'i kıran çok ince, düşük alfalı ikinci katman.
  if (amount > 0.08) {
    ctx.save()
    ctx.globalCompositeOperation = 'soft-light'
    ctx.globalAlpha = clamp(amount * 0.14, 0, 0.24)
    const fine = ctx.createPattern(tile, 'repeat')
    if (fine) {
      if (typeof DOMMatrix !== 'undefined') {
        fine.setTransform(new DOMMatrix().scale(1, 1).translate(seed % 13, seed % 29))
      }
      ctx.fillStyle = fine
      ctx.fillRect(0, 0, w, h)
    }
    ctx.restore()
  }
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

let glowSourceCanvas: HTMLCanvasElement | null = null
let glowWideCanvas: HTMLCanvasElement | null = null
let glowCoreCanvas: HTMLCanvasElement | null = null

function resetGlowCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  const c = canvas.getContext('2d')!
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'source-over'
  c.filter = 'none'
  c.imageSmoothingEnabled = true
  c.imageSmoothingQuality = 'high'
  c.clearRect(0, 0, w, h)
  return c
}

/**
 * Eşikli, çok ölçekli bloom. Yalnızca parlak alanlar (luma > threshold)
 * ışır; böylece görüntü süt beyazı bir perdeyle yıkanmaz. İki ölçek
 * (geniş hale + sıkı çekirdek) sinematik bir düşüş verir.
 */
function paintGlow(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  radius: number,
  color: string,
  threshold = 0.5,
): void {
  const t = clamp(amount, 0, 1)
  if (t < 0.002 || w < 2 || h < 2) return
  const halfW = Math.max(1, Math.round(w / 2))
  const halfH = Math.max(1, Math.round(h / 2))
  if (!glowSourceCanvas) glowSourceCanvas = document.createElement('canvas')
  if (!glowWideCanvas) glowWideCanvas = document.createElement('canvas')
  if (!glowCoreCanvas) glowCoreCanvas = document.createElement('canvas')

  const sctx = resetGlowCanvas(glowSourceCanvas, halfW, halfH)
  try {
    sctx.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, halfW, halfH)
  } catch {
    return
  }

  // Parlaklık eşiği: yalnızca ışıması gereken pikselleri bırak.
  try {
    const img = sctx.getImageData(0, 0, halfW, halfH)
    const d = img.data
    const th = clamp(threshold, 0, 0.97) * 255
    const span = Math.max(1, 255 - th)
    for (let i = 0; i < d.length; i += 4) {
      const l = d[i] * LUMA_R + d[i + 1] * LUMA_G + d[i + 2] * LUMA_B
      if (l <= th) {
        d[i] = 0
        d[i + 1] = 0
        d[i + 2] = 0
        continue
      }
      const weight = Math.min(1, (l - th) / span)
      const k = weight * weight
      d[i] *= k
      d[i + 1] *= k
      d[i + 2] *= k
    }
    sctx.putImageData(img, 0, 0)
  } catch {
    // Canvas tainted ise eşiksiz devam et.
  }

  const drawPass = (canvas: HTMLCanvasElement, blurPx: number, alpha: number) => {
    const bctx = resetGlowCanvas(canvas, halfW, halfH)
    bctx.filter = `blur(${Math.max(0.6, blurPx).toFixed(2)}px)`
    bctx.drawImage(glowSourceCanvas!, 0, 0)
    bctx.filter = 'none'
    if (color && color !== '#ffffff') {
      bctx.globalCompositeOperation = 'source-atop'
      bctx.globalAlpha = 0.62
      bctx.fillStyle = color
      bctx.fillRect(0, 0, halfW, halfH)
      bctx.globalCompositeOperation = 'source-over'
      bctx.globalAlpha = 1
    }
    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.globalAlpha = clamp(alpha, 0, 1)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(canvas, 0, 0, w, h)
    ctx.restore()
  }

  drawPass(glowWideCanvas, radius / 2, t * 0.85)
  if (radius > 7) drawPass(glowCoreCanvas, (radius / 2) * 0.32, t * 0.5)
}

function paintVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  size: number,
  color = '#000000',
  roundness = 0.5,
): void {
  const a = clamp(amount, 0, 1)
  if (a < 0.002 || w < 2 || h < 2) return
  const [cr, cg, cb] = hexToRgb(color)
  const rounded = clamp(roundness, 0, 1)
  const yScale = 1 + (h / w - 1) * rounded
  const halfH = h / 2 / Math.max(0.001, yScale)
  const outer = Math.hypot(w / 2, halfH)
  const inner = clamp(size, 0.05, 1)
  const start = outer * (0.28 + inner * 0.42)
  const stops: Array<[number, number]> = [
    [0, 0],
    [0.2, 0.03],
    [0.4, 0.1],
    [0.6, 0.22],
    [0.8, 0.48],
    [1, 0.88],
  ]
  ctx.save()
  ctx.translate(w / 2, h / 2)
  ctx.scale(1, yScale)
  const g = ctx.createRadialGradient(0, 0, start, 0, 0, outer)
  for (const [pos, alpha] of stops) {
    g.addColorStop(pos, `rgba(${cr},${cg},${cb},${(a * alpha).toFixed(3)})`)
  }
  ctx.fillStyle = g
  ctx.fillRect(-w / 2, -halfH, w, halfH * 2)
  ctx.restore()
}

function paintBokeh(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  count: number,
  hue: number,
  time: number,
): void {
  const n = Math.max(4, Math.round(count))
  const rnd = seeded(Math.floor(time * 2) + 401)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < n; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = (0.03 + rnd() * 0.14) * Math.min(w, h)
    const a = clamp(amount, 0, 1) * (0.06 + rnd() * 0.16)
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r)
    grd.addColorStop(0, `hsla(${(hue + rnd() * 40) % 360}, 90%, 72%, ${a.toFixed(3)})`)
    grd.addColorStop(0.55, `hsla(${(hue + 30 + rnd() * 40) % 360}, 85%, 62%, ${(a * 0.45).toFixed(3)})`)
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grd
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function paintDust(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  count: number,
  time: number,
): void {
  const n = Math.max(10, Math.round(count))
  const rnd = seeded(Math.floor(time * 18) + 733)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < n; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = 0.5 + rnd() * 2.4
    ctx.globalAlpha = clamp(amount, 0, 1) * (0.08 + rnd() * 0.35)
    ctx.fillStyle = rnd() > 0.7 ? '#fff7d6' : '#ffffff'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function paintScratches(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  count: number,
  time: number,
): void {
  const n = Math.max(2, Math.round(count))
  const rnd = seeded(Math.floor(time * 12) + 191)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  for (let i = 0; i < n; i++) {
    const x = rnd() * w
    const alpha = clamp(amount, 0, 1) * (0.05 + rnd() * 0.22)
    ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`
    ctx.lineWidth = 0.5 + rnd() * 1.6
    ctx.beginPath()
    const wobble = (rnd() - 0.5) * w * 0.02
    ctx.moveTo(x, 0)
    ctx.lineTo(x + wobble, h)
    ctx.stroke()
    if (rnd() > 0.6) {
      ctx.strokeStyle = `rgba(255,240,200,${(alpha * 0.6).toFixed(3)})`
      ctx.beginPath()
      const x2 = rnd() * w
      ctx.moveTo(x2, 0)
      ctx.lineTo(x2 + (rnd() - 0.5) * 30, h)
      ctx.stroke()
    }
  }
  ctx.restore()
}

function paintFilmBurn(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  intensity: number,
  time: number,
): void {
  const t = clamp(amount, 0, 1)
  const rnd = seeded(Math.floor(time * 14) + 907)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const g = ctx.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.62)
  g.addColorStop(0, `rgba(255,242,200,${(t * intensity * 0.9).toFixed(3)})`)
  g.addColorStop(0.4, `rgba(255,140,40,${(t * intensity * 0.5).toFixed(3)})`)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)
  for (let i = 0; i < 7; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const r = (0.02 + rnd() * 0.07) * Math.min(w, h)
    const grd = ctx.createRadialGradient(x, y, 0, x, y, r)
    grd.addColorStop(0, `rgba(255,220,120,${(t * intensity * 0.5).toFixed(3)})`)
    grd.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = grd
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function paintVhsStatic(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  time: number,
): void {
  const t = clamp(amount, 0, 1)
  const rnd = seeded(Math.floor(time * 20) + 311)
  ctx.save()
  for (let i = 0; i < 26; i++) {
    const y = rnd() * h
    const hh = 1 + rnd() * 4
    ctx.globalAlpha = t * (0.03 + rnd() * 0.12)
    ctx.fillStyle = rnd() > 0.5 ? '#ffffff' : '#22d3ee'
    ctx.fillRect(0, y, w, hh)
  }
  ctx.globalCompositeOperation = 'screen'
  ctx.globalAlpha = t * 0.16
  ctx.fillStyle = '#66e0ff'
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

function paintGlitchBands(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
  bands: number,
  time: number,
): void {
  const t = clamp(amount, 0, 1)
  const rnd = seeded(Math.floor(time * 24) + 127)
  const n = Math.max(3, Math.round(bands))
  ctx.save()
  for (let i = 0; i < n; i++) {
    const y = rnd() * h
    const hh = 2 + rnd() * h * 0.05
    const x = (rnd() - 0.5) * w * 0.16 * t
    ctx.globalAlpha = t * (0.2 + rnd() * 0.5)
    ctx.fillStyle = rnd() > 0.5 ? '#ff2d95' : '#22d3ee'
    ctx.fillRect(x, y, w, hh)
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

const LUMA_R = 0.2126
const LUMA_G = 0.7152
const LUMA_B = 0.0722

function luminanceAt(data: Uint8ClampedArray, i: number): number {
  return data[i] * LUMA_R + data[i + 1] * LUMA_G + data[i + 2] * LUMA_B
}

/** Tek kanal için bilineer örnekleme — kromatik kaymada titremeden kaçınır. */
function sampleChannel(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  x: number,
  y: number,
  c: number,
): number {
  if (x < 0) x = 0
  else if (x > w - 1) x = w - 1
  if (y < 0) y = 0
  else if (y > h - 1) y = h - 1
  const x0 = x | 0
  const y0 = y | 0
  const x1 = x0 + 1 < w ? x0 + 1 : x0
  const y1 = y0 + 1 < h ? y0 + 1 : y0
  const fx = x - x0
  const fy = y - y0
  const i00 = (y0 * w + x0) * 4 + c
  const i10 = (y0 * w + x1) * 4 + c
  const i01 = (y1 * w + x0) * 4 + c
  const i11 = (y1 * w + x1) * 4 + c
  const top = src[i00] + (src[i10] - src[i00]) * fx
  const bot = src[i01] + (src[i11] - src[i01]) * fx
  return top + (bot - top) * fy
}

/** Ayrılabilir kutu bulanıklık (luma düzlemi) — büyük yarıçapta bile O(1)/piksel. */
function boxBlurLuma(src: Uint8ClampedArray, w: number, h: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius))
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const win = r * 2 + 1
  for (let y = 0; y < h; y++) {
    const row = y * w
    let sum = 0
    for (let x = -r; x <= r; x++) {
      const cx = x < 0 ? 0 : x > w - 1 ? w - 1 : x
      sum += luminanceAt(src, (row + cx) * 4)
    }
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / win
      const outX = x - r < 0 ? 0 : x - r
      const inX = x + r + 1 > w - 1 ? w - 1 : x + r + 1
      sum += luminanceAt(src, (row + inX) * 4) - luminanceAt(src, (row + outX) * 4)
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) {
      const cy = y < 0 ? 0 : y > h - 1 ? h - 1 : y
      sum += tmp[cy * w + x]
    }
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / win
      const outY = y - r < 0 ? 0 : y - r
      const inY = y + r + 1 > h - 1 ? h - 1 : y + r + 1
      sum += tmp[inY * w + x] - tmp[outY * w + x]
    }
  }
  return out
}

/**
 * Luma tabanlı unsharp mask. Renk kanallarına eşit miktar eklediği için
 * kenarlarda renk saçaklanması (fringing) oluşturmaz. `midtone` açıkken
 * etki yalnızca orta tonlarda çalışır (clarity/texture için halosuz).
 */
function applyUnsharp(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  amount: number,
  radius: number,
  threshold: number,
  midtone: boolean,
): void {
  if (Math.abs(amount) < 0.001 || w < 3 || h < 3) return
  const blur = boxBlurLuma(data, w, h, radius)
  const total = w * h
  for (let p = 0, i = 0; p < total; p++, i += 4) {
    const l = luminanceAt(data, i)
    let detail = l - blur[p]
    if (Math.abs(detail) < threshold) continue
    if (midtone) {
      const mid = 1 - Math.abs(l / 255 - 0.5) * 2
      detail *= 0.35 + 0.65 * mid
    }
    const add = detail * amount
    data[i] += add
    data[i + 1] += add
    data[i + 2] += add
  }
}

function hslToRgb(hue: number, sat: number, light: number): [number, number, number] {
  const h = (((hue % 360) + 360) % 360) / 360
  const s = clamp(sat, 0, 1)
  const l = clamp(light, 0, 1)
  if (s < 0.0001) {
    const v = l * 255
    return [v, v, v]
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  return [channel(h + 1 / 3) * 255, channel(h) * 255, channel(h - 1 / 3) * 255]
}

const PIXEL_EFFECT_TYPES = new Set([
  'posterize',
  'duotone',
  'invert',
  'sharpen',
  'unsharpMask',
  'clarity',
  'texture',
  'chromatic',
  'chromaticAberration',
  'focusPeaking',
  'glitchRGB',
  'posterizeColor',
  'duotoneCustom',
  'tritone',
  'threshold',
  'solarize',
  'invertLuma',
  'levels',
  'highlights',
  'shadows',
  'whites',
  'blacks',
  'colorBalance',
  'colorGrade',
  'channelMixer',
  'whiteBalance',
  'vibrance',
  'saturation',
  'hueShift',
  'colorize',
  'replaceColor',
  'fisheye',
  'ripple',
  'neon',
])

function pixelEffects(ctx: CanvasRenderingContext2D, w: number, h: number, effects: ClipEffect[], time = 0): void {
  const active = effects.filter((e) => e.enabled && PIXEL_EFFECT_TYPES.has(e.type))
  if (!active.length) return
  let img: ImageData
  try {
    img = ctx.getImageData(0, 0, w, h)
  } catch {
    return
  }
  const data = img.data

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
          data[i] = data[i] * (1 - amount) + (255 - data[i]) * amount
          data[i + 1] = data[i + 1] * (1 - amount) + (255 - data[i + 1]) * amount
          data[i + 2] = data[i + 2] * (1 - amount) + (255 - data[i + 2]) * amount
        }
        break
      }
      case 'sharpen': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
        applyUnsharp(data, w, h, amount * 1.8, 1, 2, false)
        break
      }
      case 'unsharpMask': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.8)), 0, 2)
        const radius = clamp(Math.round(Number(effectParam(e, 'radius', 1))), 1, 5)
        const threshold = clamp(Number(effectParam(e, 'threshold', 2)), 0, 255)
        applyUnsharp(data, w, h, amount * 1.2, radius, threshold, false)
        break
      }
      case 'clarity': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.3)), -1, 1)
        const radius = Math.max(4, Math.round(Math.min(w, h) * 0.018))
        applyUnsharp(data, w, h, amount * 1.15, radius, 1.5, true)
        break
      }
      case 'texture': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.2)), -1, 1)
        applyUnsharp(data, w, h, amount * 1.25, 2, 1.2, true)
        break
      }
      case 'chromatic': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.35)), 0, 1)
        const base = Number(effectParam(e, 'offset', 5))
        const angle = (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180
        const offset = base * amount
        if (offset < 0.01) break
        const snap = new Uint8ClampedArray(data)
        const cx = (w - 1) / 2
        const cy = (h - 1) / 2
        const maxR = Math.hypot(cx, cy) || 1
        const dirX = Math.cos(angle) * offset * 0.45
        const dirY = Math.sin(angle) * offset * 0.45
        for (let y = 0; y < h; y++) {
          const dy = y - cy
          for (let x = 0; x < w; x++) {
            const dx = x - cx
            const r2 = (dx * dx + dy * dy) / (maxR * maxR)
            const radial = offset * (0.2 + 0.8 * r2)
            const ox = (dx / maxR) * radial + dirX
            const oy = (dy / maxR) * radial + dirY
            const i = (y * w + x) * 4
            data[i] = sampleChannel(snap, w, h, x - ox, y - oy, 0)
            data[i + 2] = sampleChannel(snap, w, h, x + ox, y + oy, 2)
          }
        }
        break
      }
      case 'chromaticAberration': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.25)), 0, 1)
        const radial = Number(effectParam(e, 'radial', 1)) > 0.5
        const offset = amount * 14
        if (offset < 0.01) break
        const snap = new Uint8ClampedArray(data)
        const cx = (w - 1) / 2
        const cy = (h - 1) / 2
        const maxR = Math.hypot(cx, cy) || 1
        for (let y = 0; y < h; y++) {
          const dy = y - cy
          for (let x = 0; x < w; x++) {
            const dx = x - cx
            const i = (y * w + x) * 4
            if (radial) {
              const r2 = (dx * dx + dy * dy) / (maxR * maxR)
              const k = (offset * r2) / maxR
              data[i] = sampleChannel(snap, w, h, x - dx * k, y - dy * k, 0)
              data[i + 2] = sampleChannel(snap, w, h, x + dx * k, y + dy * k, 2)
            } else {
              data[i] = sampleChannel(snap, w, h, x - offset, y, 0)
              data[i + 2] = sampleChannel(snap, w, h, x + offset, y, 2)
            }
          }
        }
        break
      }
      case 'focusPeaking': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
        const threshold = clamp(Number(effectParam(e, 'threshold', 0.3)), 0, 1) * 255
        const [pr, pg, pb] = hexToRgb(String(effectParam(e, 'color', '#ff00ff')))
        const src = new Uint8ClampedArray(data)
        const luma = (p: number) => src[p] * 0.299 + src[p + 1] * 0.587 + src[p + 2] * 0.114
        const reach = 255 - threshold || 1
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4
            const tl = luma(i - w * 4 - 4)
            const tc = luma(i - w * 4)
            const tr = luma(i - w * 4 + 4)
            const ml = luma(i - 4)
            const mr = luma(i + 4)
            const bl = luma(i + w * 4 - 4)
            const bc = luma(i + w * 4)
            const br = luma(i + w * 4 + 4)
            const gx = -tl - 2 * ml - bl + tr + 2 * mr + br
            const gy = -tl - 2 * tc - tr + bl + 2 * bc + br
            const mag = Math.min(255, Math.hypot(gx, gy))
            if (mag <= threshold) continue
            const t = ((mag - threshold) / reach) * amount
            data[i] += (pr - data[i]) * t
            data[i + 1] += (pg - data[i + 1]) * t
            data[i + 2] += (pb - data[i + 2]) * t
          }
        }
        break
      }
      case 'glitchRGB': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
        const offset = Math.round(Number(effectParam(e, 'offset', 8)) * amount)
        const bands = Math.max(1, Math.round(Number(effectParam(e, 'bands', 12))))
        if (offset < 1) break
        const snap = new Uint8ClampedArray(data)
        const rnd = seeded(Math.floor(performance.now() / 90) + 1)
        const bandH = Math.max(1, Math.floor(h / bands))
        for (let b = 0; b < bands; b++) {
          const y0 = Math.min(h - 1, b * bandH + Math.floor(rnd() * bandH * 0.25))
          const y1 = Math.min(h, y0 + bandH)
          const shift = Math.round((rnd() * 2 - 1) * offset * 2)
          if (!shift) continue
          for (let y = y0; y < y1; y++) {
            for (let x = 0; x < w; x++) {
              const i = (y * w + x) * 4
              const rx = Math.min(w - 1, Math.max(0, x + shift))
              const bx = Math.min(w - 1, Math.max(0, x - shift))
              data[i] = snap[(y * w + rx) * 4]
              data[i + 2] = snap[(y * w + bx) * 4 + 2]
            }
          }
        }
        break
      }
      case 'posterizeColor': {
        const levelsR = Math.max(2, Math.round(Number(effectParam(e, 'levelsR', 5))))
        const levelsG = Math.max(2, Math.round(Number(effectParam(e, 'levelsG', 5))))
        const levelsB = Math.max(2, Math.round(Number(effectParam(e, 'levelsB', 5))))
        const steps = [255 / (levelsR - 1), 255 / (levelsG - 1), 255 / (levelsB - 1)]
        for (let i = 0; i < data.length; i += 4) {
          data[i] = Math.round(data[i] / steps[0]) * steps[0]
          data[i + 1] = Math.round(data[i + 1] / steps[1]) * steps[1]
          data[i + 2] = Math.round(data[i + 2] / steps[2]) * steps[2]
        }
        break
      }
      case 'duotoneCustom':
      case 'tritone': {
        const tri = e.type === 'tritone'
        const amount = clamp(Number(effectParam(e, 'amount', 0.8)), 0, 1)
        const [sr, sg, sb] = hexToRgb(String(effectParam(e, tri ? 'color1' : 'shadow', '#0f172a')))
        const [mr, mg, mb] = hexToRgb(String(effectParam(e, tri ? 'color2' : 'mid', '#fbbf24')))
        const [hr, hg, hb] = hexToRgb(String(effectParam(e, tri ? 'color3' : 'highlight', '#ffffff')))
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          let nr: number
          let ng: number
          let nb: number
          if (l < 0.5) {
            const t = l * 2
            nr = sr + (mr - sr) * t
            ng = sg + (mg - sg) * t
            nb = sb + (mb - sb) * t
          } else {
            const t = (l - 0.5) * 2
            nr = mr + (hr - mr) * t
            ng = mg + (hg - mg) * t
            nb = mb + (hb - mb) * t
          }
          data[i] += (nr - data[i]) * amount
          data[i + 1] += (ng - data[i + 1]) * amount
          data[i + 2] += (nb - data[i + 2]) * amount
        }
        break
      }
      case 'threshold': {
        const level = clamp(Number(effectParam(e, 'level', 128)), 0, 255)
        const smooth = clamp(Number(effectParam(e, 'smooth', 0)), 0, 1)
        const width = Math.max(0.5, smooth * 127.5)
        const lo = level - width
        const hi = level + width
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i)
          let t = clamp((l - lo) / (hi - lo || 1), 0, 1)
          t = t * t * (3 - 2 * t)
          const v = t * 255
          data[i] = v
          data[i + 1] = v
          data[i + 2] = v
        }
        break
      }
      case 'solarize': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
        const threshold = clamp(Number(effectParam(e, 'threshold', 0.5)), 0, 1) * 255
        for (let i = 0; i < data.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            const v = data[i + c]
            if (v > threshold) data[i + c] = v + (255 - 2 * v) * amount
          }
        }
        break
      }
      case 'invertLuma': {
        const amount = clamp(Number(effectParam(e, 'amount', 1)), 0, 1)
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i)
          const add = (255 - 2 * l) * amount
          data[i] += add
          data[i + 1] += add
          data[i + 2] += add
        }
        break
      }
      case 'levels': {
        const inBlack = clamp(Number(effectParam(e, 'inBlack', 0)), 0, 255)
        const inWhite = clamp(Number(effectParam(e, 'inWhite', 255)), 0, 255)
        const gamma = clamp(Number(effectParam(e, 'inGamma', 1)), 0.05, 10)
        const outBlack = clamp(Number(effectParam(e, 'outBlack', 0)), 0, 255)
        const outWhite = clamp(Number(effectParam(e, 'outWhite', 255)), 0, 255)
        const span = Math.max(1, inWhite - inBlack)
        const lut = new Uint8ClampedArray(256)
        for (let x = 0; x < 256; x++) {
          let v = clamp((x - inBlack) / span, 0, 1)
          v = Math.pow(v, 1 / gamma)
          lut[x] = outBlack + v * (outWhite - outBlack)
        }
        for (let i = 0; i < data.length; i += 4) {
          data[i] = lut[data[i]]
          data[i + 1] = lut[data[i + 1]]
          data[i + 2] = lut[data[i + 2]]
        }
        break
      }
      case 'highlights': {
        const amount = clamp(Number(effectParam(e, 'amount', 0)), -1, 1)
        if (Math.abs(amount) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          const wgt = clamp((l - 0.45) / 0.55, 0, 1)
          const factor = 1 + amount * 0.55 * wgt * wgt
          data[i] *= factor
          data[i + 1] *= factor
          data[i + 2] *= factor
        }
        break
      }
      case 'shadows': {
        const amount = clamp(Number(effectParam(e, 'amount', 0)), -1, 1)
        if (Math.abs(amount) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          const wgt = clamp((0.55 - l) / 0.55, 0, 1)
          const factor = 1 + amount * 0.7 * wgt * wgt
          data[i] *= factor
          data[i + 1] *= factor
          data[i + 2] *= factor
        }
        break
      }
      case 'whites': {
        const amount = clamp(Number(effectParam(e, 'amount', 0)), -1, 1)
        if (Math.abs(amount) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          const wgt = clamp((l - 0.7) / 0.3, 0, 1)
          const shift = amount * 34 * wgt
          data[i] += shift
          data[i + 1] += shift
          data[i + 2] += shift
        }
        break
      }
      case 'blacks': {
        const amount = clamp(Number(effectParam(e, 'amount', 0)), -1, 1)
        if (Math.abs(amount) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          const wgt = clamp((0.3 - l) / 0.3, 0, 1)
          const shift = amount * 30 * wgt
          data[i] += shift
          data[i + 1] += shift
          data[i + 2] += shift
        }
        break
      }
      case 'colorBalance': {
        const shR = Number(effectParam(e, 'shadowsR', 0))
        const shG = Number(effectParam(e, 'shadowsG', 0))
        const shB = Number(effectParam(e, 'shadowsB', 0))
        const miR = Number(effectParam(e, 'midtonesR', 0))
        const miG = Number(effectParam(e, 'midtonesG', 0))
        const miB = Number(effectParam(e, 'midtonesB', 0))
        const hiR = Number(effectParam(e, 'highlightsR', 0))
        const hiG = Number(effectParam(e, 'highlightsG', 0))
        const hiB = Number(effectParam(e, 'highlightsB', 0))
        if (
          !shR && !shG && !shB && !miR && !miG && !miB && !hiR && !hiG && !hiB
        ) {
          break
        }
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i) / 255
          const wS = clamp(1 - l * 2, 0, 1)
          const wH = clamp(l * 2 - 1, 0, 1)
          const wM = 1 - wS - wH
          data[i] += (shR * wS + miR * wM + hiR * wH) * 64
          data[i + 1] += (shG * wS + miG * wM + hiG * wH) * 64
          data[i + 2] += (shB * wS + miB * wM + hiB * wH) * 64
        }
        break
      }
      case 'colorGrade': {
        const lr = Number(effectParam(e, 'liftR', 0))
        const lg = Number(effectParam(e, 'liftG', 0))
        const lb = Number(effectParam(e, 'liftB', 0))
        const gr = clamp(Number(effectParam(e, 'gammaR', 1)), 0.2, 5)
        const gg = clamp(Number(effectParam(e, 'gammaG', 1)), 0.2, 5)
        const gb = clamp(Number(effectParam(e, 'gammaB', 1)), 0.2, 5)
        const nr = Number(effectParam(e, 'gainR', 1))
        const ng = Number(effectParam(e, 'gainG', 1))
        const nb = Number(effectParam(e, 'gainB', 1))
        const lifts = [lr, lg, lb]
        const gammas = [gr, gg, gb]
        const gains = [nr, ng, nb]
        for (let i = 0; i < data.length; i += 4) {
          for (let c = 0; c < 3; c++) {
            let n = data[i + c] / 255
            n = n * gains[c] + lifts[c] * (1 - n)
            n = clamp(n, 0, 1)
            data[i + c] = Math.pow(n, 1 / gammas[c]) * 255
          }
        }
        break
      }
      case 'channelMixer': {
        const rr = Number(effectParam(e, 'redR', 1))
        const rg = Number(effectParam(e, 'redG', 0))
        const rb = Number(effectParam(e, 'redB', 0))
        const gr = Number(effectParam(e, 'greenR', 0))
        const gg = Number(effectParam(e, 'greenG', 1))
        const gb = Number(effectParam(e, 'greenB', 0))
        const br = Number(effectParam(e, 'blueR', 0))
        const bg = Number(effectParam(e, 'blueG', 0))
        const bb = Number(effectParam(e, 'blueB', 1))
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          data[i] = r * rr + g * rg + b * rb
          data[i + 1] = r * gr + g * gg + b * gb
          data[i + 2] = r * br + g * bg + b * bb
        }
        break
      }
      case 'whiteBalance': {
        const temp = clamp(Number(effectParam(e, 'temperature', 0)), -100, 100) / 100
        const tint = clamp(Number(effectParam(e, 'tint', 0)), -100, 100) / 100
        if (Math.abs(temp) < 0.001 && Math.abs(tint) < 0.001) break
        const rGain = 1 + temp * 0.22 + tint * 0.05
        const gGain = 1 - tint * 0.12
        const bGain = 1 - temp * 0.22 + tint * 0.08
        for (let i = 0; i < data.length; i += 4) {
          data[i] *= rGain
          data[i + 1] *= gGain
          data[i + 2] *= bGain
        }
        break
      }
      case 'vibrance': {
        const amount = clamp(Number(effectParam(e, 'amount', 0.3)), -1, 1)
        if (Math.abs(amount) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const max = Math.max(r, g, b)
          const min = Math.min(r, g, b)
          const sat = (max - min) / 255
          const boost = amount * (1 - sat) * 1.4
          const l = luminanceAt(data, i)
          data[i] = l + (r - l) * (1 + boost)
          data[i + 1] = l + (g - l) * (1 + boost)
          data[i + 2] = l + (b - l) * (1 + boost)
        }
        break
      }
      case 'saturation': {
        const amount = clamp(Number(effectParam(e, 'amount', 1)), 0, 2)
        if (Math.abs(amount - 1) < 0.001) break
        for (let i = 0; i < data.length; i += 4) {
          const l = luminanceAt(data, i)
          data[i] = l + (data[i] - l) * amount
          data[i + 1] = l + (data[i + 1] - l) * amount
          data[i + 2] = l + (data[i + 2] - l) * amount
        }
        break
      }
      case 'hueShift': {
        const degrees = Number(effectParam(e, 'degrees', 0))
        if (Math.abs(degrees) < 0.01) break
        const rad = (degrees * Math.PI) / 180
        const cos = Math.cos(rad)
        const sin = Math.sin(rad)
        const m00 = 0.213 + cos * 0.787 - sin * 0.213
        const m01 = 0.715 - cos * 0.715 - sin * 0.715
        const m02 = 0.072 - cos * 0.072 + sin * 0.928
        const m10 = 0.213 - cos * 0.213 + sin * 0.143
        const m11 = 0.715 + cos * 0.285 + sin * 0.14
        const m12 = 0.072 - cos * 0.072 - sin * 0.283
        const m20 = 0.213 - cos * 0.213 - sin * 0.787
        const m21 = 0.715 - cos * 0.715 + sin * 0.715
        const m22 = 0.072 + cos * 0.928 + sin * 0.072
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          data[i] = r * m00 + g * m01 + b * m02
          data[i + 1] = r * m10 + g * m11 + b * m12
          data[i + 2] = r * m20 + g * m21 + b * m22
        }
        break
      }
      case 'colorize': {
        const hue = Number(effectParam(e, 'hue', 210))
        const sat = clamp(Number(effectParam(e, 'saturation', 0.5)), 0, 1)
        const light = clamp(Number(effectParam(e, 'lightness', 0)), -1, 1)
        const [tr, tg, tb] = hslToRgb(hue, sat, 0.5)
        for (let i = 0; i < data.length; i += 4) {
          const l = clamp(luminanceAt(data, i) / 255 + light * 0.35, 0, 1)
          data[i] = tr * l
          data[i + 1] = tg * l
          data[i + 2] = tb * l
        }
        break
      }
      case 'replaceColor': {
        const [fr, fg, fb] = hexToRgb(String(effectParam(e, 'from', '#ff0000')))
        const [tr, tg, tb] = hexToRgb(String(effectParam(e, 'to', '#00ff00')))
        const tolerance = clamp(Number(effectParam(e, 'tolerance', 0.2)), 0, 1)
        const softness = Math.max(0.005, clamp(Number(effectParam(e, 'softness', 0.1)), 0, 1))
        const inner = tolerance * 441.673
        const outer = (tolerance + softness) * 441.673
        for (let i = 0; i < data.length; i += 4) {
          const d = Math.sqrt(
            (data[i] - fr) ** 2 + (data[i + 1] - fg) ** 2 + (data[i + 2] - fb) ** 2,
          )
          if (d >= outer) continue
          let t = d <= inner ? 1 : 1 - (d - inner) / (outer - inner)
          t = t * t * (3 - 2 * t)
          data[i] += (tr - data[i]) * t
          data[i + 1] += (tg - data[i + 1]) * t
          data[i + 2] += (tb - data[i + 2]) * t
        }
        break
      }
      case 'fisheye': {
        const amt = clamp(Number(effectParam(e, 'amount', 0.55)), -1, 1)
        if (Math.abs(amt) < 0.01) break
        const snap = new Uint8ClampedArray(data)
        const cx = w * 0.5
        const cy = h * 0.5
        const maxR = Math.hypot(cx, cy)
        const k = amt * 1.4
        for (let y = 0; y < h; y++) {
          const dy = (y - cy) / maxR
          for (let x = 0; x < w; x++) {
            const dx = (x - cx) / maxR
            const r = Math.hypot(dx, dy)
            let sx = x
            let sy = y
            if (r > 0.0001) {
              const factor = k >= 0
                ? Math.pow(r, 1 + k) / r
                : (1 - Math.pow(1 - Math.min(1, r), 1 - k)) / r
              sx = Math.round(cx + dx * factor * maxR)
              sy = Math.round(cy + dy * factor * maxR)
            }
            const dst = (y * w + x) * 4
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              const src = (sy * w + sx) * 4
              data[dst] = snap[src]
              data[dst + 1] = snap[src + 1]
              data[dst + 2] = snap[src + 2]
              data[dst + 3] = snap[src + 3]
            } else {
              data[dst] = 0
              data[dst + 1] = 0
              data[dst + 2] = 0
            }
          }
        }
        break
      }
      case 'ripple': {
        const amt = clamp(Number(effectParam(e, 'amount', 0.45)), 0, 1)
        if (amt < 0.005) break
        const freq = Math.max(1, Number(effectParam(e, 'frequency', 10)))
        const spd = Number(effectParam(e, 'speed', 1.5))
        const snap = new Uint8ClampedArray(data)
        const ampPx = amt * Math.min(w, h) * 0.035
        const phase = time * spd * Math.PI * 2
        for (let y = 0; y < h; y++) {
          const ny = y / h
          const rowShift = Math.sin(ny * freq * Math.PI + phase) * ampPx
          for (let x = 0; x < w; x++) {
            const nx = x / w
            const colShift = Math.cos(nx * freq * Math.PI + phase * 0.8) * ampPx * 0.6
            const sx = clamp(Math.round(x + rowShift), 0, w - 1)
            const sy = clamp(Math.round(y + colShift), 0, h - 1)
            const dst = (y * w + x) * 4
            const src = (sy * w + sx) * 4
            data[dst] = snap[src]
            data[dst + 1] = snap[src + 1]
            data[dst + 2] = snap[src + 2]
          }
        }
        break
      }
      case 'neon': {
        const amt = clamp(Number(effectParam(e, 'amount', 0.65)), 0, 1)
        if (amt < 0.005) break
        const th = clamp(Number(effectParam(e, 'threshold', 0.22)), 0.02, 0.9) * 255
        const [nr, ng, nb] = hexToRgb(String(effectParam(e, 'color', '#22d3ee')))
        const snap = new Uint8ClampedArray(data)
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = (y * w + x) * 4
            const lL = luminanceAt(snap, i - 4)
            const lR = luminanceAt(snap, i + 4)
            const lU = luminanceAt(snap, i - w * 4)
            const lD = luminanceAt(snap, i + w * 4)
            const grad = Math.hypot(lR - lL, lD - lU)
            if (grad > th) {
              const k = clamp((grad - th) / 140, 0, 1) * amt
              data[i] = clamp(snap[i] * (1 - amt * 0.45) + nr * k * 1.4, 0, 255)
              data[i + 1] = clamp(snap[i + 1] * (1 - amt * 0.45) + ng * k * 1.4, 0, 255)
              data[i + 2] = clamp(snap[i + 2] * (1 - amt * 0.45) + nb * k * 1.4, 0, 255)
            } else {
              data[i] = snap[i] * (1 - amt * 0.45)
              data[i + 1] = snap[i + 1] * (1 - amt * 0.45)
              data[i + 2] = snap[i + 2] * (1 - amt * 0.45)
            }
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
  private transA = document.createElement('canvas')
  private transACtx: CanvasRenderingContext2D
  private transB = document.createElement('canvas')
  private transBCtx: CanvasRenderingContext2D
  private webgl = new WebGLEngine()

  constructor(canvas: HTMLCanvasElement, opaque = true) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d', { alpha: !opaque })
    if (!ctx) throw new Error('Canvas 2D bağlamı oluşturulamadı')
    this.ctx = ctx
    const lctx = this.layer.getContext('2d')
    if (!lctx) throw new Error('Katman bağlamı oluşturulamadı')
    this.layerCtx = lctx
    const sctx = this.scratch.getContext('2d')
    if (!sctx) throw new Error('Geçici katman bağlamı oluşturulamadı')
    this.scratchCtx = sctx
    const tactx = this.transA.getContext('2d')
    if (!tactx) throw new Error('Geçiş A bağlamı oluşturulamadı')
    this.transACtx = tactx
    const tbctx = this.transB.getContext('2d')
    if (!tbctx) throw new Error('Geçiş B bağlamı oluşturulamadı')
    this.transBCtx = tbctx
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

  private ensureTransitionBuffer(
    canvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    scaleX: number,
    scaleY: number,
  ): CanvasRenderingContext2D {
    if (canvas.width !== w) canvas.width = w
    if (canvas.height !== h) canvas.height = h
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    ctx.clearRect(0, 0, w, h)
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    return ctx
  }

  draw(
    project: Project,
    assets: Asset[],
    media: MediaStore,
    time: number,
    options?: {
      transparent?: boolean
      hoverPreview?: HoverPreview | null
      selectedClipIds?: string[]
      compareSplit?: number
    },
  ): void {
    const compareSplit = options?.compareSplit
    if (typeof compareSplit === 'number' && compareSplit > 0.01 && compareSplit < 0.99) {
      // Right side: full graded/effected render
      this.draw(project, assets, media, time, { ...options, compareSplit: undefined })
      // Left side: original ungraded/unfiltered render clipped to [0, splitX]
      const rawProject: Project = {
        ...project,
        clips: project.clips.map((c) =>
          c.type === 'adjustment'
            ? { ...c, opacity: 0 }
            : {
                ...c,
                filterId: 'none',
                filterAmount: 0,
                lutId: undefined,
                colorGrade: undefined,
                effects: [],
                adjust: {
                  brightness: 1,
                  contrast: 1,
                  saturation: 1,
                  exposure: 0,
                  highlights: 0,
                  shadows: 0,
                  whites: 0,
                  blacks: 0,
                  temperature: 0,
                  tint: 0,
                  sharpness: 0,
                  vignette: 0,
                  grain: 0,
                },
              },
        ),
      }
      const snap = document.createElement('canvas')
      snap.width = this.canvas.width
      snap.height = this.canvas.height
      const sctx = snap.getContext('2d')
      if (sctx) {
        sctx.drawImage(this.canvas, 0, 0)
        this.draw(rawProject, assets, media, time, { ...options, hoverPreview: null, compareSplit: undefined })
        const splitPx = Math.round(this.canvas.width * compareSplit)
        this.ctx.save()
        this.ctx.setTransform(1, 0, 0, 1, 0, 0)
        this.ctx.beginPath()
        this.ctx.rect(splitPx, 0, this.canvas.width - splitPx, this.canvas.height)
        this.ctx.clip()
        this.ctx.drawImage(snap, 0, 0)
        this.ctx.restore()
      }
      return
    }

    const ctx = this.ctx
    const W = project.width
    const H = project.height
    const scaleX = this.canvas.width / Math.max(1, W)
    const scaleY = this.canvas.height / Math.max(1, H)
    const hoverPreview = options?.hoverPreview ?? null
    const selectedClipIds = options?.selectedClipIds ?? []

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.filter = 'none'
    if (options?.transparent) {
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    } else {
      ctx.fillStyle = project.background || '#000000'
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    }
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'

    const assetMap = new Map(assets.map((a) => [a.id, a]))

    const videoTracks = project.tracks.filter((t) => t.type === 'video').reverse()

    if (project.blurBackground && !options?.transparent) {
      this.drawBlurBackground(ctx, project, videoTracks, assetMap, media, time)
    }

    let hoverTargetId: string | null = null
    if (hoverPreview) {
      const selectedSet = new Set(selectedClipIds)
      let topActiveId: string | null = null
      for (const track of videoTracks) {
        if (track.hidden) continue
        const trackActive = project.clips
          .filter(
            (c) =>
              c.trackId === track.id &&
              (c.type === 'video' || c.type === 'image' || c.type === 'adjustment') &&
              time >= c.start &&
              time < c.start + c.duration,
          )
          .sort((a, b) => a.start - b.start)
        for (const c of trackActive) {
          topActiveId = c.id
          if (selectedSet.has(c.id)) hoverTargetId = c.id
        }
      }
      if (!hoverTargetId) hoverTargetId = topActiveId
    }

    const withHover = (clip: Clip): Clip => {
      if (!hoverPreview || clip.id !== hoverTargetId) return clip
      if (hoverPreview.kind === 'filter') {
        return { ...clip, filterId: hoverPreview.filterId, filterAmount: 1 }
      }
      return {
        ...clip,
        effects: [...clip.effects, makeEffect(hoverPreview.effectType, '__hover__')],
      }
    }

    for (const track of videoTracks) {
      if (track.hidden) continue
      const trackClips = project.clips
        .filter(
          (c) =>
            c.trackId === track.id &&
            (c.type === 'video' || c.type === 'image' || c.type === 'adjustment'),
        )
        .sort((a, b) => a.start - b.start)
      const active = trackClips.filter((c) => time >= c.start && time < c.start + c.duration)

      const transitionsByIncoming = new Map<string, { outgoing: Clip; progress: number }>()
      const consumedOutgoing = new Set<string>()
      if (this.webgl.available) {
        for (const clip of active) {
          if (clip.type === 'adjustment') continue
          if (clip.transitionIn.kind === 'none' || clip.transitionIn.duration <= 0.001) continue
          const local = time - clip.start
          if (local < 0 || local >= clip.transitionIn.duration) continue
          let outgoing: Clip | null = null
          for (let i = trackClips.length - 1; i >= 0; i--) {
            const cand = trackClips[i]
            if (cand.type === 'adjustment') continue
            if (cand.id === clip.id || cand.start >= clip.start - 1e-6) continue
            const candEnd = cand.start + cand.duration
            const adjacent = Math.abs(candEnd - clip.start) < 0.08
            const overlapping = candEnd > clip.start && cand.start < clip.start
            if (adjacent || overlapping) {
              const candAsset = cand.assetId ? assetMap.get(cand.assetId) : undefined
              if (candAsset && media.drawable(candAsset)) {
                outgoing = cand
                break
              }
            }
          }
          if (outgoing) {
            transitionsByIncoming.set(clip.id, {
              outgoing,
              progress: clamp(local / clip.transitionIn.duration, 0, 1),
            })
            consumedOutgoing.add(outgoing.id)
          }
        }
      }

      const activeIds = new Set(active.map((c) => c.id))
      for (const clip of active) {
        if (clip.type === 'adjustment') {
          this.drawAdjustmentClip(ctx, project, withHover(clip), trackClips, time)
          continue
        }
        if (consumedOutgoing.has(clip.id)) continue
        const tr = transitionsByIncoming.get(clip.id)
        if (tr) {
          const cw = this.canvas.width
          const ch = this.canvas.height
          const ctxA = this.ensureTransitionBuffer(this.transA, this.transACtx, cw, ch, scaleX, scaleY)
          const timeA = Math.min(time, tr.outgoing.start + Math.max(0, tr.outgoing.duration - 0.001))
          this.drawMediaClip(ctxA, project, assetMap, media, withHover(tr.outgoing), trackClips, timeA, {
            skipTransitionOut: true,
            skipOverlapAlpha: true,
          })
          const ctxB = this.ensureTransitionBuffer(this.transB, this.transBCtx, cw, ch, scaleX, scaleY)
          this.drawMediaClip(ctxB, project, assetMap, media, withHover(clip), trackClips, time, {
            skipTransitionIn: true,
            skipOverlapAlpha: true,
          })
          const ok = this.webgl.renderTransition(
            this.transA,
            this.transB,
            ctx,
            clip.transitionIn.kind,
            tr.progress,
            cw,
            ch,
          )
          if (ok) continue
          if (activeIds.has(tr.outgoing.id)) {
            this.drawMediaClip(ctx, project, assetMap, media, withHover(tr.outgoing), trackClips, time)
          }
        }
        this.drawMediaClip(ctx, project, assetMap, media, withHover(clip), trackClips, time)
      }
    }

    const textTracks = project.tracks.filter((t) => t.type === 'text')
    this.drawPrivacyBoxes(ctx, project, videoTracks, time)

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

    if (project.watermark?.enabled) {
      this.drawWatermark(ctx, project)
    }
  }

  private drawBlurBackground(
    ctx: CanvasRenderingContext2D,
    project: Project,
    videoTracks: Project['tracks'],
    assetMap: Map<string, Asset>,
    media: MediaStore,
    time: number,
  ): void {
    const W = project.width
    const H = project.height
    for (const track of videoTracks) {
      if (track.hidden) continue
      const active = project.clips.find(
        (c) =>
          c.trackId === track.id &&
          (c.type === 'video' || c.type === 'image') &&
          c.assetId &&
          time >= c.start &&
          time < c.start + c.duration,
      )
      if (!active?.assetId) continue
      const asset = assetMap.get(active.assetId)
      if (!asset) continue
      const el = media.drawable(asset)
      if (!el) continue
      const sw = asset.kind === 'video' ? (el as HTMLVideoElement).videoWidth : (el as HTMLImageElement).naturalWidth
      const sh = asset.kind === 'video' ? (el as HTMLVideoElement).videoHeight : (el as HTMLImageElement).naturalHeight
      if (!sw || !sh) continue
      const cover = Math.max(W / sw, H / sh) * 1.12
      const dw = sw * cover
      const dh = sh * cover
      ctx.save()
      ctx.filter = 'blur(28px) brightness(0.62) saturate(1.15)'
      ctx.drawImage(el, (W - dw) / 2, (H - dh) / 2, dw, dh)
      ctx.restore()
      return
    }
  }

  private drawPrivacyBoxes(
    ctx: CanvasRenderingContext2D,
    project: Project,
    videoTracks: Project['tracks'],
    time: number,
  ): void {
    const boxes = []
    for (const track of videoTracks) {
      if (track.hidden) continue
      for (const clip of project.clips) {
        if (clip.trackId !== track.id || !clip.privacyBoxes?.length) continue
        if (time < clip.start || time >= clip.start + clip.duration) continue
        for (const b of clip.privacyBoxes) boxes.push(b)
      }
    }
    if (!boxes.length) return

    const cw = this.canvas.width
    const ch = this.canvas.height
    const snap = document.createElement('canvas')
    snap.width = cw
    snap.height = ch
    const sctx = snap.getContext('2d')
    if (!sctx) return
    sctx.drawImage(this.canvas, 0, 0)

    const prevTransform = ctx.getTransform()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    for (const b of boxes) {
      const bw = Math.max(8, Math.round(clamp(b.width, 0.03, 1) * cw))
      const bh = Math.max(8, Math.round(clamp(b.height, 0.03, 1) * ch))
      const bx = Math.round(clamp(b.x, 0, 1) * cw - bw / 2)
      const by = Math.round(clamp(b.y, 0, 1) * ch - bh / 2)
      const amt = clamp(b.amount ?? 0.65, 0.1, 1)

      ctx.save()
      ctx.beginPath()
      ctx.rect(bx, by, bw, bh)
      ctx.clip()

      if (b.mode === 'pixelate') {
        const factor = Math.max(4, Math.round(6 + amt * 26))
        const tw = Math.max(2, Math.round(bw / factor))
        const th = Math.max(2, Math.round(bh / factor))
        const tiny = document.createElement('canvas')
        tiny.width = tw
        tiny.height = th
        const tctx = tiny.getContext('2d')
        if (tctx) {
          tctx.imageSmoothingEnabled = false
          tctx.drawImage(snap, bx, by, bw, bh, 0, 0, tw, th)
          ctx.imageSmoothingEnabled = false
          ctx.drawImage(tiny, 0, 0, tw, th, bx, by, bw, bh)
          ctx.imageSmoothingEnabled = true
        }
      } else {
        const px = Math.max(4, Math.round(6 + amt * 26))
        ctx.filter = `blur(${px}px)`
        ctx.drawImage(snap, bx - px, by - px, bw + px * 2, bh + px * 2, bx - px, by - px, bw + px * 2, bh + px * 2)
      }
      ctx.restore()
    }
    ctx.setTransform(prevTransform)
  }

  private watermarkImgUrl = ''
  private watermarkImg: HTMLImageElement | null = null

  private drawWatermark(ctx: CanvasRenderingContext2D, project: Project): void {
    const wm = project.watermark
    if (!wm || !wm.enabled) return
    const W = project.width
    const H = project.height
    const alpha = clamp(wm.opacity ?? 0.65, 0.02, 1)
    const scale = clamp(wm.scale ?? 1, 0.25, 4)
    const margin = clamp(wm.margin ?? 0.04, 0, 0.25) * Math.min(W, H)
    const rotRad = ((wm.rotation ?? 0) * Math.PI) / 180

    let imgEl: HTMLImageElement | null = null
    if (wm.kind === 'image' && wm.imageUrl) {
      if (this.watermarkImgUrl !== wm.imageUrl) {
        this.watermarkImgUrl = wm.imageUrl
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.src = wm.imageUrl
        this.watermarkImg = img
      }
      if (this.watermarkImg?.complete && this.watermarkImg.naturalWidth > 0) {
        imgEl = this.watermarkImg
      } else {
        return
      }
    }

    const drawStamp = (cx: number, cy: number) => {
      ctx.save()
      ctx.translate(cx, cy)
      ctx.rotate(rotRad)
      if (imgEl) {
        const targetH = Math.min(W, H) * 0.1 * scale
        const ratio = imgEl.naturalWidth / Math.max(1, imgEl.naturalHeight)
        const dw = targetH * ratio
        const dh = targetH
        ctx.drawImage(imgEl, -dw / 2, -dh / 2, dw, dh)
      } else {
        const text = (wm.text || '').trim()
        if (!text) {
          ctx.restore()
          return
        }
        const fontSize = Math.max(14, Math.round(Math.min(W, H) * 0.045 * scale))
        ctx.font = `700 ${fontSize}px Inter, "Segoe UI", system-ui, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.shadowColor = 'rgba(0,0,0,0.45)'
        ctx.shadowBlur = Math.max(4, fontSize * 0.18)
        ctx.fillStyle = wm.color || '#ffffff'
        ctx.fillText(text, 0, 0)
      }
      ctx.restore()
    }

    ctx.save()
    ctx.globalAlpha = alpha
    if (wm.tiled) {
      const stepX = Math.max(180, W / 3.2)
      const stepY = Math.max(120, H / 3.2)
      for (let y = stepY * 0.5; y < H + stepY * 0.5; y += stepY) {
        for (let x = stepX * 0.5; x < W + stepX * 0.5; x += stepX) {
          drawStamp(x, y)
        }
      }
      ctx.restore()
      return
    }

    let boxW = Math.min(W, H) * 0.14 * scale
    let boxH = Math.min(W, H) * 0.08 * scale
    if (imgEl) {
      const targetH = Math.min(W, H) * 0.1 * scale
      boxH = targetH
      boxW = targetH * (imgEl.naturalWidth / Math.max(1, imgEl.naturalHeight))
    } else if (wm.text?.trim()) {
      const fontSize = Math.max(14, Math.round(Math.min(W, H) * 0.045 * scale))
      ctx.font = `700 ${fontSize}px Inter, "Segoe UI", system-ui, sans-serif`
      boxW = ctx.measureText(wm.text.trim()).width + 8
      boxH = fontSize * 1.15
    }

    let cx = W / 2
    let cy = H / 2
    if (wm.position === 'tl') {
      cx = margin + boxW / 2
      cy = margin + boxH / 2
    } else if (wm.position === 'tr') {
      cx = W - margin - boxW / 2
      cy = margin + boxH / 2
    } else if (wm.position === 'bl') {
      cx = margin + boxW / 2
      cy = H - margin - boxH / 2
    } else if (wm.position === 'br') {
      cx = W - margin - boxW / 2
      cy = H - margin - boxH / 2
    }
    drawStamp(cx, cy)
    ctx.restore()
  }

  private drawMediaClip(
    ctx: CanvasRenderingContext2D,
    project: Project,
    assetMap: Map<string, Asset>,
    media: MediaStore,
    clip: Clip,
    siblings: Clip[],
    time: number,
    opts?: { skipTransitionIn?: boolean; skipTransitionOut?: boolean; skipOverlapAlpha?: boolean },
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
    const ts = transitionState(clip, local, W, H, {
      skipIn: opts?.skipTransitionIn,
      skipOut: opts?.skipTransitionOut,
    })
    const kf = clip.keyframes
    const kx = evaluateKeyframes(kf?.x, local, clip.x)
    const ky = evaluateKeyframes(kf?.y, local, clip.y)
    const kScale = evaluateKeyframes(kf?.scale, local, clip.scale)
    const kRotation = evaluateKeyframes(kf?.rotation, local, clip.rotation)
    const kOpacity = evaluateKeyframes(kf?.opacity, local, clip.opacity)
    const baseAlpha = opts?.skipOverlapAlpha
      ? clipAlpha(clip, [], time)
      : clipAlpha(clip, siblings, time)
    let alpha = baseAlpha * kOpacity * ts.alpha

    // Sarsıntı efektini kompozisyon aşamasında organik el kamerası hareketi olarak uygula.
    const effects = resolveAnimatedEffects(clip.effects, local)
    let shakeX = 0
    let shakeY = 0
    let shakeRot = 0
    for (const e of effects) {
      if (e.enabled && e.type === 'shake') {
        const amt = clamp(Number(effectParam(e, 'amount', 0.35)), 0, 1)
        const spd = clamp(Number(effectParam(e, 'speed', 1)), 0.1, 4)
        const rotAmt = clamp(Number(effectParam(e, 'rotation', 0.35)), 0, 1)
        const t = time * spd
        const nx = Math.sin(t * 11.3) * 0.55 + Math.cos(t * 23.7 + 1.1) * 0.3 + Math.sin(t * 41.1 + 2.4) * 0.15
        const ny = Math.cos(t * 13.1 + 0.7) * 0.55 + Math.sin(t * 27.3 + 2.0) * 0.3 + Math.cos(t * 37.9) * 0.15
        const nr = Math.sin(t * 9.7 + 1.5) * 0.65 + Math.cos(t * 19.3) * 0.35
        shakeX += nx * W * 0.032 * amt
        shakeY += ny * H * 0.032 * amt
        shakeRot += nr * 3.2 * amt * rotAmt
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

    const filter = buildFilter(clip, ts, effects)
    const shapeMask = clip.mask && clip.mask.shape !== 'none'
    const lut = clip.lutId ? getLut(clip.lutId) : undefined
    const needsLayer =
      clip.chroma.enabled ||
      effects.some((e) => e.enabled) ||
      clip.adjust.sharpness > 0.001 ||
      !!clip.colorGrade?.enabled ||
      !!shapeMask ||
      !!lut

    const totalScale = kScale * ts.scale

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(cx, cy)
    if (kRotation || ts.rotation || shakeRot) ctx.rotate(((kRotation + ts.rotation + shakeRot) * Math.PI) / 180)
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
      const scaleX = this.canvas.width / Math.max(1, W)
      const scaleY = this.canvas.height / Math.max(1, H)
      const lw = Math.max(2, Math.min(4096, Math.round(dw * totalScale * scaleX)))
      const lh = Math.max(2, Math.min(4096, Math.round(dh * totalScale * scaleY)))
      const lctx = this.ensureLayer(lw, lh)
      lctx.filter = filter
      try {
        lctx.drawImage(el, sx, sy, srcW, srcH, 0, 0, lw, lh)
      } catch {
        lctx.filter = 'none'
      }
      lctx.filter = 'none'
      paintColorOverlays(lctx, clip, lw, lh)

      const gpuRes = this.webgl.available
        ? this.webgl.processClipLayer(this.layer, lctx, lw, lh, {
            chroma: clip.chroma.enabled ? clip.chroma : undefined,
            effects,
            colorGrade: clip.colorGrade?.enabled ? clip.colorGrade : undefined,
            lut,
            lutAmount: clip.lutAmount ?? 1,
            time,
          })
        : { chromaDone: false, gpuEffectsDone: false, colorGradeDone: false, lutDone: false }

      if (clip.chroma.enabled && !gpuRes.chromaDone) {
        chromaKey(lctx, lw, lh, clip.chroma)
      }
      if (clip.colorGrade?.enabled && !gpuRes.colorGradeDone) {
        applyColorGradeCpu(lctx, lw, lh, clip.colorGrade)
      }
      const cpuEffects = gpuRes.gpuEffectsDone
        ? effects.filter((e) => e.enabled && !GPU_EFFECT_TYPES.has(e.type))
        : effects
      pixelEffects(lctx, lw, lh, cpuEffects, time)
      this.applyEffectOverlays(lctx, effects, lw, lh, time, gpuRes.gpuEffectsDone)
      if (lut && !gpuRes.lutDone) {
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
      const srcCanvas = ctx.canvas
      const cw = srcCanvas.width
      const ch = srcCanvas.height
      ctx.save()
      for (let i = 0; i < 8; i++) {
        const y = rnd() * H
        const hh = Math.max(2, rnd() * H * 0.05)
        const dx = (rnd() - 0.5) * W * 0.1 * ts.glitch
        ctx.globalAlpha = 0.55 * ts.glitch
        ctx.drawImage(srcCanvas, 0, (y / H) * ch, cw, (hh / H) * ch, dx, y, W, hh)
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

  private drawAdjustmentClip(
    ctx: CanvasRenderingContext2D,
    project: Project,
    clip: Clip,
    siblings: Clip[],
    time: number,
  ): void {
    const W = project.width
    const H = project.height
    const cw = this.canvas.width
    const ch = this.canvas.height
    if (cw < 1 || ch < 1) return

    const local = time - clip.start
    const ts = transitionState(clip, local, W, H)
    const kf = clip.keyframes
    const kOpacity = evaluateKeyframes(kf?.opacity, local, clip.opacity)
    const alpha = clipAlpha(clip, siblings, time) * kOpacity * ts.alpha
    if (alpha <= 0.002) return

    const effects = resolveAnimatedEffects(clip.effects, local)
    const filter = buildFilter(clip, ts, effects)
    const shapeMask = clip.mask && clip.mask.shape !== 'none'
    const lut = clip.lutId ? getLut(clip.lutId) : undefined

    const lw = Math.max(1, Math.min(4096, cw))
    const lh = Math.max(1, Math.min(4096, ch))
    const lctx = this.ensureLayer(lw, lh)
    lctx.filter = filter
    lctx.drawImage(this.canvas, 0, 0, cw, ch, 0, 0, lw, lh)
    lctx.filter = 'none'
    paintColorOverlays(lctx, clip, lw, lh)

    const gpuRes = this.webgl.available
      ? this.webgl.processClipLayer(this.layer, lctx, lw, lh, {
          effects,
          colorGrade: clip.colorGrade?.enabled ? clip.colorGrade : undefined,
          lut,
          lutAmount: clip.lutAmount ?? 1,
          time,
        })
      : { chromaDone: false, gpuEffectsDone: false, colorGradeDone: false, lutDone: false }

    if (clip.colorGrade?.enabled && !gpuRes.colorGradeDone) {
      applyColorGradeCpu(lctx, lw, lh, clip.colorGrade)
    }
    const cpuEffects = gpuRes.gpuEffectsDone
      ? effects.filter((e) => e.enabled && !GPU_EFFECT_TYPES.has(e.type))
      : effects
    pixelEffects(lctx, lw, lh, cpuEffects, time)
    this.applyEffectOverlays(lctx, effects, lw, lh, time, gpuRes.gpuEffectsDone)

    if (lut && !gpuRes.lutDone) {
      try {
        const image = lctx.getImageData(0, 0, lw, lh)
        applyLutToImageData(image, lut, clip.lutAmount ?? 1)
        lctx.putImageData(image, 0, 0)
      } catch (err) {
        console.warn('LUT uygulanamadı', err)
      }
    }
    if (shapeMask && clip.mask) {
      applyMaskToCanvas(lctx, this.layer, clip.mask, lw, lh)
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.globalCompositeOperation = compositeFor(clip.blendMode)
    ctx.translate(W / 2 + ts.tx, H / 2 + ts.ty)
    if (ts.rotation) ctx.rotate((ts.rotation * Math.PI) / 180)
    if (ts.scale !== 1) ctx.scale(ts.scale, ts.scale)
    applyClipMask(ctx, ts, W, H)
    ctx.filter = 'none'
    ctx.drawImage(this.layer, -W / 2, -H / 2, W, H)
    ctx.restore()
  }

  private applyEffectOverlays(
    ctx: CanvasRenderingContext2D,
    effects: ClipEffect[],
    w: number,
    h: number,
    time: number,
    skipGpu = false,
  ): void {
    for (const e of effects) {
      if (!e.enabled) continue
      if (skipGpu && GPU_EFFECT_TYPES.has(e.type)) continue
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
            0.55,
          )
          break
        case 'halation': {
          const spread = clamp(Number(effectParam(e, 'spread', 1.5)), 0.5, 5)
          paintGlow(
            ctx,
            w,
            h,
            amount,
            10 + spread * 9,
            '#ffb066',
            clamp(Number(effectParam(e, 'threshold', 0.7)), 0, 1),
          )
          break
        }
        case 'bloom':
          paintGlow(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'radius', 22)),
            '#ffffff',
            clamp(Number(effectParam(e, 'threshold', 0.45)), 0, 1),
          )
          break
        case 'bloomSoft':
          paintGlow(
            ctx,
            w,
            h,
            amount * 0.8,
            Number(effectParam(e, 'radius', 35)),
            '#fff4ea',
            clamp(Number(effectParam(e, 'threshold', 0.6)), 0, 1),
          )
          break
        case 'bloomIntense':
          paintGlow(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'radius', 50)),
            '#ffffff',
            clamp(Number(effectParam(e, 'threshold', 0.3)), 0, 1),
          )
          break
        case 'neon':
        case 'neonOutline':
          paintGlow(ctx, w, h, amount * 0.55, 16, String(effectParam(e, 'color', '#22d3ee')), 0.52)
          break
        case 'vignette': {
          paintVignette(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'size', 0.55)),
            String(effectParam(e, 'color', '#000000')),
            Number(effectParam(e, 'roundness', 0.5)),
          )
          break
        }
        case 'vignetteColor': {
          paintVignette(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'size', 0.55)),
            String(effectParam(e, 'color', '#1a0a0a')),
            0.5,
          )
          break
        }
        case 'anamorphicFlare': {
          const fx = clamp(Number(effectParam(e, 'x', 0.5)), 0, 1) * w
          const fy = clamp(Number(effectParam(e, 'y', 0.35)), 0, 1) * h
          const widthScale = clamp(Number(effectParam(e, 'width', 1.2)), 0.3, 4)
          const [cr, cg, cb] = hexToRgb(String(effectParam(e, 'color', '#38bdf8')))
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          // Yatay sinema anamorfik çizgisi
          const streakH = Math.max(4, h * 0.045 * widthScale)
          const horiz = ctx.createLinearGradient(0, fy, w, fy)
          horiz.addColorStop(0, `rgba(${cr},${cg},${cb},0)`)
          horiz.addColorStop(Math.max(0.02, (fx / w) - 0.35), `rgba(${cr},${cg},${cb},${(0.22 * amount).toFixed(3)})`)
          horiz.addColorStop(clamp(fx / w, 0.05, 0.95), `rgba(255,255,255,${(0.75 * amount).toFixed(3)})`)
          horiz.addColorStop(Math.min(0.98, (fx / w) + 0.35), `rgba(${cr},${cg},${cb},${(0.22 * amount).toFixed(3)})`)
          horiz.addColorStop(1, `rgba(${cr},${cg},${cb},0)`)
          ctx.fillStyle = horiz
          ctx.save()
          ctx.translate(0, fy)
          ctx.scale(1, streakH / (h * 0.14))
          const vertMask = ctx.createRadialGradient(fx, 0, 1, fx, 0, w * 0.55)
          vertMask.addColorStop(0, `rgba(255,255,255,${(0.85 * amount).toFixed(3)})`)
          vertMask.addColorStop(0.25, `rgba(${cr},${cg},${cb},${(0.45 * amount).toFixed(3)})`)
          vertMask.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = vertMask
          ctx.fillRect(0, -h * 0.08, w, h * 0.16)
          ctx.restore()
          // Çekirdek parlama
          const core = ctx.createRadialGradient(fx, fy, 0, fx, fy, Math.min(w, h) * 0.22)
          core.addColorStop(0, `rgba(255,255,255,${(0.9 * amount).toFixed(3)})`)
          core.addColorStop(0.25, `rgba(${cr},${cg},${cb},${(0.45 * amount).toFixed(3)})`)
          core.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = core
          ctx.fillRect(0, 0, w, h)
          // İnce yatay çizgi
          ctx.fillStyle = horiz
          ctx.fillRect(0, fy - Math.max(1, streakH * 0.08), w, Math.max(2, streakH * 0.16))
          ctx.restore()
          break
        }
        case 'lensFlare': {
          const fx = clamp(Number(effectParam(e, 'x', 0.25)), 0, 1) * w
          const fy = clamp(Number(effectParam(e, 'y', 0.22)), 0, 1) * h
          const hue = Number(effectParam(e, 'hue', 36))
          const streaks = Math.max(0, Math.round(Number(effectParam(e, 'streaks', 6))))
          const diag = Math.hypot(w, h)
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          // Ana güneş çekirdeği
          const core = ctx.createRadialGradient(fx, fy, 0, fx, fy, diag * 0.28)
          core.addColorStop(0, `hsla(${hue}, 90%, 92%, ${(0.85 * amount).toFixed(3)})`)
          core.addColorStop(0.18, `hsla(${hue}, 95%, 65%, ${(0.45 * amount).toFixed(3)})`)
          core.addColorStop(0.55, `hsla(${(hue + 25) % 360}, 85%, 50%, ${(0.12 * amount).toFixed(3)})`)
          core.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = core
          ctx.fillRect(0, 0, w, h)
          // Starburst ışınları
          if (streaks > 0) {
            ctx.save()
            ctx.translate(fx, fy)
            for (let i = 0; i < streaks; i++) {
              const ang = (i / streaks) * Math.PI
              ctx.save()
              ctx.rotate(ang)
              const rg = ctx.createLinearGradient(-diag * 0.22, 0, diag * 0.22, 0)
              rg.addColorStop(0, 'rgba(255,255,255,0)')
              rg.addColorStop(0.5, `hsla(${hue}, 90%, 80%, ${(0.35 * amount).toFixed(3)})`)
              rg.addColorStop(1, 'rgba(255,255,255,0)')
              ctx.fillStyle = rg
              ctx.fillRect(-diag * 0.22, -1.5, diag * 0.44, 3)
              ctx.restore()
            }
            ctx.restore()
          }
          // Optik eksen boyunca iris hayaletleri (aperture ghosts)
          const dx = w * 0.5 - fx
          const dy = h * 0.5 - fy
          const ghosts = [
            { t: 0.45, r: 0.035, h: (hue + 140) % 360, a: 0.22 },
            { t: 0.85, r: 0.065, h: (hue + 190) % 360, a: 0.16 },
            { t: 1.25, r: 0.028, h: (hue + 40) % 360, a: 0.25 },
            { t: 1.65, r: 0.09, h: (hue + 220) % 360, a: 0.14 },
            { t: 2.05, r: 0.045, h: (hue + 90) % 360, a: 0.18 },
          ]
          for (const g of ghosts) {
            const gx = fx + dx * g.t
            const gy = fy + dy * g.t
            const gr = diag * g.r
            const gg = ctx.createRadialGradient(gx, gy, gr * 0.1, gx, gy, gr)
            gg.addColorStop(0, `hsla(${g.h}, 85%, 65%, ${(g.a * 0.4 * amount).toFixed(3)})`)
            gg.addColorStop(0.78, `hsla(${g.h}, 90%, 60%, ${(g.a * amount).toFixed(3)})`)
            gg.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = gg
            ctx.beginPath()
            ctx.arc(gx, gy, gr, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.restore()
          break
        }
        case 'godRays': {
          const sx = clamp(Number(effectParam(e, 'x', 0.5)), 0, 1) * w
          const sy = clamp(Number(effectParam(e, 'y', 0.15)), 0, 1) * h
          const hue = Number(effectParam(e, 'hue', 40))
          const diag = Math.hypot(w, h) * 1.2
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.translate(sx, sy)
          const rayCount = 11
          for (let i = 0; i < rayCount; i++) {
            const ang = (i / rayCount) * Math.PI * 2 + Math.sin(i * 2.1) * 0.12
            const spread = 0.06 + (i % 3) * 0.035
            const alphaRay = (0.14 + (i % 2) * 0.08) * amount
            const rg = ctx.createRadialGradient(0, 0, 0, 0, 0, diag)
            rg.addColorStop(0, `hsla(${hue}, 90%, 82%, ${alphaRay.toFixed(3)})`)
            rg.addColorStop(0.45, `hsla(${hue}, 85%, 68%, ${(alphaRay * 0.45).toFixed(3)})`)
            rg.addColorStop(1, 'rgba(0,0,0,0)')
            ctx.fillStyle = rg
            ctx.beginPath()
            ctx.moveTo(0, 0)
            ctx.arc(0, 0, diag, ang - spread, ang + spread)
            ctx.closePath()
            ctx.fill()
          }
          ctx.restore()
          break
        }
        case 'lightLeak':
        case 'lightLeakMulti': {
          const pos = clamp(Number(effectParam(e, 'position', 0.2)), 0, 1)
          const hue = Number(effectParam(e, 'hue', 28))
          const lx = pos * w
          const ly = h * 0.15
          const diag = Math.hypot(w, h)
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          const g1 = ctx.createRadialGradient(lx, ly, 0, lx, ly, diag * 0.85)
          g1.addColorStop(0, `hsla(${hue}, 96%, 64%, ${(0.52 * amount).toFixed(3)})`)
          g1.addColorStop(0.38, `hsla(${(hue + 28) % 360}, 92%, 55%, ${(0.22 * amount).toFixed(3)})`)
          g1.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = g1
          ctx.fillRect(0, 0, w, h)
          const g2 = ctx.createRadialGradient(w - lx * 0.6, h * 0.85, 0, w - lx * 0.6, h * 0.85, diag * 0.65)
          g2.addColorStop(0, `hsla(${(hue + 52) % 360}, 90%, 58%, ${(0.28 * amount).toFixed(3)})`)
          g2.addColorStop(1, 'rgba(0,0,0,0)')
          ctx.fillStyle = g2
          ctx.fillRect(0, 0, w, h)
          ctx.restore()
          break
        }
        case 'motionBlur': {
          const amt = clamp(Number(effectParam(e, 'amount', 14)), 0, 60)
          if (amt < 0.5) break
          const rad = (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180
          const dx = Math.cos(rad) * amt
          const dy = Math.sin(rad) * amt
          this.copyToScratch(this.layer, w, h)
          const taps = 8
          ctx.save()
          ctx.globalAlpha = 1 / (taps + 1)
          for (let i = 1; i <= taps; i++) {
            const frac = (i / taps - 0.5) * 2
            ctx.drawImage(this.scratch, dx * frac, dy * frac, w, h)
          }
          ctx.restore()
          break
        }
        case 'radialBlur': {
          const amt = clamp(Number(effectParam(e, 'amount', 0.5)), 0, 1)
          if (amt < 0.01) break
          const cx = clamp(Number(effectParam(e, 'x', 0.5)), 0, 1) * w
          const cy = clamp(Number(effectParam(e, 'y', 0.5)), 0, 1) * h
          this.copyToScratch(this.layer, w, h)
          const taps = 7
          ctx.save()
          for (let i = 1; i <= taps; i++) {
            const s = 1 + (i / taps) * amt * 0.16
            ctx.globalAlpha = 0.22 * (1 - i / (taps + 2))
            ctx.save()
            ctx.translate(cx, cy)
            ctx.scale(s, s)
            ctx.translate(-cx, -cy)
            ctx.drawImage(this.scratch, 0, 0, w, h)
            ctx.restore()
          }
          ctx.restore()
          break
        }
        case 'tiltShift': {
          const blurPx = clamp(Number(effectParam(e, 'amount', 10)), 0.5, 30)
          const pos = clamp(Number(effectParam(e, 'position', 0.5)), 0.05, 0.95)
          const band = clamp(Number(effectParam(e, 'band', 0.24)), 0.05, 0.8)
          // Scratch üzerine bulanık kopyayı al ve odak maskesiyle birleştir
          const sctx = this.scratchCtx
          this.scratch.width = w
          this.scratch.height = h
          sctx.save()
          sctx.filter = `blur(${blurPx.toFixed(1)}px)`
          sctx.drawImage(this.layer, 0, 0, w, h)
          sctx.filter = 'none'
          sctx.globalCompositeOperation = 'destination-out'
          const topEdge = clamp(pos - band * 0.5, 0, 1)
          const botEdge = clamp(pos + band * 0.5, 0, 1)
          const feather = 0.16
          const grad = sctx.createLinearGradient(0, 0, 0, h)
          grad.addColorStop(0, 'rgba(0,0,0,0)')
          grad.addColorStop(clamp(topEdge - feather, 0, 1), 'rgba(0,0,0,0)')
          grad.addColorStop(topEdge, 'rgba(0,0,0,1)')
          grad.addColorStop(botEdge, 'rgba(0,0,0,1)')
          grad.addColorStop(clamp(botEdge + feather, 0, 1), 'rgba(0,0,0,0)')
          grad.addColorStop(1, 'rgba(0,0,0,0)')
          sctx.fillStyle = grad
          sctx.fillRect(0, 0, w, h)
          sctx.restore()
          ctx.drawImage(this.scratch, 0, 0, w, h)
          break
        }
        case 'dream': {
          // Orton Effect: net taban üzerine bulanık ve parlak kopyayı screen ile karıştır
          this.scratch.width = w
          this.scratch.height = h
          const sctx = this.scratchCtx
          sctx.save()
          sctx.filter = `blur(${(6 + amount * 14).toFixed(1)}px) brightness(${(1.08 + amount * 0.2).toFixed(2)}) saturate(1.2)`
          sctx.drawImage(this.layer, 0, 0, w, h)
          sctx.restore()
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = amount * 0.58
          ctx.drawImage(this.scratch, 0, 0, w, h)
          ctx.restore()
          break
        }
        case 'kaleidoscope': {
          const segs = Math.max(4, Math.round(Number(effectParam(e, 'segments', 6)) / 2) * 2)
          const baseAng = (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180
          this.copyToScratch(this.layer, w, h)
          const cx = w * 0.5
          const cy = h * 0.5
          const r = Math.hypot(cx, cy)
          const step = (Math.PI * 2) / segs
          ctx.save()
          ctx.clearRect(0, 0, w, h)
          for (let i = 0; i < segs; i++) {
            ctx.save()
            ctx.translate(cx, cy)
            ctx.rotate(baseAng + i * step)
            if (i % 2 === 1) ctx.scale(1, -1)
            ctx.beginPath()
            ctx.moveTo(0, 0)
            ctx.arc(0, 0, r, -step * 0.52, step * 0.52)
            ctx.closePath()
            ctx.clip()
            ctx.rotate(-baseAng)
            ctx.drawImage(this.scratch, -cx, -cy, w, h)
            ctx.restore()
          }
          ctx.restore()
          break
        }
        case 'halftone': {
          const cell = Math.max(4, Math.round(Number(effectParam(e, 'size', 8))))
          const mix = clamp(amount, 0, 1)
          if (mix < 0.01) break
          let img: ImageData
          try {
            img = ctx.getImageData(0, 0, w, h)
          } catch {
            break
          }
          const d = img.data
          this.copyToScratch(this.layer, w, h)
          ctx.save()
          ctx.globalAlpha = mix
          ctx.fillStyle = '#0b0d12'
          ctx.fillRect(0, 0, w, h)
          for (let y = Math.floor(cell / 2); y < h; y += cell) {
            for (let x = Math.floor(cell / 2); x < w; x += cell) {
              const i = (y * w + x) * 4
              const r = d[i]
              const g = d[i + 1]
              const b = d[i + 2]
              const luma = (r * LUMA_R + g * LUMA_G + b * LUMA_B) / 255
              const rad = (cell * 0.52) * Math.sqrt(luma)
              if (rad > 0.35) {
                ctx.fillStyle = `rgb(${r},${g},${b})`
                ctx.beginPath()
                ctx.arc(x, y, rad, 0, Math.PI * 2)
                ctx.fill()
              }
            }
          }
          ctx.restore()
          break
        }
        case 'grain':
        case 'grainFine':
        case 'grainHeavy':
        case 'grainColor':
          paintGrain(ctx, w, h, amount, Number(effectParam(e, 'size', 2)), Math.floor(time * 12))
          break
        case 'oldFilm': {
          const rnd = seeded(Math.floor(time * 12) + 3)
          // Hafif pozlama titreşimi (flicker)
          const flicker = 0.94 + rnd() * 0.12
          ctx.save()
          ctx.globalCompositeOperation = 'multiply'
          ctx.fillStyle = `rgba(245, 232, 205, ${(0.28 * amount * flicker).toFixed(3)})`
          ctx.fillRect(0, 0, w, h)
          ctx.restore()
          paintOverlay(ctx, 'film', amount * 0.85, w, h)
          paintVignette(ctx, w, h, amount * 0.55, 0.52, '#140e07', 0.45)
          paintGrain(ctx, w, h, amount * 0.8, 2.5, Math.floor(time * 16))
          paintDust(ctx, w, h, amount * 0.65, Math.round(45 * amount + 10), time)
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.fillStyle = `rgba(255,248,230,${(0.14 * amount).toFixed(3)})`
          const scratches = 2 + Math.floor(rnd() * 3)
          for (let i = 0; i < scratches; i++) {
            const x = rnd() * w
            ctx.fillRect(x, 0, Math.max(1, rnd() * 1.8), h)
          }
          ctx.restore()
          break
        }
        case 'scanlines':
        case 'scanlinesColor':
          paintScanlines(ctx, w, h, amount, Number(effectParam(e, 'spacing', 5)))
          break
        case 'vhs':
        case 'vhsHeavy': {
          const jitter = clamp(Number(effectParam(e, 'jitter', 0.5)), 0, 1)
          const rnd = seeded(Math.floor(time * 24) + 19)
          this.copyToScratch(this.layer, w, h)
          // Yatay chroma bleed (hafif sola/sağa kırmızı-mavi sızma)
          const chromaShift = Math.max(2, Math.round(w * 0.006 * amount))
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = 0.24 * amount
          ctx.drawImage(this.scratch, -chromaShift, 0, w, h)
          ctx.drawImage(this.scratch, chromaShift, 0, w, h)
          ctx.restore()
          // Tracking kayma bandı (aşağı doğru kayan VHS kafa bozulması)
          if (jitter > 0.02) {
            const bandY = ((time * 0.18) % 1) * h
            const bandH = Math.max(8, h * 0.08)
            ctx.save()
            for (let s = 0; s < 6; s++) {
              const sy = (bandY + (s / 6) * bandH) % h
              const sh = Math.max(2, bandH / 6)
              const dx = Math.sin(s * 1.3 + time * 30) * w * 0.028 * jitter * amount
              ctx.drawImage(this.scratch, 0, sy, w, sh, dx, sy, w, sh)
            }
            ctx.restore()
          }
          // Alt kenar kaset paraziti
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.fillStyle = `rgba(210,235,255,${(0.28 * amount).toFixed(3)})`
          for (let i = 0; i < 12; i++) {
            const x = rnd() * w
            const y = h - rnd() * Math.max(8, h * 0.035)
            ctx.fillRect(x, y, 8 + rnd() * 36, 1.5)
          }
          ctx.restore()
          paintScanlines(ctx, w, h, amount * 0.65, 4)
          paintGrain(ctx, w, h, amount * 0.45, 2, Math.floor(time * 20))
          break
        }
        case 'bokehOverlay':
        case 'bokehWarm':
          paintBokeh(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'count', 18)),
            Number(effectParam(e, 'hue', e.type === 'bokehWarm' ? 32 : 205)),
            time,
          )
          break
        case 'dustOverlay':
          paintDust(ctx, w, h, amount, Number(effectParam(e, 'count', 80)), time)
          break
        case 'scratchesOverlay':
          paintScratches(ctx, w, h, amount, Number(effectParam(e, 'count', 5)), time)
          break
        case 'filmBurnEffect':
          paintFilmBurn(
            ctx,
            w,
            h,
            amount,
            Number(effectParam(e, 'intensity', 0.8)),
            time,
          )
          break
        case 'vhsStatic':
          paintVhsStatic(ctx, w, h, amount, time)
          paintScanlines(ctx, w, h, amount * 0.5, 4)
          break
        case 'glitchBands':
          paintGlitchBands(ctx, w, h, amount, Number(effectParam(e, 'bands', 8)), time)
          break
        case 'lightLeakBokeh':
          paintLightLeak(ctx, w, h, amount, Number(effectParam(e, 'hue', 38)))
          paintBokeh(ctx, w, h, amount * 0.7, 14, Number(effectParam(e, 'hue', 210)), time)
          break
        case 'dreamBloom':
          paintGlow(ctx, w, h, amount * 0.55, Number(effectParam(e, 'radius', 26)), '#ffe9f7')
          paintDust(ctx, w, h, amount * 0.5, 40, time)
          break
        case 'vhsChroma': {
          const offset = Math.max(1, Math.round(Number(effectParam(e, 'offset', 4)) * amount))
          const tmp = this.copyToScratch(this.layer, w, h)
          ctx.save()
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = 0.4
          ctx.drawImage(this.scratch, -offset, 0, w, h)
          ctx.globalAlpha = 0.3
          ctx.drawImage(this.scratch, offset, 0, w, h)
          ctx.restore()
          break
        }
        case 'neonFrame': {
          const thick = Math.max(2, Number(effectParam(e, 'thickness', 6)))
          ctx.save()
          ctx.globalCompositeOperation = 'screen'
          ctx.strokeStyle = String(effectParam(e, 'color', '#22d3ee'))
          ctx.globalAlpha = amount * 0.8
          ctx.lineWidth = thick
          ctx.strokeRect(thick / 2, thick / 2, w - thick, h - thick)
          ctx.restore()
          break
        }
        case 'strobe': {
          const speed = Math.max(1, Number(effectParam(e, 'speed', 8)))
          const flicker = 0.5 + 0.5 * Math.sin(time * speed * Math.PI * 2)
          if (flicker > 0.6) {
            ctx.save()
            ctx.globalCompositeOperation = 'screen'
            ctx.globalAlpha = amount * (flicker - 0.6) * 1.5
            ctx.fillStyle = '#ffffff'
            ctx.fillRect(0, 0, w, h)
            ctx.restore()
          }
          break
        }
        case 'pixelate':
        case 'mosaic':
        case 'pixelateRect': {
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
        case 'glitch':
        case 'glitchBlocks':
        case 'glitchRGB':
        case 'glitchSlice': {
          const bands = Math.max(2, Math.round(Number(effectParam(e, 'bands', 12))))
          const rnd = seeded(Math.floor(time * 18) + 11)
          this.copyToScratch(this.layer, w, h)
          ctx.save()
          for (let i = 0; i < bands; i++) {
            const y = rnd() * h
            const hh = Math.max(2, rnd() * h * 0.055)
            const dx = (rnd() - 0.5) * w * 0.11 * amount
            ctx.drawImage(this.scratch, 0, y, w, hh, dx, y, w, hh)
          }
          // RGB kanal kayması
          const shift = Math.max(2, Math.round(w * 0.015 * amount))
          ctx.globalCompositeOperation = 'lighter'
          ctx.globalAlpha = 0.35 * amount
          ctx.drawImage(this.scratch, -shift, 0, w, h)
          ctx.drawImage(this.scratch, shift, 0, w, h)
          ctx.globalCompositeOperation = 'screen'
          ctx.globalAlpha = amount * 0.28
          ctx.fillStyle = rnd() > 0.5 ? '#ff2d95' : '#22d3ee'
          ctx.fillRect(rnd() * w * 0.4, rnd() * h, w * (0.2 + rnd() * 0.5), Math.max(2, rnd() * h * 0.025))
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
    case 'slideInUp':
      state.ty += (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideDown':
    case 'slideInDown':
      state.ty -= (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideLeft':
    case 'slideInLeft':
    case 'slideOutLeft':
      state.tx += (1 - p) * fontSize * 2.2
      state.alpha *= p
      break
    case 'slideRight':
    case 'slideInRight':
    case 'slideOutRight':
      state.tx -= (1 - p) * fontSize * 2.2
      state.alpha *= p
      break
    case 'slideOutUp':
      state.ty -= (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideOutDown':
      state.ty += (1 - p) * fontSize * 0.9
      state.alpha *= p
      break
    case 'slideUpFade':
    case 'fadeInUp':
      state.ty += (1 - p) * fontSize * 1.4
      state.alpha *= p
      break
    case 'slideDownFade':
    case 'fadeInDown':
      state.ty -= (1 - p) * fontSize * 1.4
      state.alpha *= p
      break
    case 'slideLeftFade':
    case 'fadeInLeft':
      state.tx += (1 - p) * fontSize * 2.6
      state.alpha *= p
      break
    case 'slideRightFade':
    case 'fadeInRight':
      state.tx -= (1 - p) * fontSize * 2.6
      state.alpha *= p
      break
    case 'fadeOutUp':
      state.ty -= (1 - p) * fontSize * 1.4
      state.alpha *= p
      break
    case 'fadeOutDown':
      state.ty += (1 - p) * fontSize * 1.4
      state.alpha *= p
      break
    case 'fadeOutLeft':
      state.tx -= (1 - p) * fontSize * 2.6
      state.alpha *= p
      break
    case 'fadeOutRight':
      state.tx += (1 - p) * fontSize * 2.6
      state.alpha *= p
      break
    case 'pop':
    case 'scale':
    case 'zoom':
      state.scale *= 0.7 + 0.3 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 1.8)
      break
    case 'zoomFade':
    case 'zoomInCenter':
      state.scale *= 0.55 + 0.45 * easeOutCubic(p)
      state.alpha *= p
      break
    case 'zoomOutCenter':
      state.scale *= 1 + 0.45 * (1 - p)
      state.alpha *= p
      break
    case 'zoomInUp':
    case 'zoomInDown':
    case 'zoomInLeft':
    case 'zoomInRight':
      state.scale *= 0.5 + 0.5 * easeOutCubic(p)
      state.alpha *= p
      if (kind === 'zoomInUp') state.ty += (1 - p) * fontSize * 0.8
      if (kind === 'zoomInDown') state.ty -= (1 - p) * fontSize * 0.8
      if (kind === 'zoomInLeft') state.tx += (1 - p) * fontSize
      if (kind === 'zoomInRight') state.tx -= (1 - p) * fontSize
      break
    case 'zoomOutUp':
    case 'zoomOutDown':
    case 'zoomOutLeft':
    case 'zoomOutRight':
      state.scale *= 1 + 0.5 * (1 - p)
      state.alpha *= p
      if (kind === 'zoomOutUp') state.ty -= (1 - p) * fontSize * 0.8
      if (kind === 'zoomOutDown') state.ty += (1 - p) * fontSize * 0.8
      if (kind === 'zoomOutLeft') state.tx -= (1 - p) * fontSize
      if (kind === 'zoomOutRight') state.tx += (1 - p) * fontSize
      break
    case 'blur':
    case 'blurIn':
    case 'blurOut':
      state.blur += (1 - p) * 18
      state.alpha *= p
      break
    case 'bounce':
      state.scale *= 0.55 + 0.45 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'bounceIn':
    case 'bounceInUp':
    case 'bounceInDown':
    case 'bounceInLeft':
    case 'bounceInRight':
      state.scale *= 0.3 + 0.7 * easeOutBounce(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'bounceOut':
    case 'bounceOutUp':
    case 'bounceOutDown':
    case 'bounceOutLeft':
    case 'bounceOutRight':
      state.scale *= 0.4 + 0.6 * easeOutBounce(p)
      state.alpha *= p
      break
    case 'elastic':
      state.scale *= 0.2 + 0.8 * easeOutElastic(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'neon':
      state.neon = Math.max(state.neon, p)
      state.alpha *= p
      break
    case 'flip':
    case 'flipX':
    case 'flipInX':
    case 'flipOutX':
      state.rotation += (1 - p) * 80
      state.scale *= 0.3 + 0.7 * p
      state.alpha *= p
      break
    case 'flipY':
    case 'flipInY':
    case 'flipOutY':
      state.rotation -= (1 - p) * 80
      state.scale *= 0.3 + 0.7 * p
      state.alpha *= p
      break
    case 'rotate':
    case 'rotateIn':
    case 'rotateOut':
      state.rotation += (1 - p) * 180
      state.alpha *= p
      break
    case 'rotateInUpLeft':
    case 'rotateOutDownRight':
      state.rotation += (1 - p) * 90
      state.tx += (1 - p) * fontSize * 0.8
      state.ty -= (1 - p) * fontSize * 0.8
      state.alpha *= p
      break
    case 'rotateInUpRight':
    case 'rotateOutDownLeft':
      state.rotation -= (1 - p) * 90
      state.tx -= (1 - p) * fontSize * 0.8
      state.ty -= (1 - p) * fontSize * 0.8
      state.alpha *= p
      break
    case 'rotateInDownLeft':
    case 'rotateOutUpRight':
      state.rotation += (1 - p) * 90
      state.tx += (1 - p) * fontSize * 0.8
      state.ty += (1 - p) * fontSize * 0.8
      state.alpha *= p
      break
    case 'rotateInDownRight':
    case 'rotateOutUpLeft':
      state.rotation -= (1 - p) * 90
      state.tx -= (1 - p) * fontSize * 0.8
      state.ty += (1 - p) * fontSize * 0.8
      state.alpha *= p
      break
    case 'hinge':
    case 'hingeIn':
    case 'hingeOut':
      state.rotation += (1 - p) * 35
      state.ty -= (1 - p) * fontSize * 0.3
      state.alpha *= p
      break
    case 'jackIn':
    case 'jackInBox':
      state.rotation += (1 - p) * 30
      state.scale *= 0.2 + 0.8 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'rollIn':
    case 'rollInLeft':
    case 'rollOutRight':
      state.rotation += (1 - p) * 120
      state.tx += (1 - p) * fontSize * 2
      state.alpha *= p
      break
    case 'rollOut':
    case 'rollInRight':
    case 'rollOutLeft':
      state.rotation -= (1 - p) * 120
      state.tx -= (1 - p) * fontSize * 2
      state.alpha *= p
      break
    case 'lightSpeed':
      state.tx += (1 - p) * fontSize * 3
      state.rotation += (1 - p) * 12
      state.alpha *= p
      break
    case 'perspectiveLeft':
    case 'perspectiveRight':
      state.rotation += (kind === 'perspectiveLeft' ? 1 : -1) * (1 - p) * 45
      state.tx += (kind === 'perspectiveLeft' ? 1 : -1) * (1 - p) * fontSize * 1.2
      state.alpha *= p
      break
    case 'perspectiveUp':
    case 'perspectiveDown':
      state.rotation += (kind === 'perspectiveUp' ? -1 : 1) * (1 - p) * 35
      state.ty += (kind === 'perspectiveUp' ? 1 : -1) * (1 - p) * fontSize
      state.alpha *= p
      break
    case 'swing':
    case 'wobble':
      state.rotation += Math.sin((1 - p) * Math.PI * 3) * 12
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'shake':
      state.tx += Math.sin(p * Math.PI * 8) * fontSize * 0.06
      state.alpha *= p
      break
    case 'pulse':
    case 'heartbeat':
      state.scale *= 0.9 + 0.1 * Math.sin(p * Math.PI * 2)
      state.alpha *= p
      break
    case 'karaoke':
    case 'karaokePop':
    case 'karaokeSlide':
    case 'karaokeFade':
    case 'karaokeScale':
    case 'karaokeBounce':
      state.alpha *= p
      if (kind === 'karaokeScale' || kind === 'karaokePop') state.scale *= 0.92 + 0.08 * p
      break
    case 'calloutPop':
      state.scale *= 0.55 + 0.45 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'calloutSlide':
      state.tx += (1 - p) * fontSize * 2.4
      state.alpha *= Math.min(1, p * 1.8)
      break
    case 'calloutLine':
      state.ty += (1 - p) * fontSize * 0.7
      state.scale *= 0.92 + 0.08 * p
      state.alpha *= p
      break
    case 'lowerThirdSlide':
      state.tx += -(1 - p) * fontSize * 3
      state.alpha *= Math.min(1, p * 2)
      break
    case 'socialPop':
      state.scale *= 0.3 + 0.7 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 2.2)
      break
    case 'subscribePop':
      state.scale *= 0.55 + 0.45 * easeOutElastic(p)
      state.rotation += (1 - p) * 0.12
      state.alpha *= Math.min(1, p * 2)
      break
    case 'storyRise':
      state.ty += (1 - p) * fontSize * 1.8
      state.scale *= 0.9 + 0.1 * p
      state.blur += (1 - p) * 6
      state.alpha *= p
      break
    case 'glitchText':
    case 'typeGlitchIn':
      state.tx += Math.sin(p * Math.PI * 22) * fontSize * 0.08 * (1 - p)
      state.blur += (1 - p) * 4
      state.alpha *= Math.min(1, p * 1.8)
      break
    case 'glitchTextFast':
    case 'typeGlitchOut':
      state.tx += Math.sin(p * Math.PI * 40) * fontSize * 0.12 * (1 - p)
      state.alpha *= Math.min(1, p * 2.4)
      break
    case 'elasticSnap':
      state.scale *= 0.4 + 0.6 * easeOutElastic(p)
      state.alpha *= Math.min(1, p * 2)
      break
    case 'kineticStack':
      state.ty += (1 - p) * fontSize * 1.2
      state.scale *= 0.8 + 0.2 * easeOutBack(p)
      state.alpha *= p
      break
    case 'typographySplit':
      state.tx += (1 - p) * fontSize * 1.6
      state.scale *= 0.94 + 0.06 * p
      state.alpha *= p
      break
    case 'titleReveal':
      state.scale *= 0.7 + 0.3 * easeOutBack(p)
      state.alpha *= Math.min(1, p * 1.6)
      break
    case 'titleWipe':
      state.tx += -(1 - p) * fontSize * 2.8
      state.alpha *= Math.min(1, p * 1.5)
      break
    case 'bokehReveal':
      state.blur += (1 - p) * 14
      state.scale *= 0.9 + 0.1 * p
      state.alpha *= p
      break
    case 'burnIn':
      state.alpha *= Math.min(1, p * 1.3)
      state.scale *= 0.9 + 0.1 * p
      state.neon += Math.max(0, 1 - p)
      break
    case 'filmTitle':
      state.scale *= 0.85 + 0.15 * p
      state.alpha *= Math.min(1, p * 1.2)
      state.blur += (1 - p) * 3
      break
    case 'stomp':
      state.scale *= 1.7 - 0.7 * easeOutBounce(p)
      state.alpha *= Math.min(1, p * 2.4)
      break
    case 'waveReveal':
      state.ty += (1 - p) * fontSize * 1.1
      state.rotation += Math.sin(p * Math.PI * 3) * 0.05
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
  for (const clip of project.clips) {
    if (
      (clip.type !== 'video' && clip.type !== 'image') ||
      clip.transitionIn.kind === 'none' ||
      clip.transitionIn.duration <= 0.001
    ) {
      continue
    }
    const local = time - clip.start
    if (local < 0 || local >= clip.transitionIn.duration) continue
    const trackVideos = project.clips
      .filter((c) => c.trackId === clip.trackId && c.type === 'video' && c.assetId)
      .sort((a, b) => a.start - b.start)
    for (let i = trackVideos.length - 1; i >= 0; i--) {
      const cand = trackVideos[i]
      if (cand.id === clip.id || cand.start >= clip.start - 1e-6) continue
      const candEnd = cand.start + cand.duration
      if (Math.abs(candEnd - clip.start) < 0.08) {
        if (cand.assetId && !used.has(cand.assetId)) {
          const v = media.video(cand.assetId)
          if (v) {
            used.add(cand.assetId)
            if (!v.paused) v.pause()
            const src = sourceTimeAt(cand, cand.start + Math.max(0, cand.duration - 0.001))
            jobs.push(seekVideo(v, src))
          }
        }
        break
      }
    }
  }
  media.pauseInactive(used)
  await Promise.all(jobs)
}

export function playMediaAt(
  media: MediaStore,
  project: Project,
  assets: Asset[],
  time: number,
  globalRate = 1,
): void {
  const assetMap = new Map(assets.map((a) => [a.id, a]))
  const used = new Set<string>()
  const reverse = globalRate < 0
  for (const clip of project.clips) {
    if (clip.type !== 'video' || !clip.assetId) continue
    const asset = assetMap.get(clip.assetId)
    if (!asset) continue
    const v = media.video(asset.id)
    if (!v) continue
    if (time < clip.start || time >= clip.start + clip.duration) continue
    used.add(asset.id)
    const src = sourceTimeAt(clip, time)
    if (reverse) {
      if (!v.paused) v.pause()
      if (Math.abs(v.currentTime - src) > 0.04) {
        try {
          v.currentTime = src
        } catch {}
      }
      continue
    }
    const targetRate = clamp(playbackRateAt(clip, time) * Math.max(0.0625, globalRate), 0.0625, 16)
    if (Math.abs(v.playbackRate - targetRate) > 0.01) {
      v.playbackRate = targetRate
    }
    if (Math.abs(v.currentTime - src) > 0.28) {
      try {
        v.currentTime = src
      } catch {}
    }
    if (v.paused) void v.play().catch(() => {})
  }
  media.pauseInactive(used)
}
