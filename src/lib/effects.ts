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
  | 'halation'
  | 'bloom'
  | 'cinemaScope'
  | 'anamorphic'
  | 'letterbox'
  | 'bokeh'
  | 'bokehWarm'
  | 'dust'
  | 'scratches'
  | 'vhsStatic'
  | 'filmBurnGlow'
  | 'nightBlue'
  | 'dreamGlow'
  | 'focusPeaking'
  | 'sfxThock'
  | 'sfxWhoosh'
  | 'sfxPop'
  | 'sfxClick'
  | 'sfxShimmer'
  | 'sfxChime'
  | 'sfxScratch'
  | 'sfxPaper'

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
  /* ── TEMEL / ORJİNAL ── */
  { id: 'none', name: 'Orijinal', params: IDENTITY, swatch: 'linear-gradient(135deg,#4b5563,#1f2937)' },

  /* ── SINEMATİK / FİLM LOOK ── */
  {
    id: 'cinematic',
    name: 'Sinematik',
    params: F({ brightness: 0.97, contrast: 1.18, saturate: 0.9, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#2b5876,#4e4376)',
  },
  {
    id: 'blockbuster',
    name: 'Blockbuster',
    params: F({ brightness: 1.02, contrast: 1.22, saturate: 1.18, hue: -6 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#f97316,#0ea5e9)',
  },
  {
    id: 'tealOrange',
    name: 'Teal & Orange',
    params: F({ brightness: 1.01, contrast: 1.15, saturate: 1.25, hue: -8 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#0ea5e9,#f97316)',
  },
  {
    id: 'tealOrangeHeavy',
    name: 'Teal & Orange+',
    params: F({ brightness: 0.98, contrast: 1.28, saturate: 1.45, hue: -12 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#0891b2,#ea580c)',
  },
  {
    id: 'bleachBypass',
    name: 'Bleach Bypass',
    params: F({ brightness: 0.95, contrast: 1.35, saturate: 0.55, grayscale: 0.15 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#9ca3af,#374151)',
  },
  {
    id: 'bleachBypassHard',
    name: 'Bleach Bypass Hard',
    params: F({ brightness: 0.9, contrast: 1.55, saturate: 0.3, grayscale: 0.25 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#6b7280,#1f2937)',
  },
  {
    id: 'crossProcess',
    name: 'Cross Process',
    params: F({ brightness: 1.08, contrast: 1.2, saturate: 1.4, hue: 15 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#22c55e)',
  },
  {
    id: 'crossProcessV2',
    name: 'Cross Process V2',
    params: F({ brightness: 1.1, contrast: 1.15, saturate: 1.5, hue: -20 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#a855f7,#84cc16)',
  },
  {
    id: 'cinemaScope',
    name: 'CinemaScope',
    params: F({ brightness: 0.96, contrast: 1.18, saturate: 0.95, hue: -2 }),
    overlay: 'cinemaScope',
    swatch: 'linear-gradient(135deg,#1e293b,#0f172a)',
  },
  {
    id: 'anamorphic',
    name: 'Anamorphic',
    params: F({ brightness: 0.98, contrast: 1.16, saturate: 1.05, hue: -5 }),
    overlay: 'anamorphic',
    swatch: 'linear-gradient(135deg,#334155,#020617)',
  },
  {
    id: 'halation',
    name: 'Halation',
    params: F({ brightness: 1.03, contrast: 1.08, saturate: 1.1, hue: -3 }),
    overlay: 'halation',
    swatch: 'linear-gradient(135deg,#fde047,#f97316)',
  },
  {
    id: 'filmPrint',
    name: 'Film Baskı',
    params: F({ brightness: 1.0, contrast: 1.12, saturate: 0.92, sepia: 0.08 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#d4a373,#283618)',
  },
  {
    id: 'filmPrint2383',
    name: 'Kodak 2383',
    params: F({ brightness: 0.98, contrast: 1.14, saturate: 0.96, sepia: 0.1, hue: -2 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#c9b083,#3d301a)',
  },
  {
    id: 'filmPrint35mm',
    name: '35mm Film',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0.94, sepia: 0.12 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#d4a373,#283618)',
  },
  {
    id: 'fuji400h',
    name: 'Fuji 400H',
    params: F({ brightness: 1.05, contrast: 1.02, saturate: 0.88, hue: -6 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#fef3c7,#fcd34d)',
  },
  {
    id: 'fujiVelvia',
    name: 'Fuji Velvia 50',
    params: F({ brightness: 0.96, contrast: 1.22, saturate: 1.35, hue: 4 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#84cc16,#15803d)',
  },
  {
    id: 'kodakPortra400',
    name: 'Kodak Portra 400',
    params: F({ brightness: 1.04, contrast: 1.02, saturate: 0.96, hue: -5 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#fef08a,#f97316)',
  },
  {
    id: 'kodakPortra800',
    name: 'Kodak Portra 800',
    params: F({ brightness: 1.06, contrast: 1.0, saturate: 0.98, hue: -4 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#fde047,#fb923c)',
  },
  {
    id: 'ilfordHP5',
    name: 'Ilford HP5+',
    params: F({ brightness: 1.0, contrast: 1.18, saturate: 0, grayscale: 1 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#e5e7eb,#374151)',
  },
  {
    id: 'ilfordDelta3200',
    name: 'Ilford Delta 3200',
    params: F({ brightness: 0.95, contrast: 1.28, saturate: 0, grayscale: 1 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#9ca3af,#111827)',
  },

  /* ── RENK TONLARI / MOOD ── */
  {
    id: 'vivid',
    name: 'Canlı',
    params: F({ brightness: 1.03, contrast: 1.12, saturate: 1.5 }),
    swatch: 'linear-gradient(135deg,#f97316,#ec4899)',
  },
  {
    id: 'vividPlus',
    name: 'Canlı+',
    params: F({ brightness: 1.05, contrast: 1.18, saturate: 1.7 }),
    swatch: 'linear-gradient(135deg,#fb923c,#f43f5e)',
  },
  {
    id: 'warm',
    name: 'Sıcak',
    params: F({ brightness: 1.04, contrast: 1.03, saturate: 1.16, hue: -9 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#f97316)',
  },
  {
    id: 'warmHeavy',
    name: 'Sıcak+',
    params: F({ brightness: 1.06, contrast: 1.05, saturate: 1.3, hue: -16 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#f97316,#ea580c)',
  },
  {
    id: 'cool',
    name: 'Soğuk',
    params: F({ brightness: 0.99, contrast: 1.05, saturate: 1.1, hue: 11 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#38bdf8,#6366f1)',
  },
  {
    id: 'coolHeavy',
    name: 'Soğuk+',
    params: F({ brightness: 0.96, contrast: 1.1, saturate: 1.25, hue: 20 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#0ea5e9,#6366f1)',
  },
  {
    id: 'sunset',
    name: 'Gün Batımı',
    params: F({ brightness: 1.02, contrast: 1.06, saturate: 1.28, sepia: 0.1, hue: -14 }),
    overlay: 'sunset',
    swatch: 'linear-gradient(135deg,#fb7185,#7c3aed)',
  },
  {
    id: 'sunrise',
    name: 'Gün Doğumu',
    params: F({ brightness: 1.06, contrast: 1.04, saturate: 1.22, sepia: 0.08, hue: -10 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fde047,#f97316)',
  },
  {
    id: 'goldenHour',
    name: 'Altın Saat',
    params: F({ brightness: 1.06, contrast: 1.08, saturate: 1.22, hue: -12 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#b45309)',
  },
  {
    id: 'blueHour',
    name: 'Mavi Saat',
    params: F({ brightness: 0.92, contrast: 1.1, saturate: 1.15, hue: 18 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#1e3a8a,#0ea5e9)',
  },
  {
    id: 'teal',
    name: 'Turkuaz',
    params: F({ brightness: 0.98, contrast: 1.09, saturate: 1.14, hue: 9 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#2dd4bf,#0f766e)',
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
    id: 'ocean',
    name: 'Okyanus',
    params: F({ brightness: 0.95, contrast: 1.12, saturate: 1.2, hue: 22 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#0284c7,#0f172a)',
  },
  {
    id: 'arctic',
    name: 'Arktik',
    params: F({ brightness: 1.08, contrast: 1.05, saturate: 0.8, hue: 28 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#bae6fd,#0f172a)',
  },
  {
    id: 'volcanic',
    name: 'Volkanik',
    params: F({ brightness: 0.92, contrast: 1.2, saturate: 1.3, hue: -10 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#7f1d1d,#ea580c)',
  },

  /* ── STİLİSTİK / ESTETİK ── */
  {
    id: 'bw',
    name: 'Siyah Beyaz',
    params: F({ brightness: 1.03, contrast: 1.12, saturate: 0, grayscale: 1 }),
    swatch: 'linear-gradient(135deg,#e5e7eb,#111827)',
  },
  {
    id: 'bwHighContrast',
    name: 'S/B Yüksek Kontrast',
    params: F({ brightness: 1.0, contrast: 1.4, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fff,#000)',
  },
  {
    id: 'bwLowContrast',
    name: 'S/B Düşük Kontrast',
    params: F({ brightness: 1.1, contrast: 0.8, saturate: 0, grayscale: 1 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#d1d5db,#6b7280)',
  },
  {
    id: 'noir',
    name: 'Noir',
    params: F({ brightness: 0.92, contrast: 1.5, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#6b7280,#030712)',
  },
  {
    id: 'noirHard',
    name: 'Noir Hard',
    params: F({ brightness: 0.85, contrast: 1.7, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#374151,#000)',
  },
  {
    id: 'vintage',
    name: 'Vintage',
    params: F({ brightness: 1.05, contrast: 1.06, saturate: 0.84, sepia: 0.5, hue: -3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#d6b98c,#7c5c3b)',
  },
  {
    id: 'vintage1950',
    name: '1950s Vintage',
    params: F({ brightness: 1.04, contrast: 1.08, saturate: 0.8, sepia: 0.45, hue: -5 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#92400e)',
  },
  {
    id: 'vintage1970',
    name: '1970s Vintage',
    params: F({ brightness: 1.02, contrast: 1.1, saturate: 0.88, sepia: 0.35, hue: -8 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#fcd34d,#a16207)',
  },
  {
    id: 'vintage1980',
    name: '1980s Vintage',
    params: F({ brightness: 1.06, contrast: 1.12, saturate: 1.15, hue: 4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f472b6,#60a5fa)',
  },
  {
    id: 'vintage1990',
    name: '1990s Vintage',
    params: F({ brightness: 1.03, contrast: 1.08, saturate: 0.95, sepia: 0.15 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#c4b5fd,#fde68a)',
  },
  {
    id: 'retro',
    name: 'Retro',
    params: F({ brightness: 1.04, contrast: 1.12, saturate: 0.92, sepia: 0.32 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#f59e0b,#78350f)',
  },
  {
    id: 'retro80s',
    name: '80s Retro',
    params: F({ brightness: 1.08, contrast: 1.15, saturate: 1.4, hue: 6 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f472b6,#60a5fa)',
  },
  {
    id: 'retro90s',
    name: '90s Retro',
    params: F({ brightness: 1.02, contrast: 1.1, saturate: 1.05, sepia: 0.12 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#fde68a,#c4b5fd)',
  },
  {
    id: 'polaroid',
    name: 'Polaroid',
    params: F({ brightness: 1.08, contrast: 1.02, saturate: 0.9, sepia: 0.24 }),
    overlay: 'lightLeak',
    swatch: 'linear-gradient(135deg,#ffe8cc,#c7a17a)',
  },
  {
    id: 'instagram1977',
    name: '1977',
    params: F({ brightness: 1.1, contrast: 0.95, saturate: 0.9, sepia: 0.18, hue: -5 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fcd34d)',
  },
  {
    id: 'instagramAmaro',
    name: 'Amaro',
    params: F({ brightness: 1.12, contrast: 1.05, saturate: 1.1, sepia: 0.1, hue: -3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#fbbf24)',
  },
  {
    id: 'instagramMayfair',
    name: 'Mayfair',
    params: F({ brightness: 1.08, contrast: 1.1, saturate: 1.05, sepia: 0.08 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef08a,#fde047)',
  },
  {
    id: 'instagramRise',
    name: 'Rise',
    params: F({ brightness: 1.15, contrast: 0.92, saturate: 0.95, sepia: 0.15, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fcd34d)',
  },
  {
    id: 'instagramHudson',
    name: 'Hudson',
    params: F({ brightness: 0.98, contrast: 1.2, saturate: 1.1, hue: 8 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#7dd3fc,#1e3a8a)',
  },
  {
    id: 'instagramValencia',
    name: 'Valencia',
    params: F({ brightness: 1.06, contrast: 1.02, saturate: 0.88, sepia: 0.28, hue: -10 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fde047,#f97316)',
  },
  {
    id: 'instagramXPro2',
    name: 'X-Pro II',
    params: F({ brightness: 1.02, contrast: 1.25, saturate: 1.3, sepia: 0.15, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde047,#ea580c)',
  },
  {
    id: 'instagramLoFi',
    name: 'Lo-Fi',
    params: F({ brightness: 1.05, contrast: 1.15, saturate: 1.1, sepia: 0.25, hue: -5 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fcd34d,#f97316)',
  },
  {
    id: 'instagramEarlybird',
    name: 'Earlybird',
    params: F({ brightness: 1.1, contrast: 0.9, saturate: 0.85, sepia: 0.3, hue: -12 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fcd34d)',
  },
  {
    id: 'instagramSierra',
    name: 'Sierra',
    params: F({ brightness: 1.08, contrast: 0.95, saturate: 0.88, sepia: 0.2, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#fcd34d)',
  },
  {
    id: 'instagramBrannan',
    name: 'Brannan',
    params: F({ brightness: 1.02, contrast: 1.15, saturate: 0.9, sepia: 0.35, hue: -6 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'instagramInkwell',
    name: 'Inkwell',
    params: F({ brightness: 1.0, contrast: 1.25, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fff,#000)',
  },
  {
    id: 'instagramNashville',
    name: 'Nashville',
    params: F({ brightness: 1.08, contrast: 0.98, saturate: 0.95, sepia: 0.2, hue: -5 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fef3c7,#fde047)',
  },
  {
    id: 'instagramToaster',
    name: 'Toaster',
    params: F({ brightness: 1.12, contrast: 1.0, saturate: 1.1, sepia: 0.25, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde047,#f97316)',
  },
  {
    id: 'instagramWalden',
    name: 'Walden',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0.85, sepia: 0.4, hue: -10 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'instagramLark',
    name: 'Lark',
    params: F({ brightness: 1.12, contrast: 1.05, saturate: 1.05, sepia: 0.05, hue: 3 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fef08a,#fde047)',
  },
  {
    id: 'instagramGingham',
    name: 'Gingham',
    params: F({ brightness: 1.05, contrast: 0.98, saturate: 0.92, sepia: 0.15, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fde68a)',
  },
  {
    id: 'instagramClarendon',
    name: 'Clarendon',
    params: F({ brightness: 1.02, contrast: 1.25, saturate: 1.25, hue: 2 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fbbf24,#f97316)',
  },
  {
    id: 'instagramGingham',
    name: 'Gingham',
    params: F({ brightness: 1.05, contrast: 0.98, saturate: 0.92, sepia: 0.15, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fde68a)',
  },
  {
    id: 'instagramReyes',
    name: 'Reyes',
    params: F({ brightness: 1.1, contrast: 0.9, saturate: 0.85, sepia: 0.28, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'instagramJuno',
    name: 'Juno',
    params: F({ brightness: 1.05, contrast: 1.1, saturate: 1.15, sepia: 0.1, hue: -3 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#f97316)',
  },
  {
    id: 'instagramSlumber',
    name: 'Slumber',
    params: F({ brightness: 1.05, contrast: 0.95, saturate: 0.85, sepia: 0.2, hue: -6 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#fcd34d)',
  },
  {
    id: 'instagramCrema',
    name: 'Crema',
    params: F({ brightness: 1.02, contrast: 1.15, saturate: 0.88, sepia: 0.22, hue: -5 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'instagramLudwig',
    name: 'Ludwig',
    params: F({ brightness: 1.0, contrast: 1.2, saturate: 1.1, hue: 5 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#7dd3fc,#1e3a8a)',
  },
  {
    id: 'instagramAden',
    name: 'Aden',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0.85, sepia: 0.2, hue: -10 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'instagramPerpetua',
    name: 'Perpetua',
    params: F({ brightness: 1.08, contrast: 0.95, saturate: 0.95, sepia: 0.15, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fef3c7,#fde68a)',
  },

  /* ── DÜŞÜNCELİ / ARTİSTİK ── */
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
    id: 'matte',
    name: 'Mat',
    params: F({ brightness: 1.1, contrast: 0.88, saturate: 0.88, sepia: 0.04 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#cbd5e1,#64748b)',
  },
  {
    id: 'faded',
    name: 'Soluk',
    params: F({ brightness: 1.12, contrast: 0.82, saturate: 0.78, sepia: 0.08 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#e2e8f0,#94a3b8)',
  },
  {
    id: 'dreamy',
    name: 'Hayal',
    params: F({ brightness: 1.1, contrast: 0.94, saturate: 1.16, blur: 1.2 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f5d0fe,#a5f3fc)',
  },
  {
    id: 'ethereal',
    name: 'Ethereal',
    params: F({ brightness: 1.15, contrast: 0.88, saturate: 1.1, blur: 2.0 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#fce7f3,#dbeafe)',
  },
  {
    id: 'pastel',
    name: 'Pastel',
    params: F({ brightness: 1.14, contrast: 0.9, saturate: 1.08, sepia: 0.06 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#fde68a,#c4b5fd)',
  },
  {
    id: 'candy',
    name: 'Şeker',
    params: F({ brightness: 1.08, contrast: 1.02, saturate: 1.4, hue: 8 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f9a8d4,#93c5fd)',
  },
  {
    id: 'candyPop',
    name: 'Şeker Pop',
    params: F({ brightness: 1.1, contrast: 1.08, saturate: 1.6, hue: 12 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f472b6,#60a5fa)',
  },
  {
    id: 'moody',
    name: 'Karamsar',
    params: F({ brightness: 0.88, contrast: 1.28, saturate: 0.8, hue: 4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#334155,#020617)',
  },
  {
    id: 'moodyDark',
    name: 'Karamsar Koyu',
    params: F({ brightness: 0.8, contrast: 1.4, saturate: 0.7, hue: 8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#1e293b,#020617)',
  },
  {
    id: 'gothic',
    name: 'Gotik',
    params: F({ brightness: 0.85, contrast: 1.35, saturate: 0.6, hue: 10 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#581c87,#0f172a)',
  },
  {
    id: 'melancholic',
    name: 'Melankolik',
    params: F({ brightness: 0.92, contrast: 1.15, saturate: 0.75, hue: 12 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#64748b,#0f172a)',
  },
  {
    id: 'mystery',
    name: 'Gizem',
    params: F({ brightness: 0.9, contrast: 1.2, saturate: 0.85, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#312e81,#0f172a)',
  },

  /* ── TEKNOLOJİ / DİJİTAL ── */
  {
    id: 'cyberpunk',
    name: 'Cyberpunk',
    params: F({ brightness: 0.98, contrast: 1.24, saturate: 1.45, hue: 18 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#00f5d4,#f72585)',
  },
  {
    id: 'cyberpunkNeon',
    name: 'Cyberpunk Neon',
    params: F({ brightness: 1.0, contrast: 1.3, saturate: 1.6, hue: 24 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#22d3ee,#f0abfc)',
  },
  {
    id: 'neon',
    name: 'Neon',
    params: F({ brightness: 1.05, contrast: 1.3, saturate: 1.7, hue: -22 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f0f,#0ff)',
  },
  {
    id: 'synthwave',
    name: 'Synthwave',
    params: F({ brightness: 1.0, contrast: 1.25, saturate: 1.5, hue: 28 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#f0abfc,#60a5fa)',
  },
  {
    id: 'vaporwave',
    name: 'Vaporwave',
    params: F({ brightness: 1.06, contrast: 1.05, saturate: 1.3, hue: 22 }),
    overlay: 'dream',
    swatch: 'linear-gradient(135deg,#f0abfc,#60a5fa)',
  },
  {
    id: 'glitch',
    name: 'Glitch',
    params: F({ brightness: 1.02, contrast: 1.2, saturate: 1.3, hue: 10 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#22c55e)',
  },
  {
    id: 'datamosh',
    name: 'Datamosh',
    params: F({ brightness: 1.05, contrast: 1.15, saturate: 1.4, hue: 15 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#a855f7,#22d3ee)',
  },
  {
    id: 'matrix',
    name: 'Matrix',
    params: F({ brightness: 0.95, contrast: 1.2, saturate: 1.8, hue: 80 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#22c55e,#14532d)',
  },
  {
    id: 'terminal',
    name: 'Terminal',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1, hue: 80 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#22c55e,#052e16)',
  },
  {
    id: 'hologram',
    name: 'Hologram',
    params: F({ brightness: 1.1, contrast: 1.15, saturate: 1.3, hue: 180 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#22d3ee,#0891b2)',
  },
  {
    id: 'digitalRain',
    name: 'Dijital Yağmur',
    params: F({ brightness: 0.9, contrast: 1.3, saturate: 1.5, hue: 75 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#22c55e,#14532d)',
  },

  /* ── ÖZEL ETKİLER ── */
  {
    id: 'infrared',
    name: 'Kızılötesi',
    params: F({ brightness: 1.02, contrast: 1.2, saturate: 1.8, hue: 120 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#22c55e)',
  },
  {
    id: 'infraredBW',
    name: 'Kızılötesi S/B',
    params: F({ brightness: 1.0, contrast: 1.3, saturate: 0, grayscale: 1, hue: 120 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fff,#000)',
  },
  {
    id: 'nightVision',
    name: 'Gece Görüş',
    params: F({ brightness: 1.0, contrast: 1.25, saturate: 0, grayscale: 1, hue: 70 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#22c55e,#052e16)',
  },
  {
    id: 'thermal',
    name: 'Termal',
    params: F({ brightness: 1.0, contrast: 1.3, saturate: 1.5, hue: -30 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#fbbf24,#22c55e)',
  },
  {
    id: 'xray',
    name: 'Röntgen',
    params: F({ brightness: 1.1, contrast: 1.2, saturate: 0, grayscale: 1, invert: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fff,#000)',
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
    id: 'punchHard',
    name: 'Kontrast Hard',
    params: F({ brightness: 1.0, contrast: 1.5, saturate: 1.3 }),
    swatch: 'linear-gradient(135deg,#fff,#000)',
  },
  {
    id: 'lowlight',
    name: 'Az Işık',
    params: F({ brightness: 1.24, contrast: 1.04, saturate: 1.06 }),
    overlay: 'night',
    swatch: 'linear-gradient(135deg,#334155,#0f172a)',
  },
  {
    id: 'highKey',
    name: 'High Key',
    params: F({ brightness: 1.2, contrast: 0.95, saturate: 1.1 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#fff,#e5e7eb)',
  },
  {
    id: 'lowKey',
    name: 'Low Key',
    params: F({ brightness: 0.7, contrast: 1.4, saturate: 0.9 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#111,#000)',
  },
  {
    id: 'hdr',
    name: 'HDR Look',
    params: F({ brightness: 1.05, contrast: 1.25, saturate: 1.35 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fbbf24,#f97316)',
  },
  {
    id: 'hdrStrong',
    name: 'HDR Strong',
    params: F({ brightness: 1.1, contrast: 1.4, saturate: 1.5 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fbbf24,#ea580c)',
  },
  {
    id: 'lomo',
    name: 'Lomo',
    params: F({ brightness: 1.02, contrast: 1.2, saturate: 1.3, sepia: 0.15, hue: -5 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fcd34d,#f97316)',
  },
  {
    id: 'holga',
    name: 'Holga',
    params: F({ brightness: 1.0, contrast: 1.15, saturate: 1.1, sepia: 0.2, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#d6b98c,#7c5c3b)',
  },
  {
    id: 'diana',
    name: 'Diana F+',
    params: F({ brightness: 1.04, contrast: 1.1, saturate: 1.05, sepia: 0.18, hue: -4 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'pinhole',
    name: 'Pinhole',
    params: F({ brightness: 0.95, contrast: 1.1, saturate: 0.8, grayscale: 0.3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#9ca3af,#374151)',
  },
  {
    id: 'tintype',
    name: 'Tintype',
    params: F({ brightness: 0.9, contrast: 1.3, saturate: 0, grayscale: 1, sepia: 0.3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#6b7280,#111827)',
  },
  {
    id: 'cyanotype',
    name: 'Siyanotip',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1, hue: 200 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#0ea5e9,#0c4a6e)',
  },
  {
    id: 'platinum',
    name: 'Platin Baskı',
    params: F({ brightness: 1.0, contrast: 1.15, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#e5e7eb,#6b7280)',
  },
  {
    id: 'autochrome',
    name: 'Otokrom',
    params: F({ brightness: 1.02, contrast: 1.05, saturate: 0.9, sepia: 0.2, hue: -5 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#fde68a,#f59e0b)',
  },
  {
    id: 'duotoneBlueGold',
    name: 'Duotone Mavi-Altın',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#0f172a,#fbbf24)',
  },
  {
    id: 'duotoneTealOrange',
    name: 'Duotone Teal-Turuncu',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#0f766e,#ea580c)',
  },
  {
    id: 'duotonePinkGreen',
    name: 'Duotone Pembe-Yeşil',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#be185d,#15803d)',
  },
  {
    id: 'duotonePurpleYellow',
    name: 'Duotone Mor-Sarı',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0, grayscale: 1 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#581c87,#fde047)',
  },
  {
    id: 'tritone',
    name: 'Trigon',
    params: F({ brightness: 1.0, contrast: 1.1, saturate: 0.3, sepia: 0.3 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#1e293b,#fbbf24,#0ea5e9)',
  },

  /* ── SPUNKRAM / ATOM DEMO PAKETİ ── */
  {
    id: 'atomCinematic',
    name: 'ATOM Sinematik',
    pack: 'Spunkram',
    params: F({ brightness: 0.97, contrast: 1.24, saturate: 0.92, hue: -6 }),
    overlay: 'bokehWarm',
    swatch: 'linear-gradient(135deg,#1e293b,#f59e0b)',
  },
  {
    id: 'atomTeal',
    name: 'ATOM Teal',
    pack: 'Spunkram',
    params: F({ brightness: 1.0, contrast: 1.18, saturate: 1.16, hue: -14 }),
    overlay: 'teal',
    swatch: 'linear-gradient(135deg,#0e7490,#f97316)',
  },
  {
    id: 'atomBokeh',
    name: 'ATOM Bokeh',
    pack: 'Spunkram',
    params: F({ brightness: 1.04, contrast: 1.08, saturate: 1.1, hue: -4 }),
    overlay: 'bokeh',
    swatch: 'linear-gradient(135deg,#93c5fd,#1d4ed8)',
  },
  {
    id: 'atomBokehWarm',
    name: 'ATOM Bokeh Sıcak',
    pack: 'Spunkram',
    params: F({ brightness: 1.06, contrast: 1.05, saturate: 1.18, hue: 8 }),
    overlay: 'bokehWarm',
    swatch: 'linear-gradient(135deg,#fde68a,#f97316)',
  },
  {
    id: 'atomFilmBurn',
    name: 'ATOM Film Yanığı',
    pack: 'Spunkram',
    params: F({ brightness: 0.98, contrast: 1.2, saturate: 1.12, hue: 5 }),
    overlay: 'filmBurnGlow',
    swatch: 'linear-gradient(135deg,#fbbf24,#b91c1c)',
  },
  {
    id: 'atomDust',
    name: 'ATOM Toz',
    pack: 'Spunkram',
    params: F({ brightness: 0.96, contrast: 1.12, saturate: 0.82, sepia: 0.18 }),
    overlay: 'dust',
    swatch: 'linear-gradient(135deg,#d6d3d1,#78716c)',
  },
  {
    id: 'atomVHS',
    name: 'ATOM VHS',
    pack: 'Spunkram',
    params: F({ brightness: 1.02, contrast: 1.16, saturate: 1.3, hue: -6 }),
    overlay: 'vhsStatic',
    swatch: 'linear-gradient(135deg,#22d3ee,#a855f7)',
  },
  {
    id: 'atomBadTV',
    name: 'ATOM Bozuk TV',
    pack: 'Spunkram',
    params: F({ brightness: 0.94, contrast: 1.3, saturate: 0.7, hue: 10 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#64748b,#0f172a)',
  },
  {
    id: 'atomGlitch',
    name: 'ATOM Glitch',
    pack: 'Spunkram',
    params: F({ brightness: 1.04, contrast: 1.22, saturate: 1.4, hue: -22 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#f43f5e,#22d3ee)',
  },
  {
    id: 'atomDigital',
    name: 'ATOM Dijital',
    pack: 'Spunkram',
    params: F({ brightness: 1.0, contrast: 1.26, saturate: 1.2, hue: 18 }),
    overlay: 'scratches',
    swatch: 'linear-gradient(135deg,#818cf8,#22c55e)',
  },
  {
    id: 'atomNoise',
    name: 'ATOM Gürültü',
    pack: 'Spunkram',
    params: F({ brightness: 0.95, contrast: 1.34, saturate: 0.9, grayscale: 0.12 }),
    overlay: 'grain',
    swatch: 'linear-gradient(135deg,#9ca3af,#111827)',
  },
  {
    id: 'atomIman',
    name: 'ATOM Iman',
    pack: 'Spunkram',
    params: F({ brightness: 0.94, contrast: 1.28, saturate: 0.86, hue: -10 }),
    overlay: 'nightBlue',
    swatch: 'linear-gradient(135deg,#0f172a,#eab308)',
  },
  {
    id: 'atomMoody',
    name: 'ATOM Moody',
    pack: 'Spunkram',
    params: F({ brightness: 0.88, contrast: 1.3, saturate: 0.74, hue: -8 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#334155,#020617)',
  },
  {
    id: 'atomCream',
    name: 'ATOM Krem',
    pack: 'Spunkram',
    params: F({ brightness: 1.08, contrast: 0.94, saturate: 0.88, sepia: 0.16 }),
    overlay: 'fade',
    swatch: 'linear-gradient(135deg,#fef3c7,#d6b98c)',
  },
  {
    id: 'atomFadedFilm',
    name: 'ATOM Soluk Film',
    pack: 'Spunkram',
    params: F({ brightness: 1.05, contrast: 0.86, saturate: 0.72, sepia: 0.22, grayscale: 0.1 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#d6c7a1,#6b5b45)',
  },
  {
    id: 'atomKodak',
    name: 'ATOM Kodak',
    pack: 'Spunkram',
    params: F({ brightness: 1.02, contrast: 1.12, saturate: 1.18, hue: 4, sepia: 0.08 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#fbbf24,#dc2626)',
  },
  {
    id: 'atomFuji',
    name: 'ATOM Fuji',
    pack: 'Spunkram',
    params: F({ brightness: 1.03, contrast: 1.1, saturate: 1.12, hue: -8 }),
    overlay: 'cool',
    swatch: 'linear-gradient(135deg,#34d399,#0ea5e9)',
  },
  {
    id: 'atomNightCall',
    name: 'ATOM Gece',
    pack: 'Spunkram',
    params: F({ brightness: 0.9, contrast: 1.24, saturate: 0.9, hue: -16 }),
    overlay: 'nightBlue',
    swatch: 'linear-gradient(135deg,#1e3a8a,#0f172a)',
  },
  {
    id: 'atomStory',
    name: 'ATOM Story',
    pack: 'Spunkram',
    params: F({ brightness: 1.06, contrast: 1.08, saturate: 1.24, hue: 6 }),
    overlay: 'dreamGlow',
    swatch: 'linear-gradient(135deg,#f472b6,#a78bfa)',
  },
  {
    id: 'atomReels',
    name: 'ATOM Reels',
    pack: 'Spunkram',
    params: F({ brightness: 1.08, contrast: 1.14, saturate: 1.36, hue: -4 }),
    overlay: 'dreamGlow',
    swatch: 'linear-gradient(135deg,#fb7185,#8b5cf6)',
  },
  {
    id: 'atomTikTok',
    name: 'ATOM TikTok',
    pack: 'Spunkram',
    params: F({ brightness: 1.05, contrast: 1.18, saturate: 1.42, hue: 12 }),
    overlay: 'vignette',
    swatch: 'linear-gradient(135deg,#22d3ee,#f472b6)',
  },
  {
    id: 'atomYouTube',
    name: 'ATOM YouTube',
    pack: 'Spunkram',
    params: F({ brightness: 1.02, contrast: 1.12, saturate: 1.22, hue: 3 }),
    overlay: 'warm',
    swatch: 'linear-gradient(135deg,#ef4444,#f97316)',
  },
  {
    id: 'atomLuxury',
    name: 'ATOM Lüks',
    pack: 'Spunkram',
    params: F({ brightness: 0.94, contrast: 1.22, saturate: 0.86, hue: -6 }),
    overlay: 'film',
    swatch: 'linear-gradient(135deg,#111827,#d4af37)',
  },
  {
    id: 'atomSoftLight',
    name: 'ATOM Yumuşak Işık',
    pack: 'Spunkram',
    params: F({ brightness: 1.12, contrast: 0.92, saturate: 1.06 }),
    overlay: 'dreamGlow',
    swatch: 'linear-gradient(135deg,#fef9c3,#bae6fd)',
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
    case 'halation':
      return {
        fill: (ctx, w, h) => {
          const r = Math.min(w, h) * 0.4
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
          g.addColorStop(0, `rgba(255,200,100,${(0.25 * t).toFixed(3)})`)
          g.addColorStop(0.5, `rgba(255,150,50,${(0.12 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'bloom':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(w, h) * 0.5)
          g.addColorStop(0, `rgba(255,255,255,${(0.15 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'cinemaScope':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          const bar = 0.12 * t
          g.addColorStop(0, 'rgba(0,0,0,1)')
          g.addColorStop(bar, 'rgba(0,0,0,1)')
          g.addColorStop(bar + 0.001, 'rgba(0,0,0,0)')
          g.addColorStop(1 - bar - 0.001, 'rgba(0,0,0,0)')
          g.addColorStop(1 - bar, 'rgba(0,0,0,1)')
          g.addColorStop(1, 'rgba(0,0,0,1)')
          return g
        },
        composite: 'source-over',
      }
    case 'anamorphic':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, 'rgba(0,0,0,0)')
          g.addColorStop(0.5, `rgba(255,200,100,${(0.08 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'letterbox':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          const bar = 0.15 * t
          g.addColorStop(0, 'rgba(0,0,0,1)')
          g.addColorStop(bar, 'rgba(0,0,0,1)')
          g.addColorStop(bar + 0.001, 'rgba(0,0,0,0)')
          g.addColorStop(1 - bar - 0.001, 'rgba(0,0,0,0)')
          g.addColorStop(1 - bar, 'rgba(0,0,0,1)')
          g.addColorStop(1, 'rgba(0,0,0,1)')
          return g
        },
        composite: 'source-over',
      }
    case 'bokeh':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(-w * 0.28, -h * 0.3, 0, -w * 0.28, -h * 0.3, Math.hypot(w, h) * 0.75)
          g.addColorStop(0, `rgba(140,200,255,${(0.3 * t).toFixed(3)})`)
          g.addColorStop(0.45, `rgba(90,140,255,${(0.12 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'bokehWarm':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(w * 0.3, -h * 0.28, 0, w * 0.3, -h * 0.28, Math.hypot(w, h) * 0.78)
          g.addColorStop(0, `rgba(255,214,150,${(0.34 * t).toFixed(3)})`)
          g.addColorStop(0.5, `rgba(255,150,90,${(0.14 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'dust':
      return { fill: `rgba(255,246,220,${(0.05 * t).toFixed(3)})`, composite: 'overlay' }
    case 'scratches':
      return { fill: `rgba(255,255,255,${(0.04 * t).toFixed(3)})`, composite: 'overlay' }
    case 'vhsStatic':
      return { fill: `rgba(120,220,255,${(0.055 * t).toFixed(3)})`, composite: 'overlay' }
    case 'filmBurnGlow':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(w * 0.5, h * 0.55, 0, w * 0.5, h * 0.55, Math.hypot(w, h) * 0.6)
          g.addColorStop(0, `rgba(255,170,60,${(0.4 * t).toFixed(3)})`)
          g.addColorStop(0.5, `rgba(255,90,30,${(0.2 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'nightBlue':
      return {
        fill: (ctx, _w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, `rgba(30,60,140,${(0.3 * t).toFixed(3)})`)
          g.addColorStop(1, `rgba(5,10,35,${(0.34 * t).toFixed(3)})`)
          return g
        },
        composite: 'multiply',
      }
    case 'dreamGlow':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(w, h) * 0.55)
          g.addColorStop(0, `rgba(255,235,250,${(0.18 * t).toFixed(3)})`)
          g.addColorStop(0.6, `rgba(190,220,255,${(0.1 * t).toFixed(3)})`)
          g.addColorStop(1, 'rgba(0,0,0,0)')
          return g
        },
        composite: 'screen',
      }
    case 'focusPeaking':
      return {
        fill: (ctx, w, h) => {
          const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2)
          g.addColorStop(0, `rgba(255,0,255,${(0.4 * t).toFixed(3)})`)
          g.addColorStop(0.5, 'rgba(0,0,0,0)')
          g.addColorStop(1, `rgba(255,0,255,${(0.4 * t).toFixed(3)})`)
          return g
        },
        composite: 'screen',
      }
    case 'sfxThock':
    case 'sfxWhoosh':
    case 'sfxPop':
    case 'sfxClick':
    case 'sfxShimmer':
    case 'sfxChime':
    case 'sfxScratch':
    case 'sfxPaper':
      // SFX efektleri ses tabanlı, görsel overlay yok
      return { fill: 'rgba(0,0,0,0)', composite: 'source-over' }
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
  kind?: 'slider' | 'color' | 'toggle' | 'select' | 'curve'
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
  /* ── IŞIK EFEKTLERİ ── */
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
    type: 'bloomSoft',
    name: 'Soft Bloom',
    category: 'light',
    description: 'Yumuşak, romantik bloom.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'radius', label: 'Yarıçap', min: 5, max: 80, step: 1, default: 35 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.6 },
    ],
  },
  {
    type: 'bloomIntense',
    name: 'Intense Bloom',
    category: 'light',
    description: 'Ağır, sinematik bloom.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.7 },
      { key: 'radius', label: 'Yarıçap', min: 10, max: 100, step: 1, default: 50 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },
  {
    type: 'lensFlare',
    name: 'Lens Flare',
    category: 'light',
    description: 'Objektif flaresı / ışık yansıması.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'hue', label: 'Renk Tonu', min: 0, max: 360, step: 1, default: 45 },
      { key: 'streaks', label: 'Çizgi Sayısı', min: 0, max: 8, step: 1, default: 4 },
    ],
  },
  {
    type: 'anamorphicFlare',
    name: 'Anamorphic Flare',
    category: 'light',
    description: 'Sinema anamorfik flaresı (yatay çizgi).',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#fbbf24', kind: 'color' },
      { key: 'width', label: 'Genişlik', min: 0.5, max: 5, step: 0.1, default: 2 },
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
      { key: 'roundness', label: 'Yuvarlaklık', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'vignetteColor',
    name: 'Renkli Vinyet',
    category: 'light',
    description: 'Renkli köşe karartması.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'size', label: 'Boyut', min: 0.1, max: 1, step: 0.01, default: 0.55 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#1a0a0a', kind: 'color' },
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
      { key: 'position', label: 'Pozisyon', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'lightLeakMulti',
    name: 'Çoklu Işık Sızıntısı',
    category: 'light',
    description: 'Birden fazla ışık sızıntısı katmanı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'count', label: 'Sayı', min: 1, max: 5, step: 1, default: 3 },
      { key: 'hueShift', label: 'Renk Kayması', min: 0, max: 180, step: 1, default: 60 },
    ],
  },
  {
    type: 'godRays',
    name: 'Tanrı Işınları',
    category: 'light',
    description: 'Hacimsel ışınlar / crepuscular rays.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.45 },
      { key: 'density', label: 'Yoğunluk', min: 0.1, max: 1, step: 0.05, default: 0.4 },
      { key: 'decay', label: 'Çürüme', min: 0.9, max: 0.99, step: 0.001, default: 0.96 },
      { key: 'weight', label: 'Ağırlık', min: 0.1, max: 1, step: 0.05, default: 0.5 },
    ],
  },
  {
    type: 'halation',
    name: 'Halation',
    category: 'light',
    description: 'Film halationı / parlak kenarların yumuşak ışığı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'spread', label: 'Yayılma', min: 0.5, max: 5, step: 0.1, default: 1.5 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.7 },
    ],
  },
  {
    type: 'exposure',
    name: 'Pozlama',
    category: 'light',
    description: 'Genel pozlama ayarı.',
    params: [
      { key: 'amount', label: 'EV', min: -3, max: 3, step: 0.1, default: 0 },
    ],
  },
  {
    type: 'contrast',
    name: 'Kontrast',
    category: 'light',
    description: 'Genel kontrast.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 2, step: 0.01, default: 1 },
    ],
  },
  {
    type: 'highlights',
    name: 'Parlaklar',
    category: 'light',
    description: 'Parlak alanları ayarlar.',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'shadows',
    name: 'Gölgeler',
    category: 'light',
    description: 'Karanlık alanları ayarlar.',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'whites',
    name: 'Beyazlar',
    category: 'light',
    description: 'Beyaz nokta.',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'blacks',
    name: 'Siyahlar',
    category: 'light',
    description: 'Siyah nokta.',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },

  /* ── BULANIK EFEKTLER ── */
  {
    type: 'grain',
    name: 'Gren',
    category: 'art',
    description: 'Film greni / analog doku.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'size', label: 'Tane', min: 1, max: 6, step: 1, default: 2 },
      { key: 'color', label: 'Renkli', min: 0, max: 1, step: 1, default: 0, kind: 'toggle' },
    ],
  },
  {
    type: 'grainFine',
    name: 'İnce Gren',
    category: 'art',
    description: 'Ince, zarif film greni.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.25 },
      { key: 'size', label: 'Tane', min: 1, max: 3, step: 1, default: 1 },
    ],
  },
  {
    type: 'grainHeavy',
    name: 'Ağır Gren',
    category: 'art',
    description: 'Yoğun, görünür film greni.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'size', label: 'Tane', min: 3, max: 8, step: 1, default: 5 },
    ],
  },
  {
    type: 'grainColor',
    name: 'Renkli Gren',
    category: 'art',
    description: 'RGB kanallarında ayrı gren.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'size', label: 'Tane', min: 1, max: 4, step: 1, default: 2 },
      { key: 'saturation', label: 'Doygunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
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
    type: 'blurGaussian',
    name: 'Gaussian Blur',
    category: 'blur',
    description: 'Gauss dağılımlı bulanıklık.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 50, step: 0.5, default: 8 },
      { key: 'quality', label: 'Kalite', min: 1, max: 5, step: 1, default: 3 },
    ],
  },
  {
    type: 'blurBox',
    name: 'Box Blur',
    category: 'blur',
    description: 'Kutu bulanıklığı (hızlı).',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 30, step: 0.5, default: 6 },
      { key: 'iterations', label: 'Yineleme', min: 1, max: 5, step: 1, default: 3 },
    ],
  },
  {
    type: 'motionBlur',
    name: 'Hareket Bulanıklığı',
    category: 'blur',
    description: 'Yatay hareket bulanıklığı.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 30, step: 0.5, default: 8 },
      { key: 'angle', label: 'Açı', min: 0, max: 180, step: 1, default: 0 },
      { key: 'samples', label: 'Örnek', min: 4, max: 32, step: 1, default: 12 },
    ],
  },
  {
    type: 'radialBlur',
    name: 'Radial Blur',
    category: 'blur',
    description: 'Merkezden dışarı doğru bulanıklık.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'centerX', label: 'Merkez X', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'centerY', label: 'Merkez Y', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'zoomBlur',
    name: 'Zoom Blur',
    category: 'blur',
    description: 'Zoom hareketi bulanıklığı.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'centerX', label: 'Merkez X', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'centerY', label: 'Merkez Y', min: 0, max: 1, step: 0.01, default: 0.5 },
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
    type: 'orthicon',
    name: 'Orthicon Glow',
    category: 'blur',
    description: 'Eski TV kamerası ışıması.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'diffusion',
    name: 'Difüzyon',
    category: 'blur',
    description: 'Işık yayılımı / soft focus.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'bloom', label: 'Bloom', min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },
  {
    type: 'tiltShift',
    name: 'Tilt-Shift',
    category: 'blur',
    description: 'Makara etkisi / sahte minyatür.',
    params: [
      { key: 'amount', label: 'Bulanıklık', min: 0, max: 30, step: 0.5, default: 12 },
      { key: 'focusY', label: 'Odak Y', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'focusHeight', label: 'Odak Yüksekliği', min: 0.05, max: 0.5, step: 0.01, default: 0.15 },
      { key: 'falloff', label: 'Geçiş', min: 0.01, max: 0.2, step: 0.005, default: 0.05 },
    ],
  },

  /* ── BOZULMA / DISTORT ── */
  {
    type: 'pixelate',
    name: 'Pikselleştir',
    category: 'distort',
    description: 'Görüntüyü bloklara böler.',
    params: [{ key: 'amount', label: 'Blok', min: 0, max: 1, step: 0.01, default: 0.35 }],
  },
  {
    type: 'pixelateRect',
    name: 'Dikdörtgen Piksel',
    category: 'distort',
    description: 'Dikdörtgen bloklar (ASCII tarzı).',
    params: [
      { key: 'amount', label: 'Blok', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'aspect', label: 'En-Boy', min: 0.2, max: 5, step: 0.1, default: 2 },
    ],
  },
  {
    type: 'chromatic',
    name: 'Kromatik Kayma',
    category: 'distort',
    description: 'RGB kanallarını kaydırır.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'offset', label: 'Kayma', min: 0, max: 24, step: 0.5, default: 5 },
      { key: 'angle', label: 'Açı', min: 0, max: 360, step: 1, default: 0 },
    ],
  },
  {
    type: 'chromaticAberration',
    name: 'Kromatik Abarasyon',
    category: 'distort',
    description: 'Objektif kromatik abarasyonu.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.25 },
      { key: 'radial', label: 'Radial', min: 0, max: 1, step: 1, default: 1, kind: 'toggle' },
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
    type: 'vhsHeavy',
    name: 'VHS Ağır',
    category: 'distort',
    description: 'Ağır VHS bozulması.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.8 }],
  },
  {
    type: 'glitch',
    name: 'Glitch',
    category: 'distort',
    description: 'Dijital bozulma / glitch.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 }],
  },
  {
    type: 'glitchBlocks',
    name: 'Glitch Bloklar',
    category: 'distort',
    description: 'Blok bazlı glitch.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'blockSize', label: 'Blok', min: 4, max: 64, step: 1, default: 16 },
      { key: 'frequency', label: 'Frekans', min: 0.1, max: 2, step: 0.1, default: 0.5 },
    ],
  },
  {
    type: 'glitchSlice',
    name: 'Glitch Dilimler',
    category: 'distort',
    description: 'Yatay dilim glitch.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'sliceHeight', label: 'Dilim', min: 2, max: 32, step: 1, default: 8 },
      { key: 'offset', label: 'Kayma', min: 0, max: 100, step: 1, default: 20 },
    ],
  },
  {
    type: 'glitchRGB',
    name: 'Glitch RGB',
    category: 'distort',
    description: 'RGB kanalları için ayrı glitch.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.4 },
      { key: 'speed', label: 'Hız', min: 0.1, max: 5, step: 0.1, default: 1 },
    ],
  },
  {
    type: 'shake',
    name: 'Sarsıntı',
    category: 'distort',
    description: 'Kamera sarsıntısı ekler.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.25 }],
  },
  {
    type: 'shakeHeavy',
    name: 'Sarsıntı Ağır',
    category: 'distort',
    description: 'Ağır kamera sarsıntısı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'rotation', label: 'Dönüş', min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },
  {
    type: 'earthquake',
    name: 'Deprem',
    category: 'distort',
    description: 'Deprem etkisi.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'frequency', label: 'Frekans', min: 0.5, max: 10, step: 0.1, default: 3 },
    ],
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
          { value: '4', label: 'Kaleidoskop 4' },
          { value: '5', label: 'Kaleidoskop 8' },
        ],
      },
    ],
  },
  {
    type: 'kaleidoscope',
    name: 'Kaleidoskop',
    category: 'distort',
    description: 'Simetrik kaleidoskop.',
    params: [
      { key: 'segments', label: 'Segment', min: 3, max: 16, step: 1, default: 8 },
      { key: 'angle', label: 'Açı', min: 0, max: 360, step: 1, default: 0 },
    ],
  },
  {
    type: 'polar',
    name: 'Kutupsal',
    category: 'distort',
    description: 'Kutupsal koordinat dönüşümü.',
    params: [{ key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 }],
  },
  {
    type: 'fisheye',
    name: 'Fisheye',
    category: 'distort',
    description: 'Fisheye objektif etkisi.',
    params: [{ key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.5 }],
  },
  {
    type: 'spherize',
    name: 'Sferize',
    category: 'distort',
    description: 'Küreye sarmak.',
    params: [{ key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 }],
  },
  {
    type: 'twirl',
    name: 'Örme',
    category: 'distort',
    description: 'Merkezden örne.',
    params: [
      { key: 'amount', label: 'Miktar', min: -10, max: 10, step: 0.1, default: 3 },
      { key: 'radius', label: 'Yarıçap', min: 0.1, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'ripple',
    name: 'Ripple',
    category: 'distort',
    description: 'Dalga etkisi.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: 'frequency', label: 'Frekans', min: 1, max: 20, step: 1, default: 5 },
      { key: 'speed', label: 'Hız', min: 0, max: 5, step: 0.1, default: 1 },
    ],
  },
  {
    type: 'wave',
    name: 'Dalga',
    category: 'distort',
    description: 'Sinüs dalga bozulması.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: 'frequencyX', label: 'Frekans X', min: 0.5, max: 10, step: 0.5, default: 2 },
      { key: 'frequencyY', label: 'Frekans Y', min: 0.5, max: 10, step: 0.5, default: 2 },
      { key: 'speed', label: 'Hız', min: 0, max: 5, step: 0.1, default: 1 },
    ],
  },
  {
    type: 'displace',
    name: 'Yer Değiştirme',
    category: 'distort',
    description: 'Harita tabanlı yer değiştirme.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 100, step: 1, default: 20 },
      { key: 'scale', label: 'Ölçek', min: 0.1, max: 2, step: 0.05, default: 0.5 },
    ],
  },
  {
    type: 'lensDistortion',
    name: 'Lens Distorsiyon',
    category: 'distort',
    description: 'Objektif distorsiyonu (barrel/pincushion).',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.2 },
      { key: 'cubic', label: 'Küp', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },

  /* ── SANAT EFEKTLERİ ── */
  {
    type: 'scanlines',
    name: 'Tarama Çizgileri',
    category: 'art',
    description: 'CRT / retro tarama çizgileri.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.35 },
      { key: 'spacing', label: 'Aralık', min: 2, max: 16, step: 1, default: 5 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#000000', kind: 'color' },
    ],
  },
  {
    type: 'scanlinesColor',
    name: 'Renkli Tarama',
    category: 'art',
    description: 'Renkli CRT çizgileri.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: 'spacing', label: 'Aralık', min: 2, max: 16, step: 1, default: 4 },
      { key: 'color1', label: 'Renk 1', min: 0, max: 0, step: 0, default: '#ff00ff', kind: 'color' },
      { key: 'color2', label: 'Renk 2', min: 0, max: 0, step: 0, default: '#00ffff', kind: 'color' },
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
      { key: 'glow', label: 'Işık', min: 0, max: 50, step: 1, default: 15 },
    ],
  },
  {
    type: 'neonOutline',
    name: 'Neon Çizgi',
    category: 'art',
    description: 'Kenarları neon çizgi yapar.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#f0f', kind: 'color' },
      { key: 'width', label: 'Kalınlık', min: 1, max: 10, step: 0.5, default: 2 },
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
    type: 'posterizeColor',
    name: 'Renkli Poster',
    category: 'art',
    description: 'Her kanal ayrı posterize.',
    params: [
      { key: 'levelsR', label: 'Kırmızı', min: 2, max: 16, step: 1, default: 5 },
      { key: 'levelsG', label: 'Yeşil', min: 2, max: 16, step: 1, default: 5 },
      { key: 'levelsB', label: 'Mavi', min: 2, max: 16, step: 1, default: 5 },
    ],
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
    type: 'duotoneCustom',
    name: 'Özel İki Renk',
    category: 'art',
    description: 'Tam kontrol ile iki renk.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'shadow', label: 'Gölge', min: 0, max: 0, step: 0, default: '#0f172a', kind: 'color' },
      { key: 'mid', label: 'Orta', min: 0, max: 0, step: 0, default: '#fbbf24', kind: 'color' },
      { key: 'highlight', label: 'Işık', min: 0, max: 0, step: 0, default: '#fff', kind: 'color' },
    ],
  },
  {
    type: 'tritone',
    name: 'Üç Renk',
    category: 'art',
    description: 'Görüntüyü üç renge indirger.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'color1', label: 'Koyu', min: 0, max: 0, step: 0, default: '#0f172a', kind: 'color' },
      { key: 'color2', label: 'Orta', min: 0, max: 0, step: 0, default: '#fbbf24', kind: 'color' },
      { key: 'color3', label: 'Açık', min: 0, max: 0, step: 0, default: '#fff', kind: 'color' },
    ],
  },
  {
    type: 'halftone',
    name: 'Yarı Ton',
    category: 'art',
    description: 'Gazete baskı half-tone efekti.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'size', label: 'Nokta', min: 2, max: 20, step: 1, default: 6 },
      { key: 'angle', label: 'Açı', min: 0, max: 90, step: 1, default: 45 },
      { key: 'shape', label: 'Şekil', min: 0, max: 3, step: 1, default: 0, kind: 'select', options: [{ value: '0', label: 'Daire' }, { value: '1', label: 'Kare' }, { value: '2', label: 'Elmas' }, { value: '3', label: 'Yürek' }] },
    ],
  },
  {
    type: 'halftoneCMYK',
    name: 'CMYK Half-Tone',
    category: 'art',
    description: '4 renkli CMYK half-tone.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'size', label: 'Nokta', min: 3, max: 25, step: 1, default: 8 },
    ],
  },
  {
    type: 'pointillize',
    name: 'Nokta Resim',
    category: 'art',
    description: 'Pointillism / nokta tablo efekti.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'size', label: 'Fırça', min: 2, max: 30, step: 1, default: 8 },
    ],
  },
  {
    type: 'oilPaint',
    name: 'Yağlı Boya',
    category: 'art',
    description: 'Yağlı boya tarzı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'radius', label: 'Yarıçap', min: 1, max: 15, step: 1, default: 5 },
    ],
  },
  {
    type: 'watercolor',
    name: 'Suluboya',
    category: 'art',
    description: 'Suluboya etkisi.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'detail', label: 'Detay', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'inkWash',
    name: 'Mürekkep Yıkama',
    category: 'art',
    description: 'Sumi-e / Çin fırça.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'contrast', label: 'Kontrast', min: 0.5, max: 2, step: 0.05, default: 1.2 },
    ],
  },
  {
    type: 'sketch',
    name: 'Eskiz',
    category: 'art',
    description: 'Kurşun kalem eskizi.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.7 },
      { key: 'detail', label: 'Detay', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'color', label: 'Renkli', min: 0, max: 1, step: 1, default: 0, kind: 'toggle' },
    ],
  },
  {
    type: 'charcoal',
    name: 'Kömür',
    category: 'art',
    description: 'Kömür çizim.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.7 },
      { key: 'roughness', label: 'Pürüz', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'comic',
    name: 'Çizgi Roman',
    category: 'art',
    description: 'Ben-Day dots + kenar çizgi.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'dots', label: 'Noktalar', min: 0, max: 1, step: 1, default: 1, kind: 'toggle' },
      { key: 'edges', label: 'Kenarlar', min: 0, max: 1, step: 1, default: 1, kind: 'toggle' },
    ],
  },
  {
    type: 'manga',
    name: 'Manga',
    category: 'art',
    description: 'Manga tarzı screentone.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'speedLines', label: 'Hız Çizgileri', min: 0, max: 1, step: 1, default: 0, kind: 'toggle' },
    ],
  },
  {
    type: 'celShade',
    name: 'Cel Shading',
    category: 'art',
    description: 'Anime / 3D cel shading.',
    params: [
      { key: 'levels', label: 'Ton Sayısı', min: 2, max: 6, step: 1, default: 3 },
      { key: 'edge', label: 'Kenar', min: 0, max: 1, step: 0.01, default: 0.4 },
    ],
  },
  {
    type: 'stipple',
    name: 'Noktalama',
    category: 'art',
    description: 'Stippling / nokta yoğunluğu ile ton.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'size', label: 'Nokta', min: 1, max: 5, step: 1, default: 2 },
    ],
  },
  {
    type: 'ascii',
    name: 'ASCII Art',
    category: 'art',
    description: 'ASCII karakterlerle görüntü.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'fontSize', label: 'Font', min: 4, max: 16, step: 1, default: 8 },
      { key: 'invert', label: 'Ters', min: 0, max: 1, step: 1, default: 0, kind: 'toggle' },
    ],
  },
  {
    type: 'mosaic',
    name: 'Mozaik',
    category: 'art',
    description: 'Mozaik / karo efekti.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'tileSize', label: 'Karo', min: 4, max: 64, step: 1, default: 16 },
      { key: 'gap', label: 'Boşluk', min: 0, max: 4, step: 0.5, default: 1 },
    ],
  },
  {
    type: 'crystallize',
    name: 'Kristalleşme',
    category: 'art',
    description: 'Kristal poligonları.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'cellSize', label: 'Hücre', min: 5, max: 60, step: 1, default: 20 },
    ],
  },
  {
    type: 'voronoi',
    name: 'Voronoi',
    category: 'art',
    description: 'Voronoi diyagramı.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'sites', label: 'Nokta', min: 10, max: 200, step: 5, default: 50 },
      { key: 'edges', label: 'Kenarlar', min: 0, max: 1, step: 1, default: 1, kind: 'toggle' },
    ],
  },
  {
    type: 'lowPoly',
    name: 'Low Poly',
    category: 'art',
    description: 'Low poly triangülasyon.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'triangles', label: 'Üçgen', min: 50, max: 2000, step: 50, default: 300 },
    ],
  },

  /* ── ARAÇ / UTILITY ── */
  {
    type: 'invert',
    name: 'Negatif',
    category: 'utility',
    description: 'Renkleri ters çevirir.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 1 }],
  },
  {
    type: 'invertLuma',
    name: 'Luma Negatif',
    category: 'utility',
    description: 'Sadece parlaklığı ters çevir.',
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
    type: 'unsharpMask',
    name: 'Unsharp Mask',
    category: 'utility',
    description: 'Profesyonel keskinleştirme.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 2, step: 0.01, default: 0.8 },
      { key: 'radius', label: 'Yarıçap', min: 0.5, max: 5, step: 0.1, default: 1 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 255, step: 1, default: 2 },
    ],
  },
  {
    type: 'clarity',
    name: 'Netlik',
    category: 'utility',
    description: 'Orta ton kontrastı (Clarity).',
    params: [{ key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.3 }],
  },
  {
    type: 'texture',
    name: 'Doku',
    category: 'utility',
    description: 'Doku / detay vurgulama.',
    params: [{ key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.2 }],
  },
  {
    type: 'dehaze',
    name: 'Sis Giderme',
    category: 'utility',
    description: 'Atmosferik sis giderme.',
    params: [{ key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.3 }],
  },
  {
    type: 'bw',
    name: 'Siyah Beyaz',
    category: 'utility',
    description: 'Gri tonlama.',
    params: [{ key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 1 }],
  },
  {
    type: 'channelMixer',
    name: 'Kanal Karıştırıcı',
    category: 'utility',
    description: 'RGB kanal karışımı.',
    params: [
      { key: 'redR', label: 'R→R', min: 0, max: 2, step: 0.01, default: 1 },
      { key: 'redG', label: 'R→G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'redB', label: 'R→B', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'greenR', label: 'G→R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'greenG', label: 'G→G', min: 0, max: 2, step: 0.01, default: 1 },
      { key: 'greenB', label: 'G→B', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'blueR', label: 'B→R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'blueG', label: 'B→G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'blueB', label: 'B→B', min: 0, max: 2, step: 0.01, default: 1 },
    ],
  },
  {
    type: 'colorBalance',
    name: 'Renk Dengesi',
    category: 'utility',
    description: 'Gölge/Orta/Işık renk dengesi.',
    params: [
      { key: 'shadowsR', label: 'Gölge R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'shadowsG', label: 'Gölge G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'shadowsB', label: 'Gölge B', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'midtonesR', label: 'Orta R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'midtonesG', label: 'Orta G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'midtonesB', label: 'Orta B', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'highlightsR', label: 'Işık R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'highlightsG', label: 'Işık G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'highlightsB', label: 'Işık B', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'selectiveColor',
    name: 'Seçici Renk',
    category: 'utility',
    description: 'Belirli renk aralığını değiştir.',
    params: [
      { key: 'color', label: 'Renk', min: 0, max: 5, step: 1, default: 0, kind: 'select', options: [{ value: '0', label: 'Kırmızı' }, { value: '1', label: 'Yeşil' }, { value: '2', label: 'Mavi' }, { value: '3', label: 'Sarı' }, { value: '4', label: 'Eflatun' }, { value: '5', label: 'Turkuaz' }] },
      { key: 'hue', label: 'Ton', min: -180, max: 180, step: 1, default: 0 },
      { key: 'saturation', label: 'Doygunluk', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'lightness', label: 'Parlaklık', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'replaceColor',
    name: 'Renk Değiştir',
    category: 'utility',
    description: 'Belirli bir rengi başka renkle değiştir.',
    params: [
      { key: 'from', label: 'Kaynak', min: 0, max: 0, step: 0, default: '#ff0000', kind: 'color' },
      { key: 'to', label: 'Hedef', min: 0, max: 0, step: 0, default: '#00ff00', kind: 'color' },
      { key: 'tolerance', label: 'Tolerans', min: 0, max: 1, step: 0.01, default: 0.2 },
      { key: 'softness', label: 'Yumuşaklık', min: 0, max: 1, step: 0.01, default: 0.1 },
    ],
  },
  {
    type: 'luminosityMask',
    name: 'Işık Maskesi',
    category: 'utility',
    description: 'Parlaklığa dayalı maske.',
    params: [
      { key: 'mode', label: 'Mod', min: 0, max: 2, step: 1, default: 0, kind: 'select', options: [{ value: '0', label: 'Parlaklar' }, { value: '1', label: 'Orta Tonlar' }, { value: '2', label: 'Gölgeler' }] },
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'range', label: 'Aralık', min: 0.1, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'colorGrade',
    name: 'Renk Derecelendirme',
    category: 'utility',
    description: 'Lift/Gamma/Gain (LGG) tekerlekleri.',
    params: [
      { key: 'liftR', label: 'Lift R', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'liftG', label: 'Lift G', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'liftB', label: 'Lift B', min: -1, max: 1, step: 0.01, default: 0 },
      { key: 'gammaR', label: 'Gamma R', min: 0.5, max: 2, step: 0.01, default: 1 },
      { key: 'gammaG', label: 'Gamma G', min: 0.5, max: 2, step: 0.01, default: 1 },
      { key: 'gammaB', label: 'Gamma B', min: 0.5, max: 2, step: 0.01, default: 1 },
      { key: 'gainR', label: 'Gain R', min: 0.5, max: 2, step: 0.01, default: 1 },
      { key: 'gainG', label: 'Gain G', min: 0.5, max: 2, step: 0.01, default: 1 },
      { key: 'gainB', label: 'Gain B', min: 0.5, max: 2, step: 0.01, default: 1 },
    ],
  },
  {
    type: 'curves',
    name: 'Eğriler',
    category: 'utility',
    description: 'RGB eğri editörü (nokta tabanlı).',
    params: [
      { key: 'master', label: 'Master', min: 0, max: 0, step: 0, default: '[]', kind: 'curve' },
      { key: 'red', label: 'Red', min: 0, max: 0, step: 0, default: '[]', kind: 'curve' },
      { key: 'green', label: 'Green', min: 0, max: 0, step: 0, default: '[]', kind: 'curve' },
      { key: 'blue', label: 'Blue', min: 0, max: 0, step: 0, default: '[]', kind: 'curve' },
    ],
  },
  {
    type: 'levels',
    name: 'Seviyeler',
    category: 'utility',
    description: 'Input/Output seviyeleri.',
    params: [
      { key: 'inBlack', label: 'Giriş Siyah', min: 0, max: 255, step: 1, default: 0 },
      { key: 'inGamma', label: 'Giriş Gamma', min: 0.1, max: 10, step: 0.01, default: 1 },
      { key: 'inWhite', label: 'Giriş Beyaz', min: 0, max: 255, step: 1, default: 255 },
      { key: 'outBlack', label: 'Çıkış Siyah', min: 0, max: 255, step: 1, default: 0 },
      { key: 'outWhite', label: 'Çıkış Beyaz', min: 0, max: 255, step: 1, default: 255 },
    ],
  },
  {
    type: 'exposureCompensation',
    name: 'Pozlama Komp.',
    category: 'utility',
    description: 'EV kompensasyonu.',
    params: [
      { key: 'ev', label: 'EV', min: -3, max: 3, step: 0.1, default: 0 },
    ],
  },
  {
    type: 'whiteBalance',
    name: 'Beyaz Dengesi',
    category: 'utility',
    description: 'Sıcaklık / Tinç.',
    params: [
      { key: 'temperature', label: 'Sıcaklık', min: -100, max: 100, step: 1, default: 0 },
      { key: 'tint', label: 'Tinç', min: -100, max: 100, step: 1, default: 0 },
    ],
  },
  {
    type: 'vibrance',
    name: 'Canlılık',
    category: 'utility',
    description: 'Akıllı doygunluk (cilt tonlarını korur).',
    params: [
      { key: 'amount', label: 'Miktar', min: -1, max: 1, step: 0.01, default: 0.3 },
    ],
  },
  {
    type: 'saturation',
    name: 'Doygunluk',
    category: 'utility',
    description: 'Genel doygunluk.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 2, step: 0.01, default: 1 },
    ],
  },
  {
    type: 'hueShift',
    name: 'Ton Kaydırma',
    category: 'utility',
    description: 'Genel ton kaydırma.',
    params: [
      { key: 'degrees', label: 'Derece', min: -180, max: 180, step: 1, default: 0 },
    ],
  },
  {
    type: 'colorize',
    name: 'Renkleştir',
    category: 'utility',
    description: 'S/B görüntüyü renklendir.',
    params: [
      { key: 'hue', label: 'Ton', min: 0, max: 360, step: 1, default: 210 },
      { key: 'saturation', label: 'Doygunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'lightness', label: 'Parlaklık', min: -1, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'threshold',
    name: 'Eşikleme',
    category: 'utility',
    description: 'Siyah/beyaz eşikleme.',
    params: [
      { key: 'level', label: 'Seviye', min: 0, max: 255, step: 1, default: 128 },
      { key: 'smooth', label: 'Yumuşak', min: 0, max: 1, step: 0.01, default: 0 },
    ],
  },
  {
    type: 'solarize',
    name: 'Solarize',
    category: 'art',
    description: 'Sabattier efekti (kısmi negatif).',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'posterEdges',
    name: 'Poster Kenarlar',
    category: 'art',
    description: 'Poster kenar vurgulama.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'edgeThickness', label: 'Kalınlık', min: 1, max: 5, step: 1, default: 2 },
      { key: 'edgeIntensity', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },

  /* ── SPUNKRAM / ATOM EFEKTLERİ ── */
  {
    type: 'bokehOverlay',
    name: 'Bokeh Overlay',
    category: 'light',
    description: 'Yumuşak bokeh ışık daireleri.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.55 },
      { key: 'count', label: 'Adet', min: 4, max: 60, step: 1, default: 18 },
      { key: 'hue', label: 'Ton', min: 0, max: 360, step: 1, default: 205 },
    ],
  },
  {
    type: 'bokehWarm',
    name: 'Sıcak Bokeh',
    category: 'light',
    description: 'Altın tonlu bokeh overlay.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'count', label: 'Adet', min: 4, max: 60, step: 1, default: 16 },
      { key: 'hue', label: 'Ton', min: 0, max: 360, step: 1, default: 32 },
    ],
  },
  {
    type: 'dustOverlay',
    name: 'Toz / Partikül',
    category: 'light',
    description: 'Havada uçuşan toz parçacıkları.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'count', label: 'Adet', min: 10, max: 300, step: 1, default: 80 },
    ],
  },
  {
    type: 'scratchesOverlay',
    name: 'Film Çizikleri',
    category: 'art',
    description: 'Eski film çizikleri.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.55 },
      { key: 'count', label: 'Adet', min: 1, max: 30, step: 1, default: 5 },
    ],
  },
  {
    type: 'filmBurnEffect',
    name: 'Film Yanığı',
    category: 'light',
    description: 'Sıcak film yanığı parlaması.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'intensity', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.8 },
    ],
  },
  {
    type: 'vhsStatic',
    name: 'VHS Parazit',
    category: 'art',
    description: 'VHS kaset paraziti ve tarama.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'glitchBands',
    name: 'Glitch Bantları',
    category: 'distort',
    description: 'Renkli glitch bantları.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'bands', label: 'Bant', min: 2, max: 24, step: 1, default: 8 },
    ],
  },
  {
    type: 'lightLeakBokeh',
    name: 'Bokeh Işık Sızması',
    category: 'light',
    description: 'Işık sızması ve bokeh birleşimi.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.55 },
      { key: 'hue', label: 'Ton', min: 0, max: 360, step: 1, default: 38 },
    ],
  },
  {
    type: 'dreamBloom',
    name: 'Rüya Parıltısı',
    category: 'light',
    description: 'Yumuşak rüya parıltısı ve partikül.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'radius', label: 'Yarıçap', min: 4, max: 60, step: 1, default: 26 },
    ],
  },
  {
    type: 'vhsChroma',
    name: 'VHS Renk Kayması',
    category: 'distort',
    description: 'Kırmızı/mavi kanal kayması.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'offset', label: 'Kayma', min: 1, max: 16, step: 1, default: 4 },
    ],
  },
  {
    type: 'neonFrame',
    name: 'Neon Çerçeve',
    category: 'light',
    description: 'Ekran kenarına neon çerçeve.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.6 },
      { key: 'thickness', label: 'Kalınlık', min: 1, max: 24, step: 1, default: 6 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#22d3ee', kind: 'color' },
    ],
  },
  {
    type: 'strobe',
    name: 'Stroboskop',
    category: 'light',
    description: 'Hızlı ışık yanıp sönmesi.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'speed', label: 'Hız', min: 1, max: 20, step: 0.5, default: 8 },
    ],
  },
  {
    type: 'softFocus',
    name: 'Yumuşak Odak',
    category: 'blur',
    description: 'Hafif bulanık, parlak odak.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },

  /* ── KILNFRAME / STYLE PACK EFEKTLERİ ── */
  {
    type: 'focusPeaking',
    name: 'Focus Peaking',
    category: 'utility',
    description: 'Odak noktalarını vurgula (kenar tespiti).',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'threshold', label: 'Eşik', min: 0, max: 1, step: 0.01, default: 0.3 },
      { key: 'color', label: 'Renk', min: 0, max: 0, step: 0, default: '#ff00ff', kind: 'color' },
    ],
  },
  {
    type: 'kineticTypography',
    name: 'Kinetik Tipografi',
    category: 'art',
    description: 'OpenCurve bounce/elastic ile yazı animasyonu.',
    params: [
      { key: 'amount', label: 'Miktar', min: 0, max: 1, step: 0.01, default: 0.8 },
      { key: 'bounces', label: 'Zıplama', min: 1, max: 5, step: 1, default: 3 },
      { key: 'elasticity', label: 'Esneklik', min: 0, max: 1, step: 0.01, default: 0.5 },
    ],
  },
  {
    type: 'glitchText',
    name: 'Glitch Yazı',
    category: 'art',
    description: 'Glitch efekti ile yazı.',
    params: [
      { key: 'amount', label: 'Yoğunluk', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'speed', label: 'Hız', min: 0.5, max: 10, step: 0.5, default: 3 },
      { key: 'rgbShift', label: 'RGB Kayma', min: 0, max: 1, step: 0.01, default: 0.3 },
    ],
  },
  {
    type: 'typewriter',
    name: 'Daktilo Yazı',
    category: 'art',
    description: 'Karakter karakter yazma efekti.',
    params: [
      { key: 'amount', label: 'İlerleme', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'speed', label: 'Hız (cps)', min: 5, max: 60, step: 1, default: 20 },
      { key: 'cursor', label: 'Kursor', min: 0, max: 1, step: 1, default: 1, kind: 'toggle' },
    ],
  },
  {
    type: 'karaoke',
    name: 'Karaoke',
    category: 'art',
    description: 'Sözler vurgulu karaoke stili.',
    params: [
      { key: 'amount', label: 'İlerleme', min: 0, max: 1, step: 0.01, default: 0.5 },
      { key: 'highlightColor', label: 'Vurgu Rengi', min: 0, max: 0, step: 0, default: '#ffd700', kind: 'color' },
      { key: 'baseColor', label: 'Temel Renk', min: 0, max: 0, step: 0, default: '#ffffff', kind: 'color' },
    ],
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

export const PIXEL_EFFECTS = new Set([
  'posterize',
  'posterizeColor',
  'duotone',
  'duotoneCustom',
  'tritone',
  'halftone',
  'halftoneCMYK',
  'pointillize',
  'invert',
  'invertLuma',
  'sharpen',
  'unsharpMask',
  'clarity',
  'texture',
  'dehaze',
  'bw',
  'channelMixer',
  'colorBalance',
  'selectiveColor',
  'replaceColor',
  'luminosityMask',
  'colorGrade',
  'curves',
  'levels',
  'exposureCompensation',
  'whiteBalance',
  'vibrance',
  'saturation',
  'hueShift',
  'colorize',
  'threshold',
  'solarize',
  'posterEdges',
])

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