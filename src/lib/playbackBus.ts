type LiveTimeListener = (t: number) => void
type VuListener = (vu: { left: number; right: number; clip: boolean }) => void

let currentLiveTime = 0
const listeners = new Set<LiveTimeListener>()
const vuListeners = new Set<VuListener>()

export function emitLiveTime(t: number): void {
  currentLiveTime = t
  for (const listener of listeners) {
    listener(t)
  }
}

export function getLiveTime(): number {
  return currentLiveTime
}

export function onLiveTime(listener: LiveTimeListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitVU(left: number, right: number, clip: boolean): void {
  const payload = { left, right, clip }
  for (const l of vuListeners) l(payload)
}

export function onVU(listener: VuListener): () => void {
  vuListeners.add(listener)
  return () => {
    vuListeners.delete(listener)
  }
}
