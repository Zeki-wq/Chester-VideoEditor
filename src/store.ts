import { create } from 'zustand'
import type {
  Asset,
  Clip,
  ClipAdjust,
  ClipEffect,
  Crop,
  ChromaKey,
  FilterId,
  Project,
  SavedProject,
  TextProps,
  Tool,
  Track,
  TrackType,
  Transition,
  TransitionKind,
} from './types'
import {
  DEFAULT_ADJUST,
  DEFAULT_CHROMA,
  DEFAULT_CROP,
  DEFAULT_TEXT,
  DEFAULT_TRANSITION,
  projectDuration,
} from './types'
import { clamp, uid } from './lib/time'
import { buildAsset, type ImportSource } from './lib/media'
import { bridge } from './lib/media'
import { deleteBlob } from './lib/blobStore'
import { rebuildAssets, serializeProject } from './lib/projectFile'
import { clearAudioCache } from './lib/audio'
import {
  clearAutosave,
  flushAutosave,
  formatAutosaveTime,
  readAutosave,
  writeAutosave,
  type AutosaveSnapshot,
} from './lib/autosave'
import { effectDefaults, makeEffect } from './lib/effects'
import { DEFAULT_MASK, type MaskConfig } from './lib/masks'
import {
  removeKeyframe as removeKeyframeFromMap,
  upsertKeyframe,
  type EasingKind,
  type KeyframeProperty,
} from './lib/keyframes'
import type { SpeedPoint } from './lib/speedRamp'

export type LeftTab = 'media' | 'effects' | 'transitions' | 'text' | 'library' | 'sfx'

function defaultTracks(): Track[] {
  return [
    { id: 'trk_v3', type: 'video', name: 'Video 3', muted: false, hidden: false, locked: false },
    { id: 'trk_v2', type: 'video', name: 'Video 2', muted: false, hidden: false, locked: false },
    { id: 'trk_v1', type: 'video', name: 'Video 1', muted: false, hidden: false, locked: false },
    { id: 'trk_t2', type: 'text', name: 'Yazı 2', muted: false, hidden: false, locked: false },
    { id: 'trk_t1', type: 'text', name: 'Yazı 1', muted: false, hidden: false, locked: false },
    { id: 'trk_a1', type: 'audio', name: 'Ses 1', muted: false, hidden: false, locked: false },
    { id: 'trk_a2', type: 'audio', name: 'Ses 2', muted: false, hidden: false, locked: false },
  ]
}

export function emptyProject(): Project {
  return {
    name: 'Yeni Proje',
    width: 1920,
    height: 1080,
    fps: 30,
    background: '#000000',
    masterVolume: 1,
    tracks: defaultTracks(),
    clips: [],
  }
}

function baseClip(trackId: string, type: Clip['type'], start: number): Clip {
  return {
    id: uid('clip'),
    trackId,
    type,
    name: type === 'text' ? 'Yazı' : 'Klip',
    start,
    duration: 5,
    inPoint: 0,
    speed: 1,
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0,
    opacity: 1,
    flipH: false,
    flipV: false,
    filterId: 'none',
    filterAmount: 1,
    fadeIn: 0,
    fadeOut: 0,
    volume: 1,
    audioFadeIn: 0,
    audioFadeOut: 0,
    muted: false,
    transitionIn: { ...DEFAULT_TRANSITION },
    transitionOut: { ...DEFAULT_TRANSITION },
    adjust: { ...DEFAULT_ADJUST },
    crop: { ...DEFAULT_CROP },
    chroma: { ...DEFAULT_CHROMA },
    blendMode: 'normal',
    effects: [],
    keyframes: {},
    mask: { ...DEFAULT_MASK },
    lutAmount: 1,
    speedRamp: [],
  }
}

function makeClip(asset: Asset, trackId: string, start: number): Clip {
  const isImage = asset.kind === 'image'
  const type = asset.kind === 'audio' ? 'audio' : isImage ? 'image' : 'video'
  const clip = baseClip(trackId, type, start)
  clip.assetId = asset.id
  clip.name = asset.name.replace(/\.[^.]+$/, '')
  clip.duration = isImage ? 5 : Math.max(0.2, asset.duration || 5)
  return clip
}

function makeTextClip(trackId: string, start: number, text?: Partial<TextProps>): Clip {
  const clip = baseClip(trackId, 'text', start)
  clip.name = text?.content?.slice(0, 24) || 'Yazı'
  clip.text = { ...DEFAULT_TEXT, ...text }
  return clip
}

function trackEnd(project: Project, trackId: string): number {
  let end = 0
  for (const c of project.clips) {
    if (c.trackId === trackId) end = Math.max(end, c.start + c.duration)
  }
  return end
}

function primaryTrack(project: Project, kind: Asset['kind'] | Clip['type']): Track {
  if (kind === 'audio') {
    return project.tracks.filter((t) => t.type === 'audio').at(0) ?? project.tracks[0]
  }
  if (kind === 'text') {
    return project.tracks.filter((t) => t.type === 'text').at(-1) ?? project.tracks[0]
  }
  return project.tracks.filter((t) => t.type === 'video').at(-1) ?? project.tracks[0]
}

