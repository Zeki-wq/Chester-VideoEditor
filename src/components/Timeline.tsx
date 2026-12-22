import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity,
  ArrowLeftRight,
  Bookmark,
  ClipboardPaste,
  Copy,
  Crosshair,
  Eraser,
  Eye,
  EyeOff,
  Film,
  Gauge,
  Layers,
  Lock,
  Magnet,
  Maximize,
  Mic,
  MousePointer2,
  MoveHorizontal,
  Music,
  Plus,
  Redo2,
  Scissors,
  Square,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { useEditor } from '../store'
import { projectDuration, type Asset, type Clip, type Track } from '../types'
import { clamp, formatTime } from '../lib/time'
import { cachedBuffer, ensureAudioBuffer } from '../lib/audio'
import { buildAsset } from '../lib/media'
import { getCachedFilmstrip, requestFilmstrip } from '../lib/filmstrip'
import { getLiveTime, onLiveTime } from '../lib/playbackBus'
import { IconButton } from './ui'

const ROW_H = 38
const peakCache = new Map<string, number[]>()

function peaksFor(assetId: string): number[] | null {
  const cached = peakCache.get(assetId)
  if (cached) return cached
  const buffer = cachedBuffer(assetId)
  if (!buffer) return null
  const bars = 120
  const step = Math.max(1, Math.floor(buffer.length / bars))
  const out: number[] = []
  const ch0 = buffer.getChannelData(0)
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null
  for (let i = 0; i < bars; i++) {
    const start = i * step
    let peak = 0
    const end = Math.min(buffer.length, start + step)
    for (let j = start; j < end; j += 8) {
      const v = Math.abs(ch0[j] ?? 0)
      const w = ch1 ? Math.abs(ch1[j] ?? 0) : 0
      peak = Math.max(peak, v, w)
    }
    out.push(Math.min(1, peak * 1.6))
  }
  peakCache.set(assetId, out)
  return out
}

function ClipWaveform({ assetId }: { assetId: string }) {
  const [peaks, setPeaks] = useState<number[] | null>(() => peaksFor(assetId))
  useEffect(() => {
    if (peaks) return
    let alive = true
    const asset = useEditor.getState().assets.find((a) => a.id === assetId)
    if (!asset) return
    void ensureAudioBuffer(asset).then(() => {
      if (alive) setPeaks(peaksFor(assetId))
    })
    return () => {
      alive = false
    }
  }, [assetId, peaks])
  if (!peaks) return <div className="clip-wave" />
  return (
    <div className="clip-waveform">
      {peaks.map((p, i) => (
        <span key={i} style={{ height: `${Math.max(6, p * 100)}%` }} />
      ))}
    </div>
  )
}

type DragMode = 'move' | 'trim-l' | 'trim-r'

function trackTypeForClip(clip: Clip): Track['type'] {
  if (clip.type === 'text') return 'text'
  if (clip.type === 'audio') return 'audio'
  if (clip.type === 'adjustment') return 'video'
  return 'video'
}

function collectSnapTargets(excludeIds: string[]): number[] {
  const st = useEditor.getState()
  const skip = new Set(excludeIds)
  const out: number[] = [0, st.playhead]
  for (const c of st.project.clips) {
    if (skip.has(c.id)) continue
    out.push(c.start, c.start + c.duration)
  }
  for (const m of st.project.markers ?? []) {
    out.push(m.time)
  }
  return out
}

function snapTo(value: number, targets: number[], threshold: number): number {
  let best = value
  let bestDist = threshold
  for (const t of targets) {
    const d = Math.abs(t - value)
    if (d < bestDist) {
      bestDist = d
      best = t
    }
  }
  return best
}

function ClipFilmstrip({ asset }: { asset: Asset }) {
  const [frames, setFrames] = useState<string[] | null>(() => getCachedFilmstrip(asset.id))
  useEffect(() => {
    if (frames) return
    let alive = true
    void requestFilmstrip(asset.id, asset.proxyUrl || asset.url, asset.duration).then((res) => {
      if (alive && res.length) setFrames(res)
    })
    return () => {
      alive = false
    }
  }, [asset.id, asset.proxyUrl, asset.url, asset.duration, frames])

  if (!frames || !frames.length) {
    return asset.thumbnail ? <div className="clip-thumb" style={{ backgroundImage: `url(${asset.thumbnail})` }} /> : null
  }
  return (
    <div className="clip-filmstrip" aria-hidden>
      {frames.map((src, i) => (
        <span key={i} style={{ backgroundImage: `url(${src})` }} />
      ))}
    </div>
  )
}

