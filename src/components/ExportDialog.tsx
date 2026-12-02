import { useEffect, useRef, useState } from 'react'
import { Check, FolderOpen, X } from 'lucide-react'
import { useEditor } from '../store'
import { projectDuration } from '../types'
import { bridge, type ExportTarget } from '../lib/media'
import {
  ExportCancelled,
  createFileSink,
  estimateBitrate,
  exportProject,
  type ExportFormat,
  type ExportProgress,
} from '../lib/export'
import { Button, Modal } from './ui'

const RESOLUTIONS = [
  { label: '4K', h: 2160 },
  { label: '2K', h: 1440 },
  { label: '1080p', h: 1080 },
  { label: '720p', h: 720 },
  { label: '480p', h: 480 },
]

const QUALITIES = [
  { value: 1, label: 'Standart', desc: 'Dengeli boyut' },
  { value: 2, label: 'Yüksek', desc: 'Önerilen' },
  { value: 3, label: 'Ultra', desc: 'Maksimum kalite' },
]

interface FormatOption {
  id: ExportFormat
  label: string
  desc: string
  target: ExportTarget
  ext: string
  bitsPerPixel?: number
}

const FORMATS: FormatOption[] = [
  { id: 'mp4', label: 'MP4 · H.264', desc: 'Sosyal medya', target: 'mp4', ext: 'mp4' },
  { id: 'prores422', label: 'ProRes 422', desc: 'Kurgu / arşiv', target: 'mov', ext: 'mov', bitsPerPixel: 3.3 },
  { id: 'prores4444', label: 'ProRes 4444', desc: 'Saydamlık (alpha)', target: 'mov', ext: 'mov', bitsPerPixel: 5.2 },
  { id: 'pngseq', label: 'PNG dizisi', desc: 'Kare kare + alpha', target: 'pngseq', ext: '' },
  { id: 'wav', label: 'WAV ses', desc: 'Sadece ses', target: 'wav', ext: 'wav' },
]

function even(n: number) {
  return Math.max(2, Math.round(n / 2) * 2)
}

