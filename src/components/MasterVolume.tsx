import { useEffect, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { useEditor } from '../store'
import { useLiveHistory } from '../lib/useLiveHistory'

function gainToDb(gain: number): string {
  if (gain <= 0.005) return '-∞ dB'
  const db = 20 * Math.log10(gain)
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`
}

/** Ana çıkış (master) ses kontrolü — önizleme taşıma çubuğunda her zaman görünür. */
export function MasterVolume() {
  const master = useEditor((s) => s.project.masterVolume)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const live = useLiveHistory()
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)
  const lastAudibleRef = useRef(master > 0.005 ? master : 1)

  useEffect(() => {
    if (master > 0.005) lastAudibleRef.current = master
  }, [master])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const muted = master <= 0.005

  return (
    <div className="master-vol" ref={wrapRef}>
      <button
        type="button"
        className={`master-vol-btn ${open ? 'open' : ''} ${muted ? 'muted' : ''}`}
        onClick={() => setOpen((v) => !v)}
        title={`Ana ses: ${gainToDb(master)}`}
        aria-label={`Ana ses: ${gainToDb(master)}`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        <span className="master-vol-read">{gainToDb(master)}</span>
      </button>
      {open ? (
        <div className="master-vol-pop" role="dialog" aria-label="Ana ses seviyesi">
          <div className="master-vol-head">
            <span>Ana Çıkış</span>
            <strong>{gainToDb(master)}</strong>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.01}
            value={master}
            aria-label="Ana ses seviyesi"
            onChange={(e) => {
              live.begin()
              setProjectSettings({ masterVolume: Number(e.target.value) }, false)
            }}
            onKeyUp={live.end}
            onBlur={live.end}
            onDoubleClick={() => setProjectSettings({ masterVolume: 1 })}
            title="Ana çıkış seviyesi (çift tık: 0 dB)"
          />
          <div className="master-vol-scale" aria-hidden>
            <span>-∞</span>
            <span>-12</span>
            <span>-6</span>
            <span>0</span>
            <span>+6 dB</span>
          </div>
          <div className="master-vol-foot">
            <button
              type="button"
              className={muted ? 'on' : ''}
              onClick={() => {
                if (muted) setProjectSettings({ masterVolume: lastAudibleRef.current || 1 })
                else setProjectSettings({ masterVolume: 0 })
              }}
              title={muted ? 'Ana çıkışı aç' : 'Ana çıkışı sessize al'}
            >
              {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              <span>{muted ? 'Sesi aç' : 'Sessize al'}</span>
            </button>
            <button type="button" onClick={() => setProjectSettings({ masterVolume: 1 })} title="0 dB (orijinal seviye)">
              0 dB
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
