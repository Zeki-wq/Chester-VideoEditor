import { useEffect, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { useEditor } from '../store'
import { onVU } from '../lib/playbackBus'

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

export function AudioMixer() {
  const project = useEditor((s) => s.project)
  const setTrack = useEditor((s) => s.setTrack)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const [vu, setVu] = useState({ left: 0, right: 0, clip: false })

  useEffect(() => {
    return onVU((next) => setVu(next))
  }, [])

  const tracks = project.tracks.filter((t) => t.type !== 'text')

  return (
    <div className="mixer">
      <div className="mixer-strips">
        {tracks.map((t) => {
          const gain = typeof t.gain === 'number' ? t.gain : 1
          const pan = typeof t.pan === 'number' ? t.pan : 0
          return (
            <div key={t.id} className={`mixer-strip ${t.muted ? 'muted' : ''}`}>
              <div className="mixer-name" title={t.name}>
                {t.name}
              </div>

              <div className="mixer-pan">
                <span>{formatPan(pan)}</span>
                <input
                  type="range"
                  min={-1}
                  max={1}
                  step={0.05}
                  value={pan}
                  onChange={(e) => setTrack(t.id, { pan: Number(e.target.value) })}
                  title="Stereo Pan (Sol / Merkez / Sağ)"
                />
              </div>

              <div className="mixer-fader-wrap">
                <input
                  type="range"
                  className="mixer-fader"
                  min={0}
                  max={2}
                  step={0.02}
                  value={gain}
                  onChange={(e) => setTrack(t.id, { gain: Number(e.target.value) })}
                  title={`${t.name} kazancı: ${gainToDb(gain)}`}
                />
              </div>

              <div className="mixer-db">{gainToDb(gain)}</div>

              <div className="mixer-btns">
                <button
                  type="button"
                  className={t.muted ? 'active warn' : ''}
                  onClick={() => setTrack(t.id, { muted: !t.muted })}
                  title="Sessize al (Mute)"
                >
                  M
                </button>
                <button
                  type="button"
                  className={t.solo ? 'active accent' : ''}
                  onClick={() => setTrack(t.id, { solo: !t.solo })}
                  title="Yalnız çal (Solo)"
                >
                  S
                </button>
                {t.type === 'audio' ? (
                  <button
                    type="button"
                    className={t.ducking ? 'active ok' : ''}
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

        <div className="mixer-strip master">
          <div className="mixer-name">Ana Çıkış</div>
          <div className="mixer-vu">
            <div className="mixer-vu-col">
              <div className="mixer-vu-fill" style={{ height: `${Math.round(vu.left * 100)}%` }} />
            </div>
            <div className="mixer-vu-col">
              <div className="mixer-vu-fill" style={{ height: `${Math.round(vu.right * 100)}%` }} />
            </div>
          </div>

          <div className="mixer-fader-wrap">
            <input
              type="range"
              className="mixer-fader"
              min={0}
              max={2}
              step={0.02}
              value={project.masterVolume}
              onChange={(e) => setProjectSettings({ masterVolume: Number(e.target.value) })}
              title={`Ana ses: ${gainToDb(project.masterVolume)}`}
            />
          </div>

          <div className="mixer-db">{gainToDb(project.masterVolume)}</div>

          <div className="mixer-btns">
            <button
              type="button"
              className={project.masterVolume <= 0.005 ? 'active warn' : ''}
              onClick={() => setProjectSettings({ masterVolume: project.masterVolume <= 0.005 ? 1 : 0 })}
              title="Ana çıkışı sessize al / aç"
            >
              {project.masterVolume <= 0.005 ? <VolumeX size={11} /> : <Volume2 size={11} />}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