function cloneClip(clip: Clip): Clip {
  return {
    ...clip,
    transitionIn: { ...clip.transitionIn },
    transitionOut: { ...clip.transitionOut },
    adjust: { ...clip.adjust },
    crop: { ...clip.crop },
    chroma: { ...clip.chroma },
    effects: clip.effects.map((e) => ({ ...e, params: { ...e.params } })),
    text: clip.text ? { ...clip.text } : undefined,
    mask: { ...(clip.mask ?? DEFAULT_MASK) },
    keyframes: clip.keyframes
      ? Object.fromEntries(
          Object.entries(clip.keyframes).map(([k, list]) => [k, (list ?? []).map((f) => ({ ...f }))]),
        )
      : {},
    speedRamp: (clip.speedRamp ?? []).map((p) => ({ ...p })),
  }
}

/** Eski .kurgu dosyalarını yeni alanlarla uyumlu hale getirir. */
export function normalizeClip(raw: Clip): Clip {
  const clip = raw as Clip & Record<string, unknown>
  return {
    ...baseClip(clip.trackId, clip.type ?? 'video', clip.start ?? 0),
    ...clip,
    duration: Math.max(0.05, clip.duration ?? 5),
    speed: clamp(clip.speed ?? 1, 0.05, 16),
    filterId: clip.filterId ?? 'none',
    filterAmount: clip.filterAmount ?? 1,
    fadeIn: clip.fadeIn ?? 0,
    fadeOut: clip.fadeOut ?? 0,
    volume: clip.volume ?? 1,
    audioFadeIn: clip.audioFadeIn ?? 0,
    audioFadeOut: clip.audioFadeOut ?? 0,
    muted: !!clip.muted,
    transitionIn: { ...DEFAULT_TRANSITION, ...(clip.transitionIn ?? {}) },
    transitionOut: { ...DEFAULT_TRANSITION, ...(clip.transitionOut ?? {}) },
    adjust: { ...DEFAULT_ADJUST, ...(clip.adjust ?? {}) },
    crop: { ...DEFAULT_CROP, ...(clip.crop ?? {}) },
    chroma: { ...DEFAULT_CHROMA, ...(clip.chroma ?? {}) },
    blendMode: clip.blendMode ?? 'normal',
    effects: Array.isArray(clip.effects) ? clip.effects.map((e) => ({ ...e, params: { ...e.params } })) : [],
    text: clip.text ? { ...DEFAULT_TEXT, ...clip.text } : undefined,
    keyframes: clip.keyframes && typeof clip.keyframes === 'object' ? clip.keyframes : {},
    mask: { ...DEFAULT_MASK, ...(clip.mask ?? {}) },
    lutId: clip.lutId,
    lutAmount: clamp(Number(clip.lutAmount ?? 1), 0, 1),
    speedRamp: Array.isArray(clip.speedRamp) ? clip.speedRamp : [],
  }
}

export function normalizeProject(raw: Project): Project {
  const project = raw as Project & Record<string, unknown>
  const tracks = (Array.isArray(project.tracks) && project.tracks.length ? project.tracks : defaultTracks()).map(
    (t) => ({ ...t, locked: !!t.locked }),
  )
  const trackIds = new Set(tracks.map((t) => t.id))
  const clips = (Array.isArray(project.clips) ? project.clips : [])
    .filter((c) => c && trackIds.has(c.trackId))
    .map(normalizeClip)
  return {
    name: project.name ?? 'Proje',
    width: project.width ?? 1920,
    height: project.height ?? 1080,
    fps: project.fps ?? 30,
    background: project.background ?? '#000000',
    masterVolume: project.masterVolume ?? 1,
    tracks,
    clips,
  }
}

interface EditorState {
  project: Project
  assets: Asset[]
  selected: string[]
  playhead: number
  playing: boolean
  zoom: number
  snap: boolean
  tool: Tool
  leftTab: LeftTab
  importBusy: boolean
  history: Project[]
  future: Project[]
  clipboard: Clip[]
  toast: { id: number; text: string } | null
  lastHistoryAt: number
  autosavePending: AutosaveSnapshot | null
  autosaveAt: number | null

  setPlayhead: (t: number) => void
  stepFrames: (frames: number) => void
  setPlaying: (v: boolean) => void
  togglePlay: () => void
  setZoom: (z: number) => void
  toggleSnap: () => void
  setTool: (t: Tool) => void
  setLeftTab: (t: LeftTab) => void
  notify: (text: string) => void

  pushHistory: (force?: boolean) => void
  undo: () => void
  redo: () => void

  importSources: (sources: ImportSource[]) => Promise<Asset[]>
  addAsset: (asset: Asset) => void
  removeAsset: (assetId: string) => void
  addAssetToTimeline: (assetId: string, trackId?: string, start?: number) => void
  addTextClip: (text?: Partial<TextProps>, trackId?: string) => void
  addCaptionClips: (
    entries: Array<{ content: string; start: number; duration: number; text?: Partial<TextProps> }>,
    trackId?: string,
  ) => void
  removeClipRange: (id: string, start: number, end: number) => void
  cutSilenceRanges: (id: string, ranges: Array<{ start: number; end: number }>) => void

