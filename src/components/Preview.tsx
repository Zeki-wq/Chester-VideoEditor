import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Camera,
  Columns2,
  Focus,
  Grid3X3,
  Maximize,
  Maximize2,
  Minimize,
  Pause,
  Play,
  Scan,
  SkipBack,
  SkipForward,
  Smartphone,
  Snowflake,
} from 'lucide-react'
import { useEditor, type PreviewScale } from '../store'
import { projectDuration } from '../types'
import { MediaStore, Renderer, playMediaAt, syncMediaAt } from '../lib/renderer'
import { emitLiveTime } from '../lib/playbackBus'
import { AudioEngine } from '../lib/audio'
import { clamp, formatTime } from '../lib/time'
import { IconButton } from './ui'
import { AudioMeter } from './AudioMeter'
import { MasterVolume } from './MasterVolume'

type SocialOverlay = 'none' | 'tiktok' | 'reels' | 'shorts'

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
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [socialOverlay, setSocialOverlay] = useState<SocialOverlay>('none')
  const [compareEnabled, setCompareEnabled] = useState(false)
  const [compareSplit, setCompareSplit] = useState(0.5)
  const compareSplitRef = useRef<number | undefined>(undefined)
  compareSplitRef.current = compareEnabled ? compareSplit : undefined
  const [gizmoReadout, setGizmoReadout] = useState<string | null>(null)
  const dragRef = useRef<{
    mode: 'move' | 'scale' | 'rotate'
    startX: number
    startY: number
    centerX: number
    centerY: number
    startDist: number
    startAngle: number
    x: number
    y: number
    scale: number
    rotation: number
    id: string
    w: number
    h: number
  } | null>(null)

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
      compareSplit: compareSplitRef.current,
    })
  }, [])

  const lastScrubPlayheadRef = useRef<number | null>(null)

  useEffect(() => {
    if (playing) {
      lastScrubPlayheadRef.current = playhead
      return
    }
    void drawStatic()
    if (lastScrubPlayheadRef.current !== null && Math.abs(playhead - lastScrubPlayheadRef.current) > 0.008) {
      audioRef.current?.scrub(project, assets, playhead)
    }
    lastScrubPlayheadRef.current = playhead
  }, [playing, playhead, project, assets, hoverPreview, selected, previewScale, compareEnabled, compareSplit, drawStatic])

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
      const rate = st.playbackRate || 1
      if (st.playhead !== lastSyncedStorePlayhead) {
        const jumped = Math.abs(st.playhead - lastSyncedStorePlayhead) > 0.05
        liveTimeRef.current = st.playhead
        lastSyncedStorePlayhead = st.playhead
        if (jumped && rate === 1) {
          void audio?.play(st.project, st.assets, st.playhead)
        }
      }
      const now = performance.now()
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      const total = projectDuration(st.project)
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
        playMediaAt(media, st.project, st.assets, t, rate)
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

  const activeGizmoClip =
    !playing && selected.length === 1
      ? project.clips.find(
          (c) =>
            c.id === selected[0] &&
            (c.type === 'video' || c.type === 'image' || c.type === 'text') &&
            playhead >= c.start &&
            playhead < c.start + c.duration,
        )
      : undefined

  const startGizmoDrag = (e: React.PointerEvent, mode: 'move' | 'scale' | 'rotate') => {
    const clip = activeGizmoClip
    const canvas = canvasRef.current
    if (!clip || !canvas) return
    e.stopPropagation()
    e.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const centerX = rect.left + rect.width * (0.5 + clip.x)
    const centerY = rect.top + rect.height * (0.5 + clip.y)
    const startDist = Math.max(12, Math.hypot(e.clientX - centerX, e.clientY - centerY))
    const startAngle = Math.atan2(e.clientY - centerY, e.clientX - centerX)
    const st = useEditor.getState()
    st.pushHistory(true)
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      centerX,
      centerY,
      startDist,
      startAngle,
      x: clip.x,
      y: clip.y,
      scale: clip.scale,
      rotation: clip.rotation,
      id: clip.id,
      w: rect.width,
      h: rect.height,
    }
    const onMove = (ev: PointerEvent) => {
      const d = dragRef.current
      if (!d) return
      if (d.mode === 'move') {
        const dx = (ev.clientX - d.startX) / d.w
        const dy = (ev.clientY - d.startY) / d.h
        const nx = clamp(Number((d.x + dx).toFixed(4)), -2, 2)
        const ny = clamp(Number((d.y + dy).toFixed(4)), -2, 2)
        useEditor.getState().updateClip(d.id, { x: nx, y: ny }, false)
        setGizmoReadout(`X ${Math.round(nx * 100)}% · Y ${Math.round(ny * 100)}%`)
      } else if (d.mode === 'scale') {
        const dist = Math.max(8, Math.hypot(ev.clientX - d.centerX, ev.clientY - d.centerY))
        const nextScale = clamp(Number((d.scale * (dist / d.startDist)).toFixed(3)), 0.05, 8)
        useEditor.getState().updateClip(d.id, { scale: nextScale }, false)
        setGizmoReadout(`Ölçek ${Math.round(nextScale * 100)}%`)
      } else {
        const angle = Math.atan2(ev.clientY - d.centerY, ev.clientX - d.centerX)
        let deg = d.rotation + ((angle - d.startAngle) * 180) / Math.PI
        if (ev.shiftKey) deg = Math.round(deg / 15) * 15
        deg = Math.round(deg * 10) / 10
        useEditor.getState().updateClip(d.id, { rotation: deg }, false)
        setGizmoReadout(`Açı ${deg.toFixed(0)}°`)
      }
    }
    const onUp = () => {
      dragRef.current = null
      setGizmoReadout(null)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const onCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeGizmoClip) return
    startGizmoDrag(e, 'move')
  }

  const onCanvasPointerMove = () => {}
  const onCanvasPointerUp = () => {}

  const cycleSocialOverlay = () => {
    const order: SocialOverlay[] = ['none', 'tiktok', 'reels', 'shorts']
    setSocialOverlay((cur) => order[(order.indexOf(cur) + 1) % order.length])
  }

  const takeSnapshot = () => {
    const canvas = canvasRef.current
    if (!canvas || canvas.width < 2) {
      useEditor.getState().notify('Önizleme karesi hazır değil')
      return
    }
    const url = canvas.toDataURL('image/png')
    const a = document.createElement('a')
    const safeName = (project.name || 'chester').replace(/[\\/:*?"<>|]/g, '-').trim() || 'chester'
    a.href = url
    a.download = `${safeName}-kapak-${Math.round(playhead * 10)}.png`
    a.click()
    useEditor.getState().notify('Anlık kare / kapak PNG olarak indirildi')
  }

  const startCompareDrag = (e: React.PointerEvent) => {
    const canvas = canvasRef.current
    if (!canvas) return
    e.stopPropagation()
    e.preventDefault()
    const rect = canvas.getBoundingClientRect()
    const apply = (clientX: number) => {
      setCompareSplit(clamp((clientX - rect.left) / Math.max(1, rect.width), 0.05, 0.95))
    }
    apply(e.clientX)
    const onMove = (ev: PointerEvent) => apply(ev.clientX)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const fitPreview = () => {
    const el = canvasRef.current?.parentElement
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const toggleFullscreen = () => {
    const el = document.querySelector<HTMLElement>('.preview-panel')
    if (!el) return
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {})
    } else if (el.requestFullscreen) {
      void el.requestFullscreen().catch(() => {})
    }
  }

  const hasClips = project.clips.length > 0

  return (
    <div className="preview-panel ep-preview" data-panel="preview">
      <div className="preview-stage ep-preview-stage">
        <div className="preview-tools ep-viewer-bar" role="toolbar" aria-label="Görüntüleyici araçları">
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
          <IconButton
            label="Sosyal UI rehberi"
            title={`TikTok / Reels / Shorts arayüz rehberi (${socialOverlay === 'none' ? 'Kapalı' : socialOverlay.toUpperCase()})`}
            active={socialOverlay !== 'none'}
            onClick={cycleSocialOverlay}
          >
            <Smartphone size={15} />
          </IconButton>
          <span className="ep-viewer-sep" aria-hidden />
          <IconButton
            label="Öncesi / Sonrası"
            title="Renk & efekt öncesi / sonrası kıyaslama perdesi"
            active={compareEnabled}
            onClick={() => setCompareEnabled((v) => !v)}
          >
            <Columns2 size={15} />
          </IconButton>
          <IconButton
            label="Kare dondur"
            title="İmleçteki kareyi 2 sn dondur (Freeze Frame)"
            disabled={!hasClips}
            onClick={() => void useEditor.getState().freezeFrameAtPlayhead(2)}
          >
            <Snowflake size={15} />
          </IconButton>
          <IconButton
            label="Anlık fotoğraf / kapak"
            title="Mevcut kareyi yüksek çözünürlüklü PNG kapak olarak kaydet"
            disabled={!hasClips}
            onClick={takeSnapshot}
          >
            <Camera size={15} />
          </IconButton>
          <span className="ep-viewer-sep" aria-hidden />
          <IconButton label="Önizlemeyi sığdır" title="Önizlemeyi sığdır" onClick={fitPreview}>
            <Focus size={15} />
          </IconButton>
          <IconButton
            label={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            title={isFullscreen ? 'Tam ekrandan çık' : 'Tam ekran'}
            active={isFullscreen}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? <Minimize size={15} /> : <Maximize size={15} />}
          </IconButton>
        </div>
        <div className="preview-frame" style={{ aspectRatio: `${project.width} / ${project.height}` }}>
          <canvas
            ref={canvasRef}
            className={activeGizmoClip ? 'interactive' : ''}
            onPointerDown={onCanvasPointerDown}
            onPointerMove={onCanvasPointerMove}
            onPointerUp={onCanvasPointerUp}
            onPointerCancel={onCanvasPointerUp}
          />
          {activeGizmoClip ? (
            <div
              className="transform-gizmo"
              style={{
                left: `${(0.5 + activeGizmoClip.x) * 100}%`,
                top: `${(0.5 + activeGizmoClip.y) * 100}%`,
                width: `${clamp(activeGizmoClip.scale, 0.08, 4) * (activeGizmoClip.type === 'text' ? 56 : 86)}%`,
                height: `${clamp(activeGizmoClip.scale, 0.08, 4) * (activeGizmoClip.type === 'text' ? 24 : 86)}%`,
                transform: `translate(-50%, -50%) rotate(${activeGizmoClip.rotation}deg)`,
              }}
              onPointerDown={(e) => startGizmoDrag(e, 'move')}
            >
              <div
                className="gizmo-rotate-stem"
                aria-hidden
              />
              <button
                type="button"
                className="gizmo-handle rotate"
                aria-label="Döndür"
                title="Sürükleyerek döndür (Shift: 15° adım)"
                onPointerDown={(e) => startGizmoDrag(e, 'rotate')}
              />
              <button
                type="button"
                className="gizmo-handle tl"
                aria-label="Ölçekle"
                title="Sürükleyerek ölçekle"
                onPointerDown={(e) => startGizmoDrag(e, 'scale')}
              />
              <button
                type="button"
                className="gizmo-handle tr"
                aria-label="Ölçekle"
                title="Sürükleyerek ölçekle"
                onPointerDown={(e) => startGizmoDrag(e, 'scale')}
              />
              <button
                type="button"
                className="gizmo-handle bl"
                aria-label="Ölçekle"
                title="Sürükleyerek ölçekle"
                onPointerDown={(e) => startGizmoDrag(e, 'scale')}
              />
              <button
                type="button"
                className="gizmo-handle br"
                aria-label="Ölçekle"
                title="Sürükleyerek ölçekle"
                onPointerDown={(e) => startGizmoDrag(e, 'scale')}
              />
            </div>
          ) : null}
          {gizmoReadout ? <div className="gizmo-readout">{gizmoReadout}</div> : null}
          {compareEnabled ? (
            <div
              className="compare-divider"
              style={{ left: `${compareSplit * 100}%` }}
              onPointerDown={startCompareDrag}
              title="Öncesi / Sonrası çizgisini sürükle"
            >
              <span className="compare-tag left">Orijinal</span>
              <span className="compare-knob">⇄</span>
              <span className="compare-tag right">Düzenli</span>
            </div>
          ) : null}
          {socialOverlay !== 'none' ? (
            <div className={`social-safe-overlay ${socialOverlay}`} aria-hidden>
              <div className="social-safe-top">{socialOverlay.toUpperCase()} GÜVENLİ ALAN</div>
              <div className="social-safe-rail">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="social-safe-bottom">
                <div className="social-safe-line short" />
                <div className="social-safe-line long" />
              </div>
            </div>
          ) : null}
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
          <MasterVolume />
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
          <IconButton label="Önizlemeyi sığdır" title="Önizlemeyi sığdır" onClick={fitPreview}>
            <Maximize2 size={15} />
          </IconButton>
        </div>
      </div>
    </div>
  )
}