function formatMB(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

function formatClock(sec: number) {
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}

export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const notify = useEditor((s) => s.notify)

  const [height, setHeight] = useState(1080)
  const [fps, setFps] = useState(project.fps)
  const [quality, setQuality] = useState(2)
  const [format, setFormat] = useState<ExportFormat>('mp4')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<ExportProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState<{ path: string; size: number } | null>(null)
  const cancelled = useRef(false)

  const duration = projectDuration(project)
  const width = even((height * project.width) / project.height)
  const outHeight = even(height)
  const bitrate = estimateBitrate(width, outHeight, fps, quality)
  const formatInfo = FORMATS.find((f) => f.id === format) ?? FORMATS[0]
  const isPicture = format !== 'wav'
  const isMp4 = format === 'mp4'
  const totalFrames = Math.max(1, Math.ceil(duration * fps))
  const estimated = !isPicture
    ? 48000 * 2 * 2 * duration
    : isMp4
      ? (bitrate + 192_000) * duration / 8
      : format === 'pngseq'
        ? width * outHeight * totalFrames * 0.9
        : (width * outHeight * fps * duration * (formatInfo.bitsPerPixel ?? 3.3)) / 8

  useEffect(() => {
    if (!open) return
    setDone(null)
    setError(null)
    setProgress(null)
    setFps(project.fps)
    const closest = RESOLUTIONS.reduce((best, r) =>
      Math.abs(r.h - project.height) < Math.abs(best.h - project.height) ? r : best,
    )
    setHeight(closest.h)
  }, [open, project.height, project.fps])

  const fpsOptions = Array.from(new Set([project.fps, 24, 30, 60])).sort((a, b) => a - b)

  const run = async () => {
    if (!bridge) {
      setError('Dışa aktarma masaüstü uygulamasında kullanılabilir.')
      return
    }
    if (duration <= 0) {
      setError('Zaman çizelgesi boş. Önce bir video ekle.')
      return
    }
    const safeName = (project.name || 'chester').replace(/[\\/:*?"<>|]/g, '-').trim() || 'chester'
    const suggested =
      formatInfo.id === 'pngseq'
        ? ''
        : `${safeName}.${formatInfo.ext || 'mp4'}`
    const path = await bridge.chooseExportPath(suggested, formatInfo.target)
    if (!path) return
    const sink = createFileSink(path)
    if (!sink) {
      setError('Dışa aktarma köprüsü bulunamadı.')
      return
    }

    cancelled.current = false
    useEditor.getState().setPlaying(false)
    setBusy(true)
    setDone(null)
    setError(null)
    setProgress({ phase: 'prepare', ratio: 0, frame: 0, totalFrames: 0, eta: 0, message: 'Hazırlanıyor...' })

    try {
      const result = await exportProject(
        project,
        assets,
        { width, height: outHeight, fps, bitrate, filename: path, format },
        (p) => {
          if (!cancelled.current) setProgress(p)
        },
        () => cancelled.current,
        sink,
      )
      setDone({ path, size: result.size })
      notify(format === 'wav' ? 'Ses kaydedildi' : 'Dışa aktarma tamamlandı')
    } catch (err) {
      if (err instanceof ExportCancelled || cancelled.current) {
        setError('Dışa aktarma iptal edildi.')
      } else {
        console.error(err)
        setError(err instanceof Error ? err.message : 'Bilinmeyen hata')
      }
    } finally {
      setBusy(false)
    }
  }

  const percent = Math.round((progress?.ratio ?? 0) * 100)

  return (
    <Modal open={open} onClose={onClose} title="Videoyu Dışa Aktar" width={600} closable={!busy}>
      {done ? (
        <div className="export-done">
          <div className="done-icon">
            <Check size={26} />
          </div>
          <h4>Video hazır!</h4>
          <p>{done.path}</p>
          <p>
            {formatMB(done.size)} · {isPicture ? `${width}×${outHeight} · ${fps} fps · ` : ''}
            {formatInfo.label}
          </p>
          <div className="btn-row">
            <Button variant="soft" onClick={() => void bridge?.showInFolder(done.path)}>
              <FolderOpen size={15} /> Klasörde göster
            </Button>
            <Button variant="primary" onClick={onClose}>
              Kapat
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="export-label">Format</div>
          <div className="export-grid">
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={`export-option ${format === f.id ? 'active' : ''}`}
                onClick={() => setFormat(f.id)}
                disabled={busy}
              >
                <span>{f.label}</span>
                <em>{f.desc}</em>
              </button>
            ))}
          </div>

          {isPicture ? (
            <>
              <div className="export-label">Çözünürlük</div>
              <div className="export-grid">
                {RESOLUTIONS.map((r) => {
                  const w = even((r.h * project.width) / project.height)
                  return (
                    <button
                      key={r.label}
                      type="button"
                      className={`export-option ${height === r.h ? 'active' : ''}`}
                      onClick={() => setHeight(r.h)}
                      disabled={busy}
                    >
                      <span>{r.label}</span>
                      <em>
                        {w}×{even(r.h)}
                      </em>
                    </button>
                  )
                })}
              </div>

              <div className="export-label">Kare Hızı</div>
              <div className="export-grid">
                {fpsOptions.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`export-option ${fps === f ? 'active' : ''}`}
                    onClick={() => setFps(f)}
                    disabled={busy}
                  >
                    <span>{f} fps</span>
                    <em>{f === project.fps ? 'Proje' : f >= 60 ? 'Akıcı' : 'Sinema'}</em>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          {isMp4 ? (
            <>
              <div className="export-label">Kalite</div>
              <div className="export-grid">
                {QUALITIES.map((q) => (
                  <button
                    key={q.value}
                    type="button"
                    className={`export-option ${quality === q.value ? 'active' : ''}`}
                    onClick={() => setQuality(q.value)}
                    disabled={busy}
                  >
                    <span>{q.label}</span>
                    <em>{q.desc}</em>
                  </button>
                ))}
              </div>
            </>
          ) : null}

          <div className="export-summary">
            <div className="row">
              <span>Çıktı</span>
              <strong>
                {isPicture ? `${width}×${outHeight} · ${fps} fps · ` : ''}
                {formatInfo.label}
              </strong>
            </div>
            {isMp4 ? (
              <div className="row">
                <span>Bit hızı</span>
                <strong>{(bitrate / 1_000_000).toFixed(1)} Mbps</strong>
              </div>
            ) : null}
            <div className="row">
              <span>Tahmini boyut</span>
              <strong>{formatMB(estimated)}</strong>
            </div>
            <div className="row">
              <span>Süre</span>
              <strong>{formatClock(duration)}</strong>
            </div>
            {format === 'prores4444' ? (
              <div className="row">
                <span>Not</span>
                <strong>Saydam arka plan destekler</strong>
              </div>
            ) : null}
            {format === 'pngseq' ? (
              <div className="row">
                <span>Not</span>
                <strong>Seçilen klasöre frame_00001.png…</strong>
              </div>
            ) : null}
          </div>

          {error ? <div className="export-error">{error}</div> : null}

          {busy ? (
            <div className="progress-box">
              <div className="progress-top">
                <span>{progress?.message ?? 'İşleniyor...'}</span>
                <span>{percent}%</span>
              </div>
              <div className="progress-bar">
                <div className="progress-fill" style={{ width: `${percent}%` }} />
              </div>
              <div className="progress-msg">
                <span>
                  {progress?.phase === 'video'
                    ? `Kare ${progress.frame} / ${progress.totalFrames}`
                    : progress?.phase === 'mux'
                      ? 'Dosya tamamlanıyor'
                      : progress?.phase === 'audio'
                        ? 'Ses hazırlanıyor'
                        : 'Hazırlanıyor'}
                </span>
                <span>{progress?.eta && progress.eta > 0 ? `~${Math.ceil(progress.eta)} sn kaldı` : ''}</span>
              </div>
            </div>
          ) : null}

          <div className="export-actions">
            {busy ? (
              <Button
                variant="danger"
                onClick={() => {
                  cancelled.current = true
                }}
              >
                <X size={14} /> İptal
              </Button>
            ) : (
              <>
                <Button onClick={onClose}>Vazgeç</Button>
                <Button variant="primary" onClick={() => void run()}>
                  Dışa Aktar
                </Button>
              </>
            )}
          </div>
        </>
      )}
    </Modal>
  )
}
