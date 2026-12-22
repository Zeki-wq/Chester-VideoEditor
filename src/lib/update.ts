import { create } from 'zustand'
import { bridge } from './media'

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'not-available'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'dev'

export interface UpdateState {
  status: UpdateStatus
  version: string
  currentVersion: string
  releaseNotes: string
  releaseUrl?: string
  downloadUrl?: string
  lastCheckedAt?: number
  progress: number
  error: string
}

const INITIAL: UpdateState = {
  status: 'idle',
  version: '',
  currentVersion: '3.2.0',
  releaseNotes: '',
  releaseUrl: '',
  downloadUrl: '',
  lastCheckedAt: 0,
  progress: 0,
  error: '',
}

interface UpdaterStore {
  state: UpdateState
  dialogOpen: boolean
  initialized: boolean
  setDialogOpen: (open: boolean) => void
  init: () => void
  check: () => Promise<void>
  download: () => Promise<void>
  install: () => Promise<void>
  openRelease: () => Promise<void>
}

let unsub: (() => void) | null = null

export const useUpdater = create<UpdaterStore>((set, get) => ({
  state: INITIAL,
  dialogOpen: false,
  initialized: false,

  setDialogOpen: (dialogOpen) => set({ dialogOpen }),

  init: () => {
    if (get().initialized || !bridge) return
    set({ initialized: true })
    void bridge.updateState?.().then((st) => {
      if (st) set({ state: st })
    })
    if (bridge.onUpdateStatus) {
      unsub?.()
      unsub = bridge.onUpdateStatus((st) => set({ state: st }))
    }
  },

  check: async () => {
    if (!bridge?.updateCheck) return
    try {
      const res = await bridge.updateCheck()
      if (res?.state) set({ state: res.state })
    } catch (err) {
      set((s) => ({
        state: {
          ...s.state,
          status: 'error',
          error: err instanceof Error ? err.message : 'Güncelleme kontrolü başarısız',
        },
      }))
    }
  },

  download: async () => {
    if (!bridge?.updateDownload) return
    try {
      const res = await bridge.updateDownload()
      if (res?.state) set({ state: res.state })
    } catch (err) {
      set((s) => ({
        state: {
          ...s.state,
          status: 'error',
          error: err instanceof Error ? err.message : 'İndirme başarısız',
        },
      }))
    }
  },

  install: async () => {
    if (!bridge?.updateInstall) return
    await bridge.updateInstall()
  },

  openRelease: async () => {
    if (!bridge?.updateOpenRelease) return
    await bridge.updateOpenRelease()
  },
}))
