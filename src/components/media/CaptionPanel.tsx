import { useMemo, useRef, useState } from 'react'
import { Download, FileText, Loader2, Sparkles, Upload } from 'lucide-react'
import { useEditor } from '../../store'
import { bridge } from '../../lib/media'
import {
  CAPTION_PRESETS,
  parseSRT,
  whisperToSRT,
  type SrtCue,
  type WhisperResult,
} from '../../lib/captionEngine'
import { downloadSRT } from '../../lib/captionEngine'
import { formatTime } from '../../lib/time'
import type { TextAnimation, TextProps } from '../../types'
import { Button } from '../ui'

const ANIMATIONS: Record<string, TextAnimation> = {
  fadeIn: 'fade',
  fadeOut: 'fade',
  popIn: 'pop',
  popOut: 'pop',
  slideUp: 'slideUp',
  slideDown: 'slideDown',
  scaleIn: 'scale',
  scaleOut: 'scale',
  typewriter: 'typewriter',
  none: 'none',
}

function presetProps(name: string): Partial<TextProps> {
  const preset = CAPTION_PRESETS[name] ?? CAPTION_PRESETS['chester-default']
  return {
    fontFamily: preset.fontFamily,
    fontSize: preset.fontSize,
    color: preset.color,
    bold: preset.bold,
    align: preset.alignment,
    bgColor: preset.backgroundColor,
    bgOpacity: preset.backgroundOpacity,
    bgRadius: 14,
    animation: ANIMATIONS[preset.animationIn] ?? 'fade',
    animationOut: ANIMATIONS[preset.animationOut] ?? 'fade',
    animationDuration: 0.3,
    karaoke: preset.karaoke,
    karaokeColor: preset.karaokeColor,
  }
}

