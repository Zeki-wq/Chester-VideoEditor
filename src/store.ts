import { create } from 'zustand'
import type {
  Asset,
  AudioFx,
  Clip,
  ClipAdjust,
  ClipEffect,
  ColorGrade,
  Crop,
  ChromaKey,
  FilterId,
  Marker,
  PrivacyBox,
  Project,
  SavedProject,
  Sequence,
  TextProps,
  Tool,
  Track,
  TrackType,
  Transition,
  TransitionKind,
  WorkspaceMode,
} from './types'
import {
  DEFAULT_ADJUST,
  DEFAULT_AUDIO_FX,
  DEFAULT_CHROMA,
  DEFAULT_COLOR_CURVES,
  DEFAULT_COLOR_GRADE,
  DEFAULT_CROP,
  DEFAULT_TEXT,
  DEFAULT_TRANSITION,
  DEFAULT_WATERMARK,
  projectDuration,
} from './types'
import { clamp, uid } from './lib/time'
import { buildAsset, type ImportSource } from './lib/media'
import { bridge } from './lib/media'
import { deleteBlob } from './lib/blobStore'
import { rebuildAssets, serializeProject } from './lib/projectFile'
import { clearAudioCache, ensureAudioBuffer, measureLoudnessGain } from './lib/audio'
import { detectBeats } from './lib/beatDetector'
import { detectSceneCuts } from './lib/sceneDetector'
import { loadBrandKit } from './lib/brandKit'
import { analyzeClipFocusX, computeCoverScale } from './lib/autoReframe'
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
  type Keyframe,
  type KeyframeProperty,
} from './lib/keyframes'
import type { SpeedPoint } from './lib/speedRamp'
import {
  loadCustomPresets,
  saveCustomPresets,
  type CustomChainPreset,
} from './lib/customPresets'
import { emitLiveTime, getLiveTime } from './lib/playbackBus'
import { addRecent, loadRecents, removeRecent, updateRecent, baseName, type RecentItem, type RecentMeta } from './lib/recents'
import { cacheDataUrlThumbnail, cacheProjectThumbnail, removeRecentThumbnail } from './lib/thumbnails'
import { GRAPHIC_TEMPLATES } from './lib/graphicTemplates'

export type LeftTab = 'media' | 'effects' | 'transitions' | 'text' | 'library' | 'sfx'
export type DrawerKind = 'source' | 'mixer' | 'history' | 'markers'
export type MaximizePanel = 'preview' | 'timeline' | 'media' | 'inspector'
export type PreviewScale = 1 | 0.5 | 0.25
export type AppTheme = 'studio' | 'cyan' | 'crimson' | 'emerald' | 'dark' | 'light'

export interface ThemeMeta {
  id: AppTheme
  label: string
  desc: string
  bg: string
  panel: string
  accent: string
}

export const APP_THEMES: ThemeMeta[] = [
  { id: 'studio', label: 'Stüdyo Kehribar', desc: 'DaVinci / Kodak kurgu odası', bg: '#131416', panel: '#1b1d21', accent: '#c9975b' },
  { id: 'cyan', label: 'Obsidyen & Buz Mavisi', desc: 'Premiere / soğuk modern kontrast', bg: '#0e1114', panel: '#161b20', accent: '#5f9fbd' },
  { id: 'crimson', label: 'Kızıl Sinema (RED)', desc: 'Sinema kamerası REC monitörü', bg: '#131112', panel: '#1c181a', accent: '#be6b6f' },
  { id: 'emerald', label: 'OLED Zümrüt', desc: 'Yayın kontrol odası · OLED siyahı', bg: '#0e1211', panel: '#161c1a', accent: '#629d82' },
  { id: 'dark', label: 'Gece Karbon', desc: 'Ekstra koyu karbon · kehribar', bg: '#0c0d0f', panel: '#141518', accent: '#b89b72' },
  { id: 'light', label: 'Aydınlık Stüdyo', desc: 'Gündüz çalışması için açık tema', bg: '#e9e7e3', panel: '#f6f4f1', accent: '#a5703a' },
]

export type HoverPreview =
  | { kind: 'filter'; filterId: string }
  | { kind: 'effect'; effectType: string }

const PREVIEW_SCALE_KEY = 'chester.previewScale.v1'
const WORKSPACE_MODE_KEY = 'chester.workspaceMode.v1'
const THEME_KEY = 'chester.theme.v1'

function loadTheme(): AppTheme {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'studio'
    const raw = window.localStorage.getItem(THEME_KEY)
    if (APP_THEMES.some((t) => t.id === raw)) return raw as AppTheme
  } catch {
    // yoksay
  }
  return 'studio'
}

function saveTheme(theme: AppTheme): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(THEME_KEY, theme)
    }
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = theme
    }
  } catch {
    // yoksay
  }
}

function loadOnboarding(): { firstRun: boolean; stepsCompleted: string[] } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { firstRun: true, stepsCompleted: [] }
    const raw = window.localStorage.getItem('chester.onboarding.v1')
    if (raw === null) return { firstRun: true, stepsCompleted: [] }
    const parsed = JSON.parse(raw)
    if (typeof parsed?.firstRun === 'boolean' && Array.isArray(parsed.stepsCompleted)) {
      return parsed
    }
  } catch {
    // yoksay
  }
  return { firstRun: true, stepsCompleted: [] }
}

function saveOnboarding(onboarding: { firstRun: boolean; stepsCompleted: string[] }): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('chester.onboarding.v1', JSON.stringify(onboarding))
    }
  } catch {
    // yoksay
  }
}

function loadWorkspaceMode(): WorkspaceMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'pro'
    const raw = window.localStorage.getItem(WORKSPACE_MODE_KEY)
    if (raw === 'express' || raw === 'pro') return raw
  } catch {
    // yoksay
  }
  return 'pro'
}

function saveWorkspaceMode(mode: WorkspaceMode): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WORKSPACE_MODE_KEY, mode)
    }
  } catch {
    // yoksay
  }
}

function loadPreviewScale(): PreviewScale {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0.5
    const raw = window.localStorage.getItem(PREVIEW_SCALE_KEY)
    if (raw === '1') return 1
    if (raw === '0.5') return 0.5
    if (raw === '0.25') return 0.25
  } catch {
    // localStorage erişilemiyorsa varsayılan 0.5 kullan
  }
  return 0.5
}

function savePreviewScale(scale: PreviewScale): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(PREVIEW_SCALE_KEY, String(scale))
    }
  } catch {
    // localStorage yazılamıyorsa yoksay
  }
}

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
  const tracks = defaultTracks()
  const seqId = 'seq_1'
  return {
    name: 'Yeni Proje',
    width: 1920,
    height: 1080,
    fps: 30,
    background: '#000000',
    masterVolume: 1,
    tracks,
    clips: [],
    markers: [],
    inPoint: null,
    outPoint: null,
    activeSequenceId: seqId,
    sequences: [
      {
        id: seqId,
        name: 'Sekans 1',
        width: 1920,
        height: 1080,
        fps: 30,
        tracks: tracks.map((t) => ({ ...t })),
        clips: [],
        markers: [],
        inPoint: null,
        outPoint: null,
      },
    ],
  }
}

function baseClip(trackId: string, type: Clip['type'], start: number): Clip {
  return {
    id: uid('clip'),
    trackId,
    type,
    name: type === 'text' ? 'Yazı' : type === 'adjustment' ? 'Ayar Katmanı' : 'Klip',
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
  if (kind === 'adjustment') {
    return project.tracks.filter((t) => t.type === 'video').at(0) ?? project.tracks[0]
  }
  return project.tracks.filter((t) => t.type === 'video').at(-1) ?? project.tracks[0]
}

function cloneEffect(e: ClipEffect): ClipEffect {
  return {
    ...e,
    params: { ...e.params },
    keyframes: e.keyframes
      ? Object.fromEntries(
          Object.entries(e.keyframes).map(([k, list]) => [k, (list ?? []).map((f) => ({ ...f }))]),
        )
      : undefined,
  }
}

function cloneColorGrade(grade?: ColorGrade): ColorGrade | undefined {
  if (!grade) return undefined
  const c = grade.curves
  return {
    enabled: !!grade.enabled,
    lift: { ...DEFAULT_COLOR_GRADE.lift, ...(grade.lift ?? {}) },
    gamma: { ...DEFAULT_COLOR_GRADE.gamma, ...(grade.gamma ?? {}) },
    gain: { ...DEFAULT_COLOR_GRADE.gain, ...(grade.gain ?? {}) },
    curves: c
      ? {
          master: Array.isArray(c.master) && c.master.length === 5 ? [...c.master] : [...DEFAULT_COLOR_CURVES.master],
          r: Array.isArray(c.r) && c.r.length === 5 ? [...c.r] : [...DEFAULT_COLOR_CURVES.r],
          g: Array.isArray(c.g) && c.g.length === 5 ? [...c.g] : [...DEFAULT_COLOR_CURVES.g],
          b: Array.isArray(c.b) && c.b.length === 5 ? [...c.b] : [...DEFAULT_COLOR_CURVES.b],
        }
      : {
          master: [...DEFAULT_COLOR_CURVES.master],
          r: [...DEFAULT_COLOR_CURVES.r],
          g: [...DEFAULT_COLOR_CURVES.g],
          b: [...DEFAULT_COLOR_CURVES.b],
        },
  }
}

function cloneAudioFx(fx?: AudioFx): AudioFx | undefined {
  if (!fx) return undefined
  return { ...DEFAULT_AUDIO_FX, ...fx, enabled: !!fx.enabled }
}

function cloneClip(clip: Clip): Clip {
  return {
    ...clip,
    transitionIn: { ...clip.transitionIn },
    transitionOut: { ...clip.transitionOut },
    adjust: { ...clip.adjust },
    crop: { ...clip.crop },
    chroma: { ...clip.chroma },
    effects: clip.effects.map(cloneEffect),
    text: clip.text ? { ...clip.text } : undefined,
    mask: { ...(clip.mask ?? DEFAULT_MASK) },
    keyframes: clip.keyframes
      ? Object.fromEntries(
          Object.entries(clip.keyframes).map(([k, list]) => [k, (list ?? []).map((f) => ({ ...f }))]),
        )
      : {},
    speedRamp: (clip.speedRamp ?? []).map((p) => ({ ...p })),
    colorGrade: cloneColorGrade(clip.colorGrade),
    audioFx: cloneAudioFx(clip.audioFx),
    privacyBoxes: clip.privacyBoxes ? clip.privacyBoxes.map((b) => ({ ...b })) : undefined,
  }
}

let toastSeq = 0

function splitKeyframeMap<K extends string>(
  map: Partial<Record<K, Keyframe[]>> | undefined,
  splitAt: number,
): [Partial<Record<K, Keyframe[]>>, Partial<Record<K, Keyframe[]>>] {
  const left: Partial<Record<K, Keyframe[]>> = {}
  const right: Partial<Record<K, Keyframe[]>> = {}
  if (!map) return [left, right]
  for (const [k, list] of Object.entries(map) as Array<[K, Keyframe[] | undefined]>) {
    if (!Array.isArray(list) || !list.length) continue
    const l = list.filter((f) => f.time <= splitAt + 1e-4).map((f) => ({ ...f }))
    const r = list
      .filter((f) => f.time >= splitAt - 1e-4)
      .map((f) => ({ ...f, time: Math.max(0, Number((f.time - splitAt).toFixed(4))) }))
    if (l.length) left[k] = l
    if (r.length) right[k] = r
  }
  return [left, right]
}

function splitEffectsKeyframes(effects: ClipEffect[], splitAt: number): [ClipEffect[], ClipEffect[]] {
  const left: ClipEffect[] = []
  const right: ClipEffect[] = []
  for (const e of effects) {
    if (!e.keyframes) {
      left.push(cloneEffect(e))
      right.push(cloneEffect(e))
      continue
    }
    const lk: Record<string, Keyframe[]> = {}
    const rk: Record<string, Keyframe[]> = {}
    for (const [k, list] of Object.entries(e.keyframes)) {
      if (!Array.isArray(list) || !list.length) continue
      const l = list.filter((f) => f.time <= splitAt + 1e-4).map((f) => ({ ...f }))
      const r = list
        .filter((f) => f.time >= splitAt - 1e-4)
        .map((f) => ({ ...f, time: Math.max(0, Number((f.time - splitAt).toFixed(4))) }))
      if (l.length) lk[k] = l
      if (r.length) rk[k] = r
    }
    left.push({ ...cloneEffect(e), keyframes: lk })
    right.push({ ...cloneEffect(e), keyframes: rk })
  }
  return [left, right]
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
    effects: Array.isArray(clip.effects)
      ? clip.effects.map((e) => ({
          ...e,
          params: { ...e.params },
          keyframes:
            e.keyframes && typeof e.keyframes === 'object'
              ? Object.fromEntries(
                  Object.entries(e.keyframes).map(([k, list]) => [
                    k,
                    Array.isArray(list) ? list.map((f) => ({ ...f })) : [],
                  ]),
                )
              : undefined,
        }))
      : [],
    text: clip.text ? { ...DEFAULT_TEXT, ...clip.text } : undefined,
    keyframes: clip.keyframes && typeof clip.keyframes === 'object' ? clip.keyframes : {},
    mask: { ...DEFAULT_MASK, ...(clip.mask ?? {}) },
    lutId: clip.lutId,
    lutAmount: clamp(Number(clip.lutAmount ?? 1), 0, 1),
    speedRamp: Array.isArray(clip.speedRamp) ? clip.speedRamp : [],
    colorGrade: cloneColorGrade(clip.colorGrade),
    audioFx: cloneAudioFx(clip.audioFx),
  }
}

