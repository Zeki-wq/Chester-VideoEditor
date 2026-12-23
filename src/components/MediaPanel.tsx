import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Droplets,
  FileJson,
  Film,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MonitorPlay,
  Music,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Type,
  Upload,
  Wand2,
  Waves,
  Wind,
  X,
  ZoomIn,
  Volume2,
} from 'lucide-react'
import { useEditor, type LeftTab } from '../store'
import { useLayout } from '../lib/layout'
import { importFromDialogDetailed, importFromFiles, bridge, buildAsset, createProxyForAsset } from '../lib/media'
import { allFilters, EFFECTS, EFFECT_CATEGORIES, EFFECT_MAP, type EffectCategory } from '../lib/effects'
import { useLibrary } from '../lib/library'
import { fontOptions } from '../lib/fonts'
import { TEXT_PRESETS } from '../lib/textPresets'
import { GRAPHIC_TEMPLATES } from '../lib/graphicTemplates'
import { formatDurationShort } from '../lib/time'
import type { TextAnimation, TransitionKind } from '../types'
import { Button, IconButton, Select, Slider, Toggle } from './ui'

import { TRANSITIONS, TRANSITION_CATEGORIES, type TransitionDef } from '../lib/transitions'
import { SPUNKRAM_ASSETS, spunkramGroups, spunkramUrl } from '../lib/spunkram'
import { SFXPalettePanel } from './media/SFXPalettePanel'
import { CaptionPanel } from './media/CaptionPanel'
import { SilencePanel } from './media/SilencePanel'
import { StylePackPanel } from './media/StylePackPanel'

const TEXT_ANIMATIONS: Array<{ id: TextAnimation; label: string; category: string }> = [
  { id: 'none', label: 'Yok', category: 'Temel' },
  { id: 'fade', label: 'Belirme', category: 'Temel' },
  { id: 'pop', label: 'Pop', category: 'Temel' },
  { id: 'scale', label: 'Ölçek', category: 'Temel' },
  { id: 'typewriter', label: 'Daktilo', category: 'Temel' },
  { id: 'blur', label: 'Bulanık', category: 'Temel' },
  { id: 'neon', label: 'Neon', category: 'Temel' },
  { id: 'wave', label: 'Dalga', category: 'Temel' },
  { id: 'bounce', label: 'Zıpla', category: 'Temel' },
  { id: 'elastic', label: 'Elastik', category: 'Temel' },

  { id: 'slideUp', label: 'Yukarı kay', category: 'Kaydırma' },
  { id: 'slideDown', label: 'Aşağı kay', category: 'Kaydırma' },
  { id: 'slideLeft', label: 'Soldan kay', category: 'Kaydırma' },
  { id: 'slideRight', label: 'Sağdan kay', category: 'Kaydırma' },
  { id: 'slideInUp', label: 'Yukarıdan gir', category: 'Kaydırma' },
  { id: 'slideInDown', label: 'Aşağıdan gir', category: 'Kaydırma' },
  { id: 'slideInLeft', label: 'Soldan gir', category: 'Kaydırma' },
  { id: 'slideInRight', label: 'Sağdan gir', category: 'Kaydırma' },
  { id: 'slideOutUp', label: 'Yukarı çık', category: 'Kaydırma' },
  { id: 'slideOutDown', label: 'Aşağı çık', category: 'Kaydırma' },
  { id: 'slideOutLeft', label: 'Sola çık', category: 'Kaydırma' },
  { id: 'slideOutRight', label: 'Sağa çık', category: 'Kaydırma' },

  { id: 'slideUpFade', label: 'Yukarı + fade', category: 'Fade' },
  { id: 'slideDownFade', label: 'Aşağı + fade', category: 'Fade' },
  { id: 'slideLeftFade', label: 'Soldan + fade', category: 'Fade' },
  { id: 'slideRightFade', label: 'Sağdan + fade', category: 'Fade' },
  { id: 'fadeInUp', label: 'Fade yukarı', category: 'Fade' },
  { id: 'fadeInDown', label: 'Fade aşağı', category: 'Fade' },
  { id: 'fadeInLeft', label: 'Fade soldan', category: 'Fade' },
  { id: 'fadeInRight', label: 'Fade sağdan', category: 'Fade' },
  { id: 'fadeOutUp', label: 'Fade çık yukarı', category: 'Fade' },
  { id: 'fadeOutDown', label: 'Fade çık aşağı', category: 'Fade' },
  { id: 'fadeOutLeft', label: 'Fade çık sol', category: 'Fade' },
  { id: 'fadeOutRight', label: 'Fade çık sağ', category: 'Fade' },

  { id: 'zoom', label: 'Zoom', category: 'Zoom' },
  { id: 'zoomFade', label: 'Zoom + fade', category: 'Zoom' },
  { id: 'zoomInCenter', label: 'Merkezden büyü', category: 'Zoom' },
  { id: 'zoomOutCenter', label: 'Merkezden küçül', category: 'Zoom' },
  { id: 'zoomInUp', label: 'Zoom yukarı', category: 'Zoom' },
  { id: 'zoomInDown', label: 'Zoom aşağı', category: 'Zoom' },
  { id: 'zoomInLeft', label: 'Zoom soldan', category: 'Zoom' },
  { id: 'zoomInRight', label: 'Zoom sağdan', category: 'Zoom' },
  { id: 'zoomOutUp', label: 'Zoom çık yukarı', category: 'Zoom' },
  { id: 'zoomOutDown', label: 'Zoom çık aşağı', category: 'Zoom' },
  { id: 'zoomOutLeft', label: 'Zoom çık sol', category: 'Zoom' },
  { id: 'zoomOutRight', label: 'Zoom çık sağ', category: 'Zoom' },

  { id: 'bounceIn', label: 'Bounce gir', category: 'Bounce' },
  { id: 'bounceInUp', label: 'Bounce yukarı', category: 'Bounce' },
  { id: 'bounceInDown', label: 'Bounce aşağı', category: 'Bounce' },
  { id: 'bounceInLeft', label: 'Bounce soldan', category: 'Bounce' },
  { id: 'bounceInRight', label: 'Bounce sağdan', category: 'Bounce' },
  { id: 'bounceOut', label: 'Bounce çık', category: 'Bounce' },
  { id: 'bounceOutUp', label: 'Bounce çık yukarı', category: 'Bounce' },
  { id: 'bounceOutDown', label: 'Bounce çık aşağı', category: 'Bounce' },
  { id: 'bounceOutLeft', label: 'Bounce çık sol', category: 'Bounce' },
  { id: 'bounceOutRight', label: 'Bounce çık sağ', category: 'Bounce' },

  { id: 'flip', label: 'Flip', category: 'Flip' },
  { id: 'flipX', label: 'Flip X', category: 'Flip' },
  { id: 'flipY', label: 'Flip Y', category: 'Flip' },
  { id: 'flipInX', label: 'Flip X gir', category: 'Flip' },
  { id: 'flipInY', label: 'Flip Y gir', category: 'Flip' },
  { id: 'flipOutX', label: 'Flip X çık', category: 'Flip' },
  { id: 'flipOutY', label: 'Flip Y çık', category: 'Flip' },

  { id: 'rotate', label: 'Döndür', category: 'Dönüş' },
  { id: 'rotateIn', label: 'Dönerek gir', category: 'Dönüş' },
  { id: 'rotateOut', label: 'Dönerek çık', category: 'Dönüş' },
  { id: 'rotateInUpLeft', label: 'Sol üstten dön', category: 'Dönüş' },
  { id: 'rotateInUpRight', label: 'Sağ üstten dön', category: 'Dönüş' },
  { id: 'rotateInDownLeft', label: 'Sol alttan dön', category: 'Dönüş' },
  { id: 'rotateInDownRight', label: 'Sağ alttan dön', category: 'Dönüş' },
  { id: 'rotateOutUpLeft', label: 'Sol üste dön', category: 'Dönüş' },
  { id: 'rotateOutUpRight', label: 'Sağ üste dön', category: 'Dönüş' },
  { id: 'rotateOutDownLeft', label: 'Sol alta dön', category: 'Dönüş' },
  { id: 'rotateOutDownRight', label: 'Sağ alta dön', category: 'Dönüş' },

  { id: 'hinge', label: 'Menteşe', category: 'Özel' },
  { id: 'hingeIn', label: 'Menteşe gir', category: 'Özel' },
  { id: 'hingeOut', label: 'Menteşe çık', category: 'Özel' },
  { id: 'jackIn', label: 'Jack in', category: 'Özel' },
  { id: 'jackInBox', label: 'Jack in box', category: 'Özel' },
  { id: 'rollIn', label: 'Yuvarlan gir', category: 'Özel' },
  { id: 'rollOut', label: 'Yuvarlan çık', category: 'Özel' },
  { id: 'rollInLeft', label: 'Soldan yuvarlan', category: 'Özel' },
  { id: 'rollInRight', label: 'Sağdan yuvarlan', category: 'Özel' },
  { id: 'rollOutLeft', label: 'Sola yuvarlan', category: 'Özel' },
  { id: 'rollOutRight', label: 'Sağa yuvarlan', category: 'Özel' },
  { id: 'lightSpeed', label: 'Işık hızı', category: 'Özel' },
  { id: 'perspectiveLeft', label: 'Perspektif sol', category: 'Özel' },
  { id: 'perspectiveRight', label: 'Perspektif sağ', category: 'Özel' },
  { id: 'perspectiveUp', label: 'Perspektif yukarı', category: 'Özel' },
  { id: 'perspectiveDown', label: 'Perspektif aşağı', category: 'Özel' },

  { id: 'blurIn', label: 'Bulanık gir', category: 'Blur' },
  { id: 'blurOut', label: 'Bulanık çık', category: 'Blur' },
  { id: 'swing', label: 'Sallan', category: 'Hareket' },
  { id: 'shake', label: 'Titre', category: 'Hareket' },
  { id: 'wobble', label: 'Yalpa', category: 'Hareket' },
  { id: 'pulse', label: 'Nabız', category: 'Hareket' },
  { id: 'heartbeat', label: 'Kalp atışı', category: 'Hareket' },

  { id: 'karaoke', label: 'Karaoke', category: 'Karaoke' },
  { id: 'karaokePop', label: 'Karaoke pop', category: 'Karaoke' },
  { id: 'karaokeSlide', label: 'Karaoke kay', category: 'Karaoke' },
  { id: 'karaokeFade', label: 'Karaoke fade', category: 'Karaoke' },
  { id: 'karaokeScale', label: 'Karaoke ölçek', category: 'Karaoke' },
  { id: 'karaokeBounce', label: 'Karaoke zıpla', category: 'Karaoke' },

  { id: 'calloutPop', label: 'Callout pop', category: 'Callout' },
  { id: 'calloutSlide', label: 'Callout kay', category: 'Callout' },
  { id: 'calloutLine', label: 'Callout çizgi', category: 'Callout' },
  { id: 'lowerThirdSlide', label: 'Alt bant kay', category: 'Alt Bant' },
  { id: 'socialPop', label: 'Sosyal pop', category: 'Sosyal' },
  { id: 'subscribePop', label: 'Abone pop', category: 'Sosyal' },
  { id: 'storyRise', label: 'Story yüksel', category: 'Story' },
  { id: 'glitchText', label: 'Glitch yazı', category: 'Glitch' },
  { id: 'glitchTextFast', label: 'Glitch hızlı', category: 'Glitch' },
  { id: 'typeGlitchIn', label: 'Glitch gir', category: 'Glitch' },
  { id: 'typeGlitchOut', label: 'Glitch çık', category: 'Glitch' },
  { id: 'elasticSnap', label: 'Elastik snap', category: 'Elastik' },
  { id: 'kineticStack', label: 'Kinetik yığın', category: 'Kinetik' },
  { id: 'typographySplit', label: 'Tipografi böl', category: 'Kinetik' },
  { id: 'titleReveal', label: 'Başlık aç', category: 'Başlık' },
  { id: 'titleWipe', label: 'Başlık sil', category: 'Başlık' },
  { id: 'bokehReveal', label: 'Bokeh belir', category: 'Bokeh' },
  { id: 'burnIn', label: 'Yanarak gir', category: 'Film' },
  { id: 'filmTitle', label: 'Film başlığı', category: 'Film' },
  { id: 'stomp', label: 'Damga vur', category: 'Vurgu' },
  { id: 'waveReveal', label: 'Dalga aç', category: 'Hareket' },
]

