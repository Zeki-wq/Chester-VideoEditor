import { useCallback, useEffect, useRef, useState } from 'react'
import { Pause, Play, SkipBack, SkipForward, Maximize2, Grid3X3, Scan } from 'lucide-react'
import { useEditor, type PreviewScale } from '../store'
import { projectDuration } from '../types'
import { MediaStore, Renderer, playMediaAt, syncMediaAt } from '../lib/renderer'
import { emitLiveTime } from '../lib/playbackBus'
import { AudioEngine } from '../lib/audio'
import { clamp, formatTime } from '../lib/time'
import { IconButton } from './ui'
import { AudioMeter } from './AudioMeter'

const PREVIEW_SCALES: Array<{ value: PreviewScale; label: string }> = [
  { value: 1, label: 'Tam' },
  { value: 0.5, label: '1/2' },
  { value: 0.25, label: '1/4' },
]

export function Preview() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mediaRef = useRef<MediaStore | null>(null)
  const rendererRef = useRef<Renderer | null>(null)
  const audioRef = useRef<AudioEngine | null>(null)
  const timeLabelRef = useRef<HTMLElement>(null)
  const liveTimeRef = useRef(0)
  const drawToken = useRef(0)
  const [guides, setGuides] = useState(false)
  const [safe, setSafe] = useState(false)
  const dragRef = useRef<{ startX: number; startY: number; x: number; y: number; id: string; w: number; h: number } | null>(null)

  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const playing = useEditor((s) => s.playing)
  const playbackRate = useEditor((s) => s.playbackRate)
  const playhead = useEditor((s) => s.playhead)
  const selected = useEditor((s) => s.selected)
  const hoverPreview = useEditor((s) => s.hoverPreview)
  const previewScale = useEditor((s) => s.previewScale)
  const setPreviewScale = useEditor((s) => s.setPreviewScale)

  const duration = projectDuration(project)

  useEffect(() => {
    if (!canvasRef.current) return
    const media = new MediaStore()
    const renderer = new Renderer(canvasRef.current)
    const audio = new AudioEngine()
    mediaRef.current = media
    rendererRef.current = renderer
    audioRef.current = audio
    return () => {
      media.dispose()
      audio.stop()
    }
  }, [])

  useEffect(() => {
    mediaRef.current?.ensureAll(assets)
  }, [assets])

  useEffect(() => {
    const c = canvasRef.current
    if (!c) return
    const scaledW = Math.max(2, Math.round(project.width * previewScale))
    const scaledH = Math.max(2, Math.round(project.height * previewScale))
    c.width = scaledW
    c.height = scaledH
    rendererRef.current?.resize(scaledW, scaledH)
  }, [project.width, project.height, previewScale])

  const drawStatic = useCallback(async () => {
    const media = mediaRef.current
    const renderer = rendererRef.current
    if (!media || !renderer) return
    const token = ++drawToken.current
    const st = useEditor.getState()
    await media.whenReady(st.assets)
    await syncMediaAt(media, st.project, st.assets, st.playhead)
    if (token !== drawToken.current) return
    renderer.draw(st.project, st.assets, media, st.playhead, {
      hoverPreview: st.hoverPreview,
      selectedClipIds: st.selected,
    })
  }, [])

  useEffect(() => {
    if (playing) return
    void drawStatic()
  }, [playing, playhead, project, assets, hoverPreview, selected, previewScale, drawStatic])

  useEffect(() => {
    const audio = audioRef.current
    if (!playing) {
      audio?.stop()
      return
    }
    const start = useEditor.getState()
    let lastSyncedStorePlayhead = start.playhead
    liveTimeRef.current = start.playhead
    emitLiveTime(start.playhead)

    let raf = 0
    let last = 0
    let cancelled = false
    let reachedEnd = false
    const loop = () => {
      const st = useEditor.getState()
      if (!st.playing) return
      if (st.playhead !== lastSyncedStorePlayhead) {
        liveTimeRef.current = st.playhead
        lastSyncedStorePlayhead = st.playhead
      }
      const now = performance.now()
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      const total = projectDuration(st.project)
      const rate = st.playbackRate || 1
      const t = liveTimeRef.current + dt * rate
      if (t >= total || t <= 0) {
        const endT = t <= 0 ? 0 : total
        reachedEnd = true
        liveTimeRef.current = endT
        if (timeLabelRef.current) {
          timeLabelRef.current.textContent = formatTime(endT, true, st.project.fps)
        }
        emitLiveTime(endT)
        st.setPlayhead(endT)
        st.setPlaying(false)
        return
      }
      liveTimeRef.current = t
      emitLiveTime(t)
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = formatTime(t, true, st.project.fps)
      }
      const media = mediaRef.current
      const renderer = rendererRef.current
      if (media && renderer) {
        playMediaAt(media, st.project, st.assets, t)
        renderer.draw(st.project, st.assets, media, t, {
          hoverPreview: st.hoverPreview,
          selectedClipIds: st.selected,
        })
      }
      raf = requestAnimationFrame(loop)
    }

    // Ses hazır olana kadar saati başlatma: ses/görüntü senkronu korunur.
    void (async () => {
      if ((start.playbackRate || 1) === 1) {
        await audio?.play(start.project, start.assets, start.playhead)
      }
      if (cancelled) return
      last = performance.now()
      raf = requestAnimationFrame(loop)
    })()

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      audio?.stop()
      const st = useEditor.getState()
      if (!reachedEnd && st.playhead === lastSyncedStorePlayhead && liveTimeRef.current !== lastSyncedStorePlayhead) {
        st.setPlayhead(liveTimeRef.current)
      }
    }
  }, [playing])

  useEffect(() => {
    if (!playing) return
    const audio = audioRef.current
    if (!audio) return
    if (playbackRate !== 1) {
      audio.stop()
    } else {
      const st = useEditor.getState()
      void audio.play(st.project, st.assets, liveTimeRef.current)
    }
  }, [playing, playbackRate])

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = useEditor.getState()
    if (st.selected.length !== 1) return
    const clip = st.project.clips.find((c) => c.id === st.selected[0])
    if (!clip || clip.type === 'audio') return
    const rect = canvasRef.current!.getBoundingClientRect()
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      x: clip.x,
      y: clip.y,
      id: clip.id,
      w: rect.width,
      h: rect.height,
    }
    st.pushHistory(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current
    if (!d) return
    const dx = (e.clientX - d.startX) / d.w
    const dy = (e.clientY - d.startY) / d.h
    useEditor.getState().updateClip(d.id, { x: clamp(d.x + dx, -2, 2), y: clamp(d.y + dy, -2, 2) }, false)
  }

  const onCanvasPointerUp = () => {
    dragRef.current = null
  }

  const hasClips = project.clips.length > 0

  return (
    <div className="preview-panel" data-panel="preview">
      <div className="preview-stage">
        <div className="preview-tools">
          <IconButton
            label="Üçler kuralı"
            title="Üçler kuralı ızgarası"
            active={guides}
            onClick={() => setGuides((v) => !v)}
          >
            <Grid3X3 size={15} />
          </IconButton>
          <IconButton
            label="Güvenli alan"
            title="Güvenli alan ve merkez"
            active={safe}
            onClick={() => setSafe((v) => !v)}
          >
            <Scan size={15} />
          </IconButton>
        </div>
        <div className="preview-frame" style={{ aspectRatio: `${project.width} / ${project.height}` }}>
          <canvas
            ref={canvasRef}
            className={selected.length === 1 ? 'interactive' : ''}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
          />
          {guides ? <div className="guide-thirds" aria-hidden /> : null}
          {safe ? <div className="guide-safe" aria-hidden /> : null}
          {hoverPreview ? (
            <div className="hover-preview-pill" aria-live="polite">
              Önizleme
            </div>
          ) : null}
          {playing && playbackRate !== 1 ? (
            <div className="shuttle-badge" aria-live="polite">
              {playbackRate > 0 ? `${playbackRate}× İleri` : `${Math.abs(playbackRate)}× Geri`}
            </div>
          ) : null}
          {!hasClips ? (
            <div className="preview-empty">
              <div className="empty-badge">Başlamak için</div>
              <h2>Videonu buraya sürükle</h2>
              <p>veya sol panelden “İçe Aktar” ile dosya seç</p>
              <div className="empty-hints">
                <span>MP4 · MOV · WEBM</span>
                <span>MP3 · WAV</span>
                <span>PNG · JPG</span>
              </div>
            </div>
          ) : null}
        </div>
        <AudioMeter engineRef={audioRef} playing={playing} />
      </div>

      <div className="transport">
        <div className="transport-left">
          <IconButton label="Başa dön" onClick={() => useEditor.getState().setPlayhead(0)}>
            <SkipBack size={16} />
          </IconButton>
          <IconButton label="Önceki kare" onClick={() => useEditor.getState().stepFrames(-1)}>
            <span className="frame-step">−1</span>
          </IconButton>
          <button
            type="button"
            className="play-btn"
            onClick={() => useEditor.getState().togglePlay()}
            aria-label={playing ? 'Duraklat' : 'Oynat'}
          >
            {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
          <IconButton label="Sonraki kare" onClick={() => useEditor.getState().stepFrames(1)}>
            <span className="frame-step">+1</span>
          </IconButton>
          <IconButton label="Sona git" onClick={() => useEditor.getState().setPlayhead(duration)}>
            <SkipForward size={16} />
          </IconButton>
        </div>

        <div className="transport-time">
          <strong ref={timeLabelRef}>{formatTime(playhead, true, project.fps)}</strong>
          <span>/</span>
          <span>{formatTime(duration, true, project.fps)}</span>
        </div>

        <div className="transport-right">
          <div className="preview-scale-group" role="group" aria-label="Önizleme Kalitesi" title="Önizleme Kalitesi">
            {PREVIEW_SCALES.map((opt) => (
              <button
                key={opt.value}
                type="button"
                className={previewScale === opt.value ? 'active' : ''}
                onClick={() => setPreviewScale(opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <span className="res-badge">
            {project.width}×{project.height} · {project.fps} fps
          </span>
          <IconButton
            label="Önizlemeyi sığdır"
            onClick={() => {
              const el = canvasRef.current?.parentElement
              if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
            }}
          >
            <Maximize2 size={15} />
          </IconButton>
        </div>
      </div>
    </div>
  )
}
