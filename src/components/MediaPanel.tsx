import { useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Circle,
  Download,
  FileJson,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Music,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Type,
  Upload,
  Wand2,
  Wind,
  X,
  ZoomIn,
} from 'lucide-react'
import { useEditor } from '../store'
import { importFromDialog, importFromFiles, bridge } from '../lib/media'
import { allFilters, EFFECTS, EFFECT_CATEGORIES, EFFECT_MAP, type EffectCategory } from '../lib/effects'
import { useLibrary } from '../lib/library'
import { fontOptions } from '../lib/fonts'
import { TEXT_PRESETS } from '../lib/textPresets'
import { formatDurationShort } from '../lib/time'
import type { TextAnimation, TransitionKind } from '../types'
import { Button, Slider } from './ui'

const TRANSITIONS: Array<{ kind: TransitionKind; label: string; hint: string }> = [
  { kind: 'none', label: 'Yok', hint: 'Geçiş yok' },
  { kind: 'fade', label: 'Karartma', hint: 'Yumuşak fade' },
  { kind: 'slideLeft', label: 'Soldan kay', hint: 'Soldan girer' },
  { kind: 'slideRight', label: 'Sağdan kay', hint: 'Sağdan girer' },
  { kind: 'slideUp', label: 'Aşağıdan kay', hint: 'Aşağıdan girer' },
  { kind: 'slideDown', label: 'Yukarıdan kay', hint: 'Yukarıdan girer' },
  { kind: 'wipeLeft', label: 'Soldan aç', hint: 'Soldan açılır' },
  { kind: 'wipeRight', label: 'Sağdan aç', hint: 'Sağdan açılır' },
  { kind: 'wipeUp', label: 'Yukarı aç', hint: 'Yukarı doğru açılır' },
  { kind: 'wipeDown', label: 'Aşağı aç', hint: 'Aşağı doğru açılır' },
  { kind: 'zoomIn', label: 'Zoom in', hint: 'Yakınlaşarak gelir' },
  { kind: 'zoomOut', label: 'Zoom out', hint: 'Uzaklaşarak gelir' },
  { kind: 'blur', label: 'Bulanık', hint: 'Bulanıktan netleşir' },
  { kind: 'circle', label: 'Daire', hint: 'Daire şeklinde açılır' },
  { kind: 'spin', label: 'Dönüş', hint: 'Dönerek gelir' },
  { kind: 'dissolve', label: 'Çözülme', hint: 'Yumuşak film çözülmesi' },
  { kind: 'whipLeft', label: 'Whip Sol', hint: 'Hızlı kamera savurma' },
  { kind: 'whipRight', label: 'Whip Sağ', hint: 'Hızlı kamera savurma' },
  { kind: 'flashWhite', label: 'Beyaz Flaş', hint: 'Parlak flaş patlaması' },
  { kind: 'flashBlack', label: 'Siyah Flaş', hint: 'Karanlık flaş' },
  { kind: 'glitchCut', label: 'Glitch Kesme', hint: 'Dijital bozulma' },
  { kind: 'lightLeak', label: 'Işık Sızıntısı', hint: 'Sıcak film ışığı' },
  { kind: 'crossZoom', label: 'Cross Zoom', hint: 'Çapraz zoom geçişi' },
  { kind: 'lumaFade', label: 'Luma Kararma', hint: 'Parlaklıkla kararma' },
  { kind: 'filmRoll', label: 'Film Şeridi', hint: 'Film makarası etkisi' },
]

const TEXT_ANIMATIONS: Array<{ id: TextAnimation; label: string }> = [
  { id: 'none', label: 'Yok' },
  { id: 'fade', label: 'Belirme' },
  { id: 'slideUp', label: 'Yukarı kay' },
  { id: 'slideDown', label: 'Aşağı kay' },
  { id: 'slideLeft', label: 'Soldan kay' },
  { id: 'slideRight', label: 'Sağdan kay' },
  { id: 'pop', label: 'Pop' },
  { id: 'typewriter', label: 'Daktilo' },
  { id: 'blur', label: 'Bulanık' },
  { id: 'bounce', label: 'Zıpla' },
  { id: 'wave', label: 'Dalga' },
  { id: 'neon', label: 'Neon' },
]