export function CaptionPanel() {
  const [presetName, setPresetName] = useState('chester-default')
  const [language, setLanguage] = useState('tr')
  const [cues, setCues] = useState<SrtCue[]>([])
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [error, setError] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const addCaptionClips = useEditor((s) => s.addCaptionClips)
  const notify = useEditor((s) => s.notify)
  const clips = useEditor((s) => s.project.clips)
  const assets = useEditor((s) => s.assets)
  const selected = useEditor((s) => s.selected)

  const textClips = useMemo(() => clips.filter((c) => c.type === 'text' && c.text?.content.trim()), [clips])
  const selectedMediaClip = useMemo(() => {
    const pick = selected.length === 1 ? clips.find((c) => c.id === selected[0]) : clips.find((c) => c.type === 'video' || c.type === 'audio')
    if (!pick || !pick.assetId) return undefined
    const asset = assets.find((a) => a.id === pick.assetId)
    return asset?.path ? { clip: pick, asset } : undefined
  }, [selected, clips, assets])

  const importFile = async (file: File) => {
    setBusy(true)
    setError('')
    try {
      const text = await file.text()
      let parsed: SrtCue[] = []
      if (/\.json$/i.test(file.name)) {
        const data = JSON.parse(text) as WhisperResult | WhisperResult['segments']
        const result: WhisperResult = Array.isArray(data) ? { segments: data } : data
        parsed = whisperToSRT(result, true)
      } else {
        parsed = parseSRT(text)
      }
      if (!parsed.length) throw new Error('Dosyada altyazı bulunamadı')
      setCues(parsed)
      setFileName(file.name)
      notify(`${parsed.length} altyazı okundu`)
    } catch (err) {
      setCues([])
      setFileName(file.name)
      setError(err instanceof Error ? err.message : 'Dosya okunamadı')
    } finally {
      setBusy(false)
    }
  }

  const autoTranscribe = async () => {
    if (!bridge?.transcribeCaptions) {
      setError('Otomatik altyazı yalnızca masaüstü uygulamasında çalışır.')
      return
    }
    if (!selectedMediaClip?.asset.path) {
      setError('Önce zaman çizelgesinde sesli bir video/ses klibi seç.')
      return
    }
    setTranscribing(true)
    setError('')
    try {
      const avail = await bridge.whisperAvailable?.()
      if (!avail?.available) {
        throw new Error('Yerel Whisper bulunamadı. Kurmak için terminalde: pip install openai-whisper')
      }
      const res = await bridge.transcribeCaptions({
        sourcePath: selectedMediaClip.asset.path,
        language,
        model: 'base',
      })
      const parsed = whisperToSRT({ segments: res?.segments ?? [] }, true)
      if (!parsed.length) throw new Error('Konuşma algılanamadı')
      const offsetMs = Math.round(selectedMediaClip.clip.start * 1000)
      setCues(parsed.map((c) => ({ ...c, startMs: c.startMs + offsetMs, endMs: c.endMs + offsetMs })))
      setFileName(`${selectedMediaClip.asset.name} (Whisper · ${language.toUpperCase()})`)
      notify(`${parsed.length} otomatik altyazı oluşturuldu`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Otomatik altyazı oluşturulamadı')
    } finally {
      setTranscribing(false)
    }
  }

  const apply = () => {
    if (!cues.length) return
    const props = presetProps(presetName)
    addCaptionClips(
      cues
        .filter((c) => c.text.trim())
        .map((c) => ({
          content: c.text,
          start: c.startMs / 1000,
          duration: Math.max(0.2, (c.endMs - c.startMs) / 1000),
          text: props,
        })),
    )
  }

  const exportSrt = () => {
    if (!textClips.length) {
      notify('Dışa aktarılacak altyazı yok')
      return
    }
    const out: SrtCue[] = textClips
      .slice()
      .sort((a, b) => a.start - b.start)
      .map((c, i) => ({
        index: i + 1,
        startMs: Math.round(c.start * 1000),
        endMs: Math.round((c.start + c.duration) * 1000),
        text: c.text?.content ?? c.name,
      }))
    downloadSRT(out)
    notify('SRT indirildi')
  }

  return (
    <div className="caption-panel">
      <div className="panel-subhead" style={{ marginTop: 6 }}>
        <span>Altyazı (SRT / Whisper)</span>
        <FileText size={13} />
      </div>

      <div className="caption-actions">
        <Button variant="soft" onClick={() => inputRef.current?.click()} disabled={busy || transcribing}>
          {busy ? <Loader2 size={13} className="spin" /> : <Upload size={13} />} Dosya seç
        </Button>
        <Button variant="ghost" onClick={exportSrt} disabled={!textClips.length}>
          <Download size={13} /> SRT indir
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".srt,.json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) void importFile(file)
            e.target.value = ''
          }}
        />
      </div>

      <div className="caption-actions" style={{ marginTop: 6 }}>
        <select
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          disabled={transcribing}
          title="Konuşma dili"
          style={{ maxWidth: 84 }}
        >
          <option value="tr">TR</option>
          <option value="en">EN</option>
          <option value="de">DE</option>
          <option value="fr">FR</option>
          <option value="es">ES</option>
        </select>
        <Button
          variant="soft"
          onClick={() => void autoTranscribe()}
          disabled={busy || transcribing || !selectedMediaClip}
          title="Seçili klibin konuşmasını yerel Whisper ile yazıya çevir"
        >
          {transcribing ? <Loader2 size={13} className="spin" /> : <Sparkles size={13} />}
          {transcribing ? 'Çevriliyor…' : 'Oto Altyazı (Whisper)'}
        </Button>
      </div>

      <label className="select-field" style={{ marginTop: 6 }}>
        <span>Stil</span>
        <select value={presetName} onChange={(e) => setPresetName(e.target.value)}>
          {Object.entries(CAPTION_PRESETS).map(([id, p]) => (
            <option key={id} value={id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      {error ? <p className="panel-hint" style={{ color: 'var(--danger)' }}>{error}</p> : null}
      {fileName && !error ? (
        <p className="panel-hint">
          <strong>{fileName}</strong> — {cues.length} cue
          {cues.length ? ` • ${formatTime(cues[0].startMs / 1000)} → ${formatTime(cues[cues.length - 1].endMs / 1000)}` : ''}
        </p>
      ) : null}

      {cues.length ? (
        <>
          <div className="caption-preview">
            {cues.slice(0, 4).map((c) => (
              <div key={c.index} className="caption-preview-row">
                <em>{formatTime(c.startMs / 1000)}</em>
                <span>{c.text}</span>
              </div>
            ))}
            {cues.length > 4 ? <div className="caption-preview-more">+{cues.length - 4} cue daha…</div> : null}
          </div>
          <Button variant="primary" className="wide" onClick={apply}>
            Altyazıları zaman çizelgesine ekle ({cues.length})
          </Button>
        </>
      ) : (
        <p className="panel-hint">
          .srt / Whisper .json seç ya da seçili klibi yerel Whisper ile otomatik yazıya çevir.
        </p>
      )}
    </div>
  )
}
