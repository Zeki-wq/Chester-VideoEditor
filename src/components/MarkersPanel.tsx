import { useState } from 'react'
import { Bookmark, Copy, Download, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEditor } from '../store'
import { projectDuration } from '../types'
import { formatTime } from '../lib/time'
import { formatYouTubeChapters } from '../lib/brandKit'
import { bridge } from '../lib/media'
import { createFileSink, estimateBitrate, exportProject } from '../lib/export'

const MARKER_COLORS = ['#f59e0b', '#38bdf8', '#10b981', '#ef4444', '#a855f7']

export function MarkersPanel() {
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const markers = project.markers ?? []
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const addMarker = useEditor((s) => s.addMarker)
  const updateMarker = useEditor((s) => s.updateMarker)
  const removeMarker = useEditor((s) => s.removeMarker)
  const clearBeatMarkers = useEditor((s) => s.clearBeatMarkers)
  const notify = useEditor((s) => s.notify)
  const [batchBusy, setBatchBusy] = useState(false)
  const [batchStatus, setBatchStatus] = useState('')

  const sorted = [...markers].sort((a, b) => a.time - b.time)
  const hasBeats = sorted.some((m) => m.label.startsWith('Ritim '))

  const copyYouTubeChapters = async () => {
    const text = formatYouTubeChapters(sorted)
    if (!text) {
      notify('Kopyalanacak işaretçi yok')
      return
    }
    try {
      await navigator.clipboard.writeText(text)
      notify('YouTube bölüm zaman damgaları panoya kopyalandı')
    } catch {
      notify('Panoya kopyalanamadı')
    }
  }

  const batchExportSegments = async () => {
    if (!bridge) {
      notify('Toplu dışa aktarma masaüstü uygulamasında çalışır')
      return
    }
    const total = projectDuration(project)
    if (total <= 0 || sorted.length === 0) {
      notify('Önce zaman çizelgesine işaretçi ekle')
      return
    }
    const outDir = await bridge.chooseExportPath('', 'pngseq')
    if (!outDir) return

    const segments: Array<{ start: number; end: number; name: string }> = []
    const points = sorted[0].time > 0.25 ? [{ time: 0, label: 'Bölüm 1' }, ...sorted] : sorted
    for (let i = 0; i < points.length; i++) {
      const start = Math.max(0, points[i].time)
      const end = i + 1 < points.length ? Math.min(total, points[i + 1].time) : total
      if (end - start < 0.25) continue
      const safe = (points[i].label || `klip-${i + 1}`).replace(/[\\/:*?"<>|]/g, '-').trim() || `klip-${i + 1}`
      segments.push({ start, end, name: `${String(i + 1).padStart(2, '0')}-${safe}.mp4` })
    }
    if (!segments.length) {
      notify('Dışa aktarılacak geçerli işaretçi aralığı bulunamadı')
      return
    }

    setBatchBusy(true)
    const sep = outDir.includes('\\') ? '\\' : '/'
    const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)
    const w = even(project.width)
    const h = even(project.height)
    const bitrate = estimateBitrate(w, h, project.fps, 2)
    let okCount = 0

    try {
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i]
        setBatchStatus(`Klip ${i + 1}/${segments.length}: ${seg.name}`)
        const filePath = `${outDir}${outDir.endsWith(sep) ? '' : sep}${seg.name}`
        const sink = createFileSink(filePath)
        if (!sink) continue
        await exportProject(
          project,
          assets,
          {
            width: w,
            height: h,
            fps: project.fps,
            bitrate,
            filename: filePath,
            format: 'mp4',
            rangeStart: seg.start,
            rangeEnd: seg.end,
          },
          () => {},
          () => false,
          sink,
        )
        okCount++
      }
      notify(`${okCount} kısa klip klasöre aktarıldı`)
      void bridge.showInFolder(outDir)
    } catch (err) {
      notify(err instanceof Error ? `Toplu dışa aktarma hatası: ${err.message}` : 'Toplu dışa aktarma başarısız')
    } finally {
      setBatchBusy(false)
      setBatchStatus('')
    }
  }

  return (
    <div className="markers-panel">
      <div className="markers-actions" style={{ flexWrap: 'wrap' }}>
        <button type="button" className="drawer-btn" onClick={() => addMarker()}>
          <Plus size={13} /> İşaretçi Ekle (M)
        </button>
        {sorted.length > 0 ? (
          <button
            type="button"
            className="drawer-btn"
            onClick={() => void copyYouTubeChapters()}
            title="YouTube video açıklaması için 00:00 Giriş formatında zaman damgalarını kopyala"
          >
            <Copy size={13} /> YouTube Bölümleri
          </button>
        ) : null}
        {sorted.length > 0 ? (
          <button
            type="button"
            className="drawer-btn"
            disabled={batchBusy}
            onClick={() => void batchExportSegments()}
            title="Her işaretçi aralığını ayrı MP4 kısa klip (Shorts/Reels) olarak klasöre dışa aktar"
          >
            {batchBusy ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
            {batchBusy ? 'Aktarılıyor…' : 'Toplu Klip Çıkar'}
          </button>
        ) : null}
        {hasBeats ? (
          <button type="button" className="drawer-btn" onClick={() => clearBeatMarkers()} title="Otomatik ritim işaretçilerini temizle">
            <Sparkles size={13} /> Ritimleri Temizle
          </button>
        ) : null}
      </div>

      {batchStatus ? <div className="panel-hint" style={{ marginTop: 4 }}>{batchStatus}</div> : null}

      {sorted.length === 0 ? (
        <div className="drawer-empty">
          <Bookmark size={22} />
          <strong>Henüz işaretçi yok</strong>
          <span>Zaman çizelgesinde M tuşuna basarak veya yukarıdan işaretçi ekleyebilirsin.</span>
        </div>
      ) : (
        <div className="markers-list">
          {sorted.map((m) => (
            <div key={m.id} className="marker-row">
              <button
                type="button"
                className="marker-color"
                style={{ background: m.color }}
                title="Rengi değiştir"
                onClick={() => {
                  const idx = MARKER_COLORS.indexOf(m.color)
                  const next = MARKER_COLORS[(idx + 1) % MARKER_COLORS.length]
                  updateMarker(m.id, { color: next })
                }}
              />
              <button
                type="button"
                className="marker-time"
                onClick={() => setPlayhead(m.time)}
                title="Bu zamana atla"
              >
                {formatTime(m.time)}
              </button>
              <input
                className="marker-input"
                value={m.label}
                spellCheck={false}
                onChange={(e) => updateMarker(m.id, { label: e.target.value })}
              />
              <button
                type="button"
                className="marker-del"
                onClick={() => removeMarker(m.id)}
                title="İşaretçiyi sil"
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
