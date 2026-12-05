import { useEffect, useRef, useState } from 'react'
import { Film, Music, Pause, Play, Plus, Image as ImageIcon } from 'lucide-react'
import { useEditor } from '../store'
import { clamp, formatTime } from '../lib/time'

export function SourceMonitor() {
  const sourceAssetId = useEditor((s) => s.sourceAssetId)
  const sourceIn = useEditor((s) => s.sourceIn)
  const sourceOut = useEditor((s) => s.sourceOut)
  const assets = useEditor((s) => s.assets)
  const asset = assets.find((a) => a.id === sourceAssetId) ?? null

  const videoRef = useRef<HTMLVideoElement>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)

  const duration = asset ? (asset.kind === 'image' ? 5 : Math.max(0.2, asset.duration || 5)) : 0
  const srcUrl = asset ? asset.proxyUrl || asset.url : ''

  useEffect(() => {
    setPlaying(false)
    setTime(sourceIn)
    const el = videoRef.current ?? audioRef.current
    if (el && Number.isFinite(sourceIn)) {
      try {
        el.currentTime = sourceIn
      } catch {}
    }
  }, [sourceAssetId])

  const seekTo = (t: number) => {
    const clamped = clamp(t, 0, Math.max(0.01, duration))
    setTime(clamped)
    const el = videoRef.current ?? audioRef.current
    if (el) {
      try {
        el.currentTime = clamped
      } catch {}
    }
  }

  const togglePlay = () => {
    const el = videoRef.current ?? audioRef.current
    if (!el) return
    if (el.paused) {
      if (el.currentTime < sourceIn || el.currentTime >= sourceOut) {
        try {
          el.currentTime = sourceIn
        } catch {}
      }
      void el.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    } else {
      el.pause()
      setPlaying(false)
    }
  }

  const onTimeUpdate = () => {
    const el = videoRef.current ?? audioRef.current
    if (!el) return
    const t = el.currentTime
    setTime(t)
    if (playing && t >= sourceOut && sourceOut > sourceIn) {
      el.pause()
      setPlaying(false)
    }
  }

  if (!asset) {
    return (
      <div className="drawer-empty">
        <Film size={24} />
        <strong>Kaynak seçili değil</strong>
        <span>Medya panelinden bir dosyaya çift tıkla veya monitör simgesine bas.</span>
      </div>
    )
  }

  const inPct = duration > 0 ? (sourceIn / duration) * 100 : 0
  const outPct = duration > 0 ? (sourceOut / duration) * 100 : 100
  const curPct = duration > 0 ? clamp((time / duration) * 100, 0, 100) : 0

  return (
    <div className="source-monitor">
      <div className="source-head">
        <span className="source-title" title={asset.name}>
          {asset.name}
        </span>
        <span className="source-meta">
          {asset.width ? `${asset.width}×${asset.height} · ` : ''}
          {formatTime(duration)}
        </span>
      </div>

      <div className="source-stage">
        {asset.kind === 'video' ? (
          <video
            ref={videoRef}
            src={srcUrl}
            playsInline
            onTimeUpdate={onTimeUpdate}
            onEnded={() => setPlaying(false)}
            onClick={togglePlay}
          />
        ) : asset.kind === 'audio' ? (
          <div className="source-audio-box" onClick={togglePlay}>
            <Music size={34} />
            <span>{asset.name}</span>
            <audio ref={audioRef} src={srcUrl} onTimeUpdate={onTimeUpdate} onEnded={() => setPlaying(false)} />
          </div>
        ) : (
          <div className="source-img-box">
            {srcUrl ? <img src={srcUrl} alt={asset.name} /> : <ImageIcon size={32} />}
          </div>
        )}
      </div>

      <div
        className="source-scrub"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1)
          seekTo(ratio * duration)
        }}
        title="Atlamak için tıkla"
      >
        <div
          className="source-range"
          style={{ left: `${inPct}%`, width: `${Math.max(1, outPct - inPct)}%` }}
        />
        <div className="source-cursor" style={{ left: `${curPct}%` }} />
      </div>

      <div className="source-controls">
        <button
          type="button"
          className="drawer-btn icon"
          onClick={togglePlay}
          disabled={asset.kind === 'image'}
          title={playing ? 'Duraklat' : 'Oynat'}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <span className="source-tc">{formatTime(time)}</span>
        <div className="source-io-btns">
          <button
            type="button"
            className="drawer-btn"
            onClick={() => useEditor.getState().setSourceIn(time)}
            title="Giriş noktası (In)"
          >
            I · {formatTime(sourceIn)}
          </button>
          <button
            type="button"
            className="drawer-btn"
            onClick={() => useEditor.getState().setSourceOut(time)}
            title="Çıkış noktası (Out)"
          >
            O · {formatTime(sourceOut)}
          </button>
        </div>
      </div>

      <button
        type="button"
        className="drawer-primary"
        onClick={() => useEditor.getState().insertSourceToTimeline()}
      >
        <Plus size={14} />
        Zaman Çizelgesine Ekle ({Math.max(0.1, sourceOut - sourceIn).toFixed(1)} sn)
      </button>
    </div>
  )
}
