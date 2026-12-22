import type { WatermarkPosition } from '../types'

const BRAND_KIT_KEY = 'chester.brandKit.v1'

export interface BrandKit {
  name: string
  handle: string
  primaryColor: string
  accentColor: string
  fontFamily: string
  logoDataUrl?: string
  watermarkPosition: WatermarkPosition
  watermarkOpacity: number
}

export const DEFAULT_BRAND_KIT: BrandKit = {
  name: 'Kanalım',
  handle: '@kanalim',
  primaryColor: '#ffffff',
  accentColor: '#f0ae44',
  fontFamily: 'Inter, Segoe UI, system-ui, sans-serif',
  watermarkPosition: 'br',
  watermarkOpacity: 0.72,
}

export function loadBrandKit(): BrandKit {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_BRAND_KIT }
    const raw = window.localStorage.getItem(BRAND_KIT_KEY)
    if (!raw) return { ...DEFAULT_BRAND_KIT }
    const parsed = JSON.parse(raw) as Partial<BrandKit>
    return { ...DEFAULT_BRAND_KIT, ...parsed }
  } catch {
    return { ...DEFAULT_BRAND_KIT }
  }
}

export function saveBrandKit(kit: BrandKit): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(BRAND_KIT_KEY, JSON.stringify(kit))
    }
  } catch {}
}

export function formatYouTubeChapters(markers: Array<{ time: number; label: string }>): string {
  const sorted = markers
    .filter((m) => Number.isFinite(m.time) && m.time >= 0)
    .slice()
    .sort((a, b) => a.time - b.time)
  if (!sorted.length) return ''
  const maxTime = sorted[sorted.length - 1].time
  const useHours = maxTime >= 3600
  const fmt = (sec: number) => {
    const s = Math.max(0, Math.floor(sec))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const rem = s % 60
    if (useHours) {
      return `${h}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
    }
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
  }
  const lines: string[] = []
  if (sorted[0].time >= 1) {
    lines.push(`${fmt(0)} Giriş`)
  }
  for (const m of sorted) {
    lines.push(`${fmt(m.time)} ${(m.label || 'Bölüm').trim()}`)
  }
  return lines.join('\n')
}