const ClipBlock = memo(function ClipBlock({
  clip,
  asset,
  selected,
  zoom,
  onDown,
  onContext,
}: {
  clip: Clip
  asset?: Asset
  selected: boolean
  zoom: number
  onDown: (e: React.PointerEvent, clip: Clip, mode: DragMode) => void
  onContext: (e: React.MouseEvent, clip: Clip) => void
}) {
  const width = Math.max(2, clip.duration * zoom)
  const thumb = asset?.thumbnail
  const isAdjustment = clip.type === 'adjustment'
  const fxCount = clip.effects.filter((e) => e.enabled).length
  const activeCount = fxCount + (clip.filterId !== 'none' ? 1 : 0) + (clip.lutId ? 1 : 0)
  const displayName = isAdjustment
    ? activeCount > 0
      ? `${clip.name} · ${activeCount} efekt`
      : clip.name
    : clip.type === 'text'
      ? clip.text?.content || clip.name
      : clip.name
  return (
    <div
      className={`clip ${clip.type}${isAdjustment ? ' clip-adjustment' : ''} ${selected ? 'selected' : ''}`}
      data-clip-id={clip.id}
      style={{ left: clip.start * zoom, width }}
      onPointerDown={(e) => onDown(e, clip, 'move')}
      onContextMenu={(e) => onContext(e, clip)}
      title={isAdjustment ? displayName : `${clip.name}${fxCount ? ` · ${fxCount} efekt` : ''}`}
    >
      {clip.type === 'video' && asset && width > 90 ? (
        <ClipFilmstrip asset={asset} />
      ) : thumb && clip.type !== 'text' && !isAdjustment ? (
        <div className="clip-thumb" style={{ backgroundImage: `url(${thumb})` }} />
      ) : null}
      {clip.type === 'audio' && asset ? <ClipWaveform assetId={asset.id} /> : null}
      <div className="clip-label">
        {clip.type === 'text' ? (
          <Type size={11} />
        ) : clip.type === 'audio' ? (
          <Music size={11} />
        ) : isAdjustment ? (
          <Layers size={11} />
        ) : (
          <Film size={11} />
        )}
        <span>{displayName}</span>
      </div>
      {width > 76 ? <span className="clip-dur">{formatTime(clip.duration)}</span> : null}
      {!isAdjustment && (clip.filterId !== 'none' || fxCount > 0) ? (
        <span className="clip-badge">fx{fxCount ? ` ${fxCount}` : ''}</span>
      ) : null}
      {clip.speed !== 1 ? <span className="clip-badge speed">{clip.speed}x</span> : null}
      {clip.groupId ? <span className="clip-group-dot" title="Gruplu klip (Ctrl+Shift+G ile çöz)" /> : null}
      {clip.transitionIn.kind !== 'none' ? <span className="clip-transition in" title="Giriş geçişi" /> : null}
      {clip.transitionOut.kind !== 'none' ? <span className="clip-transition out" title="Çıkış geçişi" /> : null}
      <div
        className="trim-handle left"
        onPointerDown={(e) => {
          e.stopPropagation()
          onDown(e, clip, 'trim-l')
        }}
      />
      <div
        className="trim-handle right"
        onPointerDown={(e) => {
          e.stopPropagation()
          onDown(e, clip, 'trim-r')
        }}
      />
    </div>
  )
})

function TrackHead({ track }: { track: Track }) {
  const setTrack = useEditor((s) => s.setTrack)
  return (
    <div className={`track-head ${track.type}`} style={{ height: ROW_H }}>
      <span className="track-name">{track.name}</span>
      <div className="track-actions">
        {track.type !== 'text' ? (
          <>
            <button
              type="button"
              className={`track-solo-btn ${track.solo ? 'on' : ''}`}
              title={track.solo ? 'Solo kapalı' : 'Solo (yalnız bu kanal)'}
              onClick={() => setTrack(track.id, { solo: !track.solo })}
            >
              S
            </button>
            {track.type === 'audio' ? (
              <button
                type="button"
                className={`track-duck-btn ${track.ducking ? 'on' : ''}`}
                title="Auto-Duck (konuşma varken bu kanalı otomatik kıs)"
                onClick={() => setTrack(track.id, { ducking: !track.ducking })}
              >
                D
              </button>
            ) : null}
            <input
              type="range"
              className="track-gain-slider"
              min={0}
              max={1.5}
              step={0.05}
              value={track.gain ?? 1}
              title={`Kanal sesi: ${Math.round((track.gain ?? 1) * 100)}%`}
              onChange={(e) => setTrack(track.id, { gain: parseFloat(e.target.value) })}
            />
            <button
              type="button"
              className={track.muted ? 'on' : ''}
              title={track.muted ? 'Sesi aç' : 'Sesi kapat'}
              onClick={() => setTrack(track.id, { muted: !track.muted })}
            >
              {track.muted ? <VolumeX size={12} /> : <Volume2 size={12} />}
            </button>
          </>
        ) : null}
        {track.type !== 'audio' ? (
          <button
            type="button"
            className={track.hidden ? 'on' : ''}
            title={track.hidden ? 'Göster' : 'Gizle'}
            onClick={() => setTrack(track.id, { hidden: !track.hidden })}
          >
            {track.hidden ? <EyeOff size={12} /> : <Eye size={12} />}
          </button>
        ) : null}
        <button
          type="button"
          className={track.locked ? 'on lock' : ''}
          title={track.locked ? 'Kilidi aç' : 'Kilitle'}
          onClick={() => setTrack(track.id, { locked: !track.locked })}
        >
          {track.locked ? <Lock size={11} /> : <Unlock size={11} />}
        </button>
        <button
          type="button"
          className="track-remove"
          title="Kanalı kaldır"
          onClick={() => useEditor.getState().removeTrack(track.id)}
        >
          <Trash2 size={11} />
        </button>
      </div>
    </div>
  )
}

