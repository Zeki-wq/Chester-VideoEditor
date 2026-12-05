import { useMemo, useRef, useState } from 'react'
import { useEditor } from '../../store'
import type { Clip } from '../../types'
import {
  applyEasing,
  EASING_OPTIONS,
  evaluateKeyframes,
  type EasingKind,
  type Keyframe,
  type KeyframeProperty,
} from '../../lib/keyframes'
import { clamp } from '../../lib/time'

const PROPS: Array<{ prop: KeyframeProperty; label: string; min: number; max: number; fallback: (c: Clip) => number }> = [
  { prop: 'scale', label: 'Ölçek', min: 0.1, max: 3, fallback: (c) => c.scale },
  { prop: 'x', label: 'X Konum', min: -1, max: 1, fallback: (c) => c.x },
  { prop: 'y', label: 'Y Konum', min: -1, max: 1, fallback: (c) => c.y },
  { prop: 'rotation', label: 'Dönüş', min: -180, max: 180, fallback: (c) => c.rotation },
  { prop: 'opacity', label: 'Opaklık', min: 0, max: 1, fallback: (c) => c.opacity },
]

const W = 256
const H = 112
const PAD = 10

export function GraphEditor({ clip, localTime }: { clip: Clip; localTime: number }) {
  const [prop, setProp] = useState<KeyframeProperty>('scale')
  const [selectedKfId, setSelectedKfId] = useState<string | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const updateClip = useEditor((s) => s.updateClip)

  const meta = PROPS.find((p) => p.prop === prop) ?? PROPS[0]
  const rawFrames = clip.keyframes?.[prop] ?? []
  const frames = useMemo(() => [...rawFrames].sort((a, b) => a.time - b.time), [rawFrames])

  const dur = Math.max(0.1, clip.duration)
  const minVal = useMemo(() => {
    if (!frames.length) return meta.min
    return Math.min(meta.min, ...frames.map((f) => f.value))
  }, [frames, meta.min])
  const maxVal = useMemo(() => {
    if (!frames.length) return meta.max
    return Math.max(meta.max, ...frames.map((f) => f.value))
  }, [frames, meta.max])

  const toX = (t: number) => PAD + (clamp(t / dur, 0, 1) * (W - PAD * 2))
  const toY = (v: number) => {
    const span = Math.max(1e-4, maxVal - minVal)
    return H - PAD - (clamp((v - minVal) / span, 0, 1) * (H - PAD * 2))
  }

  const curvePath = useMemo(() => {
    const samples = 40
    const pts: string[] = []
    const fb = meta.fallback(clip)
    for (let i = 0; i <= samples; i++) {
      const t = (i / samples) * dur
      const v = evaluateKeyframes(frames, t, fb)
      const x = toX(t)
      const y = toY(v)
      pts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    }
    return pts.join(' ')
  }, [frames, dur, clip, meta, minVal, maxVal])

  const activeKf = frames.find((f) => f.id === selectedKfId) ?? frames[0] ?? null

  const startDrag = (e: React.PointerEvent<SVGCircleElement>, kf: Keyframe) => {
    e.stopPropagation()
    setSelectedKfId(kf.id)
    const svg = svgRef.current
    if (!svg) return
    useEditor.getState().pushHistory(true)
    const targetEl = e.currentTarget
    targetEl.setPointerCapture(e.pointerId)

    const onMove = (ev: PointerEvent) => {
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const nx = clamp(((ev.clientX - rect.left) / rect.width) * W - PAD, 0, W - PAD * 2) / (W - PAD * 2)
      const ny = clamp(((ev.clientY - rect.top) / rect.height) * H - PAD, 0, H - PAD * 2) / (H - PAD * 2)
      const nextTime = Number((nx * dur).toFixed(3))
      const nextValue = Number((minVal + (1 - ny) * (maxVal - minVal)).toFixed(3))
      const currentClip = useEditor.getState().project.clips.find((c) => c.id === clip.id)
      const curList = [...(currentClip?.keyframes?.[prop] ?? [])]
      const updated = curList
        .map((item) => (item.id === kf.id ? { ...item, time: nextTime, value: nextValue } : item))
        .sort((a, b) => a.time - b.time)
      updateClip(clip.id, { keyframes: { ...(currentClip?.keyframes ?? {}), [prop]: updated } }, false)
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  const updateSelectedEasing = (easing: EasingKind) => {
    if (!activeKf) return
    const next = frames.map((f) => (f.id === activeKf.id ? { ...f, easing } : f))
    updateClip(clip.id, { keyframes: { ...(clip.keyframes ?? {}), [prop]: next } }, true)
  }

  // Seçili noktanın easing önizleme yolu yoksa bile applyEasing importu aktif kalır
  void applyEasing

  const playheadX = toX(clamp(localTime, 0, dur))

  return (
    <div className="graph-editor">
      <div className="graph-head">
        <select value={prop} onChange={(e) => setProp(e.target.value as KeyframeProperty)} aria-label="Özellik">
          {PROPS.map((p) => (
            <option key={p.prop} value={p.prop}>
              {p.label} ({clip.keyframes?.[p.prop]?.length ?? 0})
            </option>
          ))}
        </select>
        {activeKf ? (
          <select
            value={activeKf.easing}
            onChange={(e) => updateSelectedEasing(e.target.value as EasingKind)}
            aria-label="Eğri tipi"
          >
            {EASING_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <span className="graph-empty-tag">Keyframe yok</span>
        )}
      </div>

      <svg ref={svgRef} className="graph-svg" viewBox={`0 0 ${W} ${H}`}>
        <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} className="graph-grid" />
        <line x1={W / 2} y1={PAD} x2={W / 2} y2={H - PAD} className="graph-grid" />
        <line x1={playheadX} y1={PAD} x2={playheadX} y2={H - PAD} className="graph-playhead" />
        <path d={curvePath} className="graph-curve" />
        {frames.map((kf) => (
          <circle
            key={kf.id}
            cx={toX(kf.time)}
            cy={toY(kf.value)}
            r={activeKf?.id === kf.id ? 5 : 4}
            className={`graph-node ${activeKf?.id === kf.id ? 'active' : ''}`}
            onPointerDown={(e) => startDrag(e, kf)}
          >
            <title>{`${kf.time.toFixed(2)}s · ${kf.value.toFixed(2)}`}</title>
          </circle>
        ))}
      </svg>
    </div>
  )
}
