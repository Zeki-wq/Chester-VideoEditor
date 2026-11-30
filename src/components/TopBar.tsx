import { Download, FolderOpen, Redo2, Save, Undo2, CircleHelp } from 'lucide-react'
import { useEditor } from '../store'
import { IconButton } from './ui'

export function TopBar({ onExport, onHelp }: { onExport: () => void; onHelp: () => void }) {
  const project = useEditor((s) => s.project)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const canUndo = useEditor((s) => s.history.length > 0)
  const canRedo = useEditor((s) => s.future.length > 0)

  const aspects = [
    { label: '16:9', w: 1920, h: 1080 },
    { label: '9:16', w: 1080, h: 1920 },
    { label: '1:1', w: 1080, h: 1080 },
    { label: '4:5', w: 1080, h: 1350 },
  ]

  return (
    <header className="topbar">
      <div className="brand">
        <div className="logo" aria-hidden>
          <svg viewBox="0 0 32 32" width="17" height="17">
            <rect x="5" y="8" width="22" height="16" rx="3.4" fill="none" stroke="currentColor" strokeWidth="2.1" />
            <path d="M14.4 12.6v6.8l5.6-3.4z" fill="currentColor" />
          </svg>
        </div>
        <div className="brand-name">
          Chester <em>video editör</em>
        </div>
      </div>

      <input
        className="project-name"
        value={project.name}
        spellCheck={false}
        onChange={(e) => useEditor.setState({ project: { ...project, name: e.target.value } })}
        title="Proje adı"
      />

      <div className="topbar-center">
        <div className="aspect-chips">
          {aspects.map((a) => (
            <button
              key={a.label}
              type="button"
              className={project.width === a.w && project.height === a.h ? 'active' : ''}
              onClick={() => setProjectSettings({ width: a.w, height: a.h })}
              title={`${a.w} × ${a.h}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>

      <div className="topbar-right">
        <IconButton label="Kısayollar" title="Kısayollar (?)" onClick={onHelp}>
          <CircleHelp size={16} />
        </IconButton>
        <IconButton label="Proje aç" title="Proje aç" onClick={() => void useEditor.getState().loadProjectFile()}>
          <FolderOpen size={16} />
        </IconButton>
        <IconButton
          label="Projeyi kaydet"
          title="Projeyi kaydet (Ctrl+S)"
          onClick={() => void useEditor.getState().saveProjectFile()}
        >
          <Save size={16} />
        </IconButton>
        <span className="tl-sep" />
        <IconButton label="Geri al" disabled={!canUndo} onClick={() => useEditor.getState().undo()}>
          <Undo2 size={16} />
        </IconButton>
        <IconButton label="Yinele" disabled={!canRedo} onClick={() => useEditor.getState().redo()}>
          <Redo2 size={16} />
        </IconButton>
        <button type="button" className="export-btn" onClick={onExport}>
          <Download size={15} />
          Dışa Aktar
        </button>
      </div>
    </header>
  )
}
