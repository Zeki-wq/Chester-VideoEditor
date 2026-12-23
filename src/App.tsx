import { useEffect, useRef, useState } from 'react'
import { TopBar } from './components/TopBar'
import { MediaPanel } from './components/MediaPanel'
import { Preview } from './components/Preview'
import { Timeline } from './components/Timeline'
import { Inspector } from './components/Inspector'
import { ExportDialog } from './components/ExportDialog'
import { HomeScreen } from './components/HomeScreen'
import { UpdateDialog } from './components/UpdateDialog'
import { AIConnectDialog, useAiBridgeUI } from './components/AIConnectDialog'
import { CommandPalette } from './components/CommandPalette'
import { DrawerHost } from './components/DrawerHost'
import { Modal, Toast } from './components/ui'
import { useEditor, type MaximizePanel } from './store'
import {
  LEFT_DEFAULT,
  LEFT_MAX,
  LEFT_MIN,
  RIGHT_DEFAULT,
  RIGHT_MAX,
  RIGHT_MIN,
  useLayout,
} from './lib/layout'
import { useUpdater } from './lib/update'
import { initAIBridge, useAiConfirm } from './lib/aiCommands'
import { projectDuration } from './types'
import { importFromFiles } from './lib/media'
import { ensureAllAudioBuffers } from './lib/audio'
import { useLibrary } from './lib/library'
import { getLiveTime } from './lib/playbackBus'
import { flushAutosave, formatAutosaveTime, scheduleAutosave, writeAutosave } from './lib/autosave'

const FONT_EXT = ['ttf', 'otf', 'woff', 'woff2']