const LEFT_TABS: Array<{ id: LeftTab; label: string; title: string; Icon: typeof Film }> = [
  { id: 'media', label: 'Medya', title: 'Medya', Icon: Film },
  { id: 'effects', label: 'Efekt', title: 'Efektler', Icon: Sparkles },
  { id: 'transitions', label: 'Geçiş', title: 'Geçişler', Icon: Wand2 },
  { id: 'text', label: 'Yazı', title: 'Yazı', Icon: Type },
  { id: 'sfx', label: 'SFX', title: 'SFX / Ses Efektleri', Icon: Volume2 },
  { id: 'library', label: 'Kitaplık', title: 'Kütüphane', Icon: Layers },
]

type AssetView = 'list' | 'grid'
type AssetSort = 'recent' | 'name' | 'kind' | 'duration'

const ASSET_VIEW_KEY = 'chester.mediaView.v1'
const ASSET_SORT_KEY = 'chester.mediaSort.v1'

function loadAssetView(): AssetView {
  try {
    const raw = localStorage.getItem(ASSET_VIEW_KEY)
    return raw === 'list' ? 'list' : 'grid'
  } catch {
    return 'grid'
  }
}

function loadAssetSort(): AssetSort {
  try {
    const raw = localStorage.getItem(ASSET_SORT_KEY)
    if (raw === 'name' || raw === 'kind' || raw === 'duration') return raw
  } catch {
    // yoksay
  }
  return 'recent'
}

const KIND_ORDER: Record<string, number> = { video: 0, image: 1, audio: 2 }

/** Ses varlıkları için deterministik, sakin dalga formu önizlemesi. */
function WaveBars({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    let h = 2166136261
    for (let i = 0; i < seed.length; i++) {
      h ^= seed.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
    const out: number[] = []
    for (let i = 0; i < 22; i++) {
      h ^= h << 13
      h ^= h >>> 17
      h ^= h << 5
      const v = Math.abs(h % 100) / 100
      const env = Math.sin((i / 21) * Math.PI)
      out.push(Math.max(0.14, (0.35 + v * 0.65) * (0.45 + env * 0.55)))
    }
    return out
  }, [seed])
  return (
    <svg className="asset-wave" viewBox="0 0 88 28" preserveAspectRatio="none" aria-hidden>
      {bars.map((v, i) => {
        const h = Math.max(2, v * 26)
        return <rect key={i} x={i * 4} y={(28 - h) / 2} width={2.2} height={h} rx={1} />
      })}
    </svg>
  )
}

