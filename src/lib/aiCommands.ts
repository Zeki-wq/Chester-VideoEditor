import { create } from 'zustand'
import { useEditor } from '../store'
import {
  DEFAULT_WATERMARK,
  projectDuration,
  type ClipAdjust,
  type ColorGrade,
  type Crop,
  type TextAnimation,
  type TextProps,
  type TransitionKind,
  type WatermarkPosition,
} from '../types'
import { bridge } from './media'
import { formatYouTubeChapters } from './brandKit'
import { baseName } from './recents'
import { EFFECTS } from './effects'
import { TRANSITIONS } from './transitions'
import { GRAPHIC_TEMPLATES } from './graphicTemplates'
import { createFileSink, estimateBitrate, exportProject } from './export'
import { clamp } from './time'

export interface AiConfirmRequest {
  title: string
  description: string
  confirmLabel: string
  resolve: (approved: boolean) => void
}

interface AiConfirmStore {
  pending: AiConfirmRequest | null
  ask: (title: string, description: string, confirmLabel?: string) => Promise<boolean>
  answer: (approved: boolean) => void
}

export const useAiConfirm = create<AiConfirmStore>((set, get) => ({
  pending: null,
  ask: (title, description, confirmLabel = 'Onayla') =>
    new Promise<boolean>((resolve) => {
      const prev = get().pending
      if (prev) prev.resolve(false)
      set({ pending: { title, description, confirmLabel, resolve } })
    }),
  answer: (approved) => {
    const cur = get().pending
    set({ pending: null })
    cur?.resolve(approved)
  },
}))

function str(v: unknown, name: string): string {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`${name} gerekli`)
  return v.trim()
}

function optStr(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim() : undefined
}