function AssetRow({ id }: { id: string }) {
  const asset = useEditor((s) => s.assets.find((a) => a.id === id))
  const addAssetToTimeline = useEditor((s) => s.addAssetToTimeline)
  if (!asset) return null
  return (
    <div
      className="asset-row"
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-kurgu-asset', asset.id)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      onClick={() => addAssetToTimeline(asset.id)}
      title="Zaman çizelgesine ekle (sürükleyebilirsin)"
    >
      <div className="asset-thumb">
        {asset.thumbnail ? (
          <img src={asset.thumbnail} alt="" draggable={false} />
        ) : (
          <div className="asset-thumb-fallback">
            {asset.kind === 'audio' ? <Music size={18} /> : <ImageIcon size={18} />}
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

export function MediaPanel() {
  const tab = useEditor((s) => s.leftTab)
  const setTab = useEditor((s) => s.setLeftTab)
  const assets = useEditor((s) => s.assets)
  const busy = useEditor((s) => s.importBusy)
  const selected = useEditor((s) => s.selected)
  const project = useEditor((s) => s.project)
  const customFilters = useLibrary((s) => s.customFilters)
  const fonts = useLibrary((s) => s.fonts)
  const luts = useLibrary((s) => s.luts)
  const [dragOver, setDragOver] = useState(false)
  const [assetQuery, setAssetQuery] = useState('')
  const [fxMode, setFxMode] = useState<'filters' | 'effects'>('filters')
  const [fxQuery, setFxQuery] = useState('')
  const [fxCategory, setFxCategory] = useState<EffectCategory | 'all'>('all')
  const [transitionSide, setTransitionSide] = useState<'in' | 'out' | 'both'>('both')
  const [transitionDuration, setTransitionDuration] = useState(0.6)
  const inputRef = useRef<HTMLInputElement>(null)
  const fontInputRef = useRef<HTMLInputElement>(null)
  const packInputRef = useRef<HTMLInputElement>(null)
  const lutInputRef = useRef<HTMLInputElement>(null)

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
      if (fxCategory !== 'all' && e.category !== fxCategory) return false
      if (!q) return true
      return e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q) || e.type.includes(q)
    })
  }, [fxQuery, fxCategory])

  const visibleAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase()
    if (!q) return assets
    return assets.filter((a) => a.name.toLowerCase().includes(q))
  }, [assets, assetQuery])

  const addFiles = async (files: File[]) => {
    if (!files.length) return
    const imported = await importFromFiles(files)
    for (const asset of imported) useEditor.getState().addAsset(asset)
    if (!imported.length) useEditor.getState().notify('Dosyalar açılamadı')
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

  const applyTransition = (kind: TransitionKind) => {
    if (!selected.length) {
      useEditor.getState().notify('Önce bir klip seç')
      return
    }
    useEditor.getState().applyTransition(transitionSide, kind, transitionDuration)
  }

  const selectedTransition =
    transitionSide === 'in'
      ? selectedClip?.transitionIn
      : transitionSide === 'out'
        ? selectedClip?.transitionOut
        : selectedClip?.transitionIn

  return (
    <aside className="left-panel">
      <div className="panel-tabs icon-tabs">
        <button type="button" className={tab === 'media' ? 'active' : ''} onClick={() => setTab('media')} title="Medya">
          <Film size={15} />
          <span>Medya</span>
        </button>
        <button type="button" className={tab === 'effects' ? 'active' : ''} onClick={() => setTab('effects')} title="Efektler">
          <Sparkles size={15} />
          <span>Efekt</span>
        </button>
        <button
          type="button"
          className={tab === 'transitions' ? 'active' : ''}
          onClick={() => setTab('transitions')}
          title="Geçişler"
        >
          <Wand2 size={15} />
          <span>Geçiş</span>
        </button>
        <button type="button" className={tab === 'text' ? 'active' : ''} onClick={() => setTab('text')} title="Yazı">
          <Type size={15} />
          <span>Yazı</span>
        </button>
        <button
          type="button"
          className={tab === 'library' ? 'active' : ''}
          onClick={() => setTab('library')}
          title="Kütüphane"
        >
          <Layers size={15} />
          <span>Kitaplık</span>
        </button>
      </div>

      {tab === 'media' ? (
        <div className="panel-body">
          <div
            className={`import-zone ${dragOver ? 'over' : ''}`}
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
                  const imported = await importFromDialog()
                  for (const asset of imported) useEditor.getState().addAsset(asset)
                })()
              } else {
                inputRef.current?.click()
              }
            }}
          >
            <div className="import-icon">{busy ? <Loader2 className="spin" size={20} /> : <Upload size={20} />}</div>
            <div>
              <strong>{busy ? 'İçe aktarılıyor…' : 'Medya İçe Aktar'}</strong>
              <span>Dosyaları buraya bırak</span>
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            accept="video/*,audio/*,image/*"
            style={{ display: 'none' }}
            onChange={async (e) => {
              await addFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />

          <div className="panel-search">
            <Search size={13} />
            <input
              value={assetQuery}
              onChange={(e) => setAssetQuery(e.target.value)}
              placeholder="Medyada ara…"
              spellCheck={false}
            />
            {assetQuery ? (
              <button type="button" onClick={() => setAssetQuery('')} aria-label="Temizle">
                <X size={12} />
              </button>
            ) : null}
          </div>

          <div className="panel-subhead">
            <span>Medya Kütüphanesi</span>
            <span className="count">{assets.length}</span>
          </div>

          <div className="asset-list">
            {assets.length === 0 ? (
              <div className="panel-empty">
                <Film size={22} />
                <p>Henüz medya yok</p>
                <span>Video, ses veya görsel ekle</span>
              </div>
            ) : visibleAssets.length === 0 ? (
              <div className="empty-hint-inline">Sonuç bulunamadı</div>
            ) : (
              visibleAssets.map((a) => <AssetRow key={a.id} id={a.id} />)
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
          </div>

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
          ) : (
            <>
              <div className="category-chips">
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
                {visibleEffects.map((e) => (
                  <button
                    key={e.type}
                    type="button"
                    className="effect-card"
                    onClick={() => useEditor.getState().addEffect(e.type)}
                  >
                    <span className={`effect-icon ${e.category}`}>
                      <Sparkles size={14} />
                    </span>
                    <span className="effect-info">
                      <strong>{e.name}</strong>
                      <em>{e.description}</em>
                    </span>
                    <span className="effect-add">
                      <Plus size={14} />
                    </span>
                  </button>
                ))}
              </div>

              {selectedClip && selectedClip.effects.length ? (
                <div className="applied-effects">
                  <div className="panel-subhead">
                    <span>Uygulanan Efektler</span>
                    <span className="count">{selectedClip.effects.length}</span>
                  </div>
                  {selectedClip.effects.map((fx) => (
                    <div key={fx.id} className="applied-row">
                      <button
                        type="button"
                        className={`fx-dot ${fx.enabled ? 'on' : ''}`}
                        title={fx.enabled ? 'Kapat' : 'Aç'}
                        onClick={() =>
                          useEditor.getState().updateEffect(selectedClip.id, fx.id, { enabled: !fx.enabled })
                        }
                      />
                      <span>{EFFECT_MAP[fx.type]?.name ?? fx.type}</span>
                      <button
                        type="button"
                        className="fx-remove"
                        title="Kaldır"
                        onClick={() => useEditor.getState().removeEffect(selectedClip.id, fx.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                  <p className="micro-hint">Efekt ayarları sağdaki denetçide.</p>
                </div>
              ) : null}
            </>
          )}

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

          <div className="transition-grid">
            {TRANSITIONS.map((t) => (
              <button
                key={t.kind}
                type="button"
                className={`transition-card ${selectedTransition?.kind === t.kind ? 'active' : ''}`}
                onClick={() => applyTransition(t.kind)}
                title={t.hint}
              >
                <span className={`transition-swatch ${t.kind}`}>
                  {t.kind === 'none' ? <X size={16} /> : t.kind === 'circle' ? <Circle size={16} /> : t.kind === 'zoomIn' || t.kind === 'zoomOut' ? <ZoomIn size={16} /> : t.kind === 'blur' ? <Wind size={16} /> : <ArrowRight size={16} />}
                </span>
                <span>{t.label}</span>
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
              { label: 'Sinematik Aç', kind: 'blur' as TransitionKind, side: 'in' as const, dur: 0.7 },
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

          <div className="panel-subhead">
            <span>Hazır Stiller</span>
            <Star size={13} />
          </div>
          <div className="text-presets">
            {TEXT_PRESETS.map((p) => (
              <button
                key={p.label}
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

      {tab === 'library' ? (
        <div className="panel-body">
          <div className="panel-subhead">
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