  selectClip: (id: string, additive?: boolean) => void
  setSelection: (ids: string[]) => void
  clearSelection: () => void
  updateClip: (id: string, patch: Partial<Clip>, record?: boolean) => void
  updateClips: (ids: string[], patch: Partial<Clip>, record?: boolean) => void
  updateText: (id: string, patch: Partial<TextProps>, record?: boolean) => void
  updateAdjust: (id: string, patch: Partial<ClipAdjust>, record?: boolean) => void
  updateCrop: (id: string, patch: Partial<Crop>, record?: boolean) => void
  updateChroma: (id: string, patch: Partial<ChromaKey>, record?: boolean) => void
  updateMask: (id: string, patch: Partial<MaskConfig>, record?: boolean) => void
  setKeyframe: (id: string, prop: KeyframeProperty, time: number, value: number, easing?: EasingKind) => void
  removeKeyframe: (id: string, prop: KeyframeProperty, keyframeId: string) => void
  clearKeyframes: (id: string, prop?: KeyframeProperty) => void
  setLut: (id: string, lutId: string | undefined, amount?: number) => void
  setSpeedRamp: (id: string, points: SpeedPoint[]) => void
  deleteSelected: () => void
  rippleDeleteSelected: () => void
  shiftClips: (updates: Array<{ id: string; start: number }>, record?: boolean) => void
  detachAudio: (id: string) => void
  splitAtPlayhead: () => void
  splitClipAt: (id: string, time: number) => void
  duplicateSelected: () => void
  copySelected: () => void
  pasteClipboard: () => void
  setClipFilter: (filterId: FilterId) => void
  setSpeed: (id: string, speed: number) => void
  moveClip: (id: string, start: number, trackId?: string) => void
  applyTransition: (side: 'in' | 'out' | 'both', kind: TransitionKind, duration: number, ids?: string[]) => void
  addEffect: (type: string, ids?: string[]) => void
  updateEffect: (clipId: string, effectId: string, patch: Partial<ClipEffect>, record?: boolean) => void
  removeEffect: (clipId: string, effectId: string) => void
  setTrack: (id: string, patch: Partial<Track>) => void
  addTrack: (type: TrackType) => void
  removeTrack: (id: string) => void
  setProjectSettings: (patch: Partial<Project>) => void
  resetProject: () => void

  saveProjectFile: () => Promise<string | null>
  loadProjectFile: () => Promise<boolean>
  restoreAutosave: () => Promise<boolean>
  discardAutosave: () => void
  relinkAssets: () => Promise<number>
}

