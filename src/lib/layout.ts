import { create } from 'zustand'

/* ==================================================================
   Editör yerleşim kalıcılığı — chester.layout.v1
   Sol panel / Inspector genişlik + daraltma durumu.
   Timeline yüksekliği kendi anahtarını (chester.timelineHeight.v1)
   korur; "Düzeni sıfırla" her ikisini de temizler.
   ================================================================== */

export const LAYOUT_KEY = 'chester.layout.v1'
export const LEFT_MIN = 296
export const LEFT_MAX = 320
export const LEFT_DEFAULT = 304
export const RIGHT_MIN = 320
export const RIGHT_MAX = 336
export const RIGHT_DEFAULT = 320

export interface LayoutData {
  leftWidth: number
  leftCollapsed: boolean
  rightWidth: number
  rightCollapsed: boolean
}

export const DEFAULT_LAYOUT: LayoutData = {
  leftWidth: LEFT_DEFAULT,
  leftCollapsed: false,
  rightWidth: RIGHT_DEFAULT,
  rightCollapsed: false,
}

export function clampTo(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

export function clampLeftWidth(value: number): number {
  return clampTo(value, LEFT_MIN, LEFT_MAX)
}

export function clampRightWidth(value: number): number {
  return clampTo(value, RIGHT_MIN, RIGHT_MAX)
}

export function normalizeLayout(raw: Partial<LayoutData> | null | undefined): LayoutData {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LAYOUT }
  return {
    leftWidth: clampLeftWidth(Number(raw.leftWidth ?? LEFT_DEFAULT)),
    leftCollapsed: raw.leftCollapsed === true,
    rightWidth: clampRightWidth(Number(raw.rightWidth ?? RIGHT_DEFAULT)),
    rightCollapsed: raw.rightCollapsed === true,
  }
}

export function readLayout(): LayoutData {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_LAYOUT }
    const raw = window.localStorage.getItem(LAYOUT_KEY)
    if (!raw) return { ...DEFAULT_LAYOUT }
    return normalizeLayout(JSON.parse(raw) as Partial<LayoutData>)
  } catch {
    return { ...DEFAULT_LAYOUT }
  }
}

function writeLayout(data: LayoutData): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(data))
  } catch {
    // kota / gizlilik hatası — oturum içi genişlik korunur
  }
}

export interface LayoutStore extends LayoutData {
  setLeftWidth: (value: number) => void
  setLeftCollapsed: (collapsed: boolean) => void
  toggleLeft: () => void
  setRightWidth: (value: number) => void
  setRightCollapsed: (collapsed: boolean) => void
  toggleRight: () => void
  resetLayout: () => void
}

export const useLayout = create<LayoutStore>()((set, get) => {
  const persist = (patch: Partial<LayoutData>) => {
    set(patch)
    const s = get()
    writeLayout({
      leftWidth: s.leftWidth,
      leftCollapsed: s.leftCollapsed,
      rightWidth: s.rightWidth,
      rightCollapsed: s.rightCollapsed,
    })
  }
  return {
    ...readLayout(),
    setLeftWidth: (value) => persist({ leftWidth: clampLeftWidth(value), leftCollapsed: false }),
    setLeftCollapsed: (collapsed) => persist({ leftCollapsed: collapsed }),
    toggleLeft: () => persist({ leftCollapsed: !get().leftCollapsed }),
    setRightWidth: (value) => persist({ rightWidth: clampRightWidth(value), rightCollapsed: false }),
    setRightCollapsed: (collapsed) => persist({ rightCollapsed: collapsed }),
    toggleRight: () => persist({ rightCollapsed: !get().rightCollapsed }),
    resetLayout: () => {
      // Bölüm katlama durumlarını ve timeline yüksekliğini de sıfırla
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          const keys: string[] = []
          for (let i = 0; i < window.localStorage.length; i++) {
            const key = window.localStorage.key(i)
            if (key && key.startsWith('chester.collapse.v1:')) keys.push(key)
          }
          keys.forEach((key) => window.localStorage.removeItem(key))
          window.localStorage.removeItem('chester.timelineHeight.v1')
        }
      } catch {
        // yoksay
      }
      persist({ ...DEFAULT_LAYOUT })
      try {
        window.dispatchEvent(new CustomEvent('chester:layout-reset'))
      } catch {
        // yoksay
      }
    },
  }
})
