import { Bookmark, Film, History, Sliders, X } from 'lucide-react'
import { useEditor, type DrawerKind } from '../store'
import { SourceMonitor } from './SourceMonitor'
import { AudioMixer } from './AudioMixer'
import { HistoryPanel } from './HistoryPanel'
import { MarkersPanel } from './MarkersPanel'

const DRAWERS: Array<{ id: DrawerKind; label: string; Icon: typeof Film }> = [
  { id: 'source', label: 'Kaynak', Icon: Film },
  { id: 'mixer', label: 'Mikser', Icon: Sliders },
  { id: 'history', label: 'Geçmiş', Icon: History },
  { id: 'markers', label: 'İşaretçiler', Icon: Bookmark },
]

export function DrawerHost() {
  const drawer = useEditor((s) => s.drawer)
  const setDrawer = useEditor((s) => s.setDrawer)

  if (!drawer) return null

  return (
    <aside className="drawer-host" aria-label="Yardımcı Panel">
      <div className="drawer-head">
        <div className="drawer-tabs">
          {DRAWERS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={drawer === id ? 'active' : ''}
              onClick={() => setDrawer(id)}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="drawer-close"
          onClick={() => setDrawer(null)}
          title="Paneli kapat"
        >
          <X size={14} />
        </button>
      </div>

      <div className="drawer-body">
        {drawer === 'source' ? <SourceMonitor /> : null}
        {drawer === 'mixer' ? <AudioMixer /> : null}
        {drawer === 'history' ? <HistoryPanel /> : null}
        {drawer === 'markers' ? <MarkersPanel /> : null}
      </div>
    </aside>
  )
}
