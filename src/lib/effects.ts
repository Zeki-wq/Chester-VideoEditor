import type { ClipEffect, FilterId } from '../types'

export interface FilterParams {
  brightness: number
  contrast: number
  saturate: number
  sepia: number
  grayscale: number
  hue: number
  blur: number
  invert: number
}

export type OverlayKind =
  | 'vignette'
  | 'warm'
  | 'cool'
  | 'sunset'
  | 'teal'
  | 'film'
  | 'lightLeak'
  | 'night'
  | 'dream'
  | 'grain'
  | 'fade'

export interface FilterDef {
  id: FilterId
  name: string
  params: FilterParams
  overlay?: OverlayKind
  swatch: string
  custom?: boolean
  pack?: string
}

const IDENTITY: FilterParams = {
  brightness: 1,
  contrast: 1,
  saturate: 1,
  sepia: 0,
  grayscale: 0,
  hue: 0,
  blur: 0,
  invert: 0,
}

export function normalizeFilterParams(p: Partial<FilterParams> | undefined): FilterParams {
  return { ...IDENTITY, ...(p ?? {}) }
}

const F = (p: Partial<FilterParams>): FilterParams => normalizeFilterParams(p)

export const FILTERS: FilterDef[] = [
  { id: 'none', name: 'Orijinal', params: IDENTITY, swatch: 'linear-gradient(135deg,#4b5563,#1f2937)' },
  {
    id: 'cinematic',
    name: 'Sinematik',
    params: F({ brightness: 0.97, contrast: 1.18, saturate: 0.9, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#2b5876,#4e4376)',
  },
  {
    id: 'vivid',
    name: 'Canlı',
    params: F({ brightness: 1.03, contrast: 1.12, saturate: 1.5 }),
    swatch: 'linear-gradient(135deg,#f97316,#ec4899)',
  },
  {
    id: 'warm',
    name: 'Sıcak',
    params: F({ brightness: 1.04, contrast: 1.03, saturate: 1.16, hue: -9 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#f97316)',
  },
  {
    id: 'cool',
    name: 'Soğuk',
    params: F({ brightness: 0.99, contrast: 1.05, saturate: 1.1, hue: 11 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#38bdf8,#6366f1)',
  },
  {
    id: 'bw',
    name: 'Siyah Beyaz',
    params: F({ brightness: 1.03, contrast: 1.12, saturate: 0, grayscale: 1 }),
    swatch: 'linear-gradient(135deg,#e5e7eb,#111827)',
  },
  {
    id: 'noir',
    name: 'Noir',
    params: F({ brightness: 0.92, contrast: 1.5, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#6b7280,#030712)',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    params: F({ brightness: 1.05, contrast: 1.06, saturate: 0.84, sepia: 0.5, hue: -3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#d6b98c,#7c5c3b)',
  },
  {
    id: 'dramatic',
    name: 'Dramatik',
    params: F({ brightness: 0.9, contrast: 1.44, saturate: 1.14 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#7f1d1d,#111827)',
  },
  {
    id: 'soft',
    name: 'Yumuşak',
    params: F({ brightness: 1.07, contrast: 0.96, saturate: 1.05, blur: 1.6 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#fbcfe8,#a5b4fc)',
  },
  {
    id: 'sunset',
    name: 'Gün Batımı',
    params: F({ brightness: 1.02, contrast: 1.06, saturate: 1.28, sepia: 0.1, hue: -14 }),
    overlay: 'sunset',
    swatch: 'linear-gradient(135deg,#fb7185,#7c3aed)',
  },
  {
    id: 'teal',
    name: 'Turkuaz',
    params: F({ brightness: 0.98, contrast: 1.09, saturate: 1.14, hue: 9 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#2dd4bf,#0f766e)',
  },
  {
    id: 'matte',
    name: 'Mat',
    params: F({ brightness: 1.1, contrast: 0.88, saturate: 0.88, sepia: 0.04 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#cbd5e1,#64748b)',
  },
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    params: F({ brightness: 0.98, contrast: 1.24, saturate: 1.45, hue: 18 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#00f5d4,#f72585)',
  },
  {
    id: 'neon',
    name: 'Neon',
    params: F({ brightness: 1.05, contrast: 1.3, saturate: 1.7, hue: -22 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f0f,#0ff)',
  },
  {
    id: 'dreamy',
    name: 'Hayal',
    params: F({ brightness: 1.1, contrast: 0.94, saturate: 1.16, blur: 1.2 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f5d0fe,#a5f3fc)',
  },
  {
    id: 'faded',
    name: 'Soluk',
    params: F({ brightness: 1.12, contrast: 0.82, saturate: 0.78, sepia: 0.08 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
  },
  {
    id: 'film',
    name: 'Film',
    params: F({ brightness: 1.02, contrast: 1.1, saturate: 0.94, sepia: 0.12 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#d4a373,#283618)',
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    params: F({ brightness: 1.08, contrast: 1.02, saturate: 0.9, sepia: 0.24 }),
    overlay: 'lightLeak',
    swatch: 'linear-gradient(135deg,#ffe8cc,#c7a17a)',
  },
  {
    id: 'goldenhour',
    name: 'Altın Saat',
    params: F({ brightness: 1.06, contrast: 1.08, saturate: 1.22, hue: -12 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#b45309)',
  },
  {
    id: 'coldnight',
    name: 'Soğuk Gece',
    params: F({ brightness: 0.86, contrast: 1.16, saturate: 0.86, hue: 16 }),
    overlay: 'night',
    swatch: 'linear-gradient(135deg,#1e3a8a,#0f172a)',
  },
  {
    id: 'forest',
    name: 'Orman',
    params: F({ brightness: 0.98, contrast: 1.08, saturate: 1.12, hue: -18 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#4ade80,#14532d)',
  },
  {
    id: 'desert',
    name: 'Çöl',
    params: F({ brightness: 1.06, contrast: 1.04, saturate: 1.1, sepia: 0.2, hue: -8 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fcd34d,#b45309)',
  },
  {
    id: 'candy',
    name: 'Şeker',
    params: F({ brightness: 1.08, contrast: 1.02, saturate: 1.4, hue: 8 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f9a8d4,#93c5fd)',
  },
  {
    id: 'retro',
    name: 'Retro',
    params: F({ brightness: 1.04, contrast: 1.12, saturate: 0.92, sepia: 0.32 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#f59e0b,#78350f)',
  },
  {
    id: 'vhs',
    name: 'VHS',
    params: F({ brightness: 1.02, contrast: 1.16, saturate: 1.2, hue: 6 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#22d3ee,#a855f7)',
  },
  {
    id: 'infrared',
    name: 'Kızılötesi',
    params: F({ brightness: 1.02, contrast: 1.2, saturate: 1.8, hue: 120 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#22c55e)',
  },
  {
    id: 'pastel',
    name: 'Pastel',
    params: F({ brightness: 1.14, contrast: 0.9, saturate: 1.08, sepia: 0.06 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#fde68a,#c4b5fd)',
  },
  {
    id: 'moody',
    name: 'Karamsar',
    params: F({ brightness: 0.88, contrast: 1.28, saturate: 0.8, hue: 4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#334155,#020617)',
  },
  {
    id: 'blockbuster',
    name: 'Blockbuster',
    params: F({ brightness: 1.02, contrast: 1.22, saturate: 1.18, hue: -6 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#f97316,#0ea5e9)',
  },
  {
    id: 'anime',
    name: 'Anime',
    params: F({ brightness: 1.08, contrast: 1.2, saturate: 1.5, hue: 4 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#60a5fa,#f472b6)',
  },
  {
    id: 'sepia',
    name: 'Sepya',
    params: F({ brightness: 1.02, contrast: 1.06, saturate: 0.6, sepia: 0.9 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#d6b98c,#4a3420)',
  },
  {
    id: 'punch',
    name: 'Kontrast',
    params: F({ brightness: 1.01, contrast: 1.32, saturate: 1.18 }),
    swatch: 'linear-gradient(135deg,#fafafa,#111)',
  },
  {
    id: 'lowlight',
    name: 'Az Işık',
    params: F({ brightness: 1.24, contrast: 1.04, saturate: 1.06 }),
    overlay: 'night',
    swatch: 'linear-gradient(135deg,#334155,#0f172a)',
  },
]

export const FILTER_MAP: Record<string, FilterDef> = Object.fromEntries(FILTERS.map((f) => [f.id, f]))

let customFilters: FilterDef[] = []

export function registerCustomFilters(list: FilterDef[]): void {
  customFilters = list.map((f) => ({ ...f, custom: true, params: normalizeFilterParams(f.params) }))
}

export function customFilterList(): FilterDef[] {
  return customFilters
}

export function allFilters(): FilterDef[] {
  return [...FILTERS, ...customFilters]
}

export function getFilter(id: FilterId): FilterDef {
  return FILTER_MAP[id] ?? customFilters.find((f) => f.id === id) ?? FILTER_MAP.none
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function filterCss(id: FilterId, amount: number): string {
  const def = getFilter(id)
  const t = Math.max(0, Math.min(1, amount))
  if (id === 'none' || t === 0) return 'none'
  const p = def.params
  const brightness = lerp(IDENTITY.brightness, p.brightness, t)
  const contrast = lerp(IDENTITY.contrast, p.contrast, t)
  const saturate = lerp(IDENTITY.saturate, p.saturate, t)
  const sepia = lerp(IDENTITY.sepia, p.sepia, t)
  const grayscale = lerp(IDENTITY.grayscale, p.grayscale, t)
  const hue = lerp(IDENTITY.hue, p.hue, t)
  const blur = lerp(IDENTITY.blur, p.blur, t)
  const invert = lerp(IDENTITY.invert, p.invert, t)
  const parts = [
    `brightness(${brightness.toFixed(3)})`,
    `contrast(${contrast.toFixed(3)})`,
    `saturate(${saturate.toFixed(3)})`,
  ]
  if (grayscale > 0.001) parts.push(`grayscale(${grayscale.toFixed(3)})`)
  if (sepia > 0.001) parts.push(`sepia(${sepia.toFixed(3)})`)
  if (Math.abs(hue) > 0.01) parts.push(`hue-rotate(${hue.toFixed(2)}deg)`)
  if (blur > 0.01) parts.push(`blur(${blur.toFixed(2)}px)`)
  if (invert > 0.001) parts.push(`invert(${invert.toFixed(3)})`)
  return parts.join(' ')
}

export function overlayStyle(
  kind: OverlayKind,
  amount: number,
): { fill: string | CanvasGradientFactory; composite: GlobalCompositeOperation } {
  const t = Math.max(0, Math.min(1, amount))
  switch (kind) {
    case 'warm':
      return { fill: `rgba(255,150,60,${(0.22 * t).toFixed(3)})`, composite: 'soft-light' }
    case 'cool':
      return { fill: `rgba(60,150,255,${(0.22 * t).toFixed(3)})`, composite: 'soft-light' }
    case 'teal':
      return { fill: `rgba(0,190,180,${(0.2 * t).toFixed(3)})`, composite: 'soft-light' }
    case 'sunset':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, `rgba(255,120,60,${(0.3 * t).toFixed(3)})`)
          g.addColorStop(1, `rgba(70,20,120,${(0.24 * t).toFixed(3)})`)
          return g
        },
        composite: 'soft-light',
      }
    case 'night':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, `rgba(10,30,80,${(0.34 * t).toFixed(3)})`)
          g.addColorStop(1, `rgba(0,0,20,${(0.28 * t).toFixed(3)})`)
          return g
        },
        composite: 'multiply',
      }
    case 'dream':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, `rgba(255,220,250,${(0.16 * t).toFixed(3)})`)
          g.addColorStop(1, `rgba(190,230,255,${(0.12 * t).toFixed(3)})`)
          return g
        },
        composite: 'screen',
      }
    case 'film':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2)
          g.addColorStop(0, `rgba(255,190,120,${(0.18 * t).toFixed(3)})`)
          g.addColorStop(0.5, 'rgba(0,0,0,0)')
          g.addColorStop(1, `rgba(40,90,110,${(0.2 * t).toFixed(3)})`)
          return g
        },
        composite: 'soft-light',
      }
    case 'lightLeak':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(w * 0.38, -h * 0.3, 0, w * 0.38, -h * 0.3, Math.hypot(w, h) * 0.8)
          g.addColorStop(0, `rgba(255,180,90,${(0.4 * t).toFixed(3)})`)
          g.addColorStop(0.5, `rgba(255,90,120,${(0.14 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'grain':
      return { fill: `rgba(255,255,255,${(0.035 * t).toFixed(3)})`, composite: 'overlay' }
    case 'fade':
      return { fill: `rgba(220,225,235,${(0.14 * t).toFixed(3)})`, composite: 'screen' }
    case 'vignette':
    default:
      return {
        fill: (ctx, w, h) => {
          const r = Math.hypot(w, h) / 2
          const g = ctx.createRadialGradient(0, 0, r * 0.42, 0, 0, r)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(1, `rgba(0,0,0,${(0.62 * t).toFixed(3)})`)
          return g
        },
        composite: 'source-over',
      }
  }
}

export type CanvasGradientFactory = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
) => string | CanvasGradient

/* ------------------------------------------------------------------ */
/*  Efekt yığını                                                       */
/* ------------------------------------------------------------------ */

export type EffectCategory = 'light' | 'blur' | 'distort' | 'art' | 'utility'

export interface EffectParamDef {
  key: string
  label: string
  min: number
  max: number
  step: number
  default: number | string | boolean
  kind?: 'slider' | 'color' | 'toggle' | 'select'
  options?: Array<{ value: string; label: string }>
}

export interface EffectDef {
  type: string
  name: string
  category: EffectCategory
  description: string
  params: EffectParamDef[]
}

export const EFFECT_CATEGORIES: Array<{ id: EffectCategory | 'all'; label: string }> = [
  { id: 'all', label: 'Tümü' },
  { id: 'light', label: 'Işık' },
  { id: 'blur', label: 'Bulanık' },
  { id: 'distort', label: 'Bozulma' },
  { id: 'art', label: 'Sanat' },
  { id: 'utility', label: 'Araç' },
]

export const EFFECTS: EffectDef[] = [
  {
    type: 'glow',
    name: 'Parlama',
    category: 'light',
    description: 'Parlak alanları taşırır, yumuşak bir ışık halesi ekler.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.45 },
      { key: 'radius', label: 'Yarıçap', min: 1, max: 50, step: 1, default: 14 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#ffffff', kind: 'color' },
    ],
  },
  {
    type: 'bloom',
    name: 'Bloom',
    category: 'light',
    description: 'Sinematik bloom / ışık taşması.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'radius', label: 'Yarıçap', min: 2, max: 60, step: 1, default: 22 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.45 },
    ],
  },
  {
    type: 'vignette',
    name: 'Vinyet',
    category: 'light',
    description: 'Köşeleri karartır, bakışı merkeze çeker.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'size', label: 'Boyut', min: 0.1, max: 1, step: 0.01, default: 0.55 },
    ],
  },
  {
    type: 'lightLeak',
    name: 'Işık Sızıntısı',
    category: 'light',
    description: 'Film grenli ışık sızıntısı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'hue', label: 'Renk tonu', min: 0, max: 360, step: 1, default: 30 },
    ],
  },
  {
    type: 'grain',
    name: 'Gren',
    category: 'art',
    description: 'Film greni / analog doku.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'size', label: 'Tane', min: 1, max: 6, step: 1, default: 2 },
    ],
  },
  {
    type: 'oldFilm',
    name: 'Eski Film',
    category: 'art',
    description: 'Sepya, gren, çizik ve titreme bir arada.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 }],
  },
  {
    type: 'blur',
    name: 'Bulanıklık',
    category: 'blur',
    description: 'Yumuşak odak / blur.',
    params: [{ key: 'amount', label: 'Miktar', min: 0, max: 30, step: 0.5, default: 6 }],
  },
  {
    type: 'motionBlur',
    name: 'Hareket Bulanıklığı',
    category: 'blur',
    description: 'Yatay hareket bulanıklığı.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 30, step: 0.5, default: 8 },
      { key: 'angle', label: 'Açı', min: 0, max: 180, step: 1, default: 0 },
    ],
  },
  {
    type: 'dream',
    name: 'Rüya',
    category: 'blur',
    description: 'Yumuşak, parlak, rüya gibi bir görünüm.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.45 }],
  },
  {
    type: 'pixelate',
    name: 'Pikselleştir',
    category: 'distort',
    description: 'Görüntüyü bloklara böler.',
    params: [{ key: 'amount', label: 'Blok', min: 0, max: 1, step: 0.01, default: 0.35 }],
  },
  {
    type: 'chromatic',
    name: 'Kromatik Kayma',
    category: 'distort',
    description: 'RGB kanallarını kaydırır.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'offset', label: 'Kayma', min: 0, max: 24, step: 0.5, default: 5 },
    ],
  },
  {
    type: 'vhs',
    name: 'VHS',
    category: 'distort',
    description: 'Eski kaset bozulması, tarama çizgileri ve renk kayması.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 }],
  },
  {
    type: 'glitch',
    name: 'Glitch',
    category: 'distort',
    description: 'Dijital bozulma / glitch.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 }],
  },
  {
    type: 'shake',
    name: 'Sarsıntı',
    category: 'distort',
    description: 'Kamera sarsıntısı ekler.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.25 }],
  },
  {
    type: 'mirror',
    name: 'Ayna',
    category: 'distort',
    description: 'Görüntüyü aynalar.',
    params: [
      {
        key: 'mode',
        label: 'Yön',
        min: 0,
        max: 3,
        step: 1,
        default: '0',
        kind: 'select',
        options: [
          { value: '0', label: 'Sol → Sağ' },
          { value: '1', label: 'Sağ → Sol' },
          { value: '2', label: 'Üst → Alt' },
          { value: '3', label: 'Alt → Üst' },
        ],
      },
    ],
  },
  {
    type: 'scanlines',
    name: 'Tarama Çizgileri',
    category: 'art',
    description: 'CRT / retro tarama çizgileri.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'spacing', label: 'Aralık', min: 2, max: 16, step: 1, default: 5 },
    ],
  },
  {
    type: 'neon',
    name: 'Neon',
    category: 'art',
    description: 'Renkli neon ışıma.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#22d3ee', kind: 'color' },
    ],
  },
  {
    type: 'posterize',
    name: 'Poster',
    category: 'art',
    description: 'Renk sayısını azaltır, grafik görünüm verir.',
    params: [{ key: 'levels', label: 'Seviye', min: 2, max: 16, step: 1, default: 5 }],
  },
  {
    type: 'duotone',
    name: 'İki Renk',
    category: 'art',
    description: 'Görüntüyü iki renge indirger.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'color1', label: 'Gölge', min: 0, max: 0, step: 0, default: '#0f172a', kind: 'color' },
      { key: 'color2', label: 'Işık', min: 0, max: 0, step: 0, default: '#f97316', kind: 'color' },
    ],
  },
  {
    type: 'invert',
    name: 'Negatif',
    category: 'utility',
    description: 'Renkleri ters çevirir.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 1 }],
  },
  {
    type: 'sharpen',
    name: 'Keskinleştir',
    category: 'utility',
    description: 'Kenarları keskinleştirir.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 }],
  },
  {
    type: 'bw',
    name: 'Siyah Beyaz',
    category: 'utility',
    description: 'Gri tonlama.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 1 }],
  },
]

export const EFFECT_MAP: Record<string, EffectDef> = Object.fromEntries(EFFECTS.map((e) => [e.type, e]))

export function effectDefaults(type: string): Record<string, number | string | boolean> {
  const def = EFFECT_MAP[type]
  if (!def) return {}
  const out: Record<string, number | string | boolean> = {}
  for (const p of def.params) out[p.key] = p.default
  return out
}

export function makeEffect(type: string, id: string): ClipEffect {
  return { id, type, params: effectDefaults(type), enabled: true }
}

export function effectParam(effect: ClipEffect, key: string, fallback: number | string | boolean) {
  return effect.params[key] ?? fallback
}

export const PIXEL_EFFECTS = new Set(['posterize', 'duotone', 'invert', 'sharpen'])

export function hasPixelEffects(effects: ClipEffect[]): boolean {
  return effects.some((e) => e.enabled && PIXEL_EFFECTS.has(e.type))
}

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim()
  if (h.length === 3) h = h.split('').map((c) => c + c).join('')
  const n = parseInt(h, 16)
  if (Number.isNaN(n)) return [0, 0, 0]
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