function AssetRow({ id, view = 'list' }: { id: string; view?: AssetView }) {
  const asset = useEditor((s) => s.assets.find((a) => a.id === id))
  const addAssetToTimeline = useEditor((s) => s.addAssetToTimeline)
  const isProxyBusy = useEditor((s) => !!s.proxyBusy[id])
  if (!asset) return null
  const canProxy = asset.kind === 'video' && !!bridge?.createProxy && !!asset.path

  const onCreateProxy = async (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isProxyBusy || asset.proxyUrl) return
    const st = useEditor.getState()
    st.setProxyBusy(asset.id, true)
    try {
      const res = await createProxyForAsset(asset)
      if (res) {
        useEditor.getState().setAssetProxy(asset.id, res.url, res.path)
      } else {
        useEditor.getState().notify('Proxy oluşturulamadı')
      }
    } catch {
      useEditor.getState().notify('Proxy oluşturma başarısız')
    } finally {
      useEditor.getState().setProxyBusy(asset.id, false)
    }
  }

  return (
    <div
      className={`asset-row is-${view}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-kurgu-asset', asset.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => addAssetToTimeline(asset.id)}
      onDoubleClick={(e) => {
        e.stopPropagation()
        useEditor.getState().openInSource(asset.id)
      }}
      title="Tıkla: Zaman çizelgesine ekle · Çift tıkla: Kaynak Monitörü"
    >
      <div className="asset-thumb">
        {asset.thumbnail ? (
          <img src={asset.thumbnail} alt="" draggable={false} />
        ) : asset.kind === 'audio' ? (
          <div className="asset-thumb-fallback is-audio">
            <WaveBars seed={asset.name} />
          </div>
        ) : (
          <div className="asset-thumb-fallback">
            {asset.kind === 'image' ? <ImageIcon size={18} /> : <Film size={18} />}
          </div>
        )}
        <span className="asset-kind">
          {asset.kind === 'video' ? <Film size={10} /> : asset.kind === 'audio' ? <Music size={10} /> : <ImageIcon size={10} />}
        </span>
      </div>
      <div className="asset-meta">
        <span className="asset-name">{asset.name}</span>
        <span className="asset-sub">
          {asset.kind === 'image' ? 'Görsel' : formatDurationShort(asset.duration)}
          {asset.width ? ` · ${asset.width}×${asset.height}` : ''}
        </span>
      </div>
      {asset.kind === 'video' && asset.proxyUrl ? (
        <span className="proxy-badge" title="Hızlı 540p proxy önizleme aktif">
          PROXY
        </span>
      ) : canProxy ? (
        <button
          type="button"
          className="proxy-btn"
          disabled={isProxyBusy}
          onClick={onCreateProxy}
          title="540p hızlı önizleme proxy oluştur"
        >
          {isProxyBusy ? <Loader2 size={11} className="spin" /> : 'Proxy'}
        </button>
      ) : null}
      <button
        type="button"
        className="asset-source"
        onClick={(e) => {
          e.stopPropagation()
          useEditor.getState().openInSource(asset.id)
        }}
        title="Kaynak Monitöründe ön izle ve kırp (Shift+2)"
      >
        <MonitorPlay size={13} />
      </button>
      <button
        type="button"
        className="asset-remove"
        onClick={(e) => {
          e.stopPropagation()
          useEditor.getState().removeAsset(asset.id)
        }}
        title="Kütüphaneden kaldır"
      >
        <X size={13} />
      </button>
      <button
        type="button"
        className="asset-add"
        onClick={(e) => {
          e.stopPropagation()
          addAssetToTimeline(asset.id)
        }}
        title="Zaman çizelgesine ekle"
      >
        <Plus size={14} />
      </button>
    </div>
  )
}

const FAV_EFFECTS_KEY = 'chester.favEffects.v1'

function loadFavEffects(): string[] {
  try {
    const raw = localStorage.getItem(FAV_EFFECTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

function saveFavEffects(list: string[]): void {
  try {
    localStorage.setItem(FAV_EFFECTS_KEY, JSON.stringify(list))
  } catch {
    // ignore storage quota/privacy errors
  }
}

export function MediaPanel() {
  const tab = useEditor((s) => s.leftTab)
  const setTab = useEditor((s) => s.setLeftTab)
  const assets = useEditor((s) => s.assets)
  const busy = useEditor((s) => s.importBusy)
  const selected = useEditor((s) => s.selected)
  const project = useEditor((s) => s.project)
  const customPresets = useEditor((s) => s.customPresets)
  const setHoverPreview = useEditor((s) => s.setHoverPreview)
  const customFilters = useLibrary((s) => s.customFilters)
  const fonts = useLibrary((s) => s.fonts)
  const luts = useLibrary((s) => s.luts)
  const [dragOver, setDragOver] = useState(false)
  const [assetQuery, setAssetQuery] = useState('')
  const [assetView, setAssetView] = useState<AssetView>(() => loadAssetView())
  const [assetSort, setAssetSort] = useState<AssetSort>(() => loadAssetSort())
  const leftCollapsed = useLayout((s) => s.leftCollapsed)
  const setLeftCollapsed = useLayout((s) => s.setLeftCollapsed)
  const [fxMode, setFxMode] = useState<'filters' | 'effects' | 'presets'>('filters')
  const [fxQuery, setFxQuery] = useState('')
  const [fxCategory, setFxCategory] = useState<EffectCategory | 'all' | 'fav'>('all')
  const [favEffects, setFavEffects] = useState<string[]>(() => loadFavEffects())
  const [presetName, setPresetName] = useState('')
  const [transitionSide, setTransitionSide] = useState<'in' | 'out' | 'both'>('both')
  const [transitionDuration, setTransitionDuration] = useState(0.6)
  const [transitionCategory, setTransitionCategory] = useState('all')
  const [transitionSfx, setTransitionSfx] = useState(false)
  const [spunkramBusy, setSpunkramBusy] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const fontInputRef = useRef<HTMLInputElement>(null)
  const packInputRef = useRef<HTMLInputElement>(null)
  const lutInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setHoverPreview(null)
  }, [tab, fxMode, setHoverPreview])

  useEffect(() => {
    return () => {
      useEditor.getState().setHoverPreview(null)
    }
  }, [])

  const toggleFavEffect = (effectType: string) => {
    setFavEffects((prev) => {
      const next = prev.includes(effectType) ? prev.filter((t) => t !== effectType) : [...prev, effectType]
      saveFavEffects(next)
      return next
    })
  }

  const selectedClip =
    selected.length === 1 ? project.clips.find((c) => c.id === selected[0]) : undefined

  const filters = useMemo(() => allFilters(), [customFilters])
  const visibleFilters = useMemo(() => {
    const q = fxQuery.trim().toLowerCase()
    if (!q) return filters
    return filters.filter((f) => f.name.toLowerCase().includes(q) || f.id.toLowerCase().includes(q))
  }, [filters, fxQuery])

  const visibleEffects = useMemo(() => {
    const q = fxQuery.trim().toLowerCase()
    return EFFECTS.filter((e) => {
      if (fxCategory === 'fav') {
        if (!favEffects.includes(e.type)) return false
      } else if (fxCategory !== 'all' && e.category !== fxCategory) {
        return false
      }
      if (!q) return true
      return e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.type.includes(q)
    })
  }, [fxQuery, fxCategory, favEffects])

  const visiblePresets = useMemo(() => {
    const q = fxQuery.trim().toLowerCase()
    if (!q) return customPresets
    return customPresets.filter((p) => p.name.toLowerCase().includes(q))
  }, [customPresets, fxQuery])

  const visibleTransitions = useMemo(() => {
    if (transitionCategory === 'all') return TRANSITIONS
    return TRANSITIONS.filter((t) => t.category === transitionCategory)
  }, [transitionCategory])

  const [textCategory, setTextCategory] = useState('all')
  const textPresetCategories = useMemo(
    () => Array.from(new Set(TEXT_PRESETS.map((p) => p.category ?? 'Genel'))),
    [],
  )
  const visibleTextPresets = useMemo(() => {
    if (textCategory === 'all') return TEXT_PRESETS
    return TEXT_PRESETS.filter((p) => (p.category ?? 'Genel') === textCategory)
  }, [textCategory])

  const visibleAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase()
    if (!q) return assets
    return assets.filter((a) => a.name.toLowerCase().includes(q))
  }, [assets, assetQuery])

  const sortedAssets = useMemo(() => {
    const list = [...visibleAssets]
    if (assetSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name, 'tr'))
    else if (assetSort === 'kind') list.sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9))
    else if (assetSort === 'duration') list.sort((a, b) => (b.duration || 0) - (a.duration || 0))
    return list
  }, [visibleAssets, assetSort])

  const changeAssetView = (v: AssetView) => {
    setAssetView(v)
    try {
      localStorage.setItem(ASSET_VIEW_KEY, v)
    } catch {
      // yoksay
    }
  }

  const changeAssetSort = (v: string) => {
    const next = (v === 'name' || v === 'kind' || v === 'duration' ? v : 'recent') as AssetSort
    setAssetSort(next)
    try {
      localStorage.setItem(ASSET_SORT_KEY, next)
    } catch {
      // yoksay
    }
  }

  const addFiles = async (files: File[]) => {
    if (!files.length) return
    const imported = await importFromFiles(files)
    for (const asset of imported) useEditor.getState().addAsset(asset)
    if (!imported.length) useEditor.getState().notify('Dosyalar açılamadı')
  }

  const addSpunkram = async (id: string) => {
    const item = SPUNKRAM_ASSETS.find((a) => a.id === id)
    if (!item) return
    setSpunkramBusy(id)
    try {
      const asset = await buildAsset({ name: item.name, url: spunkramUrl(item.file) })
      useEditor.getState().addAsset(asset)
      const state = useEditor.getState()
      const clip = state.project.clips.at(-1)
      if (clip && item.kind === 'video') {
        state.updateClip(clip.id, { blendMode: 'screen', opacity: 0.85 }, false)
      }
      if (clip && item.kind === 'audio') {
        state.updateClip(clip.id, { volume: 0.8 }, false)
      }
      state.notify(`${item.name} zaman çizelgesine eklendi`)
    } catch {
      useEditor.getState().notify(`${item.name} yüklenemedi`)
    } finally {
      setSpunkramBusy('')
    }
  }

  const importFonts = async (files: File[]) => {
    if (!files.length) return
    let count = 0
    for (const file of files) {
      const font = await useLibrary.getState().addFont(file)
      if (font) count += 1
    }
    useEditor.getState().notify(count ? `${count} font eklendi` : 'Font yüklenemedi')
  }

  const importPack = async (file: File) => {
    try {
      const text = await file.text()
      const count = useLibrary.getState().importFilterPack(text, file.name)
      useEditor.getState().notify(`${count} efekt filtresi eklendi`)
    } catch (err) {
      useEditor.getState().notify(err instanceof Error ? err.message : 'Efekt paketi okunamadı')
    }
  }

  const downloadSample = () => {
    const blob = new Blob([useLibrary.getState().exportSamplePack()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'chester-ornek-efekt-paketi.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }

  const placeTransitionSfx = async (def: TransitionDef, side: 'in' | 'out' | 'both') => {
    if (!def.sfxFile) return
    const state = useEditor.getState()
    const targetClip = state.project.clips.find((c) => c.id === state.selected[0])
    if (!targetClip) return

    const sfxStart =
      side === 'out'
        ? Math.max(0, targetClip.start + targetClip.duration - 0.3)
        : Math.max(0, targetClip.start)

    const audioTracks = state.project.tracks.filter((t) => t.type === 'audio' && !t.locked)
    const fallbackAudioTrack = state.project.tracks.find((t) => t.type === 'audio')
    const freeTrack = audioTracks.find(
      (t) =>
        !state.project.clips.some(
          (c) => c.trackId === t.id && c.start < sfxStart + 0.8 && c.start + c.duration > sfxStart,
        ),
    )
    const audioTrack = freeTrack ?? audioTracks[0] ?? fallbackAudioTrack
    if (!audioTrack) return

    const url = spunkramUrl(def.sfxFile)
    const prevSelected = [...state.selected]

    try {
      const existing = state.assets.find((a) => a.url === url)
      if (existing) {
        state.addAssetToTimeline(existing.id, audioTrack.id, sfxStart)
        const after = useEditor.getState()
        const added = after.project.clips.at(-1)
        if (added && added.assetId === existing.id) {
          after.updateClip(added.id, { volume: 0.8 }, false)
        }
        after.setSelection(prevSelected)
        return
      }

      const spkMeta = SPUNKRAM_ASSETS.find((a) => a.file === def.sfxFile)
      const asset = await buildAsset({ name: spkMeta?.name ?? `${def.label} SFX`, url })
      const cur = useEditor.getState()
      const already = cur.assets.find((a) => a.url === url)
      if (already) {
        cur.addAssetToTimeline(already.id, audioTrack.id, sfxStart)
        const after = useEditor.getState()
        const added = after.project.clips.at(-1)
        if (added && added.assetId === already.id) {
          after.updateClip(added.id, { volume: 0.8 }, false)
        }
        after.setSelection(prevSelected)
      } else {
        cur.addAsset(asset)
        const after = useEditor.getState()
        const added = after.project.clips.at(-1)
        if (added && added.assetId === asset.id) {
          after.updateClip(added.id, { trackId: audioTrack.id, start: sfxStart, volume: 0.8 }, false)
        }
        after.setSelection(prevSelected)
      }
    } catch {
      useEditor.getState().notify('Geçiş sesi yüklenemedi')
    }
  }

  const applyTransition = (def: TransitionDef) => {
    if (!selected.length) {
      useEditor.getState().notify('Önce bir klip seç')
      return
    }
    useEditor.getState().applyTransition(transitionSide, def.kind, transitionDuration)
    if (transitionSfx && def.sfxFile) {
      void placeTransitionSfx(def, transitionSide)
    }
  }

  const selectedTransition =
    transitionSide === 'in'
      ? selectedClip?.transitionIn
      : transitionSide === 'out'
        ? selectedClip?.transitionOut
        : selectedClip?.transitionIn

  if (leftCollapsed) {
    return (
      <aside className="left-panel ep-left-rail is-collapsed" data-panel="media" aria-label="Medya paneli (daraltılmış)">
        <IconButton
          label="Medya panelini genişlet"
          title="Medya panelini genişlet"
          className="ep-rail-expand"
          onClick={() => setLeftCollapsed(false)}
        >
          <PanelLeftOpen size={16} />
        </IconButton>
        <div className="ep-rail-tabs" role="tablist" aria-orientation="vertical" aria-label="Sol panel sekmeleri">
          {LEFT_TABS.map(({ id, label, title, Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={tab === id ? 'active' : ''}
              title={`${title} — genişlet`}
              onClick={() => {
                setTab(id)
                setLeftCollapsed(false)
              }}
            >
              <Icon size={16} />
              <span className="ep-rail-label">{label}</span>
            </button>
          ))}
        </div>
      </aside>
    )
  }

  return (
    <aside className="left-panel ep-left-panel" data-panel="media">
      <div className="panel-tabs icon-tabs ep-panel-tabs" role="tablist" aria-label="Sol panel sekmeleri">
        {LEFT_TABS.map(({ id, label, title, Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'active' : ''}
            onClick={() => setTab(id)}
            title={title}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
        <IconButton
          label="Paneli daralt"
          title="Paneli daralt"
          className="ep-tab-collapse"
          onClick={() => setLeftCollapsed(true)}
        >
          <PanelLeftClose size={14} />
        </IconButton>
      </div>

      {tab === 'media' ? (
        <div className="panel-body ep-media-body">
          <div
            className={`import-zone ep-import ${dragOver ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={async (e) => {
              e.preventDefault()
              e.stopPropagation()
              setDragOver(false)
              await addFiles(Array.from(e.dataTransfer.files))
            }}
            onClick={() => {
              if (bridge) {
                void (async () => {
                  useEditor.setState({ importBusy: true })
                  try {
                    const { assets: imported, failed, cancelled } = await importFromDialogDetailed()
                    for (const asset of imported) useEditor.getState().addAsset(asset)
                    if (!cancelled && failed.length) {
                      useEditor.getState().notify(
                        imported.length
                          ? `${failed.length} dosya okunamadı: ${failed.slice(0, 2).join(', ')}`
                          : `Dosya açılamadı: ${failed.slice(0, 2).join(', ')}`,
                      )
                    }
                  } finally {
                    useEditor.setState({ importBusy: false })
                  }
                })()
              } else {
                inputRef.current?.click()
              }
            }}
          >
            <div className="import-icon">{busy ? <Loader2 className="spin" size={16} /> : <Upload size={16} />}</div>
            <div className="ep-import-text">
              <strong>{busy ? 'İçe aktarılıyor…' : 'Medya İçe Aktar'}</strong>
              <span>veya dosyaları buraya bırak</span>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="video/*,audio/*,image/*,.mp4,.mov,.m4v,.webm,.mkv,.avi,.ogv,.mp3,.wav,.m4a,.m4b,.aac,.ogg,.oga,.flac,.opus,.weba,.wma,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif"
            style={{ display: 'none' }}
            onChange={async (e) => {
              await addFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />

          <div className="panel-search ep-media-search">
            <Search size={13} />
            <input
              value={assetQuery}
              onChange={(e) => setAssetQuery(e.target.value)}
              placeholder="Medyada ara…"
              spellCheck={false}
              aria-label="Medyada ara"
            />
            {assetQuery ? (
              <button type="button" onClick={() => setAssetQuery('')} aria-label="Temizle">
                <X size={12} />
              </button>
            ) : null}
          </div>

          <div className="ep-media-toolbar">
            <Select
              className="ep-media-sort"
              value={assetSort}
              options={[
                { value: 'recent', label: 'Son eklenen' },
                { value: 'name', label: 'Ad (A–Z)' },
                { value: 'kind', label: 'Tür' },
                { value: 'duration', label: 'Süre' },
              ]}
              onChange={changeAssetSort}
              ariaLabel="Medyayı sırala"
            />
            <div className="ep-view-toggle" role="group" aria-label="Medya görünümü">
              <IconButton
                size="sm"
                label="Izgara görünümü"
                title="Izgara görünümü"
                active={assetView === 'grid'}
                onClick={() => changeAssetView('grid')}
              >
                <LayoutGrid size={14} />
              </IconButton>
              <IconButton
                size="sm"
                label="Liste görünümü"
                title="Liste görünümü"
                active={assetView === 'list'}
                onClick={() => changeAssetView('list')}
              >
                <List size={14} />
              </IconButton>
            </div>
          </div>

          <div className="panel-subhead ep-media-subhead">
            <span>Medya Kütüphanesi</span>
            <span className="count">{assets.length}</span>
          </div>

          <div className={`asset-list ep-asset-list is-${assetView}`}>
            {assets.length === 0 ? (
              <div className="panel-empty ep-panel-empty">
                <Film size={22} />
                <p>Henüz medya yok</p>
                <span>Video, ses veya görsel ekle</span>
              </div>
            ) : sortedAssets.length === 0 ? (
              <div className="empty-hint-inline">Sonuç bulunamadı</div>
            ) : (
              sortedAssets.map((a) => <AssetRow key={a.id} id={a.id} view={assetView} />)
            )}
          </div>
        </div>
      ) : null}

      {tab === 'effects' ? (
        <div className="panel-body">
          <div className="segmented wide-segmented">
            <button type="button" className={fxMode === 'filters' ? 'active' : ''} onClick={() => setFxMode('filters')}>
              <Palette size={13} /> Renk
            </button>
            <button type="button" className={fxMode === 'effects' ? 'active' : ''} onClick={() => setFxMode('effects')}>
              <Sparkles size={13} /> Efektler
            </button>
            <button type="button" className={fxMode === 'presets' ? 'active' : ''} onClick={() => setFxMode('presets')}>
              <Star size={13} /> Presetler
            </button>
          </div>

          <button
            type="button"
            className="adjustment-add-btn"
            onClick={() => useEditor.getState().addAdjustmentClip()}
            title="Altındaki tüm video kanallarını etkileyen ayar katmanı ekle"
          >
            <Layers size={13} />
            <span>+ Ayar Katmanı Ekle</span>
          </button>

          <div className="panel-search">
            <Search size={13} />
            <input
              value={fxQuery}
              onChange={(e) => setFxQuery(e.target.value)}
              placeholder="Efekt ara…"
              spellCheck={false}
            />
            {fxQuery ? (
              <button type="button" onClick={() => setFxQuery('')} aria-label="Temizle">
                <X size={12} />
              </button>
            ) : null}
          </div>

          <p className="panel-hint">
            {selectedClip
              ? `“${selectedClip.name}” klibine uygula`
              : 'Uygulamak için önce zaman çizelgesinden bir klip seç'}
          </p>

          {fxMode === 'filters' ? (
            <>
              <div className="panel-subhead">
                <span>Renk Filtreleri</span>
                <span className="count">{filters.length}</span>
              </div>
              <div className="filter-grid">
                {visibleFilters.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`filter-card ${selectedClip?.filterId === f.id ? 'active' : ''}`}
                    onClick={() => useEditor.getState().setClipFilter(f.id)}
                    onMouseEnter={() => setHoverPreview({ kind: 'filter', filterId: f.id })}
                    onMouseLeave={() => setHoverPreview(null)}
                    title={f.name}
                  >
                    <span className="filter-swatch" style={{ background: f.swatch }} />
                    <span className="filter-name">{f.name}</span>
                    {f.custom ? <span className="filter-badge">özel</span> : null}
                  </button>
                ))}
              </div>

              {selectedClip ? (
                <div className="effect-amount">
                  <Slider
                    label="Filtre Yoğunluğu"
                    value={selectedClip.filterAmount}
                    min={0}
                    max={1}
                    step={0.01}
                    onChange={(v) => useEditor.getState().updateClip(selectedClip.id, { filterAmount: v })}
                    format={(v) => `${Math.round(v * 100)}%`}
                  />
                </div>
              ) : null}
            </>
          ) : fxMode === 'effects' ? (
            <>
              <div className="category-chips">
                <button
                  type="button"
                  className={fxCategory === 'fav' ? 'active' : ''}
                  onClick={() => setFxCategory('fav')}
                  title="Favori efektler"
                >
                  ★ Favoriler{favEffects.length ? ` (${favEffects.length})` : ''}
                </button>
                {EFFECT_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={fxCategory === c.id ? 'active' : ''}
                    onClick={() => setFxCategory(c.id)}
                  >
                    {c.label}
                  </button>
                ))}
              </div>

              <div className="effect-list">
                {visibleEffects.length === 0 ? (
                  <div className="empty-hint-inline">
                    {fxCategory === 'fav'
                      ? 'Henüz favori efekt yok. Yıldız simgesine tıklayarak ekleyebilirsin.'
                      : 'Sonuç bulunamadı'}
                  </div>
                ) : (
                  visibleEffects.map((e) => {
                    const appliedCount = selectedClip?.effects.filter((fx) => fx.type === e.type).length ?? 0
                    const isFav = favEffects.includes(e.type)
                    const Icon =
                      e.category === 'light'
                        ? Sun
                        : e.category === 'blur'
                          ? Droplets
                          : e.category === 'distort'
                            ? Waves
                            : e.category === 'art'
                              ? Wand2
                              : SlidersHorizontal
                    return (
                      <div
                        key={e.type}
                        role="button"
                        tabIndex={0}
                        className={`effect-card ${appliedCount > 0 ? 'applied' : ''}`}
                        onClick={() => useEditor.getState().addEffect(e.type)}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault()
                            useEditor.getState().addEffect(e.type)
                          }
                        }}
                        onMouseEnter={() => setHoverPreview({ kind: 'effect', effectType: e.type })}
                        onMouseLeave={() => setHoverPreview(null)}
                      >
                        <span className={`effect-icon ${e.category}`}>
                          <Icon size={14} />
                        </span>
                        <span className="effect-info">
                          <strong>
                            {e.name}
                            {appliedCount > 0 ? <span className="fx-applied-badge">{appliedCount}</span> : null}
                          </strong>
                          <em>{e.description}</em>
                        </span>
                        <button
                          type="button"
                          className={`fx-fav-btn ${isFav ? 'active' : ''}`}
                          title={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                          aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                          onClick={(ev) => {
                            ev.stopPropagation()
                            toggleFavEffect(e.type)
                          }}
                        >
                          <Star size={12} fill={isFav ? 'currentColor' : 'none'} />
                        </button>
                        <span className="effect-add">
                          <Plus size={14} />
                        </span>
                      </div>
                    )
                  })
                )}
              </div>

              {selectedClip && selectedClip.effects.length ? (
                <div className="applied-effects">
                  <div className="panel-subhead">
                    <span>Uygulanan Efektler</span>
                    <span className="count">{selectedClip.effects.length}</span>
                  </div>
                  {selectedClip.effects.map((fx, idx) => {
                    const def = EFFECT_MAP[fx.type]
                    const primaryParam = def?.params.find((p) => !p.kind || p.kind === 'slider')
                    return (
                      <div key={fx.id} className="applied-card">
                        <div className="applied-row">
                          <button
                            type="button"
                            className={`fx-dot ${fx.enabled ? 'on' : ''}`}
                            title={fx.enabled ? 'Kapat' : 'Aç'}
                            onClick={() =>
                              useEditor.getState().updateEffect(selectedClip.id, fx.id, { enabled: !fx.enabled })
                            }
                          />
                          <span>{def?.name ?? fx.type}</span>
                          <button
                            type="button"
                            className="fx-move"
                            title="Yukarı taşı"
                            disabled={idx === 0}
                            onClick={() => useEditor.getState().reorderEffect(selectedClip.id, fx.id, -1)}
                          >
                            <ChevronUp size={12} />
                          </button>
                          <button
                            type="button"
                            className="fx-move"
                            title="Aşağı taşı"
                            disabled={idx === selectedClip.effects.length - 1}
                            onClick={() => useEditor.getState().reorderEffect(selectedClip.id, fx.id, 1)}
                          >
                            <ChevronDown size={12} />
                          </button>
                          <button
                            type="button"
                            className="fx-remove"
                            title="Kaldır"
                            onClick={() => useEditor.getState().removeEffect(selectedClip.id, fx.id)}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                        {fx.enabled && primaryParam ? (
                          <div className="applied-quick-slider">
                            <Slider
                              label={primaryParam.label}
                              value={Number(fx.params[primaryParam.key] ?? primaryParam.default)}
                              min={primaryParam.min}
                              max={primaryParam.max}
                              step={primaryParam.step}
                              onChange={(v) =>
                                useEditor
                                  .getState()
                                  .updateEffect(selectedClip.id, fx.id, { params: { ...fx.params, [primaryParam.key]: v } })
                              }
                            />
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                  <p className="micro-hint">Tüm ince ayarlar sağdaki denetçide.</p>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <div className="panel-subhead">
                <span>Özel Efekt Presetleri</span>
                <span className="count">{customPresets.length}</span>
              </div>

              <div className="preset-save-row">
                <input
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder={selectedClip ? `${selectedClip.name} preseti…` : 'Preset adı…'}
                  spellCheck={false}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && selectedClip) {
                      useEditor.getState().saveClipAsPreset(selectedClip.id, presetName.trim() || selectedClip.name)
                      setPresetName('')
                    }
                  }}
                />
                <button
                  type="button"
                  disabled={!selectedClip || selectedClip.type === 'audio'}
                  onClick={() => {
                    if (!selectedClip) return
                    useEditor.getState().saveClipAsPreset(selectedClip.id, presetName.trim() || selectedClip.name)
                    setPresetName('')
                  }}
                >
                  Klibi Preset Kaydet
                </button>
              </div>

              <div className="effect-list">
                {visiblePresets.length === 0 ? (
                  <div className="empty-hint-inline">
                    {customPresets.length === 0
                      ? 'Henüz kayıtlı preset yok. Bir klibe renk, LUT veya efekt ekleyip preset olarak kaydedebilirsin.'
                      : 'Sonuç bulunamadı'}
                  </div>
                ) : (
                  visiblePresets.map((p) => {
                    const summaryParts: string[] = []
                    if (p.filterId && p.filterId !== 'none') summaryParts.push(p.filterId)
                    if (p.effects.length) summaryParts.push(`${p.effects.length} efekt`)
                    if (p.colorGrade?.enabled) summaryParts.push('Lumetri')
                    if (p.lutId) summaryParts.push('LUT')
                    const summary = summaryParts.length ? summaryParts.join(' · ') : 'Renk ayarları'
                    return (
                      <div
                        key={p.id}
                        role="button"
                        tabIndex={0}
                        className="preset-card"
                        onClick={() => useEditor.getState().applyCustomPreset(p)}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault()
                            useEditor.getState().applyCustomPreset(p)
                          }
                        }}
                        title={`${p.name} — seçili kliplere uygula`}
                      >
                        <span className="preset-card-info">
                          <strong>{p.name}</strong>
                          <em>{summary}</em>
                        </span>
                        <button
                          type="button"
                          className="fx-remove"
                          title="Preseti sil"
                          aria-label="Preseti sil"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            useEditor.getState().deleteCustomPreset(p.id)
                          }}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </>
          )}

          <StylePackPanel />

          <div className="panel-action-row">
            <button type="button" className="panel-action" onClick={() => packInputRef.current?.click()}>
              <FileJson size={13} /> Efekt paketi yükle
            </button>
            <input
              ref={packInputRef}
              type="file"
              accept=".json,application/json"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (file) await importPack(file)
                e.target.value = ''
              }}
            />
          </div>
        </div>
      ) : null}

      {tab === 'transitions' ? (
        <div className="panel-body">
          <div className="segmented wide-segmented">
            <button type="button" className={transitionSide === 'in' ? 'active' : ''} onClick={() => setTransitionSide('in')}>
              Giriş
            </button>
            <button type="button" className={transitionSide === 'out' ? 'active' : ''} onClick={() => setTransitionSide('out')}>
              Çıkış
            </button>
            <button type="button" className={transitionSide === 'both' ? 'active' : ''} onClick={() => setTransitionSide('both')}>
              İkisi
            </button>
          </div>

          <p className="panel-hint">
            {selectedClip
              ? `“${selectedClip.name}” için geçiş seç`
              : 'Önce zaman çizelgesinden bir klip seç'}
          </p>

          <div className="transition-sfx-bar">
            <Toggle
              label="Geçiş Sesi (SFX) Ekle"
              checked={transitionSfx}
              onChange={setTransitionSfx}
            />
          </div>

          <div className="transition-categories">
            <button
              type="button"
              className={transitionCategory === 'all' ? 'active' : ''}
              onClick={() => setTransitionCategory('all')}
            >
              Tümü <span className="tc-count">{TRANSITIONS.length}</span>
            </button>
            {TRANSITION_CATEGORIES.map((c) => {
              const count = TRANSITIONS.filter((t) => t.category === c).length
              return (
                <button
                  key={c}
                  type="button"
                  className={transitionCategory === c ? 'active' : ''}
                  onClick={() => setTransitionCategory(c)}
                >
                  {c} <span className="tc-count">{count}</span>
                </button>
              )
            })}
          </div>

          <div className="transition-grid">
            {visibleTransitions.map((t) => (
              <button
                key={t.kind}
                type="button"
                className={`transition-card ${selectedTransition?.kind === t.kind ? 'active' : ''}`}
                onClick={() => applyTransition(t)}
                title={`${t.hint} · ${t.category}${t.sfxFile ? ' · SFX dahil' : ''}`}
              >
                <span className={`transition-swatch ${t.kind}`}>
                  {t.kind === 'none' ? (
                    <X size={15} />
                  ) : t.kind === 'circle' ? (
                    <Circle size={15} />
                  ) : t.kind === 'zoomIn' || t.kind === 'zoomOut' ? (
                    <ZoomIn size={15} />
                  ) : t.category === 'Işık & Film' ? (
                    <Sun size={15} />
                  ) : t.category === 'Dijital' ? (
                    <Sparkles size={15} />
                  ) : t.kind.startsWith('whip') || t.kind.startsWith('spin') ? (
                    <Wind size={15} />
                  ) : (
                    <ArrowRight size={15} />
                  )}
                </span>
                <span className="transition-card-label">{t.label}</span>
                {t.sfxFile ? (
                  <span
                    className={`transition-sfx-badge ${transitionSfx ? 'enabled' : ''}`}
                    title="Geçiş sesi (SFX) mevcut"
                    aria-label="SFX mevcut"
                  >
                    <Volume2 size={10} />
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          <div className="effect-amount">
            <Slider
              label="Geçiş süresi"
              value={transitionDuration}
              min={0.1}
              max={2.5}
              step={0.05}
              onChange={setTransitionDuration}
              format={(v) => `${v.toFixed(2)} sn`}
            />
            <p className="micro-hint">
              Aynı kanalda iki klibi üst üste bindirirsen otomatik çapraz geçiş de oluşur.
            </p>
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Hazır Geçişler</span>
            <Wand2 size={13} />
          </div>
          <div className="quick-transition-list">
            {[
              { label: 'Yumuşak Aç', kind: 'fade' as TransitionKind, side: 'in' as const, dur: 0.8 },
              { label: 'Yumuşak Kapan', kind: 'fade' as TransitionKind, side: 'out' as const, dur: 0.8 },
              { label: 'Sinematik Aç', kind: 'lumaFade' as TransitionKind, side: 'in' as const, dur: 0.7 },
              { label: 'Daire Geçiş', kind: 'circle' as TransitionKind, side: 'in' as const, dur: 0.8 },
            ].map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => useEditor.getState().applyTransition(q.side, q.kind, q.dur)}
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'text' ? (
        <div className="panel-body">
          <Button variant="primary" className="wide" onClick={() => useEditor.getState().addTextClip()}>
            <Type size={15} /> Yazı Ekle
          </Button>
          <p className="panel-hint">Yazı, imlecin olduğu yere eklenir. Önizlemede sürükleyerek taşıyabilirsin.</p>

          <CaptionPanel />

          <div className="panel-subhead">
            <span>Hazır Grafikler (Templates)</span>
            <span className="count">{GRAPHIC_TEMPLATES.length}</span>
          </div>
          <div className="graphic-grid">
            {GRAPHIC_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                className="graphic-card"
                onClick={() => useEditor.getState().addGraphicTemplate(tpl.id)}
                title={tpl.description}
              >
                <span className="graphic-swatch" style={{ background: tpl.swatch }}>
                  {tpl.category}
                </span>
                <strong>{tpl.name}</strong>
              </button>
            ))}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Hazır Stiller</span>
            <Star size={13} />
          </div>
          <div className="transition-categories">
            <button
              type="button"
              className={textCategory === 'all' ? 'active' : ''}
              onClick={() => setTextCategory('all')}
            >
              Tümü <span className="tc-count">{TEXT_PRESETS.length}</span>
            </button>
            {textPresetCategories.map((c) => (
              <button
                key={c}
                type="button"
                className={textCategory === c ? 'active' : ''}
                onClick={() => setTextCategory(c)}
              >
                {c} <span className="tc-count">{TEXT_PRESETS.filter((p) => (p.category ?? 'Genel') === c).length}</span>
              </button>
            ))}
          </div>
          <div className="text-presets">
            {visibleTextPresets.map((p) => (
              <button
                key={`${p.category ?? 'Genel'}-${p.label}`}
                type="button"
                className="text-preset"
                onClick={() => useEditor.getState().addTextClip(p.props)}
                title={p.label}
              >
                <span className="tp-label">{p.label}</span>
                <span
                  className="tp-preview"
                  style={{
                    fontWeight: p.props.bold ? 800 : 500,
                    fontStyle: p.props.italic ? 'italic' : 'normal',
                    fontSize: p.props.fontSize && p.props.fontSize > 90 ? 19 : 15,
                    color: p.props.color ?? '#fff',
                    background: p.props.bgOpacity && p.props.bgOpacity > 0 ? p.props.bgColor : 'transparent',
                    letterSpacing: p.props.letterSpacing ? `${Math.min(4, p.props.letterSpacing)}px` : 0,
                  }}
                >
                  {p.sample}
                </span>
              </button>
            ))}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Yazı Animasyonu</span>
          </div>
          <div className="chip-grid">
            {TEXT_ANIMATIONS.map((a) => (
              <button
                key={a.id}
                type="button"
                className={selectedClip?.type === 'text' && selectedClip.text?.animation === a.id ? 'active' : ''}
                onClick={() => {
                  if (selectedClip?.type !== 'text') {
                    useEditor.getState().notify('Önce bir yazı klibi seç')
                    return
                  }
                  useEditor.getState().updateText(selectedClip.id, { animation: a.id })
                }}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Yazı Tipleri</span>
            <button type="button" className="link-btn" onClick={() => fontInputRef.current?.click()}>
              <Plus size={12} /> Font ekle
            </button>
          </div>
          <div className="font-quick-list">
            {fontOptions(fonts).slice(0, 8).map((f) => (
              <button
                key={f.value}
                type="button"
                style={{ fontFamily: f.value }}
                className={selectedClip?.text?.fontFamily === f.value ? 'active' : ''}
                onClick={() => {
                  if (selectedClip?.type !== 'text') {
                    useEditor.getState().notify('Önce bir yazı klibi seç')
                    return
                  }
                  useEditor.getState().updateText(selectedClip.id, { fontFamily: f.value })
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <p className="micro-hint">Tüm fontlar için sağdaki denetçiyi veya Kitaplık sekmesini kullan.</p>

          <input
            ref={fontInputRef}
            type="file"
            multiple
            accept=".ttf,.otf,.woff,.woff2"
            style={{ display: 'none' }}
            onChange={async (e) => {
              await importFonts(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </div>
      ) : null}

      {tab === 'sfx' ? (
        <div className="panel-body">
          <SFXPalettePanel />
          <SilencePanel />
        </div>
      ) : null}

      {tab === 'library' ? (
        <div className="panel-body">
          <div className="panel-subhead">
            <span>Spunkram / ATOM Kütüphanesi</span>
            <span className="count">{SPUNKRAM_ASSETS.length}</span>
          </div>
          <p className="panel-hint">
            Demo paketten gömülen overlay videoları ve ses efektleri. Tıkla, zaman çizelgesine eklensin.
          </p>
          <div className="spunkram-groups">
            {spunkramGroups().map((g) => (
              <div key={g.group} className="spunkram-group">
                <div className="spunkram-group-head">
                  <span>{g.group}</span>
                  <em>{g.items.length}</em>
                </div>
                <div className="spunkram-list">
                  {g.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`spunkram-item ${item.kind}`}
                      title={item.hint}
                      disabled={spunkramBusy === item.id}
                      onClick={() => void addSpunkram(item.id)}
                    >
                      {item.kind === 'audio' ? <Music size={13} /> : <Film size={13} />}
                      <span>{item.name}</span>
                      {spunkramBusy === item.id ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Özel Fontlar</span>
            <span className="count">{fonts.length}</span>
          </div>
          <div className="library-actions">
            <button type="button" className="panel-action" onClick={() => fontInputRef.current?.click()}>
              <Upload size={13} /> Font yükle (.ttf, .otf, .woff)
            </button>
          </div>
          <div className="custom-font-list">
            {fonts.length === 0 ? (
              <div className="empty-hint-inline">Henüz özel font yok. TTF/OTF/WOFF dosyası sürükle.</div>
            ) : (
              fonts.map((f) => (
                <div key={f.id} className="custom-font-row">
                  <span className="font-sample" style={{ fontFamily: `"${f.family}", sans-serif` }}>
                    Aa
                  </span>
                  <div>
                    <strong>{f.name}</strong>
                    <em style={{ fontFamily: `"${f.family}", sans-serif` }}>Chester · 0123</em>
                  </div>
                  <button
                    type="button"
                    title="Fontu kaldır"
                    onClick={() => void useLibrary.getState().removeFont(f.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>Efekt Paketleri</span>
            <span className="count">{customFilters.length}</span>
          </div>
          <div className="library-actions">
            <button type="button" className="panel-action" onClick={() => packInputRef.current?.click()}>
              <FileJson size={13} /> JSON paket yükle
            </button>
            <button type="button" className="panel-action" onClick={downloadSample}>
              <Download size={13} /> Örnek indir
            </button>
          </div>
          <div className="custom-filter-list">
            {customFilters.length === 0 ? (
              <div className="empty-hint-inline">
                Kendi renk filtrelerini JSON olarak yükle. Örnek paketi indirip düzenleyebilirsin.
              </div>
            ) : (
              customFilters.map((f) => (
                <div key={f.id} className="custom-filter-row">
                  <span className="filter-swatch small" style={{ background: f.swatch }} />
                  <div>
                    <strong>{f.name}</strong>
                    <em>{f.pack ?? 'Özel paket'}</em>
                  </div>
                  <button type="button" title="Filtreyi kaldır" onClick={() => useLibrary.getState().removeFilter(f.id)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="panel-subhead" style={{ marginTop: 6 }}>
            <span>3D LUT (.cube)</span>
            <span className="count">{luts.length}</span>
          </div>
          <div className="library-actions">
            <button type="button" className="panel-action" onClick={() => lutInputRef.current?.click()}>
              <Palette size={13} /> LUT yükle (.cube)
            </button>
            <input
              ref={lutInputRef}
              type="file"
              accept=".cube"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                try {
                  const text = await file.text()
                  const lut = useLibrary.getState().importLut(text, file.name)
                  useEditor.getState().notify(`${lut.title} LUT'u yüklendi`)
                } catch (err) {
                  useEditor.getState().notify(err instanceof Error ? err.message : 'LUT yüklenemedi')
                }
              }}
            />
          </div>
          <div className="custom-filter-list">
            {luts.length === 0 ? (
              <div className="empty-hint-inline">
                Adobe/Premiere/DaVinci uyumlu .cube dosyası yükle. Seçili klibe Denetçi → LUT bölümünden uygula.
              </div>
            ) : (
              luts.map((l) => (
                <div key={l.id} className="custom-filter-row">
                  <span className="filter-swatch small" style={{ background: 'linear-gradient(135deg,#f59e0b,#7c3aed)' }} />
                  <div>
                    <strong>{l.title}</strong>
                    <em>{l.size}³ LUT</em>
                  </div>
                  <button type="button" title="LUT'u kaldır" onClick={() => useLibrary.getState().removeLut(l.id)}>
                    <Trash2 size={12} />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="help-tip small-tip">
            <b>İpucu:</b> Font, JSON efekt paketi veya .cube LUT dosyasını doğrudan uygulama penceresine
            sürükleyebilirsin. Efekt paketleri “Efektler → Renk” sekmesinde görünür.
          </div>
        </div>
      ) : null}
    </aside>
  )
}
