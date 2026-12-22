import type { ClipKeyframes, Keyframe } from './lib/keyframes'
import type { MaskConfig } from './lib/masks'
import type { SpeedPoint } from './lib/speedRamp'

export type AssetKind = 'video' | 'audio' | 'image'
export type TrackType = 'video' | 'audio' | 'text'
export type ClipType = 'video' | 'image' | 'audio' | 'text' | 'adjustment'
export type Tool = 'select' | 'razor' | 'ripple' | 'slip' | 'stretch'
export type WorkspaceMode = 'express' | 'pro'

export interface Marker {
  id: string
  time: number
  label: string
  color: string
}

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
  | 'flip'
  | 'rotate'
  | 'scale'
  | 'slideUpFade'
  | 'slideDownFade'
  | 'slideLeftFade'
  | 'slideRightFade'
  | 'zoom'
  | 'zoomFade'
  | 'elastic'
  | 'swing'
  | 'shake'
  | 'wobble'
  | 'pulse'
  | 'heartbeat'
  | 'flipX'
  | 'flipY'
  | 'rollIn'
  | 'rollOut'
  | 'lightSpeed'
  | 'hinge'
  | 'jackIn'
  | 'slideInUp'
  | 'slideInDown'
  | 'slideInLeft'
  | 'slideInRight'
  | 'slideOutUp'
  | 'slideOutDown'
  | 'slideOutLeft'
  | 'slideOutRight'
  | 'fadeInUp'
  | 'fadeInDown'
  | 'fadeInLeft'
  | 'fadeInRight'
  | 'fadeOutUp'
  | 'fadeOutDown'
  | 'fadeOutLeft'
  | 'fadeOutRight'
  | 'zoomInUp'
  | 'zoomInDown'
  | 'zoomInLeft'
  | 'zoomInRight'
  | 'zoomOutUp'
  | 'zoomOutDown'
  | 'zoomOutLeft'
  | 'zoomOutRight'
  | 'bounceIn'
  | 'bounceOut'
  | 'bounceInUp'
  | 'bounceInDown'
  | 'bounceInLeft'
  | 'bounceInRight'
  | 'bounceOutUp'
  | 'bounceOutDown'
  | 'bounceOutLeft'
  | 'bounceOutRight'
  | 'flipInX'
  | 'flipInY'
  | 'flipOutX'
  | 'flipOutY'
  | 'rotateIn'
  | 'rotateOut'
  | 'rotateInUpLeft'
  | 'rotateInUpRight'
  | 'rotateInDownLeft'
  | 'rotateInDownRight'
  | 'rotateOutUpLeft'
  | 'rotateOutUpRight'
  | 'rotateOutDownLeft'
  | 'rotateOutDownRight'
  | 'hingeIn'
  | 'hingeOut'
  | 'jackInBox'
  | 'rollInLeft'
  | 'rollInRight'
  | 'rollOutLeft'
  | 'rollOutRight'
  | 'zoomInCenter'
  | 'zoomOutCenter'
  | 'perspectiveLeft'
  | 'perspectiveRight'
  | 'perspectiveUp'
  | 'perspectiveDown'
  | 'blurIn'
  | 'blurOut'
  | 'karaoke'
  | 'karaokePop'
  | 'karaokeSlide'
  | 'karaokeFade'
  | 'karaokeScale'
  | 'karaokeBounce'
  | 'calloutPop'
  | 'calloutSlide'
  | 'calloutLine'
  | 'lowerThirdSlide'
  | 'socialPop'
  | 'subscribePop'
  | 'storyRise'
  | 'glitchText'
  | 'glitchTextFast'
  | 'elasticSnap'
  | 'kineticStack'
  | 'typographySplit'
  | 'titleReveal'
  | 'titleWipe'
  | 'bokehReveal'
  | 'burnIn'
  | 'filmTitle'
  | 'stomp'
  | 'waveReveal'
  | 'typeGlitchIn'
  | 'typeGlitchOut'

export type TextAlign = 'left' | 'center' | 'right'

