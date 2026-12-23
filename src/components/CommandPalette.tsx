import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, Sparkles } from 'lucide-react'
import { APP_THEMES, useEditor } from '../store'
import { useAiBridgeUI } from './AIConnectDialog'
import { formatYouTubeChapters } from '../lib/brandKit'

interface PaletteAction {
  id: string
  label: string
  category: string
  keywords: string
  run: () => void | Promise<void>
}

export function CommandPalette({
  open,
  onClose,
  onExport,
}: {
  open: boolean
  onClose: () => void
  onExport: () => void
}) {
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIdx(0)
    const t = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(t)
  }, [open])

  const actions = useMemo<PaletteAction[]>(() => {
    const st = () => useEditor.getState()
    const pickVideo = () => {
      const s = st()
      return s.project.clips.find((c) => s.selected.includes(c.id) && c.type === 'video')
        ?? s.project.clips.find((c) => c.type === 'video')
    }
    const pickVisual = () => {
      const s = st()
      return s.project.clips.find((c) => s.selected.includes(c.id) && (c.type === 'video' || c.type === 'image'))
        ?? s.project.clips.find((c) => c.type === 'video' || c.type === 'image')
    }
    const themeActions: PaletteAction[] = APP_THEMES.map((t) => ({
      id: `theme-${t.id}`,
      label: `Tema: ${t.label} (${t.desc})`,
      category: 'Tema',
      keywords: `tema theme renk color ${t.id} ${t.label.toLowerCase()}`,
      run: () => {
        st().setTheme(t.id)
        st().notify(`Tema değiştirildi: ${t.label}`)
      },
    }))
    return [
      ...themeActions,
      {
        id: 'detach-audio',
        label: 'Sesi Videodan Ayır (Linked A/V)',
        category: 'Ses & Kurgu',
        keywords: 'ses ayir detach audio video',
        run: () => {
          const v = pickVideo()
          if (!v) return st().notify('Video klibi bulunamadı')
          st().detachAudio(v.id)
        },
      },
      {
        id: 'j-cut',
        label: 'J-Cut Uygula (0.5 sn ses önde)',
        category: 'Ses & Kurgu',
        keywords: 'jcut j-cut sinematik ses',
        run: () => {
          const v = pickVideo()
          if (!v) return st().notify('Video klibi bulunamadı')
          st().applyJLCut(v.id, 'j', 0.5)
        },
      },
      {
        id: 'l-cut',
        label: 'L-Cut Uygula (0.5 sn ses devam)',
        category: 'Ses & Kurgu',
        keywords: 'lcut l-cut sinematik ses',
        run: () => {
          const v = pickVideo()
          if (!v) return st().notify('Video klibi bulunamadı')
          st().applyJLCut(v.id, 'l', 0.5)
        },
      },
      {
        id: 'freeze-frame',
        label: 'Kare Dondur (Freeze Frame · 2 sn)',
        category: 'Kurgu',
        keywords: 'freeze frame kare dondur',
        run: () => void st().freezeFrameAtPlayhead(2),
      },
      {
        id: 'scene-detect',
        label: 'Otomatik Sahne Algıla ve Böl',
        category: 'Otomasyon',
        keywords: 'sahne algila scene cut detect bol',
        run: () => void st().detectScenesForSelected('split'),
      },
      {
        id: 'privacy-blur',
        label: 'Gizlilik / Sansür Kutusu Ekle (Blur)',
        category: 'Efekt',
        keywords: 'sansur gizlilik blur mozaik yuz plaka privacy',
        run: () => {
          const c = pickVisual()
          if (!c) return st().notify('Görsel veya video klip seç')
          st().addPrivacyBox(c.id)
        },
      },
      {
        id: 'blur-bg',
        label: 'Akıllı Bulanık Arka Planı Aç / Kapat',
        category: 'Görünüm',
        keywords: 'bulanik arka plan blur fill 9:16 dikey',
        run: () => {
          const next = !st().project.blurBackground
          st().setProjectSettings({ blurBackground: next })
          st().notify(next ? 'Akıllı bulanık arka plan açıldı' : 'Bulanık arka plan kapatıldı')
        },
      },
      {
        id: 'reframe-916',
        label: 'Otomatik 9:16 Dikey Kadraja Çevir',
        category: 'Sosyal Medya',
        keywords: '9:16 tiktok reels shorts dikey reframe',
        run: () => void st().autoReframeToVertical(),
      },
      {
        id: 'brand-kit',
        label: 'Marka Kitini Uygula (Filigran + Alt Bant)',
        category: 'Marka',
        keywords: 'marka kiti brand kit filigran logo alt bant',
        run: () => st().applyBrandKitToProject(true),
      },
      {
        id: 'normalize-lufs',
        label: 'Sesi -14 LUFS Yayın Seviyesine Eşitle',
        category: 'Ses',
        keywords: 'lufs normalize ses dengele',
        run: () => {
          const s = st()
          const c = s.project.clips.find((x) => s.selected.includes(x.id)) ?? s.project.clips.find((x) => x.type === 'audio' || x.type === 'video')
          if (!c) return st().notify('Sesli klip bulunamadı')
          void st().normalizeClipLoudness(c.id, -14)
        },
      },
      {
        id: 'detect-beats',
        label: 'Ritim Vuruşlarını Otomatik İşaretle (Beat Sync)',
        category: 'Ses',
        keywords: 'beat ritim sync isaretci',
        run: () => void st().detectBeatsForSelected(),
      },
      {
        id: 'yt-chapters',
        label: 'YouTube Bölüm Zaman Damgalarını Kopyala',
        category: 'Sosyal Medya',
        keywords: 'youtube bolum chapters zaman damgasi isaretci',
        run: async () => {
          const text = formatYouTubeChapters(st().project.markers ?? [])
          if (!text) return st().notify('Önce işaretçi ekle (M)')
          await navigator.clipboard.writeText(text).catch(() => {})
          st().notify('YouTube bölümleri panoya kopyalandı')
        },
      },
      {
        id: 'pack-project',
        label: 'Projeyi Paketle (Taşınabilir Klasör)',
        category: 'Proje',
        keywords: 'paketle collect pack arsivle tasi',
        run: () => void st().collectPackProject(),
      },
      {
        id: 'ai-bridge',
        label: 'AI Stüdyosu & MCP Köprüsünü Aç',
        category: 'AI',
        keywords: 'ai mcp claude cursor gemini bagla kopru',
        run: () => useAiBridgeUI.getState().setOpen(true),
      },
      {
        id: 'export',
        label: 'Videoyu Dışa Aktar (MP4 / H.265 / WebM / GIF / EDL)',
        category: 'Çıktı',
        keywords: 'export disa aktar render mp4 h265 gif edl fcpxml',
        run: () => onExport(),
      },
    ]
  }, [onExport])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return actions
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.keywords.includes(q),
    )
  }, [actions, query])

  if (!open) return null

  const execute = (item: PaletteAction) => {
    onClose()
    void item.run()
  }

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="cmd-palette" onMouseDown={(e) => e.stopPropagation()}>
        <div className="cmd-palette-head">
          <Search size={15} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIdx(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                onClose()
              } else if (e.key === 'ArrowDown') {
                e.preventDefault()
                setActiveIdx((i) => Math.min(filtered.length - 1, i + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setActiveIdx((i) => Math.max(0, i - 1))
              } else if (e.key === 'Enter' && filtered[activeIdx]) {
                e.preventDefault()
                execute(filtered[activeIdx])
              }
            }}
            placeholder="Ne yapmak istiyorsun? (örn. ses ayır, j-cut, 9:16, sansür, filigran…)"
            spellCheck={false}
          />
          <kbd>ESC</kbd>
        </div>
        <div className="cmd-palette-list">
          {filtered.length === 0 ? (
            <div className="cmd-palette-empty">Eşleşen komut bulunamadı</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`cmd-palette-row ${idx === activeIdx ? 'active' : ''}`}
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => execute(item)}
              >
                <span className="cmd-palette-title">
                  <Sparkles size={12} /> {item.label}
                </span>
                <em className="cmd-palette-cat">{item.category}</em>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
