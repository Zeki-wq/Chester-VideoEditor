import { History, RotateCcw, RotateCw } from 'lucide-react'
import { inferHistoryLabel, useEditor } from '../store'

export function HistoryPanel() {
  const history = useEditor((s) => s.history)
  const project = useEditor((s) => s.project)
  const future = useEditor((s) => s.future)
  const jumpToHistory = useEditor((s) => s.jumpToHistory)

  const timeline = [...history, project, ...future]
  const currentIdx = history.length

  return (
    <div className="history-panel">
      <div className="history-actions">
        <button
          type="button"
          className="drawer-btn"
          disabled={history.length === 0}
          onClick={() => useEditor.getState().undo()}
        >
          <RotateCcw size={13} /> Geri Al
        </button>
        <button
          type="button"
          className="drawer-btn"
          disabled={future.length === 0}
          onClick={() => useEditor.getState().redo()}
        >
          <RotateCw size={13} /> Yinele
        </button>
      </div>

      {timeline.length <= 1 ? (
        <div className="drawer-empty">
          <History size={22} />
          <strong>Henüz geçmiş adımı yok</strong>
          <span>Klipleri düzenledikçe her adım burada listelenir.</span>
        </div>
      ) : (
        <div className="history-list">
          {timeline.map((snap, i) => {
            const label = i === 0 ? 'Başlangıç durumu' : inferHistoryLabel(timeline[i - 1], snap)
            const isCurrent = i === currentIdx
            const isFuture = i > currentIdx
            return (
              <button
                key={i}
                type="button"
                className={`history-row ${isCurrent ? 'current' : ''} ${isFuture ? 'future' : ''}`}
                onClick={() => jumpToHistory(i)}
              >
                <span className="history-idx">{i + 1}</span>
                <span className="history-label">{label}</span>
                {isCurrent ? <em>Aktif</em> : null}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
