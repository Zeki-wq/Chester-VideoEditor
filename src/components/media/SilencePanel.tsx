import { useState } from 'react'
import { Loader2, Scissors, Timer } from 'lucide-react'
import { useEditor } from '../../store'
import { detectSilences, fetchAndDecodeAudio, type SilenceRange } from '../../lib/silenceDetector'
import { formatTime } from '../../lib/time'
import { Button, Slider } from '../ui'

export function SilencePanel() {
  const clip = useEditor((s) => {
    const id = s.selected[0]
    return id ? s.project.clips.find((c) => c.id === id) : undefined
  })
  const asset = useEditor((s) => (clip?.assetId ? s.assets.find((a) => a.id === clip.assetId) : undefined))
  const cutSilenceRanges = useEditor((s) => s.cutSilenceRanges)
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const notify = useEditor((s) => s.notify)

  const [thresholdDb, setThresholdDb] = useState(-40)
  const [minSilence, setMinSilence] = useState(1.2)
  const [busy, setBusy] = useState(false)
  const [ranges, setRanges] = useState<SilenceRange[]>([])
  const [analyzed, setAnalyzed] = useState(false)

  const canAnalyze = !!clip && !!asset && (clip.type === 'audio' || clip.type === 'video')

  const analyze = async () => {
    if (!clip || !asset) return
    setBusy(true)
    notify('Ses analiz ediliyor…')
    try {
      const buffer = await fetchAndDecodeAudio(asset.url)
      const found = detectSilences(buffer, {
        thresholdDb,
        minSilenceMs: minSilence * 1000,
        clipStartMs: (clip.start - clip.inPoint) * 1000,
      })
      const clipEnd = clip.start + clip.duration
      const visible = found
        .map((r) => ({
          ...r,
          startMs: Math.max(r.startMs, clip.start * 1000),
          endMs: Math.min(r.endMs, clipEnd * 1000),
        }))
        .map((r) => ({ ...r, durationMs: r.endMs - r.startMs }))
        .filter((r) => r.durationMs > 120)
      setRanges(visible)
      setAnalyzed(true)
      notify(`${visible.length} sessizlik bulundu`)
    } catch (err) {
      console.warn('Sessizlik analizi başarısız', err)
      notify('Ses çözülemedi (dosya biçimi desteklenmiyor olabilir)')
    } finally {
      setBusy(false)
    }
  }

  const cutAll = () => {
    if (!clip || !ranges.length) return
    cutSilenceRanges(
      clip.id,
      ranges.map((r) => ({ start: r.startMs / 1000, end: r.endMs / 1000 })),
    )
    setRanges([])
    setAnalyzed(false)
  }

  const cutOne = (r: SilenceRange) => {
    if (!clip) return
    cutSilenceRanges(clip.id, [{ start: r.startMs / 1000, end: r.endMs / 1000 }])
    setRanges((prev) => prev.filter((x) => x !== r))
  }

  return (
    <div className="silence-panel">
      <div className="panel-subhead" style={{ marginTop: 6 }}>
        <span>Sessizlik Analizi</span>
        <Timer size={13} />
      </div>

      {!canAnalyze ? (
        <p className="panel-hint">Ses veya video klibi seç, sessiz bölümleri bulup kes.</p>
      ) : (
        <>
          <p className="panel-hint">
            <strong>{clip.name}</strong> — {formatTime(clip.duration)} uzunluk
          </p>
          <Slider
            label="Eşik"
            value={thresholdDb}
            min={-60}
            max={-20}
            step={1}
            onChange={setThresholdDb}
            format={(v) => `${v} dB`}
          />
          <Slider
            label="Min. sessizlik"
            value={minSilence}
            min={0.3}
            max={3}
            step={0.1}
            onChange={setMinSilence}
            format={(v) => `${v.toFixed(1)} sn`}
          />
          <Button variant="soft" className="wide" onClick={() => void analyze()} disabled={busy}>
            {busy ? <Loader2 size={13} className="spin" /> : <Timer size={13} />} Analiz et
          </Button>

          {analyzed ? (
            ranges.length ? (
              <>
                <div className="silence-list">
                  {ranges.map((r, i) => (
                    <div key={`${r.startMs}-${i}`} className="silence-row">
                      <button
                        type="button"
                        className="silence-time"
                        title="İmleci buraya taşı"
                        onClick={() => setPlayhead(r.startMs / 1000)}
                      >
                        {formatTime(r.startMs / 1000)}
                      </button>
                      <em>{(r.durationMs / 1000).toFixed(2)} sn</em>
                      <button type="button" className="silence-cut" title="Bu aralığı kes" onClick={() => cutOne(r)}>
                        <Scissors size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <Button variant="primary" className="wide" onClick={cutAll}>
                  <Scissors size={13} /> Tümünü kes ({ranges.length})
                </Button>
              </>
            ) : (
              <p className="panel-hint" style={{ color: 'var(--accent)' }}>
                Sessizlik bulunamadı. Eşiği yükseltmeyi dene.
              </p>
            )
          ) : null}
        </>
      )}
    </div>
  )
}