export default function App() {
  const [exportOpen, setExportOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [showHelp, setShowHelp] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  const hoveredPanel = useRef<MaximizePanel>('preview')
  const view = useEditor((s) => s.view)
  const maximized = useEditor((s) => s.maximized)
  const drawer = useEditor((s) => s.drawer)
  const aiConfirm = useAiConfirm((s) => s.pending)
  const assets = useEditor((s) => s.assets)
  const toast = useEditor((s) => s.toast)
  const autosavePending = useEditor((s) => s.autosavePending)
  const hasClips = useEditor((s) => s.project.clips.length > 0)
  const missingCount = useEditor((s) => s.assets.filter((a) => a.missing).length)
  const autosaveAt = useEditor((s) => s.autosaveAt)
  const leftWidth = useLayout((s) => s.leftWidth)
  const leftCollapsed = useLayout((s) => s.leftCollapsed)
  const rightWidth = useLayout((s) => s.rightWidth)
  const rightCollapsed = useLayout((s) => s.rightCollapsed)
  const setLeftWidth = useLayout((s) => s.setLeftWidth)
  const setRightWidth = useLayout((s) => s.setRightWidth)

  const beginResize = (
    e: React.PointerEvent,
    side: 'left' | 'right',
    startWidth: number,
  ) => {
    if (e.button !== 0) return
    e.preventDefault()
    const startX = e.clientX
    let last = startWidth
    document.body.classList.add('is-resizing-ep')
    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX
      if (side === 'left') {
        last = startWidth + dx
        setLeftWidth(last)
      } else {
        last = startWidth - dx
        setRightWidth(last)
      }
    }
    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      document.body.classList.remove('is-resizing-ep')
      if (side === 'left') setLeftWidth(last)
      else setRightWidth(last)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
  }

  const onResizerKey = (e: React.KeyboardEvent, side: 'left' | 'right') => {
    const min = side === 'left' ? LEFT_MIN : RIGHT_MIN
    const max = side === 'left' ? LEFT_MAX : RIGHT_MAX
    const cur = side === 'left' ? leftWidth : rightWidth
    let next: number | null = null
    if (e.key === 'ArrowRight') next = side === 'left' ? cur + 4 : cur - 4
    else if (e.key === 'ArrowLeft') next = side === 'left' ? cur - 4 : cur + 4
    else if (e.key === 'Home') next = min
    else if (e.key === 'End') next = max
    if (next === null) return
    e.preventDefault()
    e.stopPropagation()
    const clamped = Math.min(max, Math.max(min, next))
    if (side === 'left') setLeftWidth(clamped)
    else setRightWidth(clamped)
  }

  useEffect(() => {
    document.documentElement.dataset.theme = useEditor.getState().theme
    void useLibrary.getState().load()
    useUpdater.getState().init()
    initAIBridge()
    void useAiBridgeUI.getState().refresh()
  }, [])

  useEffect(() => {
    ensureAllAudioBuffers(assets)
  }, [assets])

  // Otomatik kayıt: proje değiştikçe debounce'lu yedek.
  useEffect(() => {
    const unsubscribe = useEditor.subscribe((s, prev) => {
      if (s.project === prev.project && s.assets === prev.assets) return
      scheduleAutosave(s.project, s.assets, () => useEditor.setState({ autosaveAt: Date.now() }))
    })
    const onUnload = () => {
      flushAutosave()
      const s = useEditor.getState()
      if (s.project.clips.length) writeAutosave(s.project, s.assets)
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      unsubscribe()
      window.removeEventListener('beforeunload', onUnload)
      flushAutosave()
    }
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return
      // Modal açıkken düzenleme kısayolları çalışmasın
      if (document.querySelector('.modal-backdrop')) return
      const st = useEditor.getState()
      if (st.view === 'home') return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()

      if (mod) {
        if (key === 'z') {
          e.preventDefault()
          if (e.shiftKey) st.redo()
          else st.undo()
          return
        }
        if (key === 'y') {
          e.preventDefault()
          st.redo()
          return
        }
        if (key === 'c') {
          e.preventDefault()
          st.copySelected()
          return
        }
        if (key === 'v') {
          e.preventDefault()
          st.pasteClipboard()
          return
        }
        if (key === 'd') {
          e.preventDefault()
          st.duplicateSelected()
          return
        }
        if (key === 's') {
          e.preventDefault()
          void st.saveProjectFile()
          return
        }
        if (key === 'o') {
          e.preventDefault()
          void st.loadProjectFile()
          return
        }
        if (key === 'e') {
          e.preventDefault()
          setExportOpen(true)
          return
        }
        if (key === 'a') {
          e.preventDefault()
          useEditor.setState({ selected: st.project.clips.map((c) => c.id) })
          return
        }
        if (key === 'g') {
          e.preventDefault()
          if (e.shiftKey) st.ungroupSelected()
          else st.groupSelected()
          return
        }
        if (key === 'k') {
          e.preventDefault()
          setPaletteOpen((v) => !v)
          return
        }
        return
      }

      switch (e.code) {
        case 'Digit2':
          if (e.shiftKey) {
            e.preventDefault()
            st.toggleDrawer('source')
          }
          break
        case 'Digit6':
          if (e.shiftKey) {
            e.preventDefault()
            st.toggleDrawer('mixer')
          }
          break
        case 'Backquote':
          if (e.shiftKey) {
            e.preventDefault()
            st.toggleMaximize(hoveredPanel.current ?? 'preview')
          }
          break
        case 'KeyV':
          e.preventDefault()
          st.setTool('select')
          break
        case 'KeyC':
          e.preventDefault()
          st.setTool('razor')
          break
        case 'KeyB':
          e.preventDefault()
          st.setTool('ripple')
          break
        case 'KeyY':
          e.preventDefault()
          st.setTool('slip')
          break
        case 'KeyR':
          e.preventDefault()
          st.setTool('stretch')
          break
        case 'KeyJ':
          e.preventDefault()
          st.shuttle(-1)
          break
        case 'KeyK':
          e.preventDefault()
          st.shuttle(0)
          break
        case 'KeyL':
          e.preventDefault()
          st.shuttle(1)
          break
        case 'KeyI':
          e.preventDefault()
          st.setInPoint(st.playing ? getLiveTime() : st.playhead)
          break
        case 'KeyO':
          e.preventDefault()
          st.setOutPoint(st.playing ? getLiveTime() : st.playhead)
          break
        case 'KeyX':
          if (e.altKey) {
            e.preventDefault()
            st.clearInOut()
          }
          break
        case 'KeyM':
          e.preventDefault()
          st.addMarker(st.playing ? getLiveTime() : st.playhead)
          break
        case 'Escape':
          if (st.maximized) {
            e.preventDefault()
            st.toggleMaximize(st.maximized)
            break
          }
          st.setTool('select')
          st.clearSelection()
          break
        case 'Space':
          e.preventDefault()
          st.togglePlay()
          break
        case 'ArrowLeft':
          e.preventDefault()
          st.stepFrames(e.shiftKey ? -st.project.fps : -1)
          break
        case 'ArrowRight':
          e.preventDefault()
          st.stepFrames(e.shiftKey ? st.project.fps : 1)
          break
        case 'Home':
          e.preventDefault()
          st.setPlayhead(0)
          break
        case 'End':
          e.preventDefault()
          st.setPlayhead(projectDuration(st.project))
          break
        case 'Delete':
        case 'Backspace':
          e.preventDefault()
          if (e.shiftKey) st.deleteSelected()
          else st.rippleDeleteSelected()
          break
        case 'KeyS':
          e.preventDefault()
          st.splitAtPlayhead()
          break
        case 'KeyT':
          e.preventDefault()
          st.addTextClip()
          break
        case 'KeyD':
          e.preventDefault()
          st.duplicateSelected()
          break
        case 'Slash':
          if (e.shiftKey) {
            e.preventDefault()
            setShowHelp((v) => !v)
          }
          break
        case 'Equal':
        case 'NumpadAdd':
          e.preventDefault()
          st.setZoom(st.zoom * 1.2)
          break
        case 'Minus':
        case 'NumpadSubtract':
          e.preventDefault()
          st.setZoom(st.zoom * 0.8)
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const confirmModal = (
    <Modal
      open={!!aiConfirm}
      onClose={() => useAiConfirm.getState().answer(false)}
      title={aiConfirm?.title || 'AI İşlem Onayı'}
      width={440}
    >
      {aiConfirm ? (
        <div className="ai-confirm">
          <p>{aiConfirm.description}</p>
          <div className="update-actions">
            <button type="button" className="btn-ghost" onClick={() => useAiConfirm.getState().answer(false)}>
              Reddet
            </button>
            <button type="button" className="btn-primary" onClick={() => useAiConfirm.getState().answer(true)}>
              {aiConfirm.confirmLabel}
            </button>
          </div>
        </div>
      ) : null}
    </Modal>
  )

  if (view === 'home') {
    return (
      <>
        <HomeScreen />
        <UpdateDialog />
        <AIConnectDialog />
        {confirmModal}
      </>
    )
  }

  return (
    <div
      className={`app${drawer && drawer !== 'mixer' ? ' has-drawer' : ''}`}
      data-maximized={maximized ?? undefined}
      data-left-collapsed={leftCollapsed ? 'true' : undefined}
      data-right-collapsed={rightCollapsed ? 'true' : undefined}
      style={
        {
          '--ep-left-w': `${leftWidth}px`,
          '--ep-right-w': `${rightWidth}px`,
        } as React.CSSProperties
      }
      onPointerMove={(e) => {
        const p = (e.target as HTMLElement | null)?.closest('[data-panel]')?.getAttribute('data-panel')
        if (p === 'media' || p === 'preview' || p === 'inspector' || p === 'timeline') {
          hoveredPanel.current = p
        }
      }}
      onDragEnter={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        dragDepth.current += 1
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.dataTransfer.types.includes('Files')) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDragging(false)
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault()
      }}
      onDrop={async (e) => {
        if (e.defaultPrevented) return
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        dragDepth.current = 0
        setDragging(false)
        const files = Array.from(e.dataTransfer.files)
        if (!files.length) return
        const media: File[] = []
        let fonts = 0
        let packs = 0
        for (const file of files) {
          const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
          if (FONT_EXT.includes(ext)) {
            const font = await useLibrary.getState().addFont(file)
            if (font) fonts += 1
          } else if (ext === 'json') {
            try {
              const text = await file.text()
              packs += useLibrary.getState().importFilterPack(text, file.name)
            } catch (err) {
              useEditor.getState().notify(err instanceof Error ? err.message : 'Efekt paketi okunamadı')
            }
          } else {
            media.push(file)
          }
        }
        if (media.length) {
          const imported = await importFromFiles(media)
          for (const asset of imported) useEditor.getState().addAsset(asset)
          if (!imported.length) useEditor.getState().notify('Dosyalar açılamadı')
        }
        if (fonts) useEditor.getState().notify(`${fonts} font eklendi`)
        if (packs) useEditor.getState().notify(`${packs} efekt eklendi`)
      }}
    >
      <TopBar onExport={() => setExportOpen(true)} onHelp={() => setShowHelp(true)} onCommand={() => setPaletteOpen(true)} />

      {autosavePending && !hasClips ? (
        <div className="recovery-bar">
          <span>
            Kaydedilmemiş çalışma bulundu — {formatAutosaveTime(autosavePending.savedAt)}
          </span>
          <button type="button" className="recovery-primary" onClick={() => void useEditor.getState().restoreAutosave()}>
            Geri yükle
          </button>
          <button type="button" onClick={() => useEditor.getState().discardAutosave()}>
            Yoksay
          </button>
        </div>
      ) : null}

      {missingCount > 0 ? (
        <div className="recovery-bar warn">
          <span>{missingCount} medya dosyası bulunamadı</span>
          <button type="button" className="recovery-primary" onClick={() => void useEditor.getState().relinkAssets()}>
            Yeniden bağla
          </button>
        </div>
      ) : null}

      {autosaveAt && hasClips ? (
        <div className="autosave-note">Otomatik kayıt: {formatAutosaveTime(autosaveAt)}</div>
      ) : null}

      <div className="app-body">
        <MediaPanel />
        {!leftCollapsed ? (
          <div
            className="ep-resizer ep-resizer-left"
            role="separator"
            aria-orientation="vertical"
            aria-label="Sol panel genişliği"
            aria-valuemin={LEFT_MIN}
            aria-valuemax={LEFT_MAX}
            aria-valuenow={leftWidth}
            tabIndex={0}
            title="Sürükleyerek genişlet · Çift tık: varsayılan"
            onPointerDown={(e) => beginResize(e, 'left', leftWidth)}
            onKeyDown={(e) => onResizerKey(e, 'left')}
            onDoubleClick={() => setLeftWidth(LEFT_DEFAULT)}
          />
        ) : null}
        <Preview />
        {!rightCollapsed ? (
          <div
            className="ep-resizer ep-resizer-right"
            role="separator"
            aria-orientation="vertical"
            aria-label="Denetçi genişliği"
            aria-valuemin={RIGHT_MIN}
            aria-valuemax={RIGHT_MAX}
            aria-valuenow={rightWidth}
            tabIndex={0}
            title="Sürükleyerek genişlet · Çift tık: varsayılan"
            onPointerDown={(e) => beginResize(e, 'right', rightWidth)}
            onKeyDown={(e) => onResizerKey(e, 'right')}
            onDoubleClick={() => setRightWidth(RIGHT_DEFAULT)}
          />
        ) : null}
        <Inspector />
        <DrawerHost />
      </div>

      <Timeline />

      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
      <UpdateDialog />
      <AIConnectDialog />
      {confirmModal}

      <Modal open={showHelp} onClose={() => setShowHelp(false)} title="Kısayollar ve İpuçları" width={760}>
        <div className="help-grid">
          <div className="help-col">
            <h4>Araçlar</h4>
            <div className="help-row">
              <span>Seçim aracı</span>
              <kbd>V</kbd>
            </div>
            <div className="help-row">
              <span>Jilet / kesme aracı</span>
              <kbd>C</kbd>
            </div>
            <div className="help-row">
              <span>Ripple / Slip aracı</span>
              <kbd>B / Y</kbd>
            </div>
            <div className="help-row">
              <span>Giriş / Çıkış (In/Out)</span>
              <kbd>I / O</kbd>
            </div>
            <div className="help-row">
              <span>İşaretçi ekle (Marker)</span>
              <kbd>M</kbd>
            </div>
            <div className="help-row">
              <span>İmleçte böl</span>
              <kbd>S</kbd>
            </div>
            <div className="help-row">
              <span>Kopyala / Yapıştır</span>
              <kbd>Ctrl + C / Ctrl + V</kbd>
            </div>
            <div className="help-row">
              <span>Sil (boşluğu kapat)</span>
              <kbd>Del</kbd>
            </div>
            <div className="help-row">
              <span>Boşluk bırakarak sil</span>
              <kbd>Shift + Del</kbd>
            </div>
            <div className="help-row">
              <span>Seçim kutusu</span>
              <kbd>Boş alanda sürükle</kbd>
            </div>
            <div className="help-row">
              <span>Klip menüsü</span>
              <kbd>Sağ tık</kbd>
            </div>
            <div className="help-row">
              <span>Çoğalt</span>
              <kbd>Ctrl + D</kbd>
            </div>
            <div className="help-row">
              <span>Geri al / Yinele</span>
              <kbd>Ctrl + Z / Ctrl + Shift + Z</kbd>
            </div>
            <div className="help-row">
              <span>Tümünü seç</span>
              <kbd>Ctrl + A</kbd>
            </div>
            <div className="help-row">
              <span>Klipleri grupla / çöz</span>
              <kbd>Ctrl + G / Ctrl + Shift + G</kbd>
            </div>
          </div>
          <div className="help-col">
            <h4>Oynatma ve Proje</h4>
            <div className="help-row">
              <span>Oynat / Duraklat</span>
              <kbd>Boşluk</kbd>
            </div>
            <div className="help-row">
              <span>Shuttle (Geri / Dur / İleri 2×-4×)</span>
              <kbd>J / K / L</kbd>
            </div>
            <div className="help-row">
              <span>Kare geri / ileri</span>
              <kbd>← →</kbd>
            </div>
            <div className="help-row">
              <span>1 saniye geri / ileri</span>
              <kbd>Shift + ← →</kbd>
            </div>
            <div className="help-row">
              <span>Başa / sona</span>
              <kbd>Home / End</kbd>
            </div>
            <div className="help-row">
              <span>Metin ekle</span>
              <kbd>T</kbd>
            </div>
            <div className="help-row">
              <span>Yakınlaştır / uzaklaştır</span>
              <kbd>+ / −</kbd>
            </div>
            <div className="help-row">
              <span>Projeyi kaydet / aç</span>
              <kbd>Ctrl + S / Ctrl + O</kbd>
            </div>
            <div className="help-row">
              <span>Dışa aktar</span>
              <kbd>Ctrl + E</kbd>
            </div>
            <div className="help-row">
              <span>Kaynak Monitörü / Ses Mikseri</span>
              <kbd>Shift + 2 / Shift + 6</kbd>
            </div>
            <div className="help-row">
              <span>Paneli Büyüt / Küçült</span>
              <kbd>Shift + `</kbd>
            </div>
            <div className="help-row">
              <span>Hızlı komut çubuğu</span>
              <kbd>Ctrl + K</kbd>
            </div>
            <div className="help-row">
              <span>Rate Stretch aracı</span>
              <kbd>R</kbd>
            </div>
            <div className="help-row">
              <span>Kısayol listesi</span>
              <kbd>Shift + ?</kbd>
            </div>
          </div>
        </div>
        <div className="help-tip">
          <b>Seçim (V):</b> klipleri taşır, kenarlarından kırpar. Boş alanda sürükleyerek seçim kutusu açabilir,
          Shift ile seçime ekleyebilirsin. <b>Jilet (C):</b> klip üzerine tıkladığın noktadan keser. Silme işlemi
          varsayılan olarak boşluğu kapatır; boşluk bırakmak için Shift + Del kullan. Birden fazla seçili klibi
          birlikte sürükleyebilirsin. Kliplere sağ tıklayarak hızlı işlem menüsünü aç. Önizlemede seçili klibi
          fareyle sürükleyerek konumlandırabilirsin. TTF/OTF/WOFF font dosyalarını veya efekt paketi JSON’unu
          pencereye sürükleyerek kütüphaneye ekleyebilirsin.
        </div>
      </Modal>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} onExport={() => setExportOpen(true)} />
      {toast ? <Toast text={toast.text} /> : null}
      {dragging ? (
        <div className="drop-overlay">
          <div className="drop-box">Videoyu bırak, Chester’a ekle</div>
        </div>
      ) : null}
    </div>
  )
}
