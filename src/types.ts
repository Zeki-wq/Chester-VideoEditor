import type { ClipKeyframes } from './lib/keyframes'
import type { MaskConfig } from './lib/masks'
import type { SpeedPoint } from './lib/speedRamp'

export type AssetKind = 'video' | 'audio' | 'image'
export type TrackType = 'video' | 'audio' | 'text'
export type ClipType = 'video' | 'image' | 'audio' | 'text'
export type Tool = 'select' | 'razor'

/** Renk filtreleri artık yerleşik + dışarıdan yüklenen paketlerden gelebilir. */
export type FilterId = string

export type TextAnimation =
  | 'none'
  | 'fade'
  | 'slideUp'
  | 'slideDown'
  | 'slideLeft'
  | 'slideRight'
  | 'pop'
  | 'typewriter'
  | 'blur'
  | 'bounce'
  | 'wave'
  | 'neon'

export type TextAlign = 'left' | 'center' | 'right'

export type TransitionKind =
  | 'none'
  | 'fade'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'wipeLeft'
  | 'wipeRight'
  | 'wipeUp'
  | 'wipeDown'
  | 'zoomIn'
  | 'zoomOut'
  | 'blur'
  | 'circle'
  | 'spin'
  | 'dissolve'
  | 'whipLeft'
  | 'whipRight'
  | 'flashWhite'
  | 'flashBlack'
  | 'glitchCut'
  | 'lightLeak'
  | 'crossZoom'
  | 'lumaFade'
  | 'filmRoll'

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'soft-light'
  | 'hard-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'

export interface Asset {
  id: string
  name: string
  kind: AssetKind
  url: string
  path?: string
  duration: number
  width: number
  height: number
  thumbnail?: string
  hasAudio: boolean
  size: number
}

export interface TextProps {
  content: string
  fontFamily: string
  fontSize: number
  color: string
  bold: boolean
  italic: boolean
  align: TextAlign
  lineHeight: number
  bgColor: string
  bgOpacity: number
  bgRadius: number
  strokeColor: string
  strokeWidth: number
  shadow: boolean
  shadowColor: string
  shadowBlur: number
  shadowOffsetX: number
  shadowOffsetY: number
  gradient: boolean
  gradientColor: string
  uppercase: boolean
  letterSpacing: number
  animation: TextAnimation
  animationOut: TextAnimation
  animationDuration: number
  karaoke: boolean
  karaokeColor: string
}

export interface Transition {
  kind: TransitionKind
  duration: number
}

export interface ClipAdjust {
  brightness: number
  contrast: number
  saturation: number
  exposure: number
  temperature: number
  tint: number
  sharpness: number
  vignette: number
  grain: number
}

export interface Crop {
  top: number
  right: number
  bottom: number
  left: number
}

export interface ChromaKey {
  enabled: boolean
  color: string
  similarity: number
  smoothness: number
  spill: number
}

export interface ClipEffect {
  id: string
  type: string
  params: Record<string, number | string | boolean>
  enabled: boolean
}

export interface Clip {
  id: string
  trackId: string
  type: ClipType
  assetId?: string
  name: string
  start: number
  duration: number
  inPoint: number
  speed: number
  x: number
  y: number
  scale: number
  rotation: number
  opacity: number
  flipH: boolean
  flipV: boolean
  filterId: FilterId
  filterAmount: number
  fadeIn: number
  fadeOut: number
  volume: number
  audioFadeIn: number
  audioFadeOut: number
  muted: boolean
  transitionIn: Transition
  transitionOut: Transition
  adjust: ClipAdjust
  crop: Crop
  chroma: ChromaKey
  blendMode: BlendMode
  effects: ClipEffect[]
  text?: TextProps
  /** Premiere tarzı özellik keyframe'leri (klip içi yerel zaman). */
  keyframes?: ClipKeyframes
  /** Şekil maskesi. */
  mask?: MaskConfig
  /** Kitaplıktaki .cube LUT kimliği ve karışım oranı. */
  lutId?: string
  lutAmount?: number
  /** CapCut tarzı hız eğrisi noktaları (0..1 normalize zaman). */
  speedRamp?: SpeedPoint[]
}

export interface Track {
  id: string
  type: TrackType
  name: string
  muted: boolean
  hidden: boolean
  locked: boolean
}

export interface Project {
  name: string
  width: number
  height: number
  fps: number
  background: string
  masterVolume: number
  tracks: Track[]
  clips: Clip[]
}

export interface SavedProject {
  version: 2
  project: Project
  assets: Array<Omit<Asset, 'url'>>
}

export const DEFAULT_TEXT: TextProps = {
  content: 'Yeni başlık',
  fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
  fontSize: 96,
  color: '#ffffff',
  bold: true,
  italic: false,
  align: 'center',
  lineHeight: 1.15,
  bgColor: '#000000',
  bgOpacity: 0,
  bgRadius: 18,
  strokeColor: '#000000',
  strokeWidth: 0,
  shadow: true,
  shadowColor: '#000000',
  shadowBlur: 18,
  shadowOffsetX: 0,
  shadowOffsetY: 4,
  gradient: false,
  gradientColor: '#7c5cff',
  uppercase: false,
  letterSpacing: 0,
  animation: 'fade',
  animationOut: 'fade',
  animationDuration: 0.55,
  karaoke: false,
  karaokeColor: '#ffe066',
}

export const DEFAULT_ADJUST: ClipAdjust = {
  brightness: 1,
  contrast: 1,
  saturation: 1,
  exposure: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  vignette: 0,
  grain: 0,
}

export const DEFAULT_CROP: Crop = { top: 0, right: 0, bottom: 0, left: 0 }

export const DEFAULT_CHROMA: ChromaKey = {
  enabled: false,
  color: '#00ff00',
  similarity: 0.32,
  smoothness: 0.12,
  spill: 0.3,
}

export const DEFAULT_TRANSITION: Transition = { kind: 'none', duration: 0.6 }

export function projectDuration(project: Project): number {
  let end = 0
  for (const clip of project.clips) end = Math.max(end, clip.start + clip.duration)
  return end
}

export function isVisualClip(clip: Clip): boolean {
  return clip.type === 'video' || clip.type === 'image' || clip.type === 'text'
}