export const useEditor = create<EditorState>((set, get) => ({
  project: emptyProject(),
  assets: [],
  selected: [],
  playhead: 0,
  playing: false,
  zoom: 90,
  snap: true,
  tool: 'select',
  leftTab: 'media',
  importBusy: false,
  history: [],
  future: [],
  clipboard: [],
  toast: null,
  lastHistoryAt: 0,
  autosavePending: readAutosave(),
  autosaveAt: null,

  setPlayhead: (t) =>
    set((s) => {
      const dur = projectDuration(s.project)
      return { playhead: clamp(t, 0, Math.max(0, dur)) }
    }),

  stepFrames: (frames) =>
    set((s) => {
      const dur = projectDuration(s.project)
      const step = frames / (s.project.fps || 30)
      return { playhead: clamp(s.playhead + step, 0, Math.max(0, dur)) }
    }),

  setPlaying: (v) => set({ playing: v }),
  togglePlay: () => {
    const s = get()
    if (projectDuration(s.project) <= 0) return
    if (!s.playing && s.playhead >= projectDuration(s.project) - 0.02) {
      set({ playhead: 0, playing: true })
    } else {
      set({ playing: !s.playing })
    }
  },
  setZoom: (z) => set({ zoom: clamp(z, 2, 600) }),
  toggleSnap: () => set((s) => ({ snap: !s.snap })),
  setTool: (t) => set({ tool: t }),
  setLeftTab: (t) => set({ leftTab: t }),

  notify: (text) => {
    const id = Date.now()
    set({ toast: { id, text } })
    setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null })
    }, 2600)
  },

  pushHistory: (force = false) => {
    const s = get()
    const now = Date.now()
    if (!force && now - s.lastHistoryAt < 300) return
    set({
      history: [...s.history.slice(-199), s.project],
      future: [],
      lastHistoryAt: now,
    })
  },

  undo: () => {
    const s = get()
    if (!s.history.length) return
    const prev = s.history[s.history.length - 1]
    set({
      project: prev,
      history: s.history.slice(0, -1),
      future: [s.project, ...s.future],
      selected: s.selected.filter((id) => prev.clips.some((c) => c.id === id)),
    })
  },

  redo: () => {
    const s = get()
    if (!s.future.length) return
    const next = s.future[0]
    set({
      project: next,
      history: [...s.history, s.project],
      future: s.future.slice(1),
      selected: s.selected.filter((id) => next.clips.some((c) => c.id === id)),
    })
  },

  importSources: async (sources) => {
    if (!sources.length) return []
    set({ importBusy: true })
    const loaded: Asset[] = []
    for (const src of sources) {
      try {
        loaded.push(await buildAsset(src))
      } catch (err) {
        console.warn('İçe aktarılamadı', src.name, err)
      }
    }
    if (!loaded.length) {
      set({ importBusy: false })
      get().notify('Medya içe aktarılamadı')
      return []
    }

    get().pushHistory(true)
    let project = get().project
    for (const asset of loaded) {
      const track = primaryTrack(project, asset.kind)
      const existingEnd = trackEnd(project, track.id)
      const start = existingEnd > 0 ? existingEnd : get().playhead
      project = { ...project, clips: [...project.clips, makeClip(asset, track.id, start)] }
    }
    set({
      project,
      assets: [...get().assets, ...loaded],
      importBusy: false,
      selected: project.clips.slice(-loaded.length).map((c) => c.id),
    })
    get().notify(`${loaded.length} medya eklendi`)
    return loaded
  },

  addAsset: (asset) => {
    get().pushHistory(true)
    const project = get().project
    const track = primaryTrack(project, asset.kind)
    const end = trackEnd(project, track.id)
    const start = end > 0 ? end : get().playhead
    set({
      assets: [...get().assets, asset],
      project: { ...project, clips: [...project.clips, makeClip(asset, track.id, start)] },
    })
  },

  removeAsset: (assetId) => {
    const s = get()
    if (!s.assets.some((a) => a.id === assetId)) return
    get().pushHistory(true)
    set({
      assets: s.assets.filter((a) => a.id !== assetId),
      project: { ...s.project, clips: s.project.clips.filter((c) => c.assetId !== assetId) },
      selected: [],
    })
    void deleteBlob(assetId)
    get().notify('Medya ve ilgili klipler kaldırıldı')
  },

  addAssetToTimeline: (assetId, trackId, start) => {
    const asset = get().assets.find((a) => a.id === assetId)
    if (!asset) return
    get().pushHistory(true)
    const project = get().project
    let track = trackId ? project.tracks.find((t) => t.id === trackId) : undefined
    if (!track || track.locked) track = primaryTrack(project, asset.kind)
    const at = start ?? (trackEnd(project, track.id) > 0 ? trackEnd(project, track.id) : get().playhead)
    const clip = makeClip(asset, track.id, Math.max(0, at))
    set({
      project: { ...project, clips: [...project.clips, clip] },
      selected: [clip.id],
    })
  },

  addTextClip: (text, trackId) => {
    const project = get().project
    let track = trackId ? project.tracks.find((t) => t.id === trackId) : undefined
    if (!track || track.locked || track.type !== 'text') track = primaryTrack(project, 'text')
    if (!track) return
    get().pushHistory(true)
    const clip = makeTextClip(track.id, get().playhead, text)
    set({
      project: { ...project, clips: [...project.clips, clip] },
      selected: [clip.id],
      leftTab: 'text',
    })
  },

  addCaptionClips: (entries, trackId) => {
    if (!entries.length) return
    const project = get().project
    let track = trackId ? project.tracks.find((t) => t.id === trackId) : undefined
    if (!track || track.locked || track.type !== 'text') track = primaryTrack(project, 'text')
    if (!track) return
    get().pushHistory(true)
    const clips = entries
      .filter((e) => e.content.trim())
      .map((e) => {
        const clip = makeTextClip(track.id, Math.max(0, e.start), { ...e.text, content: e.content })
        clip.duration = Math.max(0.2, e.duration)
        clip.name = e.content.slice(0, 24)
        return clip
      })
    set({
      project: { ...project, clips: [...project.clips, ...clips] },
      selected: clips.map((c) => c.id),
      leftTab: 'text',
    })
    get().notify(`${clips.length} altyazı eklendi`)
  },

  removeClipRange: (id, start, end) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    const clipEnd = clip.start + clip.duration
    const from = Math.max(clip.start, start)
    const to = Math.min(clipEnd, end)
    if (to - from < 0.08) return
    get().pushHistory(true)
    const leftDur = from - clip.start
    const rightDur = clipEnd - to
    const replacement: Clip[] = []
    if (leftDur > 0.06) {
      replacement.push({
        ...cloneClip(clip),
        duration: leftDur,
        transitionOut: { kind: 'none', duration: 0 },
        fadeOut: 0,
      })
    }
    if (rightDur > 0.06) {
      replacement.push({
        ...cloneClip(clip),
        id: uid('clip'),
        start: to,
        duration: rightDur,
        inPoint: clip.inPoint + (to - clip.start) * clip.speed,
        transitionIn: { kind: 'none', duration: 0 },
        fadeIn: 0,
      })
    }
    set({
      project: { ...s.project, clips: s.project.clips.flatMap((c) => (c.id === id ? replacement : [c])) },
      selected: [],
    })
    get().notify('Aralık kesildi')
  },

  cutSilenceRanges: (id, ranges) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    const clipEnd = clip.start + clip.duration
    const cuts = ranges
      .map((r) => ({ from: Math.max(clip.start, r.start), to: Math.min(clipEnd, r.end) }))
      .filter((r) => r.to - r.from > 0.08)
      .sort((a, b) => a.from - b.from)
    if (!cuts.length) return
    get().pushHistory(true)
    const segments: Array<[number, number]> = []
    let cursor = clip.start
    for (const c of cuts) {
      if (c.from > cursor) segments.push([cursor, c.from])
      cursor = Math.max(cursor, c.to)
    }
    if (cursor < clipEnd) segments.push([cursor, clipEnd])
    if (!segments.length) {
      set({
        project: { ...s.project, clips: s.project.clips.filter((c) => c.id !== id) },
        selected: [],
      })
      get().notify('Klip tamamen sessizdi, kaldırıldı')
      return
    }
    const clips = segments.map(([from, to], i) => {
      const next = cloneClip(clip)
      next.id = i === 0 ? clip.id : uid('clip')
      next.start = from
      next.duration = to - from
      next.inPoint = clip.inPoint + (from - clip.start) * clip.speed
      if (i > 0) {
        next.transitionIn = { kind: 'none', duration: 0 }
        next.fadeIn = 0
      }
      if (i < segments.length - 1) {
        next.transitionOut = { kind: 'none', duration: 0 }
        next.fadeOut = 0
      }
      return next
    })
    set({
      project: { ...s.project, clips: s.project.clips.flatMap((c) => (c.id === id ? clips : [c])) },
      selected: clips.map((c) => c.id),
    })
    get().notify(`${cuts.length} sessizlik kesildi`)
  },

  selectClip: (id, additive = false) =>
    set((s) => {
      if (additive) {
        return {
          selected: s.selected.includes(id) ? s.selected.filter((x) => x !== id) : [...s.selected, id],
        }
      }
      return { selected: [id] }
    }),

  setSelection: (ids) => set({ selected: ids }),
  clearSelection: () => set({ selected: [] }),

  updateClip: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      },
    }))
  },

  updateClips: (ids, patch, record = true) => {
    if (record) get().pushHistory()
    const setIds = new Set(ids)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (setIds.has(c.id) ? { ...c, ...patch } : c)),
      },
    }))
  },

  updateText: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== id) return c
          const text = { ...(c.text ?? DEFAULT_TEXT), ...patch }
          return { ...c, name: text.content.slice(0, 28) || 'Yazı', text }
        }),
      },
    }))
  },

  updateAdjust: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === id ? { ...c, adjust: { ...c.adjust, ...patch } } : c)),
      },
    }))
  },

  updateCrop: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === id ? { ...c, crop: { ...c.crop, ...patch } } : c)),
      },
    }))
  },

  updateChroma: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === id ? { ...c, chroma: { ...c.chroma, ...patch } } : c)),
      },
    }))
  },

  updateMask: (id, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === id ? { ...c, mask: { ...DEFAULT_MASK, ...(c.mask ?? {}), ...patch } } : c,
        ),
      },
    }))
  },

  setKeyframe: (id, prop, time, value, easing = 'easeInOut') => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    const local = clamp(time - clip.start, 0, Math.max(0, clip.duration))
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === id ? { ...c, keyframes: upsertKeyframe(c.keyframes, prop, local, value, easing) } : c,
        ),
      },
    })
    get().notify(`${prop} için keyframe eklendi`)
  },

  removeKeyframe: (id, prop, keyframeId) => {
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === id ? { ...c, keyframes: removeKeyframeFromMap(c.keyframes, prop, keyframeId) } : c,
        ),
      },
    }))
  },

  clearKeyframes: (id, prop) => {
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== id) return c
          if (!prop) return { ...c, keyframes: {} }
          const next = { ...(c.keyframes ?? {}) }
          delete next[prop]
          return { ...c, keyframes: next }
        }),
      },
    }))
  },

  setLut: (id, lutId, amount) => {
    get().updateClip(
      id,
      {
        lutId,
        lutAmount: amount === undefined ? 1 : clamp(amount, 0, 1),
      },
      true,
    )
  },

  setSpeedRamp: (id, points) => {
    const clean = points
      .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.speed))
      .map((p) => ({ t: clamp(p.t, 0, 1), speed: clamp(p.speed, 0.05, 16) }))
      .sort((a, b) => a.t - b.t)
    get().updateClip(id, { speedRamp: clean }, true)
    get().notify(clean.length > 1 ? 'Hız eğrisi uygulandı' : 'Hız eğrisi kaldırıldı')
  },

  deleteSelected: () => {
    const s = get()
    if (!s.selected.length) return
    get().pushHistory(true)
    const ids = new Set(s.selected)
    set({
      project: { ...s.project, clips: s.project.clips.filter((c) => !ids.has(c.id)) },
      selected: [],
    })
  },

  rippleDeleteSelected: () => {
    const s = get()
    if (!s.selected.length) return
    const ids = new Set(s.selected)
    const removed = s.project.clips.filter((c) => ids.has(c.id))
    if (!removed.length) return
    get().pushHistory(true)

    // Her kanalda silinen aralıkların toplamını, kalan kliplerin başlangıcından düş.
    // Böylece baştaki parça silinince ortadaki parça gerçekten en başa oturur.
    const removedByTrack = new Map<string, Clip[]>()
    for (const r of removed) {
      const list = removedByTrack.get(r.trackId) ?? []
      list.push(r)
      removedByTrack.set(r.trackId, list)
    }

    const clips = s.project.clips
      .filter((c) => !ids.has(c.id))
      .map((c) => {
        const list = removedByTrack.get(c.trackId)
        if (!list?.length) return c
        let shift = 0
        for (const r of list) {
          if (r.start + r.duration <= c.start + 1e-6) shift += r.duration
        }
        return shift > 0 ? { ...c, start: Math.max(0, c.start - shift) } : c
      })

    set({ project: { ...s.project, clips }, selected: [] })
    get().notify('Seçilenler silindi, boşluk kapatıldı')
  },

  shiftClips: (updates, record = false) => {
    if (!updates.length) return
    if (record) get().pushHistory(true)
    const map = new Map(updates.map((u) => [u.id, Math.max(0, u.start)]))
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (map.has(c.id) ? { ...c, start: map.get(c.id)! } : c)),
      },
    }))
  },

  detachAudio: (id) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip || clip.type !== 'video' || !clip.assetId) {
      get().notify('Ses yalnızca video kliplerden ayrılabilir')
      return
    }
    const asset = s.assets.find((a) => a.id === clip.assetId)
    if (!asset?.hasAudio) {
      get().notify('Bu klipte ses yok')
      return
    }
    const audioTrack = s.project.tracks.find((t) => t.type === 'audio' && !t.locked)
    if (!audioTrack) {
      get().notify('Boş ses kanalı bulunamadı')
      return
    }
    get().pushHistory(true)
    const audioClip: Clip = {
      ...cloneClip(clip),
      id: uid('clip'),
      trackId: audioTrack.id,
      type: 'audio',
      name: `${clip.name} · ses`,
      x: 0,
      y: 0,
      scale: 1,
      rotation: 0,
      opacity: 1,
      effects: [],
      keyframes: {},
      mask: { ...DEFAULT_MASK },
      transitionIn: { kind: 'none', duration: 0 },
      transitionOut: { kind: 'none', duration: 0 },
      fadeIn: 0,
      fadeOut: 0,
    }
    set({
      project: {
        ...s.project,
        clips: [...s.project.clips.map((c) => (c.id === id ? { ...c, volume: 0 } : c)), audioClip],
      },
      selected: [audioClip.id],
    })
    get().notify('Ses ayrıldı')
  },

  splitClipAt: (id, time) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    if (time <= clip.start + 0.04 || time >= clip.start + clip.duration - 0.04) return
    get().pushHistory(true)
    const leftDur = time - clip.start
    const rightDur = clip.duration - leftDur
    const left: Clip = {
      ...cloneClip(clip),
      duration: leftDur,
      transitionOut: { kind: 'none', duration: 0 },
      fadeOut: 0,
    }
    const right: Clip = {
      ...cloneClip(clip),
      id: uid('clip'),
      start: time,
      duration: rightDur,
      inPoint: clip.inPoint + leftDur * clip.speed,
      transitionIn: { kind: 'none', duration: 0 },
      fadeIn: 0,
    }
    set({
      project: { ...s.project, clips: s.project.clips.flatMap((c) => (c.id === id ? [left, right] : [c])) },
      selected: [right.id],
    })
    get().notify('Klip bölündü')
  },

  splitAtPlayhead: () => {
    const s = get()
    const t = s.playhead
    const targets = s.project.clips.filter((c) => {
      if (s.selected.length && !s.selected.includes(c.id)) return false
      return t > c.start + 0.04 && t < c.start + c.duration - 0.04
    })
    if (!targets.length) {
      get().notify('Bölmek için imleci bir klibin üzerine getir')
      return
    }
    get().pushHistory(true)
    const ids = new Set(targets.map((c) => c.id))
    const clips: Clip[] = []
    for (const c of s.project.clips) {
      if (!ids.has(c.id)) {
        clips.push(c)
        continue
      }
      const leftDur = t - c.start
      const rightDur = c.duration - leftDur
      clips.push({
        ...cloneClip(c),
        duration: leftDur,
        transitionOut: { kind: 'none', duration: 0 },
        fadeOut: 0,
      })
      clips.push({
        ...cloneClip(c),
        id: uid('clip'),
        start: t,
        duration: rightDur,
        inPoint: c.inPoint + leftDur * c.speed,
        transitionIn: { kind: 'none', duration: 0 },
        fadeIn: 0,
      })
    }
    set({
      project: { ...s.project, clips },
      selected: [],
    })
    get().notify(`${targets.length} klip bölündü`)
  },

  duplicateSelected: () => {
    const s = get()
    if (!s.selected.length) return
    get().pushHistory(true)
    const ids = new Set(s.selected)
    const copies: Clip[] = []
    for (const c of s.project.clips) {
      if (ids.has(c.id)) copies.push({ ...cloneClip(c), id: uid('clip'), start: c.start + c.duration })
    }
    set({
      project: { ...s.project, clips: [...s.project.clips, ...copies] },
      selected: copies.map((c) => c.id),
    })
  },

  copySelected: () => {
    const s = get()
    const clips = s.project.clips.filter((c) => s.selected.includes(c.id)).map(cloneClip)
    if (!clips.length) return
    set({ clipboard: clips })
    get().notify(`${clips.length} klip kopyalandı`)
  },

  pasteClipboard: () => {
    const s = get()
    if (!s.clipboard.length) return
    get().pushHistory(true)
    const minStart = Math.min(...s.clipboard.map((c) => c.start))
    const trackIds = new Set(s.project.tracks.map((t) => t.id))
    const copies = s.clipboard.map((c) => {
      const same = s.project.tracks.find((t) => t.id === c.trackId)
      const track = same && !same.locked ? same : primaryTrack(s.project, c.type)
      return {
        ...cloneClip(c),
        id: uid('clip'),
        trackId: trackIds.has(track.id) ? track.id : primaryTrack(s.project, c.type).id,
        start: Math.max(0, s.playhead + (c.start - minStart)),
      }
    })
    set({
      project: { ...s.project, clips: [...s.project.clips, ...copies] },
      selected: copies.map((c) => c.id),
    })
    get().notify(`${copies.length} klip yapıştırıldı`)
  },

  setClipFilter: (filterId) => {
    const s = get()
    if (!s.selected.length) {
      get().notify('Önce bir klip seç')
      return
    }
    get().updateClips(s.selected, { filterId, filterAmount: 1 }, true)
  },

  setSpeed: (id, speed) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    const sp = clamp(speed, 0.05, 16)
    const sourceSpan = clip.duration * clip.speed
    let dur = sourceSpan / sp
    if (clip.type === 'video' || clip.type === 'audio') {
      const asset = s.assets.find((a) => a.id === clip.assetId)
      const maxSpan = asset ? Math.max(0.05, asset.duration - clip.inPoint) : sourceSpan
      dur = Math.min(dur, maxSpan / sp)
    }
    get().updateClip(id, { speed: sp, duration: Math.max(0.1, dur) }, true)
  },

  moveClip: (id, start, trackId) => {
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === id ? { ...c, start: Math.max(0, start), trackId: trackId ?? c.trackId } : c,
        ),
      },
    }))
  },

  applyTransition: (side, kind, duration, ids) => {
    const s = get()
    const targets = ids?.length ? ids : s.selected
    if (!targets.length) {
      get().notify('Önce bir klip seç')
      return
    }
    const dur = clamp(duration, 0.05, 4)
    const transition: Transition = { kind, duration: kind === 'none' ? 0 : dur }
    get().updateClips(
      targets,
      side === 'both'
        ? { transitionIn: transition, transitionOut: transition }
        : side === 'in'
          ? { transitionIn: transition }
          : { transitionOut: transition },
      true,
    )
    get().notify(kind === 'none' ? 'Geçiş kaldırıldı' : 'Geçiş uygulandı')
  },

  addEffect: (type, ids) => {
    const s = get()
    const targets = ids?.length ? ids : s.selected
    if (!targets.length) {
      get().notify('Önce bir klip seç')
      return
    }
    const targetSet = new Set(targets)
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          targetSet.has(c.id) && c.type !== 'audio'
            ? { ...c, effects: [...c.effects, makeEffect(type, uid('fx'))] }
            : c,
        ),
      },
    })
    get().notify('Efekt eklendi')
  },

  updateEffect: (clipId, effectId, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                effects: c.effects.map((e) => (e.id === effectId ? { ...e, ...patch, params: { ...e.params, ...(patch.params ?? {}) } } : e)),
              }
            : c,
        ),
      },
    }))
  },

  removeEffect: (clipId, effectId) => {
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId ? { ...c, effects: c.effects.filter((e) => e.id !== effectId) } : c,
        ),
      },
    }))
  },

  setTrack: (id, patch) =>
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
    })),

  addTrack: (type) => {
    const s = get()
    const count = s.project.tracks.filter((t) => t.type === type).length + 1
    const id = uid(`trk_${type}`)
    const track: Track = {
      id,
      type,
      name: type === 'video' ? `Video ${count}` : type === 'audio' ? `Ses ${count}` : `Yazı ${count}`,
      muted: false,
      hidden: false,
      locked: false,
    }
    const tracks = [...s.project.tracks]
    if (type === 'video') {
      const idx = tracks.findIndex((t) => t.type !== 'video')
      tracks.splice(idx < 0 ? 0 : idx, 0, track)
    } else if (type === 'text') {
      const idx = tracks.findIndex((t) => t.type === 'audio')
      tracks.splice(idx < 0 ? tracks.length : idx, 0, track)
    } else {
      tracks.push(track)
    }
    get().pushHistory(true)
    set({ project: { ...s.project, tracks } })
    get().notify(`${track.name} eklendi`)
  },

  removeTrack: (id) => {
    const s = get()
    const track = s.project.tracks.find((t) => t.id === id)
    if (!track) return
    if (s.project.tracks.filter((t) => t.type === track.type).length <= 1) {
      get().notify('Son kanal kaldırılamaz')
      return
    }
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        tracks: s.project.tracks.filter((t) => t.id !== id),
        clips: s.project.clips.filter((c) => c.trackId !== id),
      },
      selected: [],
    })
    get().notify(`${track.name} kaldırıldı`)
  },

  setProjectSettings: (patch) => {
    get().pushHistory(true)
    set((s) => ({ project: { ...s.project, ...patch } }))
  },

  resetProject: () => {
    get().pushHistory(true)
    set({ project: emptyProject(), selected: [], playhead: 0, playing: false })
  },

  saveProjectFile: async () => {
    if (!bridge) {
      get().notify('Proje kaydetme masaüstü uygulamasında çalışır')
      return null
    }
    const { project, assets } = get()
    flushAutosave()
    const file = await bridge.saveProject(JSON.stringify(serializeProject(project, assets), null, 2))
    if (file) {
      clearAutosave()
      set({ autosavePending: null, autosaveAt: Date.now() })
      get().notify('Proje kaydedildi')
    }
    return file
  },

  loadProjectFile: async () => {
    if (!bridge) return false
    const res = await bridge.openProject()
    if (!res) return false
    try {
      const data = JSON.parse(res.data) as SavedProject
      const assets = await rebuildAssets(data.assets)
      const project = normalizeProject(data.project)
      set({
        project,
        assets,
        selected: [],
        playhead: 0,
        playing: false,
        history: [],
        future: [],
        tool: 'select',
        autosavePending: null,
        autosaveAt: null,
      })
      const missing = assets.filter((a) => a.missing).length
      if (missing) {
        get().notify(`Proje açıldı — ${missing} medya bulunamadı`)
      } else {
        get().notify('Proje açıldı')
      }
      return true
    } catch (err) {
      console.warn(err)
      get().notify('Proje dosyası okunamadı')
      return false
    }
  },

  restoreAutosave: async () => {
    const snap = get().autosavePending
    if (!snap) return false
    try {
      const assets = await rebuildAssets(snap.data.assets)
      const project = normalizeProject(snap.data.project)
      set({
        project,
        assets,
        selected: [],
        playhead: 0,
        playing: false,
        history: [],
        future: [],
        tool: 'select',
        autosavePending: null,
        autosaveAt: snap.savedAt,
      })
      const missing = assets.filter((a) => a.missing).length
      get().notify(
        missing
          ? `Otomatik kayıt geri yüklendi (${formatAutosaveTime(snap.savedAt)}) — ${missing} medya eksik`
          : `Otomatik kayıt geri yüklendi (${formatAutosaveTime(snap.savedAt)})`,
      )
      return true
    } catch (err) {
      console.warn(err)
      get().notify('Otomatik kayıt geri yüklenemedi')
      return false
    }
  },

  discardAutosave: () => {
    clearAutosave()
    set({ autosavePending: null })
    get().notify('Otomatik kayıt yok sayıldı')
  },

  relinkAssets: async () => {
    if (!bridge) return 0
    const missing = get().assets.filter((a) => a.missing)
    if (!missing.length) {
      get().notify('Eksik medya yok')
      return 0
    }
    const files = await bridge.relinkFolder()
    if (!files.length) return 0
    const byName = new Map<string, { name: string; path: string; size?: number }>()
    for (const f of files) byName.set(f.name.toLowerCase(), f)
    const assets = [...get().assets]
    let fixed = 0
    for (const m of missing) {
      const hit = byName.get(m.name.toLowerCase())
      if (!hit) continue
      try {
        const built = await buildAsset({ name: hit.name, path: hit.path, size: hit.size })
        built.id = m.id
        built.thumbnail = built.thumbnail ?? m.thumbnail
        const idx = assets.findIndex((a) => a.id === m.id)
        if (idx < 0) continue
        assets[idx] = built
        clearAudioCache(m.id)
        fixed++
      } catch (err) {
        console.warn('Yeniden bağlama başarısız', hit.path, err)
      }
    }
    if (fixed) {
      set({ assets })
      get().notify(`${fixed} medya yeniden bağlandı`)
    } else {
      get().notify('Eşleşen dosya bulunamadı')
    }
    return fixed
  },
}))

export const selectSelectedClip = (s: EditorState): Clip | undefined =>
  s.selected.length === 1 ? s.project.clips.find((c) => c.id === s.selected[0]) : undefined

export { effectDefaults }
