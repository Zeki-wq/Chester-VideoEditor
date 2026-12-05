import { useEffect, useRef } from 'react'
import type { AudioEngine } from '../lib/audio'
import { emitVU } from '../lib/playbackBus'

export function AudioMeter({
  engineRef,
  playing,
}: {
  engineRef: React.RefObject<AudioEngine | null>
  playing: boolean
}) {
  const fillLRef = useRef<HTMLDivElement>(null)
  const fillRRef = useRef<HTMLDivElement>(null)
  const peakLRef = useRef<HTMLDivElement>(null)
  const peakRRef = useRef<HTMLDivElement>(null)
  const clipRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let raf = 0
    let holdL = 0
    let holdR = 0
    let clipUntil = 0

    const apply = (l: number, r: number, pL: number, pR: number, clipOn: boolean) => {
      if (fillLRef.current) fillLRef.current.style.transform = `scaleY(${l.toFixed(3)})`
      if (fillRRef.current) fillRRef.current.style.transform = `scaleY(${r.toFixed(3)})`
      if (peakLRef.current) {
        peakLRef.current.style.bottom = `${(pL * 100).toFixed(1)}%`
        peakLRef.current.style.opacity = pL > 0.02 ? '1' : '0'
      }
      if (peakRRef.current) {
        peakRRef.current.style.bottom = `${(pR * 100).toFixed(1)}%`
        peakRRef.current.style.opacity = pR > 0.02 ? '1' : '0'
      }
      if (clipRef.current) {
        clipRef.current.classList.toggle('on', clipOn)
      }
    }

    if (!playing) {
      apply(0, 0, 0, 0, false)
      emitVU(0, 0, false)
      return
    }

    const loop = () => {
      const lv = engineRef.current?.getLevels() ?? { left: 0, right: 0, clip: false }
      holdL = Math.max(lv.left, holdL - 0.015)
      holdR = Math.max(lv.right, holdR - 0.015)
      const now = performance.now()
      if (lv.clip) clipUntil = now + 900
      apply(lv.left, lv.right, holdL, holdR, now < clipUntil)
      emitVU(lv.left, lv.right, lv.clip)
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      apply(0, 0, 0, 0, false)
      emitVU(0, 0, false)
    }
  }, [engineRef, playing])

  return (
    <div className="audio-meter" aria-label="Stereo VU Metre" title="Canlı Stereo VU Metre (L / R)">
      <span ref={clipRef} className="audio-meter-clip">
        CLIP
      </span>
      <div className="audio-meter-bars">
        <div className="audio-meter-bar">
          <div ref={fillLRef} className="audio-meter-fill" />
          <div ref={peakLRef} className="audio-meter-peak" />
        </div>
        <div className="audio-meter-bar">
          <div ref={fillRRef} className="audio-meter-fill" />
          <div ref={peakRRef} className="audio-meter-peak" />
        </div>
      </div>
      <div className="audio-meter-labels">
        <span>L</span>
        <span>R</span>
      </div>
    </div>
  )
}