function num(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${name} sayı olmalı`)
  return v
}

function optNum(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function optBool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

async function dispatchAiCommand(method: string, params: Record<string, unknown>): Promise<unknown> {
  const st = useEditor.getState()

  switch (method) {
    case 'get_project_state': {
      const p = st.project
      const activeSeq = p.sequences?.find((s) => s.id === p.activeSequenceId)
      return {
        view: st.view,
        name: p.name,
        activeSequence: activeSeq ? { id: activeSeq.id, name: activeSeq.name } : { id: 'seq_1', name: 'Sekans 1' },
        sequences: (p.sequences ?? []).map((s) => ({
          id: s.id,
          name: s.name,
          width: s.width,
          height: s.height,
          fps: s.fps,
          clipCount: s.clips.length,
        })),
        width: p.width,
        height: p.height,
        fps: p.fps,
        masterVolume: p.masterVolume,
        duration: Number(projectDuration(p).toFixed(3)),
        playhead: Number(st.playhead.toFixed(3)),
        inPoint: p.inPoint ?? null,
        outPoint: p.outPoint ?? null,
        selectedClipIds: st.selected,
        tracks: p.tracks.map((t) => ({
          id: t.id,
          type: t.type,
          name: t.name,
          muted: t.muted,
          locked: t.locked,
          solo: !!t.solo,
          ducking: !!t.ducking,
          gain: t.gain ?? 1,
          pan: t.pan ?? 0,
        })),
        clips: p.clips.map((c) => ({
          id: c.id,
          trackId: c.trackId,
          type: c.type,
          assetId: c.assetId,
          name: c.name,
          start: Number(c.start.toFixed(3)),
          duration: Number(c.duration.toFixed(3)),
          inPoint: Number(c.inPoint.toFixed(3)),
          speed: c.speed,
          x: c.x,
          y: c.y,
          scale: c.scale,
          rotation: c.rotation,
          opacity: c.opacity,
          volume: c.volume,
          muted: c.muted,
          filterId: c.filterId,
          adjust: {
            brightness: c.adjust.brightness,
            contrast: c.adjust.contrast,
            saturation: c.adjust.saturation,
            exposure: c.adjust.exposure,
            highlights: c.adjust.highlights,
            shadows: c.adjust.shadows,
            whites: c.adjust.whites,
            blacks: c.adjust.blacks,
            temperature: c.adjust.temperature,
            tint: c.adjust.tint,
          },
          colorGrade: c.colorGrade
            ? {
                enabled: c.colorGrade.enabled,
                lift: c.colorGrade.lift,
                gamma: c.colorGrade.gamma,
                gain: c.colorGrade.gain,
                curves: c.colorGrade.curves,
              }
            : null,
          effects: c.effects.map((e) => ({ id: e.id, type: e.type, enabled: e.enabled, params: e.params })),
          transitionIn: c.transitionIn,
          transitionOut: c.transitionOut,
          text: c.text ? c.text : undefined,
        })),
        markers: p.markers ?? [],
      }
    }

    case 'list_assets': {
      return st.assets.map((a) => ({
        id: a.id,
        name: a.name,
        kind: a.kind,
        duration: Number(a.duration.toFixed(3)),
        width: a.width,
        height: a.height,
        hasAudio: a.hasAudio,
        path: a.path,
        missing: !!a.missing,
      }))
    }

    case 'import_media': {
      const raw = params.paths
      if (!Array.isArray(raw) || !raw.length) throw new Error('paths dizisi gerekli')
      const paths = raw.filter((p): p is string => typeof p === 'string' && !!p.trim())
      if (!paths.length) throw new Error('Geçerli dosya yolu yok')
      if (st.view === 'home') st.setView('editor')
      const loaded = await useEditor
        .getState()
        .importSources(paths.map((p) => ({ name: baseName(p), path: p })))
      return {
        importedCount: loaded.length,
        assets: loaded.map((a) => ({ id: a.id, name: a.name, kind: a.kind, duration: a.duration })),
      }
    }

    case 'save_project': {
      const savedPath = await st.saveProjectFile()
      return { saved: !!savedPath, path: savedPath }
    }

    case 'list_sequences': {
      const p = st.project
      const seqs = p.sequences ?? []
      return {
        activeSequenceId: p.activeSequenceId || seqs[0]?.id || 'seq_1',
        sequences: seqs.map((s) => ({
          id: s.id,
          name: s.name,
          width: s.width,
          height: s.height,
          fps: s.fps,
          clipCount: s.clips.length,
        })),
      }
    }

    case 'create_sequence': {
      if (st.view === 'home') st.setView('editor')
      const name = optStr(params.name)
      useEditor.getState().addSequence(name)
      const after = useEditor.getState().project
      const active = after.sequences?.find((s) => s.id === after.activeSequenceId)
      return active ? { id: active.id, name: active.name } : null
    }

    case 'switch_sequence': {
      const sequenceId = str(params.sequenceId, 'sequenceId')
      if (!st.project.sequences?.some((s) => s.id === sequenceId)) {
        throw new Error(`Sekans bulunamadı: ${sequenceId}`)
      }
      st.switchSequence(sequenceId)
      const after = useEditor.getState().project
      const active = after.sequences?.find((s) => s.id === after.activeSequenceId)
      return active ? { activeSequenceId: active.id, name: active.name } : null
    }

    case 'set_project_settings': {
      const patch: Partial<{ name: string; width: number; height: number; fps: number; masterVolume: number; blurBackground: boolean }> = {}
      const name = optStr(params.name)
      const width = optNum(params.width)
      const height = optNum(params.height)
      const fps = optNum(params.fps)
      const masterVolume = optNum(params.masterVolume)
      const blurBackground = optBool(params.blurBackground)
      if (name !== undefined) patch.name = name
      if (width !== undefined) patch.width = clamp(Math.round(width), 320, 7680)
      if (height !== undefined) patch.height = clamp(Math.round(height), 320, 4320)
      if (fps !== undefined) patch.fps = clamp(Math.round(fps), 15, 60)
      if (masterVolume !== undefined) patch.masterVolume = clamp(masterVolume, 0, 2)
      if (blurBackground !== undefined) patch.blurBackground = blurBackground
      if (!Object.keys(patch).length) throw new Error('Güncellenecek en az bir proje ayarı gerekli')
      st.setProjectSettings(patch)
      const p = useEditor.getState().project
      return { name: p.name, width: p.width, height: p.height, fps: p.fps, masterVolume: p.masterVolume, blurBackground: !!p.blurBackground }
    }

    case 'add_clip': {
      const assetId = str(params.assetId, 'assetId')
      const asset = st.assets.find((a) => a.id === assetId)
      if (!asset) throw new Error(`Varlık bulunamadı: ${assetId}`)
      if (st.view === 'home') st.setView('editor')
      const trackId = optStr(params.trackId)
      const start = optNum(params.start)
      useEditor.getState().addAssetToTimeline(assetId, trackId, start)
      const after = useEditor.getState()
      const created = after.project.clips.at(-1)
      if (created) {
        const patch: Partial<{ inPoint: number; duration: number }> = {}
        const inPt = optNum(params.inPoint)
        const dur = optNum(params.duration)
        if (inPt !== undefined) patch.inPoint = Math.max(0, inPt)
        if (dur !== undefined) patch.duration = Math.max(0.1, dur)
        if (Object.keys(patch).length) {
          after.updateClip(created.id, patch, false)
        }
      }
      const finalClip = useEditor.getState().project.clips.find((c) => c.id === created?.id)
      return finalClip ? { id: finalClip.id, start: finalClip.start, duration: finalClip.duration, trackId: finalClip.trackId } : null
    }

    case 'trim_clip': {
      const clipId = str(params.clipId, 'clipId')
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip) throw new Error(`Klip bulunamadı: ${clipId}`)
      const patch: Partial<{ start: number; duration: number; inPoint: number }> = {}
      const start = optNum(params.start)
      const duration = optNum(params.duration)
      const inPoint = optNum(params.inPoint)
      if (start !== undefined) patch.start = Math.max(0, start)
      if (duration !== undefined) patch.duration = Math.max(0.08, duration)
      if (inPoint !== undefined) patch.inPoint = Math.max(0, inPoint)
      if (!Object.keys(patch).length) throw new Error('start, duration veya inPoint alanlarından biri gerekli')
      st.updateClip(clipId, patch, true)
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return updated ? { id: updated.id, start: updated.start, duration: updated.duration, inPoint: updated.inPoint } : null
    }

    case 'split_clip': {
      const clipId = str(params.clipId, 'clipId')
      const time = num(params.time, 'time')
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip) throw new Error(`Klip bulunamadı: ${clipId}`)
      if (time <= clip.start + 0.05 || time >= clip.start + clip.duration - 0.05) {
        throw new Error('Bölme zamanı klip aralığının içinde olmalı')
      }
      st.splitClipAt(clipId, time)
      return { splitAt: time, clipCount: useEditor.getState().project.clips.length }
    }

    case 'move_clip': {
      const clipId = str(params.clipId, 'clipId')
      const start = Math.max(0, num(params.start, 'start'))
      const trackId = optStr(params.trackId)
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip) throw new Error(`Klip bulunamadı: ${clipId}`)
      st.moveClip(clipId, start, trackId)
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return updated ? { id: updated.id, start: updated.start, trackId: updated.trackId } : null
    }

    case 'duplicate_clips': {
      const raw = params.clipIds
      const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && !!x) : st.selected
      if (!ids.length) throw new Error('clipIds gerekli veya bir klip seçili olmalı')
      const prevIds = new Set(st.project.clips.map((c) => c.id))
      st.setSelection(ids)
      useEditor.getState().duplicateSelected()
      const created = useEditor.getState().project.clips.filter((c) => !prevIds.has(c.id))
      return { duplicatedCount: created.length, newClipIds: created.map((c) => c.id) }
    }

    case 'delete_clip': {
      const raw = params.clipIds
      const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && !!x) : []
      if (!ids.length) throw new Error('clipIds dizisi gerekli')
      const validIds = ids.filter((id) => st.project.clips.some((c) => c.id === id))
      if (!validIds.length) throw new Error('Silinecek geçerli klip bulunamadı')
      if (validIds.length > 3) {
        const ok = await useAiConfirm
          .getState()
          .ask(
            'Toplu Klip Silme Onayı',
            `AI asistanı ${validIds.length} klibi silmek istiyor. Devam edilsin mi?`,
            'Klipleri Sil',
          )
        if (!ok) throw new Error('Kullanıcı toplu silme işlemini reddetti')
      }
      const ripple = params.ripple !== false
      useEditor.getState().setSelection(validIds)
      if (ripple) useEditor.getState().rippleDeleteSelected()
      else useEditor.getState().deleteSelected()
      return { deletedCount: validIds.length, remainingClips: useEditor.getState().project.clips.length }
    }

    case 'update_clip_transform': {
      const clipId = str(params.clipId, 'clipId')
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip) throw new Error(`Klip bulunamadı: ${clipId}`)
      const patch: Partial<{
        x: number
        y: number
        scale: number
        rotation: number
        opacity: number
        flipH: boolean
        flipV: boolean
        volume: number
        muted: boolean
      }> = {}
      const x = optNum(params.x)
      const y = optNum(params.y)
      const scale = optNum(params.scale)
      const rotation = optNum(params.rotation)
      const opacity = optNum(params.opacity)
      const flipH = optBool(params.flipH)
      const flipV = optBool(params.flipV)
      const volume = optNum(params.volume)
      const muted = optBool(params.muted)
      if (x !== undefined) patch.x = clamp(x, -2, 2)
      if (y !== undefined) patch.y = clamp(y, -2, 2)
      if (scale !== undefined) patch.scale = clamp(scale, 0.05, 8)
      if (rotation !== undefined) patch.rotation = rotation
      if (opacity !== undefined) patch.opacity = clamp(opacity, 0, 1)
      if (flipH !== undefined) patch.flipH = flipH
      if (flipV !== undefined) patch.flipV = flipV
      if (volume !== undefined) patch.volume = clamp(volume, 0, 2)
      if (muted !== undefined) patch.muted = muted
      if (Object.keys(patch).length) st.updateClip(clipId, patch, true)
      if (params.crop && typeof params.crop === 'object') {
        st.updateCrop(clipId, params.crop as Partial<Crop>, !Object.keys(patch).length)
      }
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return updated
        ? {
            id: updated.id,
            x: updated.x,
            y: updated.y,
            scale: updated.scale,
            rotation: updated.rotation,
            opacity: updated.opacity,
            crop: updated.crop,
          }
        : null
    }

    case 'set_speed': {
      const clipId = str(params.clipId, 'clipId')
      const speed = clamp(num(params.speed, 'speed'), 0.1, 4)
      if (!st.project.clips.some((c) => c.id === clipId)) throw new Error(`Klip bulunamadı: ${clipId}`)
      st.setSpeed(clipId, speed)
      return { clipId, speed }
    }

    case 'set_transition': {
      const kind = str(params.kind, 'kind') as TransitionKind
      const side = params.side === 'in' || params.side === 'out' ? params.side : 'both'
      const duration = clamp(optNum(params.duration) ?? 0.6, 0.05, 5)
      const clipIds = Array.isArray(params.clipIds)
        ? params.clipIds.filter((x): x is string => typeof x === 'string')
        : st.selected
      if (!clipIds.length) throw new Error('clipIds gerekli veya bir klip seçili olmalı')
      st.applyTransition(side, kind, duration, clipIds)
      return { applied: clipIds.length, side, kind, duration }
    }

    case 'add_effect': {
      const type = str(params.type, 'type')
      if (!EFFECTS.some((e) => e.type === type)) throw new Error(`Bilinmeyen efekt türü: ${type}`)
      const clipIds = Array.isArray(params.clipIds)
        ? params.clipIds.filter((x): x is string => typeof x === 'string')
        : st.selected
      if (!clipIds.length) throw new Error('clipIds gerekli veya bir klip seçili olmalı')
      st.addEffect(type, clipIds)
      return { added: type, clipIds }
    }

    case 'remove_effect': {
      const clipId = str(params.clipId, 'clipId')
      const effectId = str(params.effectId, 'effectId')
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip) throw new Error(`Klip bulunamadı: ${clipId}`)
      st.removeEffect(clipId, effectId)
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return { clipId, remainingEffects: updated?.effects.map((e) => ({ id: e.id, type: e.type })) ?? [] }
    }

    case 'apply_color_grade': {
      const requestedIds = Array.isArray(params.clipIds)
        ? params.clipIds.filter((x): x is string => typeof x === 'string' && !!x)
        : []
      const singleId = optStr(params.clipId)
      const clipIds = requestedIds.length ? requestedIds : singleId ? [singleId] : st.selected
      if (!clipIds.length) throw new Error('clipId, clipIds veya seçili bir klip gerekli')
      const validIds = clipIds.filter((id) => st.project.clips.some((c) => c.id === id))
      if (!validIds.length) throw new Error('Geçerli renk klibi bulunamadı')
      const filterId = optStr(params.filterId)
      const filterAmount = optNum(params.filterAmount)
      const clipPatch = {
        ...(filterId !== undefined ? { filterId } : {}),
        ...(filterAmount !== undefined ? { filterAmount: clamp(filterAmount, 0, 1) } : {}),
      }
      validIds.forEach((id, index) => {
        if (Object.keys(clipPatch).length) st.updateClip(id, clipPatch, index === 0)
        if (params.adjust && typeof params.adjust === 'object') {
          st.updateAdjust(id, params.adjust as Partial<ClipAdjust>, index === 0 && !Object.keys(clipPatch).length)
        }
        if (params.colorGrade && typeof params.colorGrade === 'object') {
          st.updateColorGrade(id, params.colorGrade as Partial<ColorGrade>, index === 0 && !Object.keys(clipPatch).length && !params.adjust)
        }
      })
      return { clipIds: validIds, appliedCount: validIds.length, ok: true }
    }

    case 'add_text': {
      const content = str(params.content, 'content')
      if (st.view === 'home') st.setView('editor')
      const start = optNum(params.start)
      if (start !== undefined) st.setPlayhead(Math.max(0, start))
      const fontSize = optNum(params.fontSize)
      const color = optStr(params.color)
      const animation = optStr(params.animation) as TextAnimation | undefined
      useEditor.getState().addTextClip({
        content,
        ...(fontSize ? { fontSize } : {}),
        ...(color ? { color } : {}),
        ...(animation ? { animation } : {}),
      })
      const created = useEditor.getState().project.clips.at(-1)
      const duration = optNum(params.duration)
      if (created && duration !== undefined) {
        useEditor.getState().updateClip(created.id, { duration: Math.max(0.2, duration) }, false)
      }
      return created ? { id: created.id, start: created.start, content } : null
    }

    case 'update_text': {
      const clipId = str(params.clipId, 'clipId')
      const clip = st.project.clips.find((c) => c.id === clipId)
      if (!clip || clip.type !== 'text') throw new Error(`Yazı klibi bulunamadı: ${clipId}`)
      const patch: Partial<TextProps> = {}
      if (typeof params.content === 'string') patch.content = params.content
      if (typeof params.fontSize === 'number' && Number.isFinite(params.fontSize)) patch.fontSize = clamp(params.fontSize, 12, 320)
      if (typeof params.color === 'string') patch.color = params.color
      if (typeof params.bold === 'boolean') patch.bold = params.bold
      if (typeof params.italic === 'boolean') patch.italic = params.italic
      if (typeof params.bgColor === 'string') patch.bgColor = params.bgColor
      if (typeof params.bgOpacity === 'number' && Number.isFinite(params.bgOpacity)) patch.bgOpacity = clamp(params.bgOpacity, 0, 1)
      if (typeof params.animation === 'string') patch.animation = params.animation as TextAnimation
      if (!Object.keys(patch).length) throw new Error('Güncellenecek yazı alanı gerekli')
      st.updateText(clipId, patch, true)
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return updated ? { id: updated.id, text: updated.text } : null
    }

    case 'add_graphic_template': {
      const templateId = str(params.templateId, 'templateId')
      if (!GRAPHIC_TEMPLATES.some((g) => g.id === templateId)) {
        throw new Error(`Şablon bulunamadı. Mevcutlar: ${GRAPHIC_TEMPLATES.map((g) => g.id).join(', ')}`)
      }
      if (st.view === 'home') st.setView('editor')
      const start = optNum(params.start)
      if (start !== undefined) st.setPlayhead(Math.max(0, start))
      useEditor.getState().addGraphicTemplate(templateId)
      const created = useEditor.getState().project.clips.at(-1)
      return created ? { id: created.id, name: created.name, start: created.start } : null
    }

    case 'add_marker': {
      const time = optNum(params.time)
      const label = optStr(params.label)
      const color = optStr(params.color)
      st.addMarker(time, label, color)
      return { markers: useEditor.getState().project.markers ?? [] }
    }

    case 'remove_marker': {
      const markerId = str(params.markerId, 'markerId')
      st.removeMarker(markerId)
      return { markers: useEditor.getState().project.markers ?? [] }
    }

    case 'set_track_mixer': {
      const trackId = str(params.trackId, 'trackId')
      if (!st.project.tracks.some((t) => t.id === trackId)) throw new Error(`Kanal bulunamadı: ${trackId}`)
      const patch: Partial<{ gain: number; pan: number; muted: boolean; solo: boolean; ducking: boolean }> = {}
      const gain = optNum(params.gain)
      const pan = optNum(params.pan)
      const muted = optBool(params.muted)
      const solo = optBool(params.solo)
      const ducking = optBool(params.ducking)
      if (gain !== undefined) patch.gain = clamp(gain, 0, 2)
      if (pan !== undefined) patch.pan = clamp(pan, -1, 1)
      if (muted !== undefined) patch.muted = muted
      if (solo !== undefined) patch.solo = solo
      if (ducking !== undefined) patch.ducking = ducking
      if (!Object.keys(patch).length) throw new Error('gain, pan, muted, solo veya ducking gerekli')
      st.setTrack(trackId, patch)
      const updated = useEditor.getState().project.tracks.find((t) => t.id === trackId)
      return updated ? { id: updated.id, name: updated.name, gain: updated.gain, pan: updated.pan, muted: updated.muted, solo: updated.solo, ducking: updated.ducking } : null
    }

    case 'set_in_out': {
      if (params.clear === true) {
        st.clearInOut()
        return { inPoint: null, outPoint: null }
      }
      const inPt = params.inPoint === null ? null : optNum(params.inPoint)
      const outPt = params.outPoint === null ? null : optNum(params.outPoint)
      if (inPt !== undefined) st.setInPoint(inPt)
      if (outPt !== undefined) useEditor.getState().setOutPoint(outPt)
      const p = useEditor.getState().project
      return { inPoint: p.inPoint ?? null, outPoint: p.outPoint ?? null }
    }

    case 'detect_beats': {
      const clipId = optStr(params.clipId)
      if (clipId) st.setSelection([clipId])
      const count = await useEditor.getState().detectBeatsForSelected()
      return { beatsAdded: count }
    }

    case 'normalize_loudness': {
      const clipId = optStr(params.clipId) ?? st.selected[0] ?? st.project.clips.find((c) => c.type === 'audio' || c.type === 'video')?.id
      if (!clipId) throw new Error('Ses normalize etmek için klip bulunamadı')
      const targetDb = optNum(params.targetDb) ?? -14
      await st.normalizeClipLoudness(clipId, targetDb)
      const updated = useEditor.getState().project.clips.find((c) => c.id === clipId)
      return { clipId, volume: updated?.volume }
    }

    case 'auto_reframe_vertical': {
      await st.autoReframeToVertical()
      const after = useEditor.getState().project
      return { width: after.width, height: after.height }
    }

    case 'list_effects': {
      return EFFECTS.map((e) => ({ type: e.type, name: e.name, category: e.category, description: e.description }))
    }

    case 'list_transitions': {
      return TRANSITIONS.map((t) => ({ kind: t.kind, name: t.label, category: t.category }))
    }

    case 'undo': {
      const steps = Math.max(1, Math.min(20, Math.round(optNum(params.steps) ?? 1)))
      for (let i = 0; i < steps; i++) useEditor.getState().undo()
      return { undone: steps, remainingHistory: useEditor.getState().history.length }
    }

    case 'redo': {
      const steps = Math.max(1, Math.min(20, Math.round(optNum(params.steps) ?? 1)))
      for (let i = 0; i < steps; i++) useEditor.getState().redo()
      return { redone: steps, remainingFuture: useEditor.getState().future.length }
    }

    case 'set_playhead': {
      const time = Math.max(0, num(params.time, 'time'))
      st.setPlaying(false)
      st.setPlayhead(time)
      return { playhead: useEditor.getState().playhead }
    }

    case 'capture_frame': {
      if (st.view === 'home') {
        st.setView('editor')
        await wait(350)
      }
      const time = optNum(params.time)
      if (time !== undefined) {
        useEditor.getState().setPlaying(false)
        useEditor.getState().setPlayhead(Math.max(0, time))
        await wait(280)
      }
      const canvas = document.querySelector('.preview-frame canvas') as HTMLCanvasElement | null
      if (!canvas) throw new Error('Önizleme kanvası hazır değil')
      const maxW = clamp(optNum(params.width) ?? 800, 160, 1920)
      const scale = Math.min(1, maxW / Math.max(1, canvas.width))
      const outW = Math.max(2, Math.round(canvas.width * scale))
      const outH = Math.max(2, Math.round(canvas.height * scale))
      const tmp = document.createElement('canvas')
      tmp.width = outW
      tmp.height = outH
      const ctx = tmp.getContext('2d')
      if (!ctx) throw new Error('Kanvas bağlamı oluşturulamadı')
      ctx.drawImage(canvas, 0, 0, outW, outH)
      const dataUrl = tmp.toDataURL('image/jpeg', 0.82)
      const base64 = dataUrl.split(',')[1] ?? ''
      return {
        mimeType: 'image/jpeg',
        width: outW,
        height: outH,
        playhead: useEditor.getState().playhead,
        base64,
      }
    }

    case 'export_project': {
      if (!bridge) throw new Error('Dışa aktarma masaüstü uygulamasında çalışır')
      const cur = useEditor.getState()
      const dur = projectDuration(cur.project)
      if (dur <= 0) throw new Error('Zaman çizelgesi boş')
      const outHeight = clamp(Math.round(optNum(params.height) ?? 1080), 360, 2160)
      const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
      const width = even((outHeight * cur.project.width) / cur.project.height)
      const height = even(outHeight)
      const fps = clamp(Math.round(optNum(params.fps) ?? cur.project.fps), 24, 60)
      const quality = clamp(Math.round(optNum(params.quality) ?? 2), 1, 3)

      let outputPath = optStr(params.outputPath)
      if (!outputPath) {
        const safeName = (cur.project.name || 'chester').replace(/[\\/:*?"<>|]/g, '-').trim() || 'chester'
        outputPath = (await bridge.chooseExportPath(`${safeName}.mp4`, 'mp4')) ?? undefined
      }
      if (!outputPath) throw new Error('Çıktı dosyası seçilmedi')

      const ok = await useAiConfirm.getState().ask(
        'AI Dışa Aktarma Onayı',
        `AI asistanı projeyi ${width}×${height} @ ${fps}fps olarak dışa aktarmak istiyor:\n${outputPath}`,
        'Dışa Aktar',
      )
      if (!ok) throw new Error('Kullanıcı dışa aktarmayı reddetti')

      const sink = createFileSink(outputPath)
      if (!sink) throw new Error('Dosya yazılamıyor')
      cur.setPlaying(false)
      const res = await exportProject(
        cur.project,
        cur.assets,
        {
          width,
          height,
          fps,
          bitrate: estimateBitrate(width, height, fps, quality),
          filename: outputPath,
          format: 'mp4',
        },
        () => {},
        () => false,
        sink,
      )
      useEditor.getState().notify('AI dışa aktarması tamamlandı')
      return { path: outputPath, size: res.size, frames: res.frames }
    }

    case 'detach_audio': {
      const clipId = optStr(params.clipId) ?? st.selected[0] ?? st.project.clips.find((c) => c.type === 'video')?.id
      if (!clipId) throw new Error('Ses ayrılacak video klibi bulunamadı')
      st.detachAudio(clipId)
      return { detached: true, clipId, clipCount: useEditor.getState().project.clips.length }
    }

    case 'apply_jl_cut': {
      const clipId = optStr(params.clipId) ?? st.selected[0] ?? st.project.clips.find((c) => c.type === 'video')?.id
      if (!clipId) throw new Error('J/L-Cut uygulanacak klip bulunamadı')
      const kind = params.kind === 'l' ? 'l' : 'j'
      const offset = optNum(params.offset) ?? 0.5
      st.applyJLCut(clipId, kind, offset)
      return { ok: true, clipId, kind, offset }
    }

    case 'freeze_frame': {
      const duration = optNum(params.duration) ?? 2
      const ok = await st.freezeFrameAtPlayhead(duration)
      return { ok, duration }
    }

    case 'detect_scenes': {
      const clipId = optStr(params.clipId)
      if (clipId) st.setSelection([clipId])
      const mode = params.mode === 'markers' ? 'markers' : 'split'
      const count = await useEditor.getState().detectScenesForSelected(mode)
      return { scenesDetected: count, mode }
    }

    case 'set_watermark': {
      const cur = st.project.watermark ?? DEFAULT_WATERMARK
      const pos = optStr(params.position)
      const validPos: WatermarkPosition[] = ['tl', 'tr', 'bl', 'br', 'center']
      const next = {
        ...cur,
        ...(optBool(params.enabled) !== undefined ? { enabled: !!params.enabled } : { enabled: true }),
        ...(optStr(params.text) !== undefined ? { text: optStr(params.text)!, kind: 'text' as const } : {}),
        ...(pos && validPos.includes(pos as WatermarkPosition) ? { position: pos as WatermarkPosition } : {}),
        ...(optNum(params.opacity) !== undefined ? { opacity: clamp(optNum(params.opacity)!, 0.05, 1) } : {}),
        ...(optNum(params.scale) !== undefined ? { scale: clamp(optNum(params.scale)!, 0.3, 3) } : {}),
        ...(optStr(params.color) !== undefined ? { color: optStr(params.color)! } : {}),
        ...(optBool(params.tiled) !== undefined ? { tiled: !!params.tiled } : {}),
      }
      st.setProjectSettings({ watermark: next })
      return { watermark: next }
    }

    case 'set_blur_background': {
      const enabled = params.enabled !== false
      st.setProjectSettings({ blurBackground: enabled })
      return { blurBackground: enabled }
    }

    case 'apply_brand_kit': {
      const includeLowerThird = params.includeLowerThird === true
      st.applyBrandKitToProject(includeLowerThird)
      return { applied: true, includeLowerThird }
    }

    case 'add_privacy_blur': {
      const clipId = optStr(params.clipId) ?? st.selected[0] ?? st.project.clips.find((c) => c.type === 'video' || c.type === 'image')?.id
      if (!clipId) throw new Error('Sansür eklenecek görsel/video klip bulunamadı')
      st.addPrivacyBox(clipId, {
        x: optNum(params.x),
        y: optNum(params.y),
        width: optNum(params.width),
        height: optNum(params.height),
        amount: optNum(params.amount),
      })
      return { ok: true, clipId }
    }

    case 'get_youtube_chapters': {
      const text = formatYouTubeChapters(st.project.markers ?? [])
      return { count: (st.project.markers ?? []).length, chapters: text }
    }

    default:
      throw new Error(`Bilinmeyen komut: ${method}`)
  }
}

let initialized = false

export async function runAiCommand(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
  return dispatchAiCommand(method, params)
}

export function initAIBridge(): void {
  if (initialized || !bridge?.onAiInvoke || !bridge?.sendAiResult) return
  initialized = true
  bridge.onAiInvoke(async (req) => {
    try {
      const result = await dispatchAiCommand(req.method, req.params ?? {})
      bridge?.sendAiResult?.({ id: req.id, ok: true, result })
    } catch (err) {
      bridge?.sendAiResult?.({
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  })
}
