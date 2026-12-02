import { useEffect, useState } from 'react'
import { useEditor } from '../../store'
import type { EasingKind, KeyframeProperty } from '../../lib/keyframes'
import { EASING_OPTIONS } from '../../lib/keyframes'

interface EasingSelectorProps {
  clipId: string
  property: KeyframeProperty
}

/** Keyframe listesindeki her kare için easing seçimi. */
export function EasingSelector({ clipId, property }: EasingSelectorProps) {
  const frames = useEditor((s) => {
    const clip = s.project.clips.find((c) => c.id === clipId)
    return clip?.keyframes?.[property] ?? []
  })
  const clipKeyframes = useEditor((s) => s.project.clips.find((c) => c.id === clipId)?.keyframes)
  const updateClip = useEditor((s) => s.updateClip)
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    if (selected > frames.length - 1) setSelected(Math.max(0, frames.length - 1))
  }, [frames.length, selected])

  if (!frames.length) return null

  const idx = Math.min(selected, frames.length - 1)
  const kf = frames[idx]
  const easing: EasingKind = kf?.easing ?? 'easeInOut'

  const changeEasing = (kind: EasingKind) => {
    const next = frames.map((f, i) => (i === idx ? { ...f, easing: kind } : f))
    updateClip(clipId, { keyframes: { ...clipKeyframes, [property]: next } })
  }

  return (
    <div className="easing-selector">
      <select
        className="easing-frame-select"
        value={idx}
        onChange={(e) => setSelected(Number(e.target.value))}
        title="Keyframe seç"
      >
        {frames.map((f, i) => (
          <option key={f.id} value={i}>
            {f.time.toFixed(2)}s
          </option>
        ))}
      </select>
      <select
        className="easing-kind-select"
        value={easing}
        onChange={(e) => changeEasing(e.target.value as EasingKind)}
        title="Easing türü"
      >
        {EASING_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  )
}