function normalizeSequenceItem(raw: Sequence, fallbackName: string): Sequence {
  const tracks = (Array.isArray(raw.tracks) && raw.tracks.length ? raw.tracks : defaultTracks()).map((t) => ({
    ...t,
    locked: !!t.locked,
    gain: typeof t.gain === 'number' ? clamp(t.gain, 0, 2) : 1,
    pan: typeof t.pan === 'number' ? clamp(t.pan, -1, 1) : 0,
    solo: !!t.solo,
    ducking: !!t.ducking,
  }))
  const trackIds = new Set(tracks.map((t) => t.id))
  const clips = (Array.isArray(raw.clips) ? raw.clips : [])
    .filter((c) => c && trackIds.has(c.trackId))
    .map(normalizeClip)
  return {
    id: raw.id || uid('seq'),
    name: raw.name || fallbackName,
    width: raw.width ?? 1920,
    height: raw.height ?? 1080,
    fps: raw.fps ?? 30,
    tracks,
    clips,
    markers: Array.isArray(raw.markers)
      ? raw.markers
          .filter((m) => m && typeof m.time === 'number')
          .map((m) => ({
            id: m.id || uid('mk'),
            time: Math.max(0, m.time),
            label: String(m.label ?? 'İşaret'),
            color: String(m.color ?? '#f59e0b'),
          }))
      : [],
    inPoint: typeof raw.inPoint === 'number' ? Math.max(0, raw.inPoint) : null,
    outPoint: typeof raw.outPoint === 'number' ? Math.max(0, raw.outPoint) : null,
  }
}

function projectToSequenceSnapshot(p: Project, id: string, name: string): Sequence {
  return {
    id,
    name,
    width: p.width,
    height: p.height,
    fps: p.fps,
    tracks: p.tracks.map((t) => ({ ...t })),
    clips: p.clips.map(cloneClip),
    markers: (p.markers ?? []).map((m) => ({ ...m })),
    inPoint: p.inPoint ?? null,
    outPoint: p.outPoint ?? null,
  }
}

function syncProjectSequences(p: Project): Project {
  const activeId = p.activeSequenceId || p.sequences?.[0]?.id || 'seq_1'
  const seqs = p.sequences && p.sequences.length
    ? p.sequences.map((seq) =>
        seq.id === activeId ? projectToSequenceSnapshot(p, seq.id, seq.name) : seq,
      )
    : [projectToSequenceSnapshot(p, activeId, 'Sekans 1')]
  return { ...p, activeSequenceId: activeId, sequences: seqs }
}

function inferHistoryLabel(prev: Project, next: Project): string {
  if (prev.clips.length < next.clips.length) {
    const added = next.clips.find((c) => !prev.clips.some((p) => p.id === c.id))
    if (added?.type === 'text') return 'Yazı / grafik eklendi'
    if (added?.type === 'adjustment') return 'Ayar katmanı eklendi'
    if (prev.clips.length + 1 === next.clips.length && prev.clips.some((c) => c.duration !== next.clips.find((n) => n.id === c.id)?.duration)) {
      return 'Klip bölündü'
    }
    return `Klip eklendi${added?.name ? `: ${added.name}` : ''}`
  }
  if (prev.clips.length > next.clips.length) return 'Klip silindi'
  if (prev.tracks.length !== next.tracks.length) return 'Kanal güncellendi'
  if ((prev.markers?.length ?? 0) !== (next.markers?.length ?? 0)) return 'İşaretçi güncellendi'
  if (prev.width !== next.width || prev.height !== next.height || prev.fps !== next.fps) {
    return `Sekans boyutu (${next.width}×${next.height})`
  }
  if (prev.activeSequenceId !== next.activeSequenceId) return 'Sekans değiştirildi'
  if ((prev.sequences?.length ?? 0) !== (next.sequences?.length ?? 0)) return 'Sekans güncellendi'
  if (prev.inPoint !== next.inPoint || prev.outPoint !== next.outPoint) return 'Giriş / Çıkış aralığı'
  for (let i = 0; i < next.clips.length; i++) {
    const a = prev.clips[i]
    const b = next.clips[i]
    if (!a || !b || a.id !== b.id) continue
    if (a.start !== b.start || a.trackId !== b.trackId) return `Klip taşındı: ${b.name}`
    if (a.duration !== b.duration || a.inPoint !== b.inPoint) return `Klip kırpıldı: ${b.name}`
    if (a.speed !== b.speed) return `Hız değişti: ${b.speed.toFixed(2)}×`
    if (a.filterId !== b.filterId) return 'Renk filtresi değişti'
    if (a.effects.length !== b.effects.length) return 'Efekt güncellendi'
    if (a.text?.content !== b.text?.content || a.text?.animation !== b.text?.animation) return 'Yazı düzenlendi'
  }
  return 'Düzenleme'
}