export type TransitionKind =
  | 'none'
  | 'fade'
  | 'fadeColor'
  | 'slideLeft'
  | 'slideRight'
  | 'slideUp'
  | 'slideDown'
  | 'slideLeftFade'
  | 'slideRightFade'
  | 'slideUpFade'
  | 'slideDownFade'
  | 'wipeLeft'
  | 'wipeRight'
  | 'wipeUp'
  | 'wipeDown'
  | 'wipeTL'
  | 'wipeTR'
  | 'wipeBL'
  | 'wipeBR'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomInFade'
  | 'zoomOutFade'
  | 'blur'
  | 'blurFade'
  | 'circle'
  | 'circleOpen'
  | 'circleClose'
  | 'ellipse'
  | 'rect'
  | 'rectOpen'
  | 'rectClose'
  | 'spin'
  | 'spinCW'
  | 'spinCCW'
  | 'spinZoom'
  | 'dissolve'
  | 'dissolveFilm'
  | 'dissolvePixel'
  | 'whipLeft'
  | 'whipRight'
  | 'whipUp'
  | 'whipDown'
  | 'whipPanLeft'
  | 'whipPanRight'
  | 'flashWhite'
  | 'flashBlack'
  | 'flashColor'
  | 'glitchCut'
  | 'glitchBlocks'
  | 'glitchSlice'
  | 'glitchRGB'
  | 'lightLeak'
  | 'lightLeakWarm'
  | 'lightLeakCool'
  | 'crossZoom'
  | 'crossZoomBlur'
  | 'lumaFade'
  | 'lumaFadeSoft'
  | 'filmRoll'
  | 'filmRollVertical'
  | 'pushLeft'
  | 'pushRight'
  | 'pushUp'
  | 'pushDown'
  | 'pushLeftFade'
  | 'pushRightFade'
  | 'pushUpFade'
  | 'pushDownFade'
  | 'coverLeft'
  | 'coverRight'
  | 'coverUp'
  | 'coverDown'
  | 'revealLeft'
  | 'revealRight'
  | 'revealUp'
  | 'revealDown'
  | 'doorLeft'
  | 'doorRight'
  | 'doorUp'
  | 'doorDown'
  | 'doorVertical'
  | 'doorHorizontal'
  | 'barnDoor'
  | 'barnDoorVertical'
  | 'boxIn'
  | 'boxOut'
  | 'diamondIn'
  | 'diamondOut'
  | 'heartIn'
  | 'heartOut'
  | 'starIn'
  | 'starOut'
  | 'clockWipe'
  | 'clockWipeCCW'
  | 'spiralIn'
  | 'spiralOut'
  | 'waterDrop'
  | 'ripple'
  | 'pageTurn'
  | 'pageTurn3D'
  | 'cubeLeft'
  | 'cubeRight'
  | 'cubeUp'
  | 'cubeDown'
  | 'flipLeft'
  | 'flipRight'
  | 'flipUp'
  | 'flipDown'
  | 'foldLeft'
  | 'foldRight'
  | 'foldUp'
  | 'foldDown'
  | 'shutter'
  | 'shutterVertical'
  | 'venetian'
  | 'venetianVertical'
  | 'barsLeft'
  | 'barsRight'
  | 'barsUp'
  | 'barsDown'
  | 'barsRandom'
  | 'mosaicIn'
  | 'mosaicOut'
  | 'pixelateIn'
  | 'pixelateOut'
  | 'burn'
  | 'burnFilm'
  | 'inkBleed'
  | 'inkSpread'
  | 'paperTear'
  | 'crumple'
  | 'static'
  | 'staticColor'
  | 'tvOff'
  | 'tvOn'
  | 'scanlines'
  | 'interference'
  | 'glitchWave'
  | 'datamosh'
  | 'datamoshBlocks'
  | 'morph'
  | 'morphCut'
  | 'smoothCut'
  | 'jumpCut'
  | 'matchCut'
  | 'invisibleCut'
  | 'whipZoom'
  | 'whipSpin'
  | 'directionalBlur'
  | 'radialBlur'
  | 'zoomBlur'
  | 'spinBlur'
  | 'stretch'
  | 'squeeze'
  | 'bounceIn'
  | 'bounceOut'
  | 'elasticIn'
  | 'elasticOut'
  | 'backIn'
  | 'backOut'
  | 'superZoom'
  | 'warpSpeed'
  | 'hyperspace'
  | 'tunnel'
  | 'vortex'
  | 'swirl'
  | 'kaleido'
  | 'kaleidoSpin'
  | 'mirrorSplit'
  | 'mirrorJoin'
  | 'splitVertical'
  | 'splitHorizontal'
  | 'splitDiagonalTL'
  | 'splitDiagonalTR'
  | 'splitDiagonalBL'
  | 'splitDiagonalBR'
  | 'quadSplit'
  | 'hexSplit'
  | 'gridFlip'
  | 'gridRotate'
  | 'shatter'
  | 'shatterFade'
  | 'explode'
  | 'implode'
  | 'displace'
  | 'liquid'
  | 'wave'
  | 'flag'
  | 'curl'
  | 'peel'
  | 'pagePeel'
  | 'paperFold'
  | 'origami'
  | 'lensFlare'
  | 'lensFlareAnamorphic'
  | 'bloom'
  | 'bloomCross'
  | 'godRays'
  | 'halation'
  | 'prism'
  | 'chromaticAberration'
  | 'rgbShift'
  | 'colorChannel'
  | 'sepiaTone'
  | 'duotone'
  | 'tritone'
  | 'gradientMap'
  | 'threshold'
  | 'posterize'
  | 'solarize'
  | 'invert'
  | 'xray'
  | 'thermal'
  | 'nightVision'
  | 'matrix'
  | 'hologram'
  | 'scanlinesRetro'
  | 'vhs'
  | 'betamax'
  | 'filmLeader'
  | 'filmBurn'
  | 'filmScratches'
  | 'filmDirt'
  | 'filmGate'
  | 'filmWeave'
  | 'filmFlicker'
  | 'cinemaCrop'
  | 'letterbox'
  | 'pillarbox'
  | 'anamorphic'
  | 'splitScreen'
  | 'pictureInPicture'
  | 'pictureOutPicture'
  | 'multiScreen'
  | 'collage'
  | 'mosaicTransition'
  | 'brickWall'
  | 'venetianBlinds'
  | 'blinds'
  | 'curtains'
  | 'curtainsVertical'
  | 'irisRound'
  | 'irisSquare'
  | 'irisDiamond'
  | 'irisHeart'
  | 'irisStar'
  | 'clock'
  | 'clockReverse'
  | 'sundial'
  | 'radial'
  | 'radialBars'
  | 'radialWedge'
  | 'spiral'
  | 'spiralDouble'
  | 'swirlIn'
  | 'swirlOut'
  | 'twist'
  | 'twistIn'
  | 'twistOut'
  | 'pinch'
  | 'bulge'
  | 'magnify'
  | 'demagnify'
  | 'fishEye'
  | 'spherize'
  | 'cylinder'
  | 'plane'
  | 'cube'
  | 'sphere'
  | 'torus'
  | 'mobius'
  | 'klein'
  | 'waveWarp'
  | 'sineWave'
  | 'cosineWave'
  | 'triangleWave'
  | 'squareWave'
  | 'sawtoothWave'
  | 'noise'
  | 'fractalNoise'
  | 'turbulence'
  | 'marble'
  | 'wood'
  | 'plasma'
  | 'fire'
  | 'water'
  | 'smoke'
  | 'clouds'
  | 'lightning'
  | 'electric'
  | 'plasmaBall'
  | 'tesla'
  | 'aurora'
  | 'northernLights'
  | 'starfield'
  | 'warpDrive'
  | 'hyperspaceTunnel'
  | 'wormhole'
  | 'blackHole'
  | 'whiteHole'
  | 'bigBang'
  | 'supernova'
  | 'nebula'
  | 'galaxy'
  | 'universe'
  | 'bokehDissolve'
  | 'bokehBlur'
  | 'bokehLeak'
  | 'filmBurnSimple'
  | 'filmBurnHeavy'
  | 'badTV'
  | 'digitalGlitch'
  | 'noiseDisplace'
  | 'vhsGlitch'
  | 'panHitLeft'
  | 'panHitRight'
  | 'panHitUp'
  | 'panHitDown'
  | 'panRollLeft'
  | 'panRollRight'
  | 'panRollUp'
  | 'panRollDown'
  | 'panWarpShortLeft'
  | 'panWarpShortRight'
  | 'panWarpShortUp'
  | 'panWarpShortDown'
  | 'panWarpLongLeft'
  | 'panWarpLongRight'
  | 'panWarpLongUp'
  | 'panWarpLongDown'
  | 'zoomBasicIn'
  | 'zoomBasicOut'
  | 'directionalHitLeft'
  | 'directionalHitRight'
  | 'directionalHitUp'
  | 'directionalHitDown'
  | 'opticHardIn'
  | 'opticHardOut'
  | 'opticLiteIn'
  | 'opticLiteOut'
  | 'calloutReveal'
  | 'lowerThirdSweep'
  | 'socialSweep'
  | 'cameraBlur'
  | 'shakeCut'
  | 'whipZoom'
  | 'burnFlash'
  | 'splitCurtain'
  | 'waveWarp'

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
  proxyUrl?: string
  proxyPath?: string
  duration: number
  width: number
  height: number
  thumbnail?: string
  hasAudio: boolean
  size: number
  /** Proje açılırken dosya bulunamadıysa işaretlenir. */
  missing?: boolean
}

