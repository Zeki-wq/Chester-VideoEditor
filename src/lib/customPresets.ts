import type { Clip, ClipEffect, ColorGrade } from '../types'

const STORAGE_KEY = 'chester.customPresets.v1'

export interface CustomChainPreset {
  id: string
  name: string
  createdAt: number
  filterId: string
  filterAmount: number
  adjust: Clip['adjust']
  colorGrade?: ColorGrade
  lutId?: string
  lutAmount?: number
  effects: ClipEffect[]
}

export function loadCustomPresets(): CustomChainPreset[] {
  try {
    if (typeof localStorage === 'undefined') return []
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (p): p is CustomChainPreset =>
        !!p &&
        typeof p === 'object' &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        Array.isArray(p.effects),
    )
  } catch {
    return []
  }
}

export function saveCustomPresets(list: CustomChainPreset[]): void {
  try {
    if (typeof localStorage === 'undefined') return
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list))
  } catch {
    // localStorage quota or private mode
  }
}