export function Timeline() {
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const selected = useEditor((s) => s.selected)
  const zoom = useEditor((s) => s.zoom)
  const snap = useEditor((s) => s.snap)
  const tool = useEditor((s) => s.tool)
  const [addOpen, setAddOpen] = useState(false)
  const [marquee, setMarquee] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [snapLine, setSnapLine] = useState<number | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; clipId: string } | null>(null)
  const [editingSeqId, setEditingSeqId] = useState<string | null>(null)
  const [editingSeqName, setEditingSeqName] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)
  const playheadTimeRef = useRef<HTMLSpanElement>(null)
  const [viewSpan, setViewSpan] = useState<{ left: number; right: number }>({ left: 0, right: 2400 })

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let raf = 0
    const sync = () => {
      raf = 0
      const left = el.scrollLeft
      const right = left + (el.clientWidth || 1600)
      setViewSpan((prev) =>
        Math.abs(prev.left - left) < 40 && Math.abs(prev.right - right) < 40 ? prev : { left, right },
      )
    }
    const onScrollOrResize = () => {
      if (!raf) raf = requestAnimationFrame(sync)
    }
    sync()
    el.addEventListener('scroll', onScrollOrResize, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onScrollOrResize) : null
    ro?.observe(el)
    return () => {
      if (raf) cancelAnimationFrame(raf)
      el.removeEventListener('scroll', onScrollOrResize)
      ro?.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!menu) return
    const close = () => setMenu(null)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(null)
    }
    window.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recStreamRef = useRef<MediaStream | null>(null)
  const recTimerRef = useRef<number | null>(null)
  const recStartPlayheadRef = useRef(0)

  useEffect(() => {
    return () => {
      if (recTimerRef.current !== null) window.clearInterval(recTimerRef.current)
      try {
        recorderRef.current?.stop()
      } catch {}
      recStreamRef.current?.getTracks().forEach((t) => t.stop())
    }
  }, [])

  const toggleVoiceover = async () => {
    const st = useEditor.getState()
    if (recording && recorderRef.current) {
      try {
        recorderRef.current.stop()
      } catch {}
      return
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      st.notify('Mikrofon kaydı bu ortamda desteklenmiyor')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      recStreamRef.current = stream
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : ''
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream)
      const chunks: BlobPart[] = []
      recStartPlayheadRef.current = st.playhead
      st.setPlaying(false)

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data)
      }
      recorder.onstop = async () => {
        if (recTimerRef.current !== null) {
          window.clearInterval(recTimerRef.current)
          recTimerRef.current = null
        }
        stream.getTracks().forEach((t) => t.stop())
        recStreamRef.current = null
        recorderRef.current = null
        setRecording(false)
        setRecSec(0)
        if (!chunks.length) return
        const blob = new Blob(chunks, { type: mime || 'audio/webm' })
        const url = URL.createObjectURL(blob)
        const name = `Seslendirme ${new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replace(/:/g, '-')}.webm`
        try {
          const asset = await buildAsset({ name, url, size: blob.size })
          const cur = useEditor.getState()
          cur.addAsset(asset)
          const added = useEditor.getState().project.clips.at(-1)
          if (added && added.assetId === asset.id) {
            useEditor.getState().updateClip(added.id, { start: Math.max(0, recStartPlayheadRef.current) }, false)
          }
          useEditor.getState().notify('Seslendirme eklendi')
        } catch {
          URL.revokeObjectURL(url)
          useEditor.getState().notify('Seslendirme kaydedilemedi')
        }
      }

      recorderRef.current = recorder
      recorder.start()
      setRecording(true)
      setRecSec(0)
      recTimerRef.current = window.setInterval(() => setRecSec((s) => s + 1), 1000)
      st.notify('Seslendirme kaydı başladı — bitirmek için tekrar tıkla')
    } catch {
      st.notify('Mikrofon izni alınamadı')
    }
  }

  const duration = projectDuration(project)
  const contentW = Math.max((duration + 8) * zoom, 900)
  const assetMap = useMemo(() => new Map(assets.map((a) => [a.id, a])), [assets])
  const selectedSet = useMemo(() => new Set(selected), [selected])
  const clipsByTrack = useMemo(() => {
    const map = new Map<string, Clip[]>()
    for (const t of project.tracks) map.set(t.id, [])
    for (const c of project.clips) {
      const arr = map.get(c.trackId)
      if (arr) arr.push(c)
    }
    return map
  }, [project])

  const tickStep = useMemo(() => {
    const candidates = [0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600]
    for (const c of candidates) if (c * zoom >= 84) return c
    return 900
  }, [zoom])

  const ticks = useMemo(() => {
    const out: number[] = []
    for (let t = 0; t * zoom <= contentW; t += tickStep) out.push(t)
    return out
  }, [contentW, tickStep, zoom])

  useEffect(() => {
    const applyTime = (t: number, autoScroll: boolean) => {
      const st = useEditor.getState()
      if (playheadRef.current) {
        playheadRef.current.style.transform = `translateX(${t * st.zoom}px)`
      }
      if (playheadTimeRef.current) {
        playheadTimeRef.current.textContent = formatTime(t, true, st.project.fps)
      }
      const el = scrollRef.current
      if (el && autoScroll) {
        const x = t * st.zoom
        const left = el.scrollLeft
        const right = left + el.clientWidth
        if (x < left + 24 || x > right - 80) {
          el.scrollLeft = Math.max(0, x - el.clientWidth * 0.25)
        }
      }
    }
    const applyStore = () => {
      const st = useEditor.getState()
      const t = st.playing ? getLiveTime() : st.playhead
      applyTime(t, st.playing)
    }
    applyStore()
    const unsubStore = useEditor.subscribe(applyStore)
    const unsubLive = onLiveTime((t) => {
      const st = useEditor.getState()
      applyTime(t, st.playing)
    })
    return () => {
      unsubStore()
      unsubLive()
    }
  }, [])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const handler = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault()
        const rect = el.getBoundingClientRect()
        const x = e.clientX - rect.left + el.scrollLeft
        const time = x / useEditor.getState().zoom
        const next = clamp(useEditor.getState().zoom * (e.deltaY < 0 ? 1.15 : 0.87), 2, 600)
        useEditor.getState().setZoom(next)
        requestAnimationFrame(() => {
          el.scrollLeft = Math.max(0, time * next - (e.clientX - rect.left))
        })
      } else {
        e.preventDefault()
        el.scrollLeft += e.deltaY + e.deltaX
      }
    }
    el.addEventListener('wheel', handler, { passive: false })
    return () => el.removeEventListener('wheel', handler)
  }, [])

  const beginDrag = useCallback((e: React.PointerEvent, clip: Clip, mode: DragMode) => {
    if (e.button !== 0) return
    e.stopPropagation()
    const st = useEditor.getState()
    st.setPlaying(false)

    if (st.tool === 'razor') {
      const target = e.target as HTMLElement
      const clipEl = (target.closest('.clip') as HTMLElement | null) ?? (e.currentTarget as HTMLElement)
      const rect = clipEl.getBoundingClientRect()
      const time = clip.start + (e.clientX - rect.left) / st.zoom
      st.setPlayhead(time)
      st.splitClipAt(clip.id, time)
      return
    }

    const track = st.project.tracks.find((t) => t.id === clip.trackId)
    if (track?.locked) {
      st.notify('Kanal kilitli')
      return
    }

    const wasSelected = st.selected.includes(clip.id)
    if (e.shiftKey) st.selectClip(clip.id, true)
    else if (!wasSelected) st.selectClip(clip.id, false)
    let pushedHistory = false
    const ensureHistory = () => {
      if (pushedHistory) return
      pushedHistory = true
      useEditor.getState().pushHistory(true)
    }

    const zoomNow = st.zoom
    const orig = { start: clip.start, duration: clip.duration, inPoint: clip.inPoint, trackId: clip.trackId }
    const asset = clip.assetId ? st.assets.find((a) => a.id === clip.assetId) : undefined
    const maxSource = asset?.duration ?? Infinity
    const neededType = trackTypeForClip(clip)
    const lanes = Array.from(document.querySelectorAll<HTMLElement>('[data-lane]')).map((el) => ({
      id: el.dataset.lane!,
      rect: el.getBoundingClientRect(),
    }))
    const startX = e.clientX
    const selectedNow = useEditor.getState().selected
    const groupIds =
      mode === 'move' && selectedNow.includes(clip.id) && selectedNow.length > 1
        ? selectedNow.filter((id) => {
            const c = st.project.clips.find((x) => x.id === id)
            const t = c ? st.project.tracks.find((x) => x.id === c.trackId) : undefined
            return c && !t?.locked
          })
        : [clip.id]
    const groupOrigins = new Map<string, number>()
    for (const id of groupIds) {
      const c = st.project.clips.find((x) => x.id === id)
      if (c) groupOrigins.set(id, c.start)
    }
    const targets = collectSnapTargets(groupIds)
    const snapEnabled = st.snap
    const activeTool = st.tool

    const onMove = (ev: PointerEvent) => {
      if (Math.abs(ev.clientX - startX) < 2 && !pushedHistory) return
      ensureHistory()
      const state = useEditor.getState()
      const dx = (ev.clientX - startX) / zoomNow
      const threshold = 9 / zoomNow

      if (mode === 'move' && activeTool === 'slip' && (clip.type === 'video' || clip.type === 'audio')) {
        setSnapLine(null)
        state.slipClip(clip.id, orig.inPoint - dx * (clip.speed || 1), false)
        return
      }

      if (mode === 'move') {
        let newStart = Math.max(0, orig.start + dx)
        let snappedAt: number | null = null
        if (snapEnabled) {
          const snappedStart = snapTo(newStart, targets, threshold)
          const snappedEnd = snapTo(newStart + orig.duration, targets, threshold)
          if (snappedStart !== newStart) {
            newStart = snappedStart
            snappedAt = snappedStart
          } else if (snappedEnd !== newStart + orig.duration) {
            newStart = snappedEnd - orig.duration
            snappedAt = snappedEnd
          }
          newStart = Math.max(0, newStart)
        }
        setSnapLine(snappedAt)

        if (groupIds.length > 1) {
          const minOrigin = Math.min(...groupOrigins.values())
          const applied = Math.max(newStart - orig.start, -minOrigin)
          const updates = groupIds.map((id) => ({
            id,
            start: Math.max(0, (groupOrigins.get(id) ?? 0) + applied),
          }))
          state.shiftClips(updates, false)
          return
        }

        let trackId = orig.trackId
        const hit = lanes.find((l) => ev.clientY >= l.rect.top && ev.clientY <= l.rect.bottom)
        if (hit) {
          const target = state.project.tracks.find((t) => t.id === hit.id)
          if (target && target.type === neededType && !target.locked) trackId = target.id
        }
        state.moveClip(clip.id, newStart, trackId)
        return
      }

      setSnapLine(null)

      if (mode === 'trim-l') {
        const minDelta = Math.max(-orig.inPoint / Math.max(0.01, clip.speed), -orig.start)
        const maxDelta = orig.duration - 0.1
        let delta = clamp(dx, minDelta, maxDelta)
        if (snapEnabled) {
          const snapped = snapTo(orig.start + delta, targets, threshold)
          delta = clamp(snapped - orig.start, minDelta, maxDelta)
        }
        if (activeTool === 'ripple') {
          state.rippleTrimClip(clip.id, 'left', orig.start + delta, false)
          return
        }
        state.updateClip(
          clip.id,
          {
            start: orig.start + delta,
            duration: orig.duration - delta,
            inPoint: Math.max(0, orig.inPoint + delta * clip.speed),
          },
          false,
        )
        return
      }

      if (activeTool === 'stretch' && (clip.type === 'video' || clip.type === 'audio')) {
        const minStretchDur = Math.max(0.1, (orig.duration * (clip.speed || 1)) / 8)
        const maxStretchDur = Math.min(3600, (orig.duration * (clip.speed || 1)) / 0.125)
        let stretchedDur = clamp(orig.duration + dx, minStretchDur, maxStretchDur)
        if (snapEnabled) {
          const snapped = snapTo(orig.start + stretchedDur, targets, threshold)
          stretchedDur = clamp(snapped - orig.start, minStretchDur, maxStretchDur)
        }
        const nextSpeed = clamp(Number(((clip.speed || 1) * (orig.duration / stretchedDur)).toFixed(3)), 0.125, 8)
        state.updateClip(clip.id, { duration: stretchedDur, speed: nextSpeed }, false)
        return
      }
      const maxDur =
        asset && (clip.type === 'video' || clip.type === 'audio')
          ? Math.max(0.1, (maxSource - orig.inPoint) / Math.max(0.01, clip.speed))
          : 3600
      let dur = clamp(orig.duration + dx, 0.1, maxDur)
      if (snapEnabled) {
        const snapped = snapTo(orig.start + dur, targets, threshold)
        dur = clamp(snapped - orig.start, 0.1, maxDur)
      }
      if (activeTool === 'ripple') {
        state.rippleTrimClip(clip.id, 'right', orig.start + dur, false)
        return
      }
      state.updateClip(clip.id, { duration: dur }, false)
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      document.body.classList.remove('is-dragging')
      setSnapLine(null)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    document.body.classList.add('is-dragging')
  }, [])

  const onLanePointerDown = (e: React.PointerEvent, _track: Track) => {
    if (e.button !== 0) return
    const st = useEditor.getState()
    st.setPlaying(false)
    const lanesEl = (e.currentTarget as HTMLElement).parentElement
    if (!lanesEl) return
    const rect = lanesEl.getBoundingClientRect()
    const startX = e.clientX - rect.left
    const startY = e.clientY - rect.top
    st.setPlayhead(startX / st.zoom)
    if (st.tool === 'razor') return
    const additive = e.shiftKey
    if (!additive) st.clearSelection()

    let moved = false
    let lastX = startX
    let lastY = startY

    const onMove = (ev: PointerEvent) => {
      const x = ev.clientX - rect.left
      const y = ev.clientY - rect.top
      if (!moved && Math.hypot(x - startX, y - startY) < 4) return
      moved = true
      lastX = x
      lastY = y
      setMarquee({
        left: Math.min(startX, x),
        top: Math.min(startY, y),
        width: Math.abs(x - startX),
        height: Math.abs(y - startY),
      })
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      setMarquee(null)
      if (!moved) return
      const state = useEditor.getState()
      const t1 = Math.min(startX, lastX) / state.zoom
      const t2 = Math.max(startX, lastX) / state.zoom
      const y1 = Math.min(startY, lastY)
      const y2 = Math.max(startY, lastY)
      const trackIds = new Set<string>()
      for (const el of document.querySelectorAll<HTMLElement>('[data-lane]')) {
        const r = el.getBoundingClientRect()
        const top = r.top - rect.top
        const bottom = r.bottom - rect.top
        if (bottom >= y1 && top <= y2 && el.dataset.lane) trackIds.add(el.dataset.lane)
      }
      const hit = state.project.clips
        .filter((c) => trackIds.has(c.trackId) && c.start < t2 && c.start + c.duration > t1)
        .map((c) => c.id)
      const ids = additive ? Array.from(new Set([...state.selected, ...hit])) : hit
      state.setSelection(ids)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const onClipContextMenu = (e: React.MouseEvent, clip: Clip) => {
    e.preventDefault()
    e.stopPropagation()
    const st = useEditor.getState()
    if (!st.selected.includes(clip.id)) st.selectClip(clip.id)
    setMenu({ x: e.clientX, y: e.clientY, clipId: clip.id })
  }

  const onRulerPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const apply = (clientX: number) => {
      useEditor.getState().setPlayhead((clientX - rect.left) / zoom)
    }
    useEditor.getState().setPlaying(false)
    apply(e.clientX)
    const move = (ev: PointerEvent) => apply(ev.clientX)
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const onDropLane = (e: React.DragEvent, track: Track) => {
    const assetId = e.dataTransfer.getData('application/x-kurgu-asset')
    // Dosya bırakıldıysa üstteki genel içe aktarma katmanına bırak.
    if (!assetId) return
    e.preventDefault()
    const st = useEditor.getState()
    if (track.locked) {
      st.notify('Kanal kilitli')
      return
    }
    const asset = st.assets.find((a) => a.id === assetId)
    if (!asset) return
    const needed = asset.kind === 'audio' ? 'audio' : 'video'
    if (track.type !== needed) {
      st.notify('Bu klip bu kanala bırakılamaz')
      return
    }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    st.addAssetToTimeline(assetId, track.id, Math.max(0, (e.clientX - rect.left) / zoom))
  }

  const fitZoom = () => {
    const el = scrollRef.current
    if (!el) return
    const z = clamp((el.clientWidth - 40) / Math.max(1, duration + 1), 2, 600)
    useEditor.getState().setZoom(z)
    el.scrollLeft = 0
  }

  const sequences = project.sequences && project.sequences.length
    ? project.sequences
    : [{ id: project.activeSequenceId || 'seq_1', name: 'Sekans 1' }]
  const activeSeqId = project.activeSequenceId || sequences[0]?.id

  return (
    <div
      data-panel="timeline"
      className={`timeline ${tool === 'razor' ? 'razor-mode' : ''} ${tool === 'slip' ? 'slip-mode' : ''}`}
    >
      <div className="seq-bar">
        <div className="seq-tabs">
          {sequences.map((seq) => {
            const active = seq.id === activeSeqId
            const editing = editingSeqId === seq.id
            return (
              <div key={seq.id} className={`seq-tab ${active ? 'active' : ''}`}>
                {editing ? (
                  <input
                    className="seq-rename-input"
                    value={editingSeqName}
                    autoFocus
                    onChange={(e) => setEditingSeqName(e.target.value)}
                    onBlur={() => {
                      useEditor.getState().renameSequence(seq.id, editingSeqName)
                      setEditingSeqId(null)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        useEditor.getState().renameSequence(seq.id, editingSeqName)
                        setEditingSeqId(null)
                      } else if (e.key === 'Escape') {
                        setEditingSeqId(null)
                      }
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    className="seq-tab-btn"
                    onClick={() => useEditor.getState().switchSequence(seq.id)}
                    onDoubleClick={() => {
                      setEditingSeqId(seq.id)
                      setEditingSeqName(seq.name)
                    }}
                    title="Sekansa geç · Yeniden adlandırmak için çift tıkla"
                  >
                    {seq.name}
                  </button>
                )}
                <button
                  type="button"
                  className="seq-tab-act"
                  title="Sekansı çoğalt"
                  onClick={(e) => {
                    e.stopPropagation()
                    useEditor.getState().duplicateSequence(seq.id)
                  }}
                >
                  <Copy size={10} />
                </button>
                {sequences.length > 1 ? (
                  <button
                    type="button"
                    className="seq-tab-act danger"
                    title="Sekansı sil"
                    onClick={(e) => {
                      e.stopPropagation()
                      useEditor.getState().deleteSequence(seq.id)
                    }}
                  >
                    ×
                  </button>
                ) : null}
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className="seq-add-btn"
          onClick={() => useEditor.getState().addSequence()}
          title="Yeni sekans oluştur"
        >
          <Plus size={12} /> Yeni Sekans
        </button>
      </div>
      <div className="tl-toolbar">
        <div className="tl-tools">
          <div className="tool-switch">
            <button
              type="button"
              className={tool === 'select' ? 'active' : ''}
              title="Seçim aracı (V)"
              onClick={() => useEditor.getState().setTool('select')}
            >
              <MousePointer2 size={15} />
            </button>
            <button
              type="button"
              className={tool === 'razor' ? 'active' : ''}
              title="Jilet / kesme aracı (C)"
              onClick={() => useEditor.getState().setTool('razor')}
            >
              <Crosshair size={15} />
            </button>
            <button
              type="button"
              className={tool === 'ripple' ? 'active' : ''}
              title="Ripple kırpma aracı (B) — kırparken boşluğu kapatır"
              onClick={() => useEditor.getState().setTool('ripple')}
            >
              <ArrowLeftRight size={15} />
            </button>
            <button
              type="button"
              className={tool === 'slip' ? 'active' : ''}
              title="Slip aracı (Y) — klip yerini koruyarak iç kareleri kaydırır"
              onClick={() => useEditor.getState().setTool('slip')}
            >
              <MoveHorizontal size={15} />
            </button>
            <button
              type="button"
              className={tool === 'stretch' ? 'active' : ''}
              title="Rate Stretch aracı (R) — sağ kenarı sürükleyerek hız/süreyi ayarlar"
              onClick={() => useEditor.getState().setTool('stretch')}
            >
              <Gauge size={15} />
            </button>
          </div>
          <span className="tl-sep" />
          <IconButton
            label={recording ? `Kaydı durdur (${recSec}s)` : 'Seslendirme'}
            title={recording ? `Seslendirme kaydını durdur (${recSec} sn)` : 'Mikrofonla doğrudan seslendirme kaydet'}
            active={recording}
            onClick={() => void toggleVoiceover()}
          >
            {recording ? <Square size={13} fill="currentColor" /> : <Mic size={14} />}
          </IconButton>
          <span className="tl-sep" />
          <IconButton
            label="Giriş (I)"
            title="Giriş noktası işaretle (I)"
            active={project.inPoint !== null && project.inPoint !== undefined}
            onClick={() => {
              const st = useEditor.getState()
              st.setInPoint(st.playing ? getLiveTime() : st.playhead)
            }}
          >
            <span className="io-key">I</span>
          </IconButton>
          <IconButton
            label="Çıkış (O)"
            title="Çıkış noktası işaretle (O)"
            active={project.outPoint !== null && project.outPoint !== undefined}
            onClick={() => {
              const st = useEditor.getState()
              st.setOutPoint(st.playing ? getLiveTime() : st.playhead)
            }}
          >
            <span className="io-key">O</span>
          </IconButton>
          <IconButton
            label="İşaretçi (M)"
            title="Zaman işaretçisi ekle (M)"
            onClick={() => useEditor.getState().addMarker()}
          >
            <Bookmark size={14} />
          </IconButton>
          <IconButton
            label="Ritim İşaretle"
            title="Beat Sync — seçili sesteki ritimleri otomatik işaretle"
            onClick={() => void useEditor.getState().detectBeatsForSelected()}
          >
            <Activity size={14} />
          </IconButton>
          <span className="tl-sep" />
          <IconButton label="Geri al" title="Geri al (Ctrl+Z)" onClick={() => useEditor.getState().undo()}>
            <Undo2 size={15} />
          </IconButton>
          <IconButton label="Yinele" title="Yinele (Ctrl+Shift+Z)" onClick={() => useEditor.getState().redo()}>
            <Redo2 size={15} />
          </IconButton>
          <span className="tl-sep" />
          <IconButton
            label="Böl"
            title="İmleçte böl (S)"
            onClick={() => useEditor.getState().splitAtPlayhead()}
          >
            <Scissors size={15} />
          </IconButton>
          <IconButton
            label="Sesi ayır"
            title="Seçili video klibinin sesini ayrı ses kanalına ayır"
            onClick={() => {
              const st = useEditor.getState()
              const vid =
                st.project.clips.find((c) => st.selected.includes(c.id) && c.type === 'video') ??
                st.project.clips.find((c) => c.type === 'video')
              if (!vid) {
                st.notify('Ses ayrılacak video klibi seç')
                return
              }
              st.detachAudio(vid.id)
            }}
          >
            <Volume2 size={15} />
          </IconButton>
          <IconButton
            label="Çoğalt"
            title="Çoğalt (Ctrl+D)"
            onClick={() => useEditor.getState().duplicateSelected()}
          >
            <Copy size={15} />
          </IconButton>
          <IconButton
            label="Yapıştır"
            title="Yapıştır (Ctrl+V)"
            onClick={() => useEditor.getState().pasteClipboard()}
          >
            <ClipboardPaste size={15} />
          </IconButton>
          <IconButton
            label="Ripple sil"
            title="Sil — boşluğu kapat (Del)"
            onClick={() => useEditor.getState().rippleDeleteSelected()}
          >
            <Eraser size={15} />
          </IconButton>
          <IconButton
            label="Sil"
            title="Sil — boşluk kalır (Shift+Del)"
            danger
            onClick={() => useEditor.getState().deleteSelected()}
          >
            <Trash2 size={15} />
          </IconButton>
          <IconButton
            label="Metin ekle"
            title="Metin ekle (T)"
            onClick={() => useEditor.getState().addTextClip()}
          >
            <Type size={15} />
          </IconButton>
          <IconButton
            label="Ayar Katmanı"
            title="Ayar Katmanı"
            onClick={() => useEditor.getState().addAdjustmentClip()}
          >
            <Layers size={14} />
          </IconButton>
          <span className="tl-sep" />
          <div className="add-track-wrap">
            <IconButton
              label="Kanal ekle"
              title="Kanal ekle"
              active={addOpen}
              onClick={() => setAddOpen((v) => !v)}
            >
              <Layers size={15} />
            </IconButton>
            {addOpen ? (
              <div className="add-track-menu">
                <button
                  type="button"
                  onClick={() => {
                    useEditor.getState().addTrack('video')
                    setAddOpen(false)
                  }}
                >
                  <Film size={13} /> Video kanalı
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useEditor.getState().addTrack('text')
                    setAddOpen(false)
                  }}
                >
                  <Type size={13} /> Yazı kanalı
                </button>
                <button
                  type="button"
                  onClick={() => {
                    useEditor.getState().addTrack('audio')
                    setAddOpen(false)
                  }}
                >
                  <Music size={13} /> Ses kanalı
                </button>
              </div>
            ) : null}
          </div>
          <IconButton
            label="Yapışmayı aç/kapat"
            title="Yapışma"
            active={snap}
            onClick={() => useEditor.getState().toggleSnap()}
          >
            <Magnet size={15} />
          </IconButton>
        </div>

        <div className="tl-zoom">
          <span className="tl-tool-hint">
            {tool === 'razor' ? (
              <>
                <Crosshair size={12} /> Jilet: klip üzerine tıkla
              </>
            ) : tool === 'ripple' ? (
              <>
                <ArrowLeftRight size={12} /> Ripple: kenardan kırp (otomatik kaydır)
              </>
            ) : tool === 'slip' ? (
              <>
                <MoveHorizontal size={12} /> Slip: klibin iç karelerini kaydır
              </>
            ) : tool === 'stretch' ? (
              <>
                <Gauge size={12} /> Rate Stretch: sağ kenardan hızı ayarla
              </>
            ) : (
              <>
                <MousePointer2 size={12} /> Seçim
              </>
            )}
          </span>
          <span className="tl-duration">{formatTime(duration)}</span>
          <IconButton label="Uzaklaştır" onClick={() => useEditor.getState().setZoom(zoom * 0.8)}>
            <ZoomOut size={15} />
          </IconButton>
          <input
            type="range"
            min={2}
            max={600}
            step={1}
            value={Math.min(600, zoom)}
            onChange={(e) => useEditor.getState().setZoom(parseFloat(e.target.value))}
            aria-label="Zaman çizelgesi yakınlaştırma"
          />
          <IconButton label="Yakınlaştır" onClick={() => useEditor.getState().setZoom(zoom * 1.25)}>
            <ZoomIn size={15} />
          </IconButton>
          <IconButton label="Sığdır" onClick={fitZoom}>
            <Maximize size={15} />
          </IconButton>
        </div>
      </div>

      <div className="tl-body">
        <div className="tl-headers">
          <div className="tl-corner" />
          {project.tracks.map((t) => (
            <TrackHead key={t.id} track={t} />
          ))}
        </div>

        <div className="tl-scroll" ref={scrollRef}>
          <div className="tl-content" style={{ width: contentW }}>
            <div className="tl-ruler" onPointerDown={onRulerPointerDown}>
              {typeof project.inPoint === 'number' || typeof project.outPoint === 'number' ? (
                <div
                  className="tl-inout-range"
                  style={{
                    left: (project.inPoint ?? 0) * zoom,
                    width: Math.max(
                      4,
                      ((project.outPoint ?? Math.max(duration, (project.inPoint ?? 0) + 1)) -
                        (project.inPoint ?? 0)) *
                        zoom,
                    ),
                  }}
                  title="Giriş / Çıkış Çalışma Alanı (Alt+X ile temizle)"
                />
              ) : null}
              {ticks
                .filter((t) => t * zoom >= viewSpan.left - 120 && t * zoom <= viewSpan.right + 120)
                .map((t) => (
                  <div key={t} className="tick" style={{ left: t * zoom }}>
                    <span>{formatTime(t)}</span>
                  </div>
                ))}
              {(project.markers ?? []).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="tl-marker"
                  style={{ left: m.time * zoom, '--marker-color': m.color } as React.CSSProperties}
                  title={`${m.label} (${formatTime(m.time)}) — gitmek için tıkla, silmek için sağ tıkla`}
                  onPointerDown={(ev) => {
                    ev.stopPropagation()
                    if (ev.button === 2) {
                      useEditor.getState().removeMarker(m.id)
                    } else {
                      useEditor.getState().setPlayhead(m.time)
                    }
                  }}
                  onDoubleClick={(ev) => {
                    ev.stopPropagation()
                    useEditor.getState().removeMarker(m.id)
                  }}
                  onContextMenu={(ev) => {
                    ev.preventDefault()
                    ev.stopPropagation()
                    useEditor.getState().removeMarker(m.id)
                  }}
                />
              ))}
            </div>

            <div className="tl-lanes">
              {project.tracks.map((track) => (
                <div
                  key={track.id}
                  data-lane={track.id}
                  className={`lane ${track.type} ${track.locked ? 'locked' : ''}`}
                  style={{ height: ROW_H }}
                  onPointerDown={(e) => onLanePointerDown(e, track)}
                  onContextMenu={(e) => e.preventDefault()}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('application/x-kurgu-asset')) {
                      e.preventDefault()
                      e.dataTransfer.dropEffect = 'copy'
                    }
                  }}
                  onDrop={(e) => onDropLane(e, track)}
                >
                  {(clipsByTrack.get(track.id) ?? [])
                    .filter((clip) => {
                      if (selectedSet.has(clip.id)) return true
                      const cLeft = clip.start * zoom
                      const cRight = cLeft + clip.duration * zoom
                      return cRight >= viewSpan.left - 300 && cLeft <= viewSpan.right + 300
                    })
                    .map((clip) => (
                    <ClipBlock
                      key={clip.id}
                      clip={clip}
                      asset={clip.assetId ? assetMap.get(clip.assetId) : undefined}
                      selected={selectedSet.has(clip.id)}
                      zoom={zoom}
                      onDown={beginDrag}
                      onContext={onClipContextMenu}
                    />
                  ))}
                </div>
              ))}
              {snapLine !== null ? (
                <div className="snap-line" style={{ left: snapLine * zoom }} aria-hidden />
              ) : null}
              {marquee ? (
                <div
                  className="marquee"
                  style={{ left: marquee.left, top: marquee.top, width: marquee.width, height: marquee.height }}
                  aria-hidden
                />
              ) : null}
            </div>

            <div className="playhead" ref={playheadRef}>
              <div className="playhead-head" />
              <span className="playhead-time" ref={playheadTimeRef} />
            </div>
          </div>
        </div>
      </div>

      {menu ? (
        <div
          className="clip-menu"
          style={{ left: menu.x, top: menu.y }}
          onPointerDown={(e) => e.stopPropagation()}
          role="menu"
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().splitAtPlayhead()
              setMenu(null)
            }}
          >
            <Scissors size={14} /> İmleçte böl
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().copySelected()
              setMenu(null)
            }}
          >
            <Copy size={14} /> Kopyala
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().duplicateSelected()
              setMenu(null)
            }}
          >
            <Copy size={14} /> Çoğalt
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().pasteClipboard()
              setMenu(null)
            }}
          >
            <ClipboardPaste size={14} /> Yapıştır
          </button>
          <span className="clip-menu-sep" />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().groupSelected()
              setMenu(null)
            }}
          >
            <Layers size={14} /> Grupla (Ctrl+G)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().ungroupSelected()
              setMenu(null)
            }}
          >
            <Layers size={14} /> Grubu Çöz
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().detachAudio(menu.clipId)
              setMenu(null)
            }}
          >
            <Volume2 size={14} /> Sesi videodan ayır
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().applyJLCut(menu.clipId, 'j', 0.5)
              setMenu(null)
            }}
          >
            <ArrowLeftRight size={14} /> J-Cut uygula (0.5s)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().applyJLCut(menu.clipId, 'l', 0.5)
              setMenu(null)
            }}
          >
            <ArrowLeftRight size={14} /> L-Cut uygula (0.5s)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              void useEditor.getState().freezeFrameAtPlayhead(2)
              setMenu(null)
            }}
          >
            <Film size={14} /> Kare dondur (2 sn)
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().setSelection([menu.clipId])
              void useEditor.getState().detectScenesForSelected('split')
              setMenu(null)
            }}
          >
            <Scissors size={14} /> Sahneleri otomatik böl
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              useEditor.getState().rippleDeleteSelected()
              setMenu(null)
            }}
          >
            <Eraser size={14} /> Ripple sil
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger"
            onClick={() => {
              useEditor.getState().deleteSelected()
              setMenu(null)
            }}
          >
            <Trash2 size={14} /> Sil
          </button>
        </div>
      ) : null}
    </div>
  )
}