/** Kanal EQ'u — değerler dB cinsinden (-12..+12). */
export interface AudioEq {
  low: number
  mid: number
  high: number
}

export interface ColorWheel {
  r: number
  g: number
  b: number
  luma: number
}

export interface ColorCurves {
  master: number[]
  r: number[]
  g: number[]
  b: number[]
}

export interface ColorGrade {
  enabled: boolean
  lift: ColorWheel
  gamma: ColorWheel
  gain: ColorWheel
  curves?: ColorCurves
}

export interface AudioFx {
  enabled: boolean
  eqLow: number
  eqMid: number
  eqHigh: number
  compressor: number
  denoise?: number
  voiceEnhance?: boolean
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
  highlights: number
  shadows: number
  whites: number
  blacks: number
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
  keyframes?: Record<string, Keyframe[]>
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
  /** Ses EQ'u (dB). Tanımsızsa düz. */
  audioEq?: AudioEq
  /** Kompresör miktarı 0..1 (0 = kapalı). */
  audioComp?: number
  /** Lumetri / ASC CDL 3-yönlü renk tekerlekleri. */
  colorGrade?: ColorGrade
  /** Pro 3-bant EQ ve kompresör zinciri. */
  audioFx?: AudioFx
  /** Gruplanmış kliplerin ortak kimliği. */
  groupId?: string
  /** Yüz/plaka/özel bilgi gizleme (sansür) kutuları. */
  privacyBoxes?: PrivacyBox[]
}

