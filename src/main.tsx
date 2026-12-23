import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './chrome.css'
import { useEditor } from './store'
import { createFileSink, exportProject, estimateBitrate } from './lib/export'
import { buildAsset, bridge } from './lib/media'
import { useLibrary } from './lib/library'
import { projectDuration } from './types'

const container = document.getElementById('root')
if (!container) throw new Error('root bulunamadı')
createRoot(container).render(<App />)

// Geliştirme / otomasyon köprüsü
;(window as unknown as { __kurgu: unknown }).__kurgu = {
  useEditor,
  useLibrary,
  exportProject,
  createFileSink,
  estimateBitrate,
  buildAsset,
  bridge,
  projectDuration,
}
