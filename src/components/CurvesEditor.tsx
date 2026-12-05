import { useMemo, useRef, useState } from 'react'
import { DEFAULT_COLOR_CURVES, DEFAULT_CURVE, type ColorCurves } from '../types'
import { clamp } from '../lib/time'

type CurveChannel = 'master' | 'r' | 'g' | 'b'

const CHANNELS: Array<{ id: CurveChannel; label: string; color: string }> = [
  { id: 'master', label: 'Master', color: '#e5e7eb' },
  { id: 'r', label: 'R', color: '#ef4444' },
  { id: 'g', label: 'G', color: '#22c55e' },
  { id: 'b', label: 'B', color: '#3b82f6' },
]

const PRESETS: Array<{ label: string; pts: number[] }> = [
  { label: 'Düz', pts: [0, 0.25, 0.5, 0.75, 1] },
  { label: 'S-Eğrisi', pts: [0, 0.18, 0.5, 0.82, 1] },
  { label: 'Mat Film', pts: [0.08, 0.27, 0.5, 0.74, 0.92] },
  { label: 'Sert', pts: [0, 0.12, 0.5, 0.88, 1] },
]

const W = 248
const H = 116
const PAD = 8

function sampleCurvePath(pts: number[]): string {
  const p = pts.length === 5 ? pts : DEFAULT_CURVE
  const coords: string[] = []
  const steps = 40
  for (let i = 0; i <= steps; i++) {
    const x = i / steps
    const scaled = x * 4
    const idx = Math.min(3, Math.floor(scaled))
    const t = scaled - idx
    const p0 = p[Math.max(0, idx - 1)]
    const p1 = p[idx]
    const p2 = p[Math.min(4, idx + 1)]
    const p3 = p[Math.min(4, idx + 2)]
    const t2 = t * t
    const t3 = t2 * t
    const yVal = clamp(
      0.5 *
        (2 * p1 +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3),
      0,
      1,
    )
    const sx = PAD + x * (W - PAD * 2)
    const sy = H - PAD - yVal * (H - PAD * 2)
    coords.push(`${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`)
  }
  return coords.join(' ')
}

export function CurvesEditor({
  value,
  disabled,
  onChange,
}: {
  value?: ColorCurves
  disabled?: boolean
  onChange: (next: ColorCurves) => void
}) {
  const [channel, setChannel] = useState<CurveChannel>('master')
  const svgRef = useRef<SVGSVGElement>(null)

  const curves: ColorCurves = value ?? DEFAULT_COLOR_CURVES
  const pts = curves[channel]?.length === 5 ? curves[channel] : DEFAULT_CURVE
  const activeMeta = CHANNELS.find((c) => c.id === channel) ?? CHANNELS[0]
  const path = useMemo(() => sampleCurvePath(pts), [pts])

  const startDrag = (e: React.PointerEvent<SVGCircleElement>, index: number) => {
    if (disabled) return
    e.stopPropagation()
    const svg = svgRef.current
    if (!svg) return
    e.currentTarget.setPointerCapture(e.pointerId)

    const updateAt = (clientY: number) => {
      const rect = svg.getBoundingClientRect()
      if (rect.height <= 0) return
      const ny = clamp(((clientY - rect.top) / rect.height) * H - PAD, 0, H - PAD * 2) / (H - PAD * 2)
      const val = Number((1 - ny).toFixed(3))
      const nextPts = [...pts]
      nextPts[index] = val
      onChange({ ...curves, [channel]: nextPts })
    }

    const onMove = (ev: PointerEvent) => updateAt(ev.clientY)
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <div className={`curves-box ${disabled ? 'disabled' : ''}`}>
      <div className="curves-head">
        <div className="curves-tabs" role="tablist" aria-label="Eğri Kanalı">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={channel === c.id ? 'active' : ''}
              style={{ color: channel === c.id ? undefined : c.color }}
              onClick={() => setChannel(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="curves-presets">
          {PRESETS.map((pr) => (
            <button
              key={pr.label}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...curves, [channel]: [...pr.pts] })}
            >
              {pr.label}
            </button>
          ))}
        </div>
      </div>

      <svg ref={svgRef} className="curves-svg" viewBox={`0 0 ${W} ${H}`}>
        <line x1={PAD} y1={H - PAD} x2={W - PAD} y2={PAD} className="curves-diag" />
        <line x1={PAD} y1={H / 2} x2={W - PAD} y2={H / 2} className="graph-grid" />
        <line x1={W / 2} y1={PAD} x2={W / 2} y2={H - PAD} className="graph-grid" />
        <path d={path} className="curves-path" style={{ stroke: activeMeta.color }} />
        {pts.map((v, i) => {
          const cx = PAD + (i / 4) * (W - PAD * 2)
          const cy = H - PAD - v * (H - PAD * 2)
          return (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r={4.2}
              className="curves-node"
              style={{ stroke: activeMeta.color }}
              onPointerDown={(e) => startDrag(e, i)}
              onDoubleClick={() => {
                if (disabled) return
                const nextPts = [...pts]
                nextPts[i] = DEFAULT_CURVE[i]
                onChange({ ...curves, [channel]: nextPts })
              }}
            >
              <title>Sürükleyerek ayarla, sıfırlamak için çift tıkla</title>
            </circle>
          )
        })}
      </svg>
    </div>
  )
}