export interface PrivacyBox {
  id: string
  x: number
  y: number
  width: number
  height: number
  mode: 'blur' | 'pixelate'
  amount: number
}

export interface Track {
  id: string
  type: TrackType
  name: string
  muted: boolean
  hidden: boolean
  locked: boolean
  gain?: number
  pan?: number
  solo?: boolean
  ducking?: boolean
}

export interface Sequence {
  id: string
  name: string
  width: number
  height: number
  fps: number
  tracks: Track[]
  clips: Clip[]
  markers?: Marker[]
  inPoint?: number | null
  outPoint?: number | null
}

export type WatermarkPosition = 'tl' | 'tr' | 'bl' | 'br' | 'center'

export interface WatermarkConfig {
  enabled: boolean
  kind: 'text' | 'image'
  text: string
  imageUrl?: string
  position: WatermarkPosition
  opacity: number
  scale: number
  margin: number
  color: string
  rotation: number
  tiled: boolean
}

export interface Project {
  name: string
  width: number
  height: number
  fps: number
  background: string
  blurBackground?: boolean
  masterVolume: number
  tracks: Track[]
  clips: Clip[]
  markers?: Marker[]
  inPoint?: number | null
  outPoint?: number | null
  sequences?: Sequence[]
  activeSequenceId?: string
  watermark?: WatermarkConfig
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
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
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

export const DEFAULT_COLOR_WHEEL: ColorWheel = { r: 0, g: 0, b: 0, luma: 0 }

export const DEFAULT_CURVE = [0, 0.25, 0.5, 0.75, 1]

export const DEFAULT_COLOR_CURVES: ColorCurves = {
  master: [...DEFAULT_CURVE],
  r: [...DEFAULT_CURVE],
  g: [...DEFAULT_CURVE],
  b: [...DEFAULT_CURVE],
}

export const DEFAULT_COLOR_GRADE: ColorGrade = {
  enabled: false,
  lift: { r: 0, g: 0, b: 0, luma: 0 },
  gamma: { r: 0, g: 0, b: 0, luma: 0 },
  gain: { r: 0, g: 0, b: 0, luma: 0 },
  curves: {
    master: [...DEFAULT_CURVE],
    r: [...DEFAULT_CURVE],
    g: [...DEFAULT_CURVE],
    b: [...DEFAULT_CURVE],
  },
}

export const DEFAULT_AUDIO_FX: AudioFx = {
  enabled: false,
  eqLow: 0,
  eqMid: 0,
  eqHigh: 0,
  compressor: 0,
  denoise: 0,
  voiceEnhance: false,
}

export const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  kind: 'text',
  text: 'Chester',
  position: 'br',
  opacity: 0.65,
  scale: 1,
  margin: 0.04,
  color: '#ffffff',
  rotation: 0,
  tiled: false,
}

export function projectDuration(project: Project): number {
  let end = 0
  for (const clip of project.clips) end = Math.max(end, clip.start + clip.duration)
  return end
}

/** Kliplerin kapladığı gerçek başlangıç-bitiş aralığını döner (baştaki boşluk hariç). */
export function projectContentRange(project: Project): { start: number; end: number; duration: number } {
  if (!project.clips.length) return { start: 0, end: 0, duration: 0 }
  let start = Infinity
  let end = 0
  for (const clip of project.clips) {
    if (clip.duration <= 0) continue
    start = Math.min(start, Math.max(0, clip.start))
    end = Math.max(end, clip.start + clip.duration)
  }
  if (!Number.isFinite(start) || end <= start) return { start: 0, end: 0, duration: 0 }
  return { start, end, duration: end - start }
}

export function isVisualClip(clip: Clip): boolean {
  return clip.type === 'video' || clip.type === 'image' || clip.type === 'text' || clip.type === 'adjustment'
}