export function normalizeProject(raw: Project): Project {
  const project = raw as Project & Record<string, unknown>
  const tracks = (Array.isArray(project.tracks) && project.tracks.length ? project.tracks : defaultTracks()).map(
    (t) => ({
      ...t,
      locked: !!t.locked,
      gain: typeof t.gain === 'number' ? clamp(t.gain, 0, 2) : 1,
      pan: typeof t.pan === 'number' ? clamp(t.pan, -1, 1) : 0,
      solo: !!t.solo,
      ducking: !!t.ducking,
    }),
  )
  const trackIds = new Set(tracks.map((t) => t.id))
  const clips = (Array.isArray(project.clips) ? project.clips : [])
    .filter((c) => c && trackIds.has(c.trackId))
    .map(normalizeClip)
  const markers = Array.isArray(project.markers)
    ? project.markers
        .filter((m) => m && typeof m.time === 'number')
        .map((m) => ({
          id: m.id || uid('mk'),
          time: Math.max(0, m.time),
          label: String(m.label ?? 'İşaret'),
          color: String(m.color ?? '#f59e0b'),
        }))
    : []
  const inPoint = typeof project.inPoint === 'number' ? Math.max(0, project.inPoint) : null
  const outPoint = typeof project.outPoint === 'number' ? Math.max(0, project.outPoint) : null

  let sequences = Array.isArray(project.sequences) && project.sequences.length
    ? project.sequences.map((s, idx) => normalizeSequenceItem(s, `Sekans ${idx + 1}`))
    : undefined
  let activeSequenceId = typeof project.activeSequenceId === 'string' ? project.activeSequenceId : undefined

  if (!sequences || !sequences.length) {
    activeSequenceId = 'seq_1'
    sequences = [
      {
        id: activeSequenceId,
        name: 'Sekans 1',
        width: project.width ?? 1920,
        height: project.height ?? 1080,
        fps: project.fps ?? 30,
        tracks: tracks.map((t) => ({ ...t })),
        clips: clips.map(cloneClip),
        markers: markers.map((m) => ({ ...m })),
        inPoint,
        outPoint,
      },
    ]
  } else {
    if (!activeSequenceId || !sequences.some((s) => s.id === activeSequenceId)) {
      activeSequenceId = sequences[0].id
    }
    sequences = sequences.map((s) =>
      s.id === activeSequenceId
        ? {
            ...s,
            width: project.width ?? s.width,
            height: project.height ?? s.height,
            fps: project.fps ?? s.fps,
            tracks: tracks.map((t) => ({ ...t })),
            clips: clips.map(cloneClip),
            markers: markers.map((m) => ({ ...m })),
            inPoint,
            outPoint,
          }
        : s,
    )
  }

  return {
    name: project.name ?? 'Proje',
    width: project.width ?? 1920,
    height: project.height ?? 1080,
    fps: project.fps ?? 30,
    background: project.background ?? '#000000',
    blurBackground: !!project.blurBackground,
    masterVolume: project.masterVolume ?? 1,
    tracks,
    clips,
    markers,
    inPoint,
    outPoint,
    sequences,
    activeSequenceId,
    watermark: project.watermark ? { ...DEFAULT_WATERMARK, ...project.watermark } : undefined,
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
  saveStatus: 'idle' | 'saving' | 'saved' | 'error'
  hoverPreview: HoverPreview | null
  customPresets: CustomChainPreset[]
  previewScale: PreviewScale
  proxyBusy: Record<string, boolean>
  workspaceMode: WorkspaceMode
  theme: AppTheme
  playbackRate: number
  view: 'home' | 'editor'
  recents: RecentItem[]
  drawer: DrawerKind | null
  maximized: MaximizePanel | null
  sourceAssetId: string | null
  sourceIn: number
  sourceOut: number
  historyLabels: string[]
  futureLabels: string[]
  onboarding: { firstRun: boolean; stepsCompleted: string[] }

  setView: (view: 'home' | 'editor') => void
  setDrawer: (drawer: DrawerKind | null) => void
  toggleDrawer: (drawer: DrawerKind) => void
  toggleMaximize: (panel?: MaximizePanel) => void
  openInSource: (assetId: string) => void
  setSourceIn: (t: number) => void
  setSourceOut: (t: number) => void
  insertSourceToTimeline: () => void
  addGraphicTemplate: (templateId: string) => void
  jumpToHistory: (targetIndex: number) => void
  updateMarker: (id: string, patch: Partial<Marker>) => void
  clearBeatMarkers: () => void
  addSequence: (name?: string) => void
  switchSequence: (id: string) => void
  renameSequence: (id: string, name: string) => void
  duplicateSequence: (id: string) => void
  deleteSequence: (id: string) => void
  refreshRecents: () => void
  forgetRecent: (id: string) => void
  newProject: () => void
  openRecentProject: (path: string) => Promise<boolean>
  openRecentVideo: (path: string) => Promise<boolean>
  startWithVideos: () => Promise<boolean>

  setPlayhead: (t: number) => void
  stepFrames: (frames: number) => void
  setPlaying: (v: boolean) => void
  togglePlay: () => void
  shuttle: (dir: -1 | 0 | 1) => void
  setWorkspaceMode: (mode: WorkspaceMode) => void
  setTheme: (theme: AppTheme) => void
  setInPoint: (t: number | null) => void
  setOutPoint: (t: number | null) => void
  clearInOut: () => void
  addMarker: (time?: number, label?: string, color?: string) => void
  addMarkersBulk: (items: Array<{ time: number; label: string; color: string }>) => void
  detectBeatsForSelected: () => Promise<number>
  removeMarker: (id: string) => void
  rippleTrimClip: (clipId: string, side: 'left' | 'right', newEdge: number, record?: boolean) => void
  slipClip: (clipId: string, newInPoint: number, record?: boolean) => void
  setZoom: (z: number) => void
  toggleSnap: () => void
  setTool: (t: Tool) => void
  setLeftTab: (t: LeftTab) => void
  setHoverPreview: (p: HoverPreview | null) => void
  setPreviewScale: (scale: PreviewScale) => void
  setProxyBusy: (assetId: string, busy: boolean) => void
  setAssetProxy: (assetId: string, proxyUrl: string, proxyPath?: string) => void
  notify: (text: string) => void

  pushHistory: (force?: boolean) => void
  undo: () => void
  redo: () => void

  importSources: (sources: ImportSource[]) => Promise<Asset[]>
  addAsset: (asset: Asset) => void
  removeAsset: (assetId: string) => void
  addAssetToTimeline: (assetId: string, trackId?: string, start?: number) => void
  addTextClip: (text?: Partial<TextProps>, trackId?: string) => void
  addAdjustmentClip: (start?: number, duration?: number) => void
  addCaptionClips: (
    entries: Array<{ content: string; start: number; duration: number; text?: Partial<TextProps> }>,
    trackId?: string,
  ) => void
  removeClipRange: (id: string, start: number, end: number) => void
  cutSilenceRanges: (id: string, ranges: Array<{ start: number; end: number }>) => void

  selectClip: (id: string, additive?: boolean) => void
  setSelection: (ids: string[]) => void
  clearSelection: () => void
  groupSelected: () => void
  ungroupSelected: () => void
  normalizeClipLoudness: (clipId: string, targetDb?: number) => Promise<void>
  updateClip: (id: string, patch: Partial<Clip>, record?: boolean) => void
  updateClips: (ids: string[], patch: Partial<Clip>, record?: boolean) => void
  updateText: (id: string, patch: Partial<TextProps>, record?: boolean) => void
  updateAdjust: (id: string, patch: Partial<ClipAdjust>, record?: boolean) => void
  updateCrop: (id: string, patch: Partial<Crop>, record?: boolean) => void
  updateChroma: (id: string, patch: Partial<ChromaKey>, record?: boolean) => void
  updateMask: (id: string, patch: Partial<MaskConfig>, record?: boolean) => void
  updateColorGrade: (clipId: string, patch: Partial<ColorGrade>, record?: boolean) => void
  updateAudioFx: (clipId: string, patch: Partial<AudioFx>, record?: boolean) => void
  setKeyframe: (id: string, prop: KeyframeProperty, time: number, value: number, easing?: EasingKind) => void
  removeKeyframe: (id: string, prop: KeyframeProperty, keyframeId: string) => void
  clearKeyframes: (id: string, prop?: KeyframeProperty) => void
  setLut: (id: string, lutId: string | undefined, amount?: number) => void
  setSpeedRamp: (id: string, points: SpeedPoint[]) => void
  deleteSelected: () => void
  rippleDeleteSelected: () => void
  shiftClips: (updates: Array<{ id: string; start: number }>, record?: boolean) => void
  detachAudio: (id: string) => void
  applyJLCut: (id: string, kind: 'j' | 'l', offset?: number) => void
  freezeFrameAtPlayhead: (duration?: number) => Promise<boolean>
  detectScenesForSelected: (mode?: 'split' | 'markers') => Promise<number>
  addPrivacyBox: (clipId: string, box?: Partial<PrivacyBox>) => void
  updatePrivacyBox: (clipId: string, boxId: string, patch: Partial<PrivacyBox>, record?: boolean) => void
  removePrivacyBox: (clipId: string, boxId: string) => void
  applyBrandKitToProject: (includeLowerThird?: boolean) => void
  collectPackProject: () => Promise<{ dir: string; copiedCount: number } | null>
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
  toggleEffectKeyframe: (clipId: string, effectId: string, paramKey: string, localTime: number, value: number) => void
  removeEffect: (clipId: string, effectId: string) => void
  reorderEffect: (clipId: string, effectId: string, dir: -1 | 1) => void
  saveClipAsPreset: (clipId: string, name: string) => void
  applyCustomPreset: (preset: CustomChainPreset) => void
  deleteCustomPreset: (id: string) => void
  setTrack: (id: string, patch: Partial<Track>, record?: boolean) => void
  addTrack: (type: TrackType) => void
  removeTrack: (id: string) => void
  setProjectSettings: (patch: Partial<Project>, record?: boolean) => void
  autoReframeToVertical: () => Promise<void>
  resetProject: () => void

  saveProjectFile: () => Promise<string | null>
  loadProjectFile: () => Promise<boolean>
  restoreAutosave: () => Promise<boolean>
  discardAutosave: () => void
  relinkAssets: () => Promise<number>
}

/* ---- Son projeler / videolar: meta + kapak önbelleği ---- */
function trackVideoRecent(asset: Asset): RecentItem[] | null {
  if (asset.kind !== 'video' || !asset.path) return null
  const meta: RecentMeta = {
    size: asset.size,
    duration: asset.duration,
    width: asset.width,
    height: asset.height,
    updatedAt: Date.now(),
    thumbnail: 'idb',
  }
  const list = addRecent('video', asset.path, meta)
  if (asset.thumbnail) {
    void cacheDataUrlThumbnail(`video:${asset.path.toLowerCase()}`, asset.thumbnail)
  }
  // Boyut bilinmiyorsa (ör. yalnız yolla eklenen varlık) diskten tamamla.
  if ((!asset.size || asset.size <= 0) && bridge?.fileStat) {
    const path = asset.path
    void bridge
      .fileStat(path)
      .then((stat) => {
        if (stat?.exists && stat.size > 0) updateRecent('video', path, { size: stat.size })
      })
      .catch(() => undefined)
  }
  return list
}

function trackProjectRecent(path: string, project: Project, assets: Asset[], size?: number): RecentItem[] {
  const meta: RecentMeta = {
    duration: projectDuration(project),
    width: project.width,
    height: project.height,
    fps: project.fps,
    clipCount: project.clips.length,
    updatedAt: Date.now(),
    thumbnail: 'idb',
  }
  if (size && size > 0) meta.size = size
  const list = addRecent('project', path, meta)
  void cacheProjectThumbnail(`project:${path.toLowerCase()}`, assets)
  return list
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
  saveStatus: 'idle',
  hoverPreview: null,
  customPresets: loadCustomPresets(),
  previewScale: loadPreviewScale(),
  proxyBusy: {},
  workspaceMode: loadWorkspaceMode(),
  theme: loadTheme(),
  onboarding: loadOnboarding(),
  playbackRate: 1,
  view: 'home',
  recents: loadRecents(),
  drawer: null,
  maximized: null,
  sourceAssetId: null,
  sourceIn: 0,
  sourceOut: 0,
  historyLabels: [],
  futureLabels: [],

  setView: (view) => set({ view }),
  setDrawer: (drawer) => set({ drawer }),
  toggleDrawer: (drawer) => set((s) => ({ drawer: s.drawer === drawer ? null : drawer })),
  toggleMaximize: (panel = 'preview') =>
    set((s) => ({ maximized: s.maximized === panel ? null : panel })),

  openInSource: (assetId) => {
    const asset = get().assets.find((a) => a.id === assetId)
    if (!asset) return
    const dur = asset.kind === 'image' ? 5 : Math.max(0.2, asset.duration || 5)
    set({
      sourceAssetId: assetId,
      sourceIn: 0,
      sourceOut: dur,
      drawer: 'source',
    })
  },

  setSourceIn: (t) => {
    const s = get()
    const asset = s.assets.find((a) => a.id === s.sourceAssetId)
    const max = asset ? (asset.kind === 'image' ? 60 : Math.max(0.2, asset.duration)) : 600
    const nextIn = clamp(t, 0, Math.max(0, max - 0.1))
    const nextOut = s.sourceOut <= nextIn + 0.08 ? Math.min(max, nextIn + 0.5) : s.sourceOut
    set({ sourceIn: Number(nextIn.toFixed(3)), sourceOut: Number(nextOut.toFixed(3)) })
  },

  setSourceOut: (t) => {
    const s = get()
    const asset = s.assets.find((a) => a.id === s.sourceAssetId)
    const max = asset ? (asset.kind === 'image' ? 60 : Math.max(0.2, asset.duration)) : 600
    const nextOut = clamp(t, 0.1, max)
    const nextIn = s.sourceIn >= nextOut - 0.08 ? Math.max(0, nextOut - 0.5) : s.sourceIn
    set({ sourceIn: Number(nextIn.toFixed(3)), sourceOut: Number(nextOut.toFixed(3)) })
  },

  insertSourceToTimeline: () => {
    const s = get()
    const asset = s.assets.find((a) => a.id === s.sourceAssetId)
    if (!asset) return
    const track = primaryTrack(s.project, asset.kind)
    if (!track || track.locked) {
      get().notify('Hedef kanal kilitli')
      return
    }
    const dur = Math.max(0.1, s.sourceOut - s.sourceIn)
    get().pushHistory(true)
    const clip = makeClip(asset, track.id, Math.max(0, s.playhead))
    clip.inPoint = asset.kind === 'image' ? 0 : Math.max(0, s.sourceIn)
    clip.duration = dur
    set({
      project: { ...s.project, clips: [...s.project.clips, clip] },
      selected: [clip.id],
    })
    get().notify(`Kaynak eklendi (${dur.toFixed(1)} sn)`)
  },

  addGraphicTemplate: (templateId) => {
    const tpl = GRAPHIC_TEMPLATES.find((g) => g.id === templateId)
    if (!tpl) return
    const s = get()
    const track = primaryTrack(s.project, 'text')
    if (!track || track.locked) {
      get().notify('Yazı kanalı kilitli')
      return
    }
    get().pushHistory(true)
    const clip = makeTextClip(track.id, Math.max(0, s.playhead), tpl.text)
    clip.name = tpl.name
    clip.duration = tpl.duration
    clip.x = tpl.x
    clip.y = tpl.y
    set({
      project: { ...s.project, clips: [...s.project.clips, clip] },
      selected: [clip.id],
    })
    get().notify(`${tpl.name} eklendi`)
  },

  jumpToHistory: (targetIndex) => {
    const s = get()
    const timeline = [...s.history, s.project, ...s.future]
    const labels = [...s.historyLabels]
    if (targetIndex < 0 || targetIndex >= timeline.length || targetIndex === s.history.length) return
    const nextProject = timeline[targetIndex]
    const nextHistory = timeline.slice(0, targetIndex)
    const nextFuture = timeline.slice(targetIndex + 1)
    const allLabels = [...labels, ...s.futureLabels]
    const nextHistoryLabels = allLabels.slice(0, targetIndex)
    const nextFutureLabels = allLabels.slice(targetIndex)
    set({
      project: nextProject,
      history: nextHistory,
      future: nextFuture,
      historyLabels: nextHistoryLabels,
      futureLabels: nextFutureLabels,
      selected: s.selected.filter((id) => nextProject.clips.some((c) => c.id === id)),
    })
  },

  updateMarker: (id, patch) => {
    const s = get()
    get().pushHistory(true)
    const markers = (s.project.markers ?? [])
      .map((m) => (m.id === id ? { ...m, ...patch, time: Math.max(0, patch.time ?? m.time) } : m))
      .sort((a, b) => a.time - b.time)
    set({ project: { ...s.project, markers } })
  },

  clearBeatMarkers: () => {
    const s = get()
    const cur = s.project.markers ?? []
    const next = cur.filter((m) => !m.label.startsWith('Ritim '))
    if (next.length === cur.length) {
      get().notify('Temizlenecek ritim işaretçisi yok')
      return
    }
    get().pushHistory(true)
    set({ project: { ...s.project, markers: next } })
    get().notify(`${cur.length - next.length} ritim işaretçisi temizlendi`)
  },

  addSequence: (name) => {
    const s = get()
    const synced = syncProjectSequences(s.project)
    const seqs = synced.sequences ?? []
    const nextNum = seqs.length + 1
    const seqId = uid('seq')
    const tracks = defaultTracks()
    const newSeq: Sequence = {
      id: seqId,
      name: name?.trim() || `Sekans ${nextNum}`,
      width: synced.width,
      height: synced.height,
      fps: synced.fps,
      tracks,
      clips: [],
      markers: [],
      inPoint: null,
      outPoint: null,
    }
    get().pushHistory(true)
    set({
      project: {
        ...synced,
        width: newSeq.width,
        height: newSeq.height,
        fps: newSeq.fps,
        tracks: newSeq.tracks,
        clips: [],
        markers: [],
        inPoint: null,
        outPoint: null,
        activeSequenceId: seqId,
        sequences: [...seqs, newSeq],
      },
      selected: [],
      playhead: 0,
      playing: false,
    })
    emitLiveTime(0)
    get().notify(`${newSeq.name} oluşturuldu`)
  },

  switchSequence: (id) => {
    const s = get()
    if (s.project.activeSequenceId === id) return
    const synced = syncProjectSequences(s.project)
    const target = (synced.sequences ?? []).find((sq) => sq.id === id)
    if (!target) return
    set({
      project: {
        ...synced,
        width: target.width,
        height: target.height,
        fps: target.fps,
        tracks: target.tracks.map((t) => ({ ...t })),
        clips: target.clips.map(cloneClip),
        markers: (target.markers ?? []).map((m) => ({ ...m })),
        inPoint: target.inPoint ?? null,
        outPoint: target.outPoint ?? null,
        activeSequenceId: target.id,
      },
      selected: [],
      playhead: 0,
      playing: false,
    })
    emitLiveTime(0)
  },

  renameSequence: (id, name) => {
    const clean = name.trim()
    if (!clean) return
    const s = get()
    const synced = syncProjectSequences(s.project)
    set({
      project: {
        ...synced,
        sequences: (synced.sequences ?? []).map((sq) => (sq.id === id ? { ...sq, name: clean } : sq)),
      },
    })
  },

  duplicateSequence: (id) => {
    const s = get()
    const synced = syncProjectSequences(s.project)
    const seqs = synced.sequences ?? []
    const src = seqs.find((sq) => sq.id === id)
    if (!src) return
    const copyId = uid('seq')
    const copy: Sequence = {
      ...src,
      id: copyId,
      name: `${src.name} Kopya`,
      tracks: src.tracks.map((t) => ({ ...t })),
      clips: src.clips.map((c) => ({ ...cloneClip(c), id: uid('clip') })),
      markers: (src.markers ?? []).map((m) => ({ ...m, id: uid('mk') })),
    }
    get().pushHistory(true)
    set({
      project: {
        ...synced,
        width: copy.width,
        height: copy.height,
        fps: copy.fps,
        tracks: copy.tracks.map((t) => ({ ...t })),
        clips: copy.clips.map(cloneClip),
        markers: (copy.markers ?? []).map((m) => ({ ...m })),
        inPoint: copy.inPoint ?? null,
        outPoint: copy.outPoint ?? null,
        activeSequenceId: copyId,
        sequences: [...seqs, copy],
      },
      selected: [],
      playhead: 0,
      playing: false,
    })
    emitLiveTime(0)
    get().notify(`${copy.name} oluşturuldu`)
  },

  deleteSequence: (id) => {
    const s = get()
    const synced = syncProjectSequences(s.project)
    const seqs = synced.sequences ?? []
    if (seqs.length <= 1) {
      get().notify('Son sekans silinemez')
      return
    }
    const nextSeqs = seqs.filter((sq) => sq.id !== id)
    if (nextSeqs.length === seqs.length) return
    const nextActive = synced.activeSequenceId === id ? nextSeqs[0] : nextSeqs.find((sq) => sq.id === synced.activeSequenceId) ?? nextSeqs[0]
    get().pushHistory(true)
    set({
      project: {
        ...synced,
        width: nextActive.width,
        height: nextActive.height,
        fps: nextActive.fps,
        tracks: nextActive.tracks.map((t) => ({ ...t })),
        clips: nextActive.clips.map(cloneClip),
        markers: (nextActive.markers ?? []).map((m) => ({ ...m })),
        inPoint: nextActive.inPoint ?? null,
        outPoint: nextActive.outPoint ?? null,
        activeSequenceId: nextActive.id,
        sequences: nextSeqs,
      },
      selected: [],
      playhead: 0,
      playing: false,
    })
    emitLiveTime(0)
    get().notify('Sekans silindi')
  },

  refreshRecents: () => set({ recents: loadRecents() }),
  forgetRecent: (id) => {
    void removeRecentThumbnail(id)
    set({ recents: removeRecent(id) })
  },

  newProject: () => {
    set({
      project: emptyProject(),
      assets: [],
      selected: [],
      playhead: 0,
      playing: false,
      history: [],
      future: [],
      historyLabels: [],
      futureLabels: [],
      drawer: null,
      maximized: null,
      tool: 'select',
      view: 'editor',
    })
    emitLiveTime(0)
  },

  openRecentProject: async (path) => {
    if (!bridge?.readProject) {
      get().notify('Proje açma masaüstü uygulamasında çalışır')
      return false
    }
    const res = await bridge.readProject(path)
    if (!res) {
      void removeRecentThumbnail(`project:${path.toLowerCase()}`)
      set({ recents: removeRecent(`project:${path.toLowerCase()}`) })
      get().notify('Proje dosyası bulunamadı (taşınmış veya silinmiş olabilir)')
      return false
    }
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
        historyLabels: [],
        futureLabels: [],
        drawer: null,
        maximized: null,
        tool: 'select',
        autosavePending: null,
        autosaveAt: null,
        view: 'editor',
        recents: trackProjectRecent(res.path, project, assets, res.size),
      })
      emitLiveTime(0)
      const missing = assets.filter((a) => a.missing).length
      get().notify(missing ? `Proje açıldı — ${missing} medya bulunamadı` : 'Proje açıldı')
      return true
    } catch (err) {
      console.warn(err)
      get().notify('Proje dosyası okunamadı')
      return false
    }
  },

  openRecentVideo: async (path) => {
    const stat = bridge?.fileStat ? await bridge.fileStat(path) : { exists: true, size: 0, mtimeMs: 0 }
    if (!stat.exists) {
      set({ recents: removeRecent(`video:${path.toLowerCase()}`) })
      get().notify('Video dosyası bulunamadı')
      return false
    }
    get().newProject()
    const loaded = await get().importSources([{ name: baseName(path), path, size: stat.size }])
    return loaded.length > 0
  },

  startWithVideos: async () => {
    if (!bridge) return false
    const files = await bridge.openMedia()
    if (!files.length) return false
    get().newProject()
    const loaded = await get().importSources(files.map((f) => ({ name: f.name, path: f.path })))
    return loaded.length > 0
  },

  setPlayhead: (t) =>
    set((s) => {
      const dur = projectDuration(s.project)
      const next = clamp(t, 0, Math.max(0, dur))
      emitLiveTime(next)
      return { playhead: next }
    }),

  stepFrames: (frames) =>
    set((s) => {
      const dur = projectDuration(s.project)
      const step = frames / (s.project.fps || 30)
      const next = clamp(s.playhead + step, 0, Math.max(0, dur))
      emitLiveTime(next)
      return { playhead: next, playing: false, playbackRate: 1 }
    }),

  setPlaying: (v) => set(v ? { playing: true } : { playing: false, playbackRate: 1 }),
  togglePlay: () => {
    const s = get()
    if (projectDuration(s.project) <= 0) return
    if (!s.playing && s.playhead >= projectDuration(s.project) - 0.02) {
      emitLiveTime(0)
      set({ playhead: 0, playing: true, playbackRate: 1 })
    } else if (s.playing) {
      set({ playing: false, playbackRate: 1 })
    } else {
      set({ playing: true, playbackRate: 1 })
    }
  },

  shuttle: (dir) => {
    const s = get()
    if (dir === 0) {
      const t = s.playing ? getLiveTime() : s.playhead
      emitLiveTime(t)
      set({ playing: false, playbackRate: 1, playhead: t })
      return
    }
    const dur = projectDuration(s.project)
    if (dur <= 0) return
    const steps = [1, 2, 4]
    if (!s.playing) {
      if (dir > 0 && s.playhead >= dur - 0.02) {
        emitLiveTime(0)
        set({ playhead: 0, playing: true, playbackRate: 1 })
      } else if (dir < 0 && s.playhead <= 0.02) {
        emitLiveTime(dur)
        set({ playhead: dur, playing: true, playbackRate: -1 })
      } else {
        set({ playing: true, playbackRate: dir })
      }
      return
    }
    const cur = s.playbackRate || 1
    if (Math.sign(cur) !== dir) {
      set({ playbackRate: dir })
      return
    }
    const idx = steps.indexOf(Math.abs(cur))
    const nextMag = steps[Math.min(steps.length - 1, idx >= 0 ? idx + 1 : 0)]
    set({ playbackRate: dir * nextMag })
  },

  setWorkspaceMode: (mode) => {
    saveWorkspaceMode(mode)
    set({ workspaceMode: mode })
  },

  setTheme: (theme) => {
    saveTheme(theme)
    set({ theme })
  },

  setInPoint: (t) => {
    const s = get()
    get().pushHistory(true)
    const val = t === null ? null : Math.max(0, Number(t.toFixed(3)))
    const out = s.project.outPoint
    set({
      project: {
        ...s.project,
        inPoint: val,
        outPoint: val !== null && typeof out === 'number' && out < val ? null : out ?? null,
      },
    })
  },

  setOutPoint: (t) => {
    const s = get()
    get().pushHistory(true)
    const val = t === null ? null : Math.max(0, Number(t.toFixed(3)))
    const inp = s.project.inPoint
    set({
      project: {
        ...s.project,
        inPoint: val !== null && typeof inp === 'number' && inp > val ? null : inp ?? null,
        outPoint: val,
      },
    })
  },

  clearInOut: () => {
    const s = get()
    get().pushHistory(true)
    set({ project: { ...s.project, inPoint: null, outPoint: null } })
    get().notify('Giriş / Çıkış noktaları temizlendi')
  },

  addMarker: (time, label, color = '#f59e0b') => {
    const s = get()
    const t = Math.max(0, Number((time ?? (s.playing ? getLiveTime() : s.playhead)).toFixed(3)))
    get().pushHistory(true)
    const markers = [...(s.project.markers ?? [])]
    markers.push({
      id: uid('mk'),
      time: t,
      label: label?.trim() || `İşaret ${markers.length + 1}`,
      color,
    })
    markers.sort((a, b) => a.time - b.time)
    set({ project: { ...s.project, markers } })
    get().notify('Zaman işaretçisi eklendi')
  },

  addMarkersBulk: (items) => {
    if (!items.length) return
    const s = get()
    get().pushHistory(true)
    const markers = [...(s.project.markers ?? [])]
    for (const item of items) {
      markers.push({
        id: uid('mk'),
        time: Math.max(0, Number(item.time.toFixed(3))),
        label: item.label,
        color: item.color,
      })
    }
    markers.sort((a, b) => a.time - b.time)
    set({ project: { ...s.project, markers } })
  },

  detectBeatsForSelected: async () => {
    const s = get()
    const clip =
      s.project.clips.find((c) => s.selected.includes(c.id) && (c.type === 'audio' || c.type === 'video')) ??
      s.project.clips.find((c) => c.type === 'audio' || c.type === 'video')
    if (!clip || !clip.assetId) {
      get().notify('Ritim algılama için sesli bir klip seç')
      return 0
    }
    const asset = s.assets.find((a) => a.id === clip.assetId)
    if (!asset || !asset.hasAudio) {
      get().notify('Seçili klipte ses kanalı yok')
      return 0
    }
    const buf = await ensureAudioBuffer(asset)
    if (!buf) {
      get().notify('Ses analiz edilemedi')
      return 0
    }
    const rawBeats = detectBeats(buf)
    const speed = Math.max(0.05, clip.speed || 1)
    const mapped = rawBeats
      .map((srcSec, idx) => ({
        time: clip.start + (srcSec - clip.inPoint) / speed,
        label: `Ritim ${idx + 1}`,
        color: '#38bdf8',
      }))
      .filter((m) => m.time >= clip.start && m.time <= clip.start + clip.duration)
    if (!mapped.length) {
      get().notify('Belirgin ritim bulunamadı')
      return 0
    }
    get().addMarkersBulk(mapped)
    get().notify(`${mapped.length} ritim işaretçisi eklendi`)
    return mapped.length
  },

  removeMarker: (id) => {
    const s = get()
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        markers: (s.project.markers ?? []).filter((m) => m.id !== id),
      },
    })
  },

  rippleTrimClip: (clipId, side, newEdge, record = true) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === clipId)
    if (!clip) return
    const asset = clip.assetId ? s.assets.find((a) => a.id === clip.assetId) : undefined
    const minDur = 0.08
    const speed = clip.speed || 1
    let nextStart = clip.start
    let nextDur = clip.duration
    let nextIn = clip.inPoint
    let delta = 0

    if (side === 'left') {
      const minStart = Math.max(0, clip.start - clip.inPoint / speed)
      const maxStart = clip.start + clip.duration - minDur
      const clampedStart = clamp(newEdge, minStart, maxStart)
      delta = clampedStart - clip.start
      nextDur = Math.max(minDur, clip.duration - delta)
      nextIn = Math.max(0, clip.inPoint + delta * speed)
      // Sol kenar ripple: klip ve sonraki klipler delta kadar sola/sağa kayarak boşluğu kapatır
      nextStart = clip.start
      if (record) get().pushHistory()
      set({
        project: {
          ...s.project,
          clips: s.project.clips.map((c) => {
            if (c.id === clipId) {
              return { ...c, start: nextStart, duration: nextDur, inPoint: nextIn }
            }
            if (c.trackId === clip.trackId && c.start > clip.start + 0.0005) {
              return { ...c, start: Math.max(0, c.start - delta) }
            }
            return c
          }),
        },
      })
      return
    }

    // Sağ kenar ripple
    const maxDur =
      asset && (asset.kind === 'video' || asset.kind === 'audio')
        ? Math.max(minDur, (asset.duration - clip.inPoint) / speed)
        : 600
    const clampedEnd = clamp(newEdge, clip.start + minDur, clip.start + maxDur)
    nextDur = clampedEnd - clip.start
    delta = nextDur - clip.duration
    if (record) get().pushHistory()
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id === clipId) {
            return { ...c, duration: nextDur }
          }
          if (c.trackId === clip.trackId && c.start >= clip.start + clip.duration - 0.002) {
            return { ...c, start: Math.max(0, c.start + delta) }
          }
          return c
        }),
      },
    })
  },

  slipClip: (clipId, newInPoint, record = true) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === clipId)
    if (!clip) return
    const asset = clip.assetId ? s.assets.find((a) => a.id === clip.assetId) : undefined
    if (!asset || (asset.kind !== 'video' && asset.kind !== 'audio')) return
    const span = clip.duration * (clip.speed || 1)
    const maxIn = Math.max(0, asset.duration - span)
    const clampedIn = clamp(newInPoint, 0, maxIn)
    if (record) get().pushHistory()
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (c.id === clipId ? { ...c, inPoint: clampedIn } : c)),
      },
    })
  },
  setZoom: (z) => set({ zoom: clamp(z, 2, 600) }),
  toggleSnap: () => set((s) => ({ snap: !s.snap })),
  setTool: (t) => set({ tool: t }),
  setLeftTab: (t) => set({ leftTab: t }),
  setHoverPreview: (p) => set({ hoverPreview: p }),

  setPreviewScale: (scale) => {
    const valid: PreviewScale = scale === 1 || scale === 0.5 || scale === 0.25 ? scale : 0.5
    savePreviewScale(valid)
    set({ previewScale: valid })
  },

  setProxyBusy: (assetId, busy) =>
    set((s) => {
      if (busy) {
        return { proxyBusy: { ...s.proxyBusy, [assetId]: true } }
      }
      const next = { ...s.proxyBusy }
      delete next[assetId]
      return { proxyBusy: next }
    }),

  setAssetProxy: (assetId, proxyUrl, proxyPath) => {
    set((s) => ({
      assets: s.assets.map((a) =>
        a.id === assetId
          ? { ...a, proxyUrl, ...(proxyPath !== undefined ? { proxyPath } : {}) }
          : a,
      ),
    }))
    get().notify('Proxy hazır (hızlı önizleme aktif)')
  },

  notify: (text) => {
    const id = ++toastSeq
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
      let track = project.tracks.find((t) => t.type === (asset.kind === 'audio' ? 'audio' : 'video') && !t.locked)
        ?? primaryTrack(project, asset.kind)
      if (asset.kind === 'audio' && (!track || track.type !== 'audio')) {
        const audioCount = project.tracks.filter((t) => t.type === 'audio').length
        const newTrack: Track = {
          id: uid('trk_audio'),
          type: 'audio',
          name: `Ses ${audioCount + 1}`,
          muted: false,
          hidden: false,
          locked: false,
        }
        project = { ...project, tracks: [...project.tracks, newTrack] }
        track = newTrack
      }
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
    for (const a of loaded) trackVideoRecent(a)
    set({ recents: loadRecents() })
    get().notify(`${loaded.length} medya eklendi`)
    return loaded
  },

  addAsset: (asset) => {
    if (trackVideoRecent(asset)) set({ recents: loadRecents() })
    get().pushHistory(true)
    let project = get().project
    let track = project.tracks.find((t) => t.type === (asset.kind === 'audio' ? 'audio' : 'video') && !t.locked)
      ?? primaryTrack(project, asset.kind)
    if (asset.kind === 'audio' && (!track || track.type !== 'audio')) {
      const audioCount = project.tracks.filter((t) => t.type === 'audio').length
      const newTrack: Track = {
        id: uid('trk_audio'),
        type: 'audio',
        name: `Ses ${audioCount + 1}`,
        muted: false,
        hidden: false,
        locked: false,
      }
      project = { ...project, tracks: [...project.tracks, newTrack] }
      track = newTrack
    }
    const end = trackEnd(project, track.id)
    const start = end > 0 ? end : get().playhead
    const clip = makeClip(asset, track.id, start)
    set({
      assets: [...get().assets, asset],
      project: { ...project, clips: [...project.clips, clip] },
      selected: [clip.id],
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
    let project = get().project
    let track = trackId ? project.tracks.find((t) => t.id === trackId) : undefined
    if (!track || track.locked || (asset.kind === 'audio' && track.type !== 'audio')) {
      track = project.tracks.find((t) => t.type === (asset.kind === 'audio' ? 'audio' : 'video') && !t.locked)
        ?? primaryTrack(project, asset.kind)
    }
    if (asset.kind === 'audio' && (!track || track.type !== 'audio')) {
      const audioCount = project.tracks.filter((t) => t.type === 'audio').length
      const newTrack: Track = {
        id: uid('trk_audio'),
        type: 'audio',
        name: `Ses ${audioCount + 1}`,
        muted: false,
        hidden: false,
        locked: false,
      }
      project = { ...project, tracks: [...project.tracks, newTrack] }
      track = newTrack
    }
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

  addAdjustmentClip: (start, duration) => {
    const s = get()
    const clipStart = Math.max(0, start ?? s.playhead)
    const clipDur = Math.max(0.1, duration ?? 4)
    const clipEnd = clipStart + clipDur
    const videoTracks = s.project.tracks.filter((t) => t.type === 'video')
    const topVideo = videoTracks.find((t) => !t.locked)
    const hasOverlap = topVideo
      ? s.project.clips.some(
          (c) => c.trackId === topVideo.id && c.start < clipEnd && c.start + c.duration > clipStart,
        )
      : true

    let tracks = s.project.tracks
    let targetTrack = topVideo
    if (!targetTrack || hasOverlap) {
      const newTrack: Track = {
        id: uid('trk_video'),
        type: 'video',
        name: `Video ${videoTracks.length + 1}`,
        muted: false,
        hidden: false,
        locked: false,
      }
      tracks = [newTrack, ...s.project.tracks]
      targetTrack = newTrack
    }

    get().pushHistory(true)
    const clip = baseClip(targetTrack.id, 'adjustment', clipStart)
    clip.name = 'Ayar Katmanı'
    clip.assetId = ''
    clip.duration = clipDur

    set({
      project: {
        ...s.project,
        tracks,
        clips: [...s.project.clips, clip],
      },
      selected: [clip.id],
    })
    get().notify('Ayar katmanı eklendi')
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
      const target = s.project.clips.find((c) => c.id === id)
      const groupMembers = target?.groupId
        ? s.project.clips.filter((c) => c.groupId === target.groupId).map((c) => c.id)
        : [id]
      if (additive) {
        const allIn = groupMembers.every((gid) => s.selected.includes(gid))
        if (allIn) {
          const rm = new Set(groupMembers)
          return { selected: s.selected.filter((x) => !rm.has(x)) }
        }
        const merged = new Set([...s.selected, ...groupMembers])
        return { selected: Array.from(merged) }
      }
      return { selected: groupMembers }
    }),

  setSelection: (ids) => set({ selected: ids }),
  clearSelection: () => set({ selected: [] }),

  groupSelected: () => {
    const s = get()
    if (s.selected.length < 2) {
      get().notify('Gruplamak için en az 2 klip seç')
      return
    }
    const sel = new Set(s.selected)
    const gid = uid('grp')
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (sel.has(c.id) ? { ...c, groupId: gid } : c)),
      },
    })
    get().notify(`${s.selected.length} klip gruplandı`)
  },

  ungroupSelected: () => {
    const s = get()
    const sel = new Set(s.selected)
    const hasGroup = s.project.clips.some((c) => sel.has(c.id) && c.groupId)
    if (!hasGroup) return
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => (sel.has(c.id) ? { ...c, groupId: undefined } : c)),
      },
    })
    get().notify('Klip grubu çözüldü')
  },

  normalizeClipLoudness: async (clipId, targetDb = -14) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === clipId)
    if (!clip || !clip.assetId) return
    const asset = s.assets.find((a) => a.id === clip.assetId)
    if (!asset || !asset.hasAudio) return
    const buf = await ensureAudioBuffer(asset)
    if (!buf) {
      get().notify('Ses ölçülemedi')
      return
    }
    const gain = measureLoudnessGain(buf, targetDb)
    get().updateClip(clipId, { volume: Number(gain.toFixed(2)) }, true)
    get().notify(`Ses ${targetDb} LUFS seviyesine eşitlendi (${Math.round(gain * 100)}%)`)
  },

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

  updateColorGrade: (clipId, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== clipId) return c
          const base = cloneColorGrade(c.colorGrade) ?? cloneColorGrade(DEFAULT_COLOR_GRADE)!
          return {
            ...c,
            colorGrade: {
              ...base,
              ...patch,
              lift: patch.lift ? { ...base.lift, ...patch.lift } : base.lift,
              gamma: patch.gamma ? { ...base.gamma, ...patch.gamma } : base.gamma,
              gain: patch.gain ? { ...base.gain, ...patch.gain } : base.gain,
              curves: patch.curves
                ? {
                    master: patch.curves.master ? [...patch.curves.master] : base.curves?.master ?? [...DEFAULT_COLOR_CURVES.master],
                    r: patch.curves.r ? [...patch.curves.r] : base.curves?.r ?? [...DEFAULT_COLOR_CURVES.r],
                    g: patch.curves.g ? [...patch.curves.g] : base.curves?.g ?? [...DEFAULT_COLOR_CURVES.g],
                    b: patch.curves.b ? [...patch.curves.b] : base.curves?.b ?? [...DEFAULT_COLOR_CURVES.b],
                  }
                : base.curves,
            },
          }
        }),
      },
    }))
  },

  updateAudioFx: (clipId, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== clipId) return c
          const base = c.audioFx ? { ...DEFAULT_AUDIO_FX, ...c.audioFx } : { ...DEFAULT_AUDIO_FX }
          return {
            ...c,
            audioFx: { ...base, ...patch },
          }
        }),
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

    // Her kanalda silinen aralıkları birleştirip kalan kliplerin başlangıcından düş.
    // Örtüşen klipler aynı anda silinirse aynı süre iki kez çıkarılmaz.
    const removedByTrack = new Map<string, Array<{ start: number; end: number }>>()
    for (const r of removed) {
      const list = removedByTrack.get(r.trackId) ?? []
      list.push({ start: r.start, end: r.start + r.duration })
      removedByTrack.set(r.trackId, list)
    }
    const mergedByTrack = new Map<string, Array<{ start: number; end: number }>>()
    for (const [trackId, intervals] of removedByTrack) {
      const sorted = intervals.sort((a, b) => a.start - b.start)
      const merged: Array<{ start: number; end: number }> = []
      for (const iv of sorted) {
        const prev = merged[merged.length - 1]
        if (prev && iv.start <= prev.end + 1e-6) {
          prev.end = Math.max(prev.end, iv.end)
        } else {
          merged.push({ ...iv })
        }
      }
      mergedByTrack.set(trackId, merged)
    }

    const clips = s.project.clips
      .filter((c) => !ids.has(c.id))
      .map((c) => {
        const list = mergedByTrack.get(c.trackId)
        if (!list?.length) return c
        let shift = 0
        for (const r of list) {
          if (r.end <= c.start + 1e-6) shift += r.end - r.start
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
    const linkId = clip.groupId || uid('grp')
    const audioClip: Clip = {
      ...cloneClip(clip),
      id: uid('clip'),
      trackId: audioTrack.id,
      type: 'audio',
      name: `${clip.name} · ses`,
      groupId: linkId,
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
        clips: [...s.project.clips.map((c) => (c.id === id ? { ...c, volume: 0, groupId: linkId } : c)), audioClip],
      },
      selected: [id, audioClip.id],
    })
    get().notify('Ses ayrıldı ve videoyla bağlandı (Çöz: Ctrl+Shift+G)')
  },

  splitClipAt: (id, time) => {
    const s = get()
    const target = s.project.clips.find((c) => c.id === id)
    if (!target) return
    const candidates = target.groupId
      ? s.project.clips.filter((c) => c.groupId === target.groupId)
      : [target]
    const splittable = candidates.filter((c) => time > c.start + 0.04 && time < c.start + c.duration - 0.04)
    if (!splittable.length) return
    get().pushHistory(true)
    const ids = new Set(splittable.map((c) => c.id))
    const rightGroupMap = new Map<string, string>()
    const nextSelected: string[] = []
    const clips: Clip[] = []
    for (const c of s.project.clips) {
      if (!ids.has(c.id)) {
        clips.push(c)
        continue
      }
      const leftDur = time - c.start
      const rightDur = c.duration - leftDur
      const [leftKf, rightKf] = splitKeyframeMap(c.keyframes, leftDur)
      const [leftFx, rightFx] = splitEffectsKeyframes(c.effects, leftDur)
      let rightGroupId: string | undefined
      if (c.groupId) {
        rightGroupId = rightGroupMap.get(c.groupId)
        if (!rightGroupId) {
          rightGroupId = uid('grp')
          rightGroupMap.set(c.groupId, rightGroupId)
        }
      }
      const left: Clip = {
        ...cloneClip(c),
        duration: leftDur,
        keyframes: leftKf,
        effects: leftFx,
        transitionOut: { kind: 'none', duration: 0 },
        fadeOut: 0,
      }
      const right: Clip = {
        ...cloneClip(c),
        id: uid('clip'),
        start: time,
        duration: rightDur,
        inPoint: c.inPoint + leftDur * c.speed,
        groupId: rightGroupId,
        keyframes: rightKf,
        effects: rightFx,
        transitionIn: { kind: 'none', duration: 0 },
        fadeIn: 0,
      }
      clips.push(left, right)
      nextSelected.push(right.id)
    }
    set({
      project: { ...s.project, clips },
      selected: nextSelected,
    })
    get().notify(splittable.length > 1 ? `${splittable.length} bağlı klip bölündü` : 'Klip bölündü')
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
    const rightGroupMap = new Map<string, string>()
    const clips: Clip[] = []
    for (const c of s.project.clips) {
      if (!ids.has(c.id)) {
        clips.push(c)
        continue
      }
      const leftDur = t - c.start
      const rightDur = c.duration - leftDur
      const [leftKf, rightKf] = splitKeyframeMap(c.keyframes, leftDur)
      const [leftFx, rightFx] = splitEffectsKeyframes(c.effects, leftDur)
      let rightGroupId: string | undefined
      if (c.groupId) {
        rightGroupId = rightGroupMap.get(c.groupId)
        if (!rightGroupId) {
          rightGroupId = uid('grp')
          rightGroupMap.set(c.groupId, rightGroupId)
        }
      }
      clips.push({
        ...cloneClip(c),
        duration: leftDur,
        keyframes: leftKf,
        effects: leftFx,
        transitionOut: { kind: 'none', duration: 0 },
        fadeOut: 0,
      })
      clips.push({
        ...cloneClip(c),
        id: uid('clip'),
        start: t,
        duration: rightDur,
        inPoint: c.inPoint + leftDur * c.speed,
        groupId: rightGroupId,
        keyframes: rightKf,
        effects: rightFx,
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
        clips: s.project.clips.map((c) => {
          if (c.id !== clipId) return c
          const localTime = Math.max(0, s.playhead - c.start)
          return {
            ...c,
            effects: c.effects.map((e) => {
              if (e.id !== effectId) return e
              const mergedParams = { ...e.params, ...(patch.params ?? {}) }
              let nextKeyframes = patch.keyframes !== undefined ? patch.keyframes : e.keyframes
              if (patch.params && nextKeyframes) {
                let kfChanged = false
                const updatedKf: Record<string, Keyframe[]> = { ...nextKeyframes }
                for (const [paramKey, rawVal] of Object.entries(patch.params)) {
                  if (typeof rawVal !== 'number') continue
                  const list = updatedKf[paramKey]
                  if (!list || list.length === 0) continue
                  const idx = list.findIndex((k) => Math.abs(k.time - localTime) <= 0.04)
                  if (idx >= 0) {
                    const copy = list.slice()
                    copy[idx] = { ...copy[idx], value: rawVal }
                    updatedKf[paramKey] = copy
                    kfChanged = true
                  }
                }
                if (kfChanged) nextKeyframes = updatedKf
              }
              return {
                ...e,
                ...patch,
                params: mergedParams,
                ...(nextKeyframes !== undefined ? { keyframes: nextKeyframes } : {}),
              }
            }),
          }
        }),
      },
    }))
  },

  toggleEffectKeyframe: (clipId, effectId, paramKey, localTime, value) => {
    const t = Number(Math.max(0, localTime).toFixed(3))
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== clipId) return c
          return {
            ...c,
            effects: c.effects.map((e) => {
              if (e.id !== effectId) return e
              const currentMap: Record<string, Keyframe[]> = { ...(e.keyframes ?? {}) }
              const list = [...(currentMap[paramKey] ?? [])]
              const idx = list.findIndex((k) => Math.abs(k.time - t) <= 0.04)
              if (idx >= 0) {
                list.splice(idx, 1)
                if (list.length === 0) {
                  delete currentMap[paramKey]
                } else {
                  currentMap[paramKey] = list
                }
              } else {
                list.push({
                  id: uid('kf'),
                  time: t,
                  value,
                  easing: 'easeInOut',
                })
                list.sort((a, b) => a.time - b.time)
                currentMap[paramKey] = list
              }
              return { ...e, keyframes: currentMap }
            }),
          }
        }),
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

  reorderEffect: (clipId, effectId, dir) => {
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (c.id !== clipId) return c
          const idx = c.effects.findIndex((e) => e.id === effectId)
          const nextIdx = idx + dir
          if (idx < 0 || nextIdx < 0 || nextIdx >= c.effects.length) return c
          const copy = c.effects.slice()
          const [moved] = copy.splice(idx, 1)
          copy.splice(nextIdx, 0, moved)
          return { ...c, effects: copy }
        }),
      },
    }))
  },

  saveClipAsPreset: (clipId, name) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === clipId)
    if (!clip || clip.type === 'audio') {
      get().notify('Preset kaydetmek için görsel bir klip seç')
      return
    }
    const cleanName = name.trim() || `${clip.name} Preseti`
    const preset: CustomChainPreset = {
      id: uid('preset'),
      name: cleanName,
      createdAt: Date.now(),
      filterId: clip.filterId,
      filterAmount: clip.filterAmount,
      adjust: { ...clip.adjust },
      colorGrade: cloneColorGrade(clip.colorGrade),
      lutId: clip.lutId,
      lutAmount: clip.lutAmount,
      effects: clip.effects.map(cloneEffect),
    }
    const next = [preset, ...s.customPresets]
    saveCustomPresets(next)
    set({ customPresets: next })
    get().notify(`Preset kaydedildi: ${cleanName}`)
  },

  applyCustomPreset: (preset) => {
    const s = get()
    const targetIds = new Set(
      s.project.clips
        .filter((c) => s.selected.includes(c.id) && c.type !== 'audio')
        .map((c) => c.id),
    )
    if (!targetIds.size) {
      get().notify('Önce görsel bir klip seç')
      return
    }
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) => {
          if (!targetIds.has(c.id)) return c
          return {
            ...c,
            filterId: preset.filterId,
            filterAmount: preset.filterAmount,
            adjust: { ...DEFAULT_ADJUST, ...preset.adjust },
            colorGrade: cloneColorGrade(preset.colorGrade),
            lutId: preset.lutId,
            lutAmount: preset.lutAmount ?? 1,
            effects: preset.effects.map((e) => ({
              ...cloneEffect(e),
              id: uid('fx'),
            })),
          }
        }),
      },
    })
    get().notify(`Preset uygulandı: ${preset.name}`)
  },

  deleteCustomPreset: (id) => {
    const s = get()
    const next = s.customPresets.filter((p) => p.id !== id)
    if (next.length === s.customPresets.length) return
    saveCustomPresets(next)
    set({ customPresets: next })
    get().notify('Preset silindi')
  },

  setTrack: (id, patch, record = true) => {
    if (record) get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        tracks: s.project.tracks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      },
    }))
  },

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

  setProjectSettings: (patch, record = true) => {
    if (record) get().pushHistory(true)
    set((s) => ({ project: { ...s.project, ...patch } }))
  },

  autoReframeToVertical: async () => {
    const s = get()
    const targetW = 1080
    const targetH = 1920
    const assetMap = new Map(s.assets.map((a) => [a.id, a]))
    get().pushHistory(true)
    get().notify('Otomatik 9:16 analiz ediliyor...')

    const updatedClips = await Promise.all(
      s.project.clips.map(async (clip) => {
        if (clip.type === 'text' && clip.text) {
          return {
            ...clip,
            text: { ...clip.text, fontSize: Math.min(clip.text.fontSize, 72) },
          }
        }
        if ((clip.type !== 'video' && clip.type !== 'image') || !clip.assetId) return clip
        const asset = assetMap.get(clip.assetId)
        if (!asset || !asset.width || !asset.height) return clip
        const nextScale = computeCoverScale(asset.width, asset.height, targetW, targetH)
        let nextKeyframes = clip.keyframes
        let nextX = clip.x
        if (clip.type === 'video' && asset.url) {
          const pts = await analyzeClipFocusX(asset.proxyUrl || asset.url, clip.duration, clip.inPoint, clip.speed || 1)
          if (pts.length) {
            nextX = pts[0].xOffset
            let kfMap = nextKeyframes
            for (const pt of pts) {
              kfMap = upsertKeyframe(kfMap, 'x', pt.localTime, pt.xOffset, 'easeInOut')
            }
            nextKeyframes = kfMap
          }
        }
        return {
          ...clip,
          scale: Math.max(clip.scale, nextScale),
          x: nextX,
          keyframes: nextKeyframes,
        }
      }),
    )

    set((cur) => ({
      project: {
        ...cur.project,
        width: targetW,
        height: targetH,
        clips: updatedClips,
      },
    }))
    get().notify('Otomatik 9:16 uygulandı')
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
    const synced = syncProjectSequences(project)
    set({ saveStatus: 'saving' })
    let file: string | null = null
    try {
      file = await bridge.saveProject(JSON.stringify(serializeProject(synced, assets), null, 2))
    } catch {
      set({ saveStatus: 'error' })
      get().notify('Proje kaydedilemedi')
      return null
    }
    if (file) {
      clearAutosave()
      const stat = bridge.fileStat ? await bridge.fileStat(file).catch(() => null) : null
      set({
        autosavePending: null,
        autosaveAt: Date.now(),
        saveStatus: 'saved',
        recents: trackProjectRecent(file, synced, assets, stat?.size),
      })
      get().notify('Proje kaydedildi')
    } else {
      set({ saveStatus: 'idle' })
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
        historyLabels: [],
        futureLabels: [],
        drawer: null,
        maximized: null,
        tool: 'select',
        autosavePending: null,
        autosaveAt: null,
        view: 'editor',
        recents: trackProjectRecent(res.path, project, assets),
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
        historyLabels: [],
        futureLabels: [],
        drawer: null,
        maximized: null,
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

  applyJLCut: (id, kind, offset = 0.5) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === id)
    if (!clip) return
    const shift = clamp(offset, 0.1, 3)

    if (clip.type === 'video') {
      const linkedAudio = clip.groupId
        ? s.project.clips.find((c) => c.groupId === clip.groupId && c.type === 'audio')
        : undefined
      if (!linkedAudio) {
        get().detachAudio(clip.id)
      }
    }

    const after = get()
    const targetVideo = after.project.clips.find((c) => c.id === id)
    const audioClip = targetVideo?.type === 'audio'
      ? targetVideo
      : targetVideo?.groupId
        ? after.project.clips.find((c) => c.groupId === targetVideo.groupId && c.type === 'audio')
        : undefined
    if (!audioClip) {
      get().notify('J/L-Cut için ses klibi bulunamadı')
      return
    }
    const asset = audioClip.assetId ? after.assets.find((a) => a.id === audioClip.assetId) : undefined
    const speed = audioClip.speed || 1
    get().pushHistory(true)

    if (kind === 'j') {
      const maxEarlier = Math.min(shift, audioClip.start, audioClip.inPoint / speed)
      if (maxEarlier >= 0.05) {
        set({
          project: {
            ...after.project,
            clips: after.project.clips.map((c) =>
              c.id === audioClip.id
                ? {
                    ...c,
                    start: Math.max(0, c.start - maxEarlier),
                    duration: c.duration + maxEarlier,
                    inPoint: Math.max(0, c.inPoint - maxEarlier * speed),
                  }
                : c,
            ),
          },
        })
      } else if (targetVideo && targetVideo.id !== audioClip.id && targetVideo.duration > shift + 0.15) {
        set({
          project: {
            ...after.project,
            clips: after.project.clips.map((c) =>
              c.id === targetVideo.id
                ? {
                    ...c,
                    start: c.start + shift,
                    duration: c.duration - shift,
                    inPoint: c.inPoint + shift * (c.speed || 1),
                  }
                : c,
            ),
          },
        })
      }
      get().notify(`J-Cut uygulandı (${shift.toFixed(1)}s ses önde)`)
      return
    }

    const maxAudioDur = asset && asset.duration > 0
      ? Math.max(audioClip.duration, (asset.duration - audioClip.inPoint) / speed)
      : audioClip.duration + shift
    const canExtend = Math.min(shift, Math.max(0, maxAudioDur - audioClip.duration))
    if (canExtend >= 0.05) {
      set({
        project: {
          ...after.project,
          clips: after.project.clips.map((c) =>
            c.id === audioClip.id ? { ...c, duration: c.duration + canExtend } : c,
          ),
        },
      })
    } else if (targetVideo && targetVideo.id !== audioClip.id && targetVideo.duration > shift + 0.15) {
      set({
        project: {
          ...after.project,
          clips: after.project.clips.map((c) =>
            c.id === targetVideo.id ? { ...c, duration: c.duration - shift } : c,
          ),
        },
      })
    }
    get().notify(`L-Cut uygulandı (${shift.toFixed(1)}s ses devam)`)
  },

  freezeFrameAtPlayhead: async (duration = 2) => {
    const s = get()
    const holdDur = clamp(duration, 0.2, 30)
    const canvas = typeof document !== 'undefined'
      ? (document.querySelector('.preview-frame canvas') as HTMLCanvasElement | null)
      : null
    if (!canvas || canvas.width < 2 || canvas.height < 2) {
      get().notify('Önizleme karesi hazır değil')
      return false
    }
    const dataUrl = canvas.toDataURL('image/png')
    const asset: Asset = {
      id: uid('asset'),
      name: `Dondurulmuş Kare (${s.playhead.toFixed(1)}s).png`,
      kind: 'image',
      url: dataUrl,
      duration: 0,
      width: canvas.width,
      height: canvas.height,
      thumbnail: dataUrl,
      hasAudio: false,
      size: dataUrl.length,
    }

    const t = s.playhead
    const activeVideo =
      s.project.clips.find((c) => s.selected.includes(c.id) && c.type === 'video' && t >= c.start && t <= c.start + c.duration) ??
      s.project.clips.find((c) => c.type === 'video' && t >= c.start && t <= c.start + c.duration)

    get().pushHistory(true)
    const trackId = activeVideo?.trackId ?? primaryTrack(s.project, 'image').id
    const freezeClip = makeClip(asset, trackId, t)
    freezeClip.duration = holdDur
    freezeClip.name = 'Dondurulmuş Kare'

    let nextClips: Clip[] = []
    if (activeVideo && t > activeVideo.start + 0.04 && t < activeVideo.start + activeVideo.duration - 0.04) {
      const leftDur = t - activeVideo.start
      const rightDur = activeVideo.duration - leftDur
      const [leftKf, rightKf] = splitKeyframeMap(activeVideo.keyframes, leftDur)
      const [leftFx, rightFx] = splitEffectsKeyframes(activeVideo.effects, leftDur)
      for (const c of s.project.clips) {
        if (c.id === activeVideo.id) {
          nextClips.push({
            ...cloneClip(c),
            duration: leftDur,
            keyframes: leftKf,
            effects: leftFx,
            transitionOut: { kind: 'none', duration: 0 },
            fadeOut: 0,
          })
          nextClips.push(freezeClip)
          nextClips.push({
            ...cloneClip(c),
            id: uid('clip'),
            start: t + holdDur,
            duration: rightDur,
            inPoint: c.inPoint + leftDur * c.speed,
            keyframes: rightKf,
            effects: rightFx,
            transitionIn: { kind: 'none', duration: 0 },
            fadeIn: 0,
          })
        } else if (c.trackId === trackId && c.start >= t - 0.002) {
          nextClips.push({ ...c, start: c.start + holdDur })
        } else {
          nextClips.push(c)
        }
      }
    } else {
      nextClips = [...s.project.clips, freezeClip]
    }

    set({
      assets: [...s.assets, asset],
      project: { ...s.project, clips: nextClips },
      selected: [freezeClip.id],
    })
    get().notify(`Kare donduruldu (${holdDur.toFixed(1)} sn)`)
    return true
  },

  detectScenesForSelected: async (mode = 'split') => {
    const s = get()
    const target =
      s.project.clips.find((c) => s.selected.includes(c.id) && c.type === 'video' && c.assetId) ??
      s.project.clips.find((c) => c.type === 'video' && c.assetId)
    if (!target || !target.assetId) {
      get().notify('Sahne algılamak için önce bir video klibi ekle')
      return 0
    }
    const asset = s.assets.find((a) => a.id === target.assetId)
    if (!asset?.url) {
      get().notify('Video kaynağı okunamadı')
      return 0
    }
    get().notify('Sahneler analiz ediliyor…')
    const cuts = await detectSceneCuts(asset.url, target.duration, target.inPoint, target.speed)
    if (!cuts.length) {
      get().notify('Belirgin sahne değişimi bulunamadı')
      return 0
    }
    if (mode === 'markers') {
      get().addMarkersBulk(
        cuts.map((local, i) => ({
          time: target.start + local,
          label: `Sahne ${i + 2}`,
          color: '#38bdf8',
        })),
      )
      return cuts.length
    }
    const sortedDesc = [...cuts].sort((a, b) => b - a)
    for (const local of sortedDesc) {
      get().splitClipAt(target.id, target.start + local)
    }
    get().notify(`${cuts.length} sahne değişimi algılandı ve bölündü`)
    return cuts.length
  },

  addPrivacyBox: (clipId, box) => {
    const s = get()
    const clip = s.project.clips.find((c) => c.id === clipId)
    if (!clip || (clip.type !== 'video' && clip.type !== 'image')) return
    const nextBox: PrivacyBox = {
      id: uid('pbox'),
      x: clamp(box?.x ?? 0.5, 0, 1),
      y: clamp(box?.y ?? 0.5, 0, 1),
      width: clamp(box?.width ?? 0.22, 0.03, 1),
      height: clamp(box?.height ?? 0.16, 0.03, 1),
      mode: box?.mode === 'pixelate' ? 'pixelate' : 'blur',
      amount: clamp(box?.amount ?? 0.65, 0.1, 1),
    }
    get().pushHistory(true)
    set({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId ? { ...c, privacyBoxes: [...(c.privacyBoxes ?? []), nextBox] } : c,
        ),
      },
    })
    get().notify('Sansür / bulanıklık kutusu eklendi')
  },

  updatePrivacyBox: (clipId, boxId, patch, record = true) => {
    if (record) get().pushHistory()
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? {
                ...c,
                privacyBoxes: (c.privacyBoxes ?? []).map((b) => (b.id === boxId ? { ...b, ...patch } : b)),
              }
            : c,
        ),
      },
    }))
  },

  removePrivacyBox: (clipId, boxId) => {
    get().pushHistory(true)
    set((s) => ({
      project: {
        ...s.project,
        clips: s.project.clips.map((c) =>
          c.id === clipId
            ? { ...c, privacyBoxes: (c.privacyBoxes ?? []).filter((b) => b.id !== boxId) }
            : c,
        ),
      },
    }))
  },

  applyBrandKitToProject: (includeLowerThird = false) => {
    const kit = loadBrandKit()
    const curWm = get().project.watermark ?? DEFAULT_WATERMARK
    get().setProjectSettings({
      watermark: {
        ...curWm,
        enabled: true,
        kind: kit.logoDataUrl ? 'image' : 'text',
        text: kit.handle || kit.name || 'Chester',
        imageUrl: kit.logoDataUrl,
        color: kit.primaryColor || '#ffffff',
        position: kit.watermarkPosition || 'br',
        opacity: kit.watermarkOpacity ?? 0.72,
      },
    })
    if (includeLowerThird) {
      get().addTextClip({
        content: `${kit.name}\n${kit.handle}`,
        fontFamily: kit.fontFamily,
        fontSize: 44,
        color: kit.primaryColor,
        bgColor: kit.accentColor,
        bgOpacity: 0.88,
        bgRadius: 14,
        align: 'left',
        animation: 'lowerThirdSlide',
      })
    }
    get().notify(`Marka Kiti uygulandı (${kit.name})`)
  },

  collectPackProject: async () => {
    if (!bridge?.collectPackProject) {
      get().notify('Projeyi paketleme yalnızca masaüstü uygulamasında çalışır')
      return null
    }
    const s = get()
    const json = JSON.stringify(serializeProject(s.project, s.assets))
    const res = await bridge.collectPackProject(json)
    if (!res) return null
    get().notify(`Proje paketlendi (${res.copiedCount} medya kopyalandı)`)
    void bridge.showInFolder(res.projectPath)
    return { dir: res.dir, copiedCount: res.copiedCount }
  },
}))

export const selectSelectedClip = (s: EditorState): Clip | undefined =>
  s.selected.length === 1 ? s.project.clips.find((c) => c.id === s.selected[0]) : undefined

export { effectDefaults, inferHistoryLabel }
