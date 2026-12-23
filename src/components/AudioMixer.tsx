import { useEffect, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { useEditor } from '../store'
import { onVU } from '../lib/playbackBus'
import { useLiveHistory } from '../lib/useLiveHistory'

function gainToDb(gain: number): string {
  if (gain <= 0.005) return '-∞ dB'
  const db = 20 * Math.log10(gain)
  return `${db >= 0 ? '+' : ''}${db.toFixed(1)} dB`
}

function formatPan(pan: number): string {
  if (Math.abs(pan) < 0.04) return 'C'
  const pct = Math.round(Math.abs(pan) * 100)
  return pan < 0 ? `L${pct}` : `R${pct}`
}

/** Fader 0..2 doğrusal kazanç ekseninde gerçek dB işaretleri (konum = gain / 2). */
const DB_MARKS: Array<{ gain: number; label: string }> = [
  { gain: 2, label: '+6' },
  { gain: 1, label: '0' },
  { gain: 0.5, label: '-6' },
  { gain: 0.25, label: '-12' },
  { gain: 0, label: '-∞' },
]

function DbScale({ className = '' }: { className?: string }) {
  return (
    <div className={`mixer-scale ${className}`} aria-hidden>
      {DB_MARKS.map((m) => (
        <span key={m.label} style={{ bottom: `${(m.gain / 2) * 100}%` }}>
          {m.label}
        </span>
      ))}
    </div>
  )
}

export function AudioMixer() {
  const project = useEditor((s) => s.project)
  const setTrack = useEditor((s) => s.setTrack)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const liveTrack = useLiveHistory()
  const liveMaster = useLiveHistory()
  const [vu, setVu] = useState({ left: 0, right: 0, clip: false })

  useEffect(() => {
    return onVU((next) => setVu(next))
  }, [])

  const tracks = project.tracks.filter((t) => t.type !== 'text')
  const masterMuted = project.masterVolume <= 0.005

  return (
    <div className="mixer">
      <div className="mixer-bank" role="group" aria-label="Kanal ses şeritleri">
        {tracks.map((t) => {
          const gain = typeof t.gain === 'number' ? t.gain : 1
          const pan = typeof t.pan === 'number' ? t.pan : 0
          return (
            <div
              key={t.id}
              className={`mixer-strip ${t.muted ? 'muted' : ''} ${t.solo ? 'solo' : ''}`}
              data-mixer-track={t.id}
            >
              <div className="mixer-strip-head">
                <span className={`mixer-type-dot ${t.type}`} aria-hidden />
                <span className="mixer-name" title={t.name}>
                  {t.name}
                </span>
              </div>

              <div className="mixer-fader-wrap">
                <DbScale />
                <input
                  type="range"
                  className="mixer-fader"
                  min={0}
                  max={2}
                  step={0.02}
                  value={gain}
                  aria-label={`${t.name} kazancı`}
                  aria-valuetext={gainToDb(gain)}
                  onChange={(e) => {
                    liveTrack.begin()
                    setTrack(t.id, { gain: Number(e.target.value) }, false)
                  }}
                  onKeyUp={liveTrack.end}
                  onBlur={liveTrack.end}
                  onDoubleClick={() => setTrack(t.id, { gain: 1 })}
                  title={`${t.name} kazancı: ${gainToDb(gain)} — çift tık: 0 dB`}
                />
                <span className="mixer-zero" aria-hidden />
              </div>

              <div className="mixer-db">{gainToDb(gain)}</div>

              <div className="mixer-pan">
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={pan}
                  aria-label={`${t.name} stereo denge`}
                  aria-valuetext={formatPan(pan)}
                  onChange={(e) => {
                    liveTrack.begin()
                    setTrack(t.id, { pan: Number(e.target.value) }, false)
                  }}
                  onKeyUp={liveTrack.end}
                  onBlur={liveTrack.end}
                  onDoubleClick={() => setTrack(t.id, { pan: 0 })}
                  title="Stereo Pan (Sol / Merkez / Sağ) — çift tık: merkez"
                />
                <span>{formatPan(pan)}</span>
              </div>

              <div className="mixer-btns">
                <button
                  type="button"
                  className={t.muted ? 'active warn' : ''}
                  aria-pressed={t.muted}
                  aria-label={`${t.name} sessize al`}
                  onClick={() => setTrack(t.id, { muted: !t.muted })}
                  title={t.muted ? 'Sessize almayı kapat (Mute)' : 'Sessize al (Mute)'}
                >
                  M
                </button>
                <button
                  type="button"
                  className={t.solo ? 'active accent' : ''}
                  aria-pressed={t.solo}
                  aria-label={`${t.name} yalnız çal`}
                  onClick={() => setTrack(t.id, { solo: !t.solo })}
                  title="Yalnız çal (Solo)"
                >
                  S
                </button>
                {t.type === 'audio' ? (
                  <button
                    type="button"
                    className={t.ducking ? 'active ok' : ''}
                    aria-pressed={t.ducking}
                    aria-label={`${t.name} otomatik kısma`}
                    onClick={() => setTrack(t.id, { ducking: !t.ducking })}
                    title="Auto-Duck (konuşmada müziği kıs)"
                  >
                    D
                  </button>
                ) : null}
              </div>
            </div>
          )
        })}
      </div>

      <div className={`mixer-master ${masterMuted ? 'muted' : ''}`} role="group" aria-label="Ana çıkış">
        <div className="mixer-strip-head">
          <span className="mixer-type-dot master" aria-hidden />
          <span className="mixer-name">Ana Çıkış</span>
        </div>
        <div className="mixer-master-body">
          <div className="mixer-vu" aria-hidden>
            <div className="mixer-vu-col">
              <div className="mixer-vu-fill" style={{ height: `${Math.round(vu.left * 100)}%` }} />
            </div>
            <div className="mixer-vu-col">
              <div className="mixer-vu-fill" style={{ height: `${Math.round(vu.right * 100)}%` }} />
            </div>
          </div>
          <div className="mixer-fader-wrap">
            <DbScale className="is-master" />
            <input
              type="range"
              className="mixer-fader"
              min={0}
              max={2}
              step={0.02}
              value={project.masterVolume}
              aria-label="Ana çıkış seviyesi"
              aria-valuetext={gainToDb(project.masterVolume)}
              onChange={(e) => {
                liveMaster.begin()
                setProjectSettings({ masterVolume: Number(e.target.value) }, false)
              }}
              onKeyUp={liveMaster.end}
              onBlur={liveMaster.end}
              onDoubleClick={() => setProjectSettings({ masterVolume: 1 })}
              title={`Ana ses: ${gainToDb(project.masterVolume)} — çift tık: 0 dB`}
            />
            <span className="mixer-zero" aria-hidden />
          </div>
        </div>

        <div className="mixer-db">{gainToDb(project.masterVolume)}</div>

        <div className="mixer-btns">
          <button
            type="button"
            className={masterMuted ? 'active warn' : ''}
            aria-pressed={masterMuted}
            aria-label={masterMuted ? 'Ana çıkışı aç' : 'Ana çıkışı sessize al'}
            onClick={() => setProjectSettings({ masterVolume: masterMuted ? 1 : 0 })}
            title={masterMuted ? 'Ana çıkışı aç' : 'Ana çıkışı sessize al'}
          >
            {masterMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
        </div>
      </div>
    </div>
  )
}
