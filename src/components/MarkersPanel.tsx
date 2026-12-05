import { Bookmark, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useEditor } from '../store'
import { formatTime } from '../lib/time'

const MARKER_COLORS = ['#f59e0b', '#38bdf8', '#10b981', '#ef4444', '#a855f7']

export function MarkersPanel() {
  const markers = useEditor((s) => s.project.markers ?? [])
  const setPlayhead = useEditor((s) => s.setPlayhead)
  const addMarker = useEditor((s) => s.addMarker)
  const updateMarker = useEditor((s) => s.updateMarker)
  const removeMarker = useEditor((s) => s.removeMarker)
  const clearBeatMarkers = useEditor((s) => s.clearBeatMarkers)

  const sorted = [...markers].sort((a, b) => a.time - b.time)
  const hasBeats = sorted.some((m) => m.label.startsWith('Ritim '))

  return (
    <div className="markers-panel">
      <div className="markers-actions">
        <button type="button" className="drawer-btn" onClick={() => addMarker()}>
          <Plus size={13} /> İşaretçi Ekle (M)
        </button>
        {hasBeats ? (
          <button type="button" className="drawer-btn" onClick={() => clearBeatMarkers()} title="Otomatik ritim işaretçilerini temizle">
            <Sparkles size={13} /> Ritimleri Temizle
          </button>
        ) : null}
      </div>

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
