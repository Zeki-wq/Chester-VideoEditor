import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Crop,
  Diamond,
  FlipHorizontal2,
  FlipVertical2,
  Gauge,
  PanelRightClose,
  PanelRightOpen,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  VolumeX,
  Wand2,
} from 'lucide-react'
import { useEditor } from '../store'
import { useLayout } from '../lib/layout'
import { useLiveHistory } from '../lib/useLiveHistory'
import {
  DEFAULT_AUDIO_FX,
  DEFAULT_COLOR_CURVES,
  DEFAULT_COLOR_GRADE,
  DEFAULT_COLOR_WHEEL,
  DEFAULT_WATERMARK,
  projectDuration,
  type Clip,
  type ColorWheel,
  type TextAnimation,
  type TransitionKind,
  type WatermarkConfig,
  type WatermarkPosition,
} from '../types'
import { formatTime } from '../lib/time'
import { EFFECT_MAP, effectDefaults, getFilter } from '../lib/effects'
import { useLibrary } from '../lib/library'
import { fontOptions } from '../lib/fonts'
import { DEFAULT_MASK, type MaskShape } from '../lib/masks'
import { SPEED_RAMP_PRESETS, type SpeedPoint } from '../lib/speedRamp'
import { evaluateKeyframes, type KeyframeProperty } from '../lib/keyframes'
import { TRANSITIONS } from '../lib/transitions'
import { loadBrandKit, saveBrandKit, type BrandKit } from '../lib/brandKit'
import {
  Button,
  ColorField,
  IconButton,
  NumberField,
  Section,
  SectionTabsContext,
  Segmented,
  Select,
  Slider,
  Toggle,
} from './ui'
import { EasingSelector } from './keyframe/EasingSelector'
import { GraphEditor } from './keyframe/GraphEditor'
import { ColorScope } from './ColorScope'
import { CurvesEditor } from './CurvesEditor'

const TRANSITION_GROUPS = TRANSITIONS.reduce<Record<string, typeof TRANSITIONS>>((acc, t) => {
  ;(acc[t.category] ||= []).push(t)
  return acc
}, {})

type ClipTab = 'basic' | 'visual' | 'color' | 'fx' | 'audio' | 'finish'

const CLIP_TAB_META: Array<{ id: ClipTab; label: string }> = [
  { id: 'basic', label: 'Temel' },
  { id: 'visual', label: 'Görsel' },
  { id: 'color', label: 'Renk' },
  { id: 'fx', label: 'Efekt' },
  { id: 'audio', label: 'Ses' },
  { id: 'finish', label: 'Geçiş/Yazı' },
]

function defaultClipTab(clip: Clip): ClipTab {
  if (clip.type === 'audio') return 'audio'
  if (clip.type === 'text') return 'finish'
  return 'basic'
}

function InspectorTabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ id: string; label: string }>
  active: string
  onChange: (id: string) => void
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index
    if (e.key === 'ArrowRight') next = (index + 1) % tabs.length
    else if (e.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = tabs.length - 1
    else return
    e.preventDefault()
    e.stopPropagation()
    const target = tabs[next]
    if (!target) return
    onChange(target.id)
    refs.current[next]?.focus()
  }
  return (
    <div className="inspector-tabs" role="tablist" aria-label="Inspector sekmeleri" aria-orientation="horizontal">
      {tabs.map((t, index) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[index] = el
          }}
          type="button"
          role="tab"
          aria-selected={active === t.id}
          tabIndex={active === t.id ? 0 : -1}
          className={active === t.id ? 'active' : ''}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKeyDown(e, index)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

const TRANSITION_KINDS = new Set<TransitionKind>(TRANSITIONS.map((t) => t.kind))

const KEYFRAME_PROPS: Array<{ prop: KeyframeProperty; label: string; get: (c: Clip) => number }> = [
  { prop: 'x', label: 'Yatay konum', get: (c) => c.x },
  { prop: 'y', label: 'Dikey konum', get: (c) => c.y },
  { prop: 'scale', label: 'Ölçek', get: (c) => c.scale },
  { prop: 'rotation', label: 'Döndürme', get: (c) => c.rotation },
  { prop: 'opacity', label: 'Opaklık', get: (c) => c.opacity },
]

const MASK_SHAPES: Array<{ value: MaskShape; label: string }> = [
  { value: 'none', label: 'Yok' },
  { value: 'circle', label: 'Daire / Elips' },
  { value: 'rectangle', label: 'Dikdörtgen' },
  { value: 'linear', label: 'Doğrusal (üst/alt)' },
  { value: 'split', label: 'Bölünmüş şerit' },
  { value: 'star', label: 'Yıldız' },
]

function sameRamp(a: SpeedPoint[] | undefined, b: SpeedPoint[]): boolean {
  if (!a || a.length !== b.length) return false
  return a.every((p, i) => Math.abs(p.t - b[i].t) < 1e-4 && Math.abs(p.speed - b[i].speed) < 1e-4)
}

const TEXT_ANIMATIONS: Array<{ value: TextAnimation; label: string }> = [
  { value: 'none', label: 'Yok' },
  { value: 'fade', label: 'Belirme' },
  { value: 'slideUp', label: 'Yukarı kay' },
  { value: 'slideDown', label: 'Aşağı kay' },
  { value: 'slideLeft', label: 'Soldan kay' },
  { value: 'slideRight', label: 'Sağdan kay' },
  { value: 'pop', label: 'Pop' },
  { value: 'typewriter', label: 'Daktilo' },
  { value: 'blur', label: 'Bulanık' },
  { value: 'bounce', label: 'Zıpla' },
  { value: 'wave', label: 'Dalga' },
  { value: 'neon', label: 'Neon' },
]

const BLEND_MODES: Array<{ value: Clip['blendMode']; label: string }> = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Çarpma' },
  { value: 'screen', label: 'Ekran' },
  { value: 'overlay', label: 'Kaplama' },
  { value: 'darken', label: 'Koyulaştır' },
  { value: 'lighten', label: 'Aydınlat' },
  { value: 'soft-light', label: 'Yumuşak ışık' },
  { value: 'hard-light', label: 'Sert ışık' },
  { value: 'color-dodge', label: 'Renk soldur' },
  { value: 'color-burn', label: 'Renk yak' },
  { value: 'difference', label: 'Fark' },
  { value: 'exclusion', label: 'Dışlama' },
  { value: 'hue', label: 'Renk tonu' },
  { value: 'saturation', label: 'Doygunluk' },
  { value: 'color', label: 'Renk' },
  { value: 'luminosity', label: 'Parlaklık' },
]

function wheelPointToRgb(nx: number, ny: number): { r: number; g: number; b: number } {
  const mag = Math.min(1, Math.hypot(nx, ny))
  if (mag < 0.008) return { r: 0, g: 0, b: 0 }
  const angle = Math.atan2(ny, nx)
  return {
    r: Math.cos(angle) * mag,
    g: Math.cos(angle - (2 * Math.PI) / 3) * mag,
    b: Math.cos(angle + (2 * Math.PI) / 3) * mag,
  }
}

function rgbToWheelPoint(w: ColorWheel): { x: number; y: number } {
  const x = (2 / 3) * (w.r - 0.5 * w.g - 0.5 * w.b)
  const y = (2 / 3) * ((Math.sqrt(3) / 2) * (w.g - w.b))
  const mag = Math.hypot(x, y)
  if (mag > 1) return { x: x / mag, y: y / mag }
  return { x, y }
}

function ColorWheelControl({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: ColorWheel
  disabled?: boolean
  onChange: (next: ColorWheel) => void
}) {
  const wheelRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const pt = rgbToWheelPoint(value)

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = wheelRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const radius = rect.width / 2
    if (radius <= 0) return
    const nx = (clientX - (rect.left + radius)) / radius
    const ny = (clientY - (rect.top + radius)) / radius
    const rgb = wheelPointToRgb(nx, ny)
    onChange({ ...value, ...rgb })
  }

  return (
    <div className={`color-wheel-wrap ${disabled ? 'disabled' : ''}`}>
      <span className="color-wheel-title">{label}</span>
      <div
        ref={wheelRef}
        className="color-wheel"
        title="Sürükleyerek renk tonunu ayarla, sıfırlamak için çift tıkla"
        onPointerDown={(e) => {
          if (disabled) return
          draggingRef.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          updateFromClient(e.clientX, e.clientY)
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current || disabled) return
          updateFromClient(e.clientX, e.clientY)
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return
          draggingRef.current = false
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId)
          }
        }}
        onPointerCancel={() => {
          draggingRef.current = false
        }}
        onDoubleClick={() => {
          if (!disabled) onChange({ ...DEFAULT_COLOR_WHEEL })
        }}
      >
        <span
          className="color-wheel-dot"
          style={{
            left: `${50 + pt.x * 46}%`,
            top: `${50 + pt.y * 46}%`,
          }}
        />
      </div>
      <div className="color-wheel-luma">
        <input
          type="range"
          min={-1}
          max={1}
          step={0.01}
          disabled={disabled}
          value={value.luma}
          aria-label={`${label} Luma`}
          onChange={(e) => onChange({ ...value, luma: parseFloat(e.target.value) })}
        />
        <span>{value.luma > 0 ? `+${Math.round(value.luma * 100)}` : Math.round(value.luma * 100)}</span>
      </div>
    </div>
  )
}

function ClipInspector({ clip }: { clip: Clip }) {
  const assets = useEditor((s) => s.assets)
  const project = useEditor((s) => s.project)
  const updateClip = useEditor((s) => s.updateClip)
  const updateClips = useEditor((s) => s.updateClips)
  const updateText = useEditor((s) => s.updateText)
  const updateAdjust = useEditor((s) => s.updateAdjust)
  const updateColorGrade = useEditor((s) => s.updateColorGrade)
  const updateAudioFx = useEditor((s) => s.updateAudioFx)
  const updateCrop = useEditor((s) => s.updateCrop)
  const updateChroma = useEditor((s) => s.updateChroma)
  const updateEffect = useEditor((s) => s.updateEffect)
  const setSpeed = useEditor((s) => s.setSpeed)
  const playhead = useEditor((s) => s.playhead)
  const updateMask = useEditor((s) => s.updateMask)
  const setKeyframe = useEditor((s) => s.setKeyframe)
  const clearKeyframes = useEditor((s) => s.clearKeyframes)
  const setLut = useEditor((s) => s.setLut)
  const setSpeedRamp = useEditor((s) => s.setSpeedRamp)
  const fonts = useLibrary((s) => s.fonts)
  const luts = useLibrary((s) => s.luts)
  const workspaceMode = useEditor((s) => s.workspaceMode)
  const setWorkspaceMode = useEditor((s) => s.setWorkspaceMode)
  const [showScope, setShowScope] = useState(false)
  const [showGraph, setShowGraph] = useState(true)
  const isPro = workspaceMode === 'pro'
  const asset = clip.assetId ? assets.find((a) => a.id === clip.assetId) : undefined
  const text = clip.text
  const isAdjustment = clip.type === 'adjustment'
  const isVisual = clip.type === 'video' || clip.type === 'image' || clip.type === 'text'
  const hasAudio = clip.type === 'video' || clip.type === 'audio'
  const filter = getFilter(clip.filterId)
  const localTime = Math.max(0, playhead - clip.start)
  const colorGrade = clip.colorGrade ?? DEFAULT_COLOR_GRADE
  const audioFx = clip.audioFx ?? DEFAULT_AUDIO_FX
  const selectedIds = useEditor((s) => s.selected)
  const selectedVisualIds = selectedIds.filter((id) => {
    const selectedClip = project.clips.find((candidate) => candidate.id === id)
    return selectedClip && (selectedClip.type === 'video' || selectedClip.type === 'image' || selectedClip.type === 'adjustment')
  })
  const live = useLiveHistory()

  const [tab, setTab] = useState<ClipTab>(() => defaultClipTab(clip))
  useEffect(() => {
    setTab(defaultClipTab(clip))
  }, [clip.id])
  const clipTabList: ClipTab[] = ['basic']
  if (clip.type === 'video' || clip.type === 'image' || (isPro && clip.type !== 'audio')) clipTabList.push('visual')
  if (clip.type === 'video' || clip.type === 'image' || clip.type === 'adjustment') clipTabList.push('color')
  if (clip.type !== 'audio') clipTabList.push('fx')
  if (hasAudio) clipTabList.push('audio')
  clipTabList.push('finish')
  const visibleClipTabs = CLIP_TAB_META.filter((t) => clipTabList.includes(t.id))
  const activeClipTab: ClipTab = clipTabList.includes(tab) ? tab : defaultClipTab(clip)

  const maxDuration =
    asset && (clip.type === 'video' || clip.type === 'audio')
      ? Math.max(0.1, (asset.duration - clip.inPoint) / clip.speed)
      : 3600

  return (
    <div className="inspector-body">
      <div className="inspector-title">
        <div>
          <h3>{clip.name}</h3>
          <span>
            {clip.type === 'video'
              ? 'Video'
              : clip.type === 'image'
                ? 'Görsel'
                : clip.type === 'audio'
                  ? 'Ses'
                  : clip.type === 'adjustment'
                    ? 'Ayar Katmanı'
                    : 'Yazı'}{' '}
            · {formatTime(clip.duration)}
          </span>
        </div>
        <IconButton label="Klibi sil" danger onClick={() => useEditor.getState().deleteSelected()}>
          <Trash2 size={15} />
        </IconButton>
      </div>

      <InspectorTabBar
        tabs={visibleClipTabs}
        active={activeClipTab}
        onChange={(id) => setTab(id as ClipTab)}
      />
      <SectionTabsContext.Provider value={activeClipTab}>
      <Section title="Zamanlama" tab="basic">
        <div className="field-row">
          <NumberField
            label="Başlangıç"
            value={clip.start}
            min={0}
            step={0.1}
            suffix="sn"
            onChange={(v) => updateClip(clip.id, { start: Math.max(0, v) })}
          />
          <NumberField
            label="Süre"
            value={clip.duration}
            min={0.1}
            max={maxDuration}
            step={0.1}
            suffix="sn"
            onChange={(v) => updateClip(clip.id, { duration: Math.max(0.1, Math.min(maxDuration, v)) })}
          />
        </div>

        {clip.type === 'video' || clip.type === 'audio' ? (
          <>
            <Slider
              label="Hız"
              value={clip.speed}
              min={0.1}
              max={4}
              step={0.05}
              onChange={(v) => setSpeed(clip.id, v)}
              format={(v) => `${v.toFixed(2)}x`}
            />
            <div className="speed-chips">
              {[0.25, 0.5, 1, 1.5, 2, 4].map((s) => (
                <button
                  key={s}
                  type="button"
                  className={Math.abs(clip.speed - s) < 0.01 ? 'active' : ''}
                  onClick={() => setSpeed(clip.id, s)}
                >
                  {s}x
                </button>
              ))}
            </div>
          </>
        ) : null}
      </Section>

      {isPro && (clip.type === 'video' || clip.type === 'audio') ? (
        <Section title="Hız Eğrisi" right={<Gauge size={14} />} tab="basic">
          <div className="speed-chips">
            <button
              type="button"
              className={!clip.speedRamp || clip.speedRamp.length < 2 ? 'active' : ''}
              onClick={() => setSpeedRamp(clip.id, [])}
            >
              Sabit
            </button>
            {SPEED_RAMP_PRESETS.filter((p) => p.id !== 'linear').map((p) => (
              <button
                key={p.id}
                type="button"
                title={p.description}
                className={sameRamp(clip.speedRamp, p.points) ? 'active' : ''}
                onClick={() => setSpeedRamp(clip.id, p.points)}
              >
                {p.name}
              </button>
            ))}
          </div>
          <p className="micro-hint">
            {clip.speedRamp && clip.speedRamp.length > 1
              ? 'Hız eğrisi aktif: klip süresi korunur, kaynak video eğriye göre hızlanıp yavaşlar.'
              : 'CapCut tarzı hız eğrisi seç; montaj, hero, bullet ve flaş geçişleri hazır.'}
          </p>
        </Section>
      ) : null}

      {isAdjustment ? (
        <Section title="Ayar Katmanı" tab="basic">
          <Slider
            label="Opaklık"
            value={clip.opacity}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateClip(clip.id, { opacity: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <label className="select-field">
            <span>Karışım modu</span>
            <Select
              value={clip.blendMode}
              options={BLEND_MODES.map((b) => ({ value: b.value, label: b.label }))}
              onChange={(v) => updateClip(clip.id, { blendMode: v as Clip['blendMode'] })}
              ariaLabel="Karışım modu"
            />
          </label>
          <p className="micro-hint">Altındaki tüm video katmanlarına renk, LUT, efekt ve maske uygular.</p>
        </Section>
      ) : null}

      {isVisual ? (
        <Section title="Dönüşüm" tab="basic">
          <Slider
            label="Yatay konum"
            value={clip.x}
            min={-1}
            max={1}
            step={0.005}
            onChange={(v) => updateClip(clip.id, { x: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Dikey konum"
            value={clip.y}
            min={-1}
            max={1}
            step={0.005}
            onChange={(v) => updateClip(clip.id, { y: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Ölçek"
            value={clip.scale}
            min={0.05}
            max={3}
            step={0.01}
            onChange={(v) => updateClip(clip.id, { scale: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Döndürme"
            value={clip.rotation}
            min={-180}
            max={180}
            step={1}
            onChange={(v) => updateClip(clip.id, { rotation: v })}
            format={(v) => `${Math.round(v)}°`}
          />
          <Slider
            label="Opaklık"
            value={clip.opacity}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateClip(clip.id, { opacity: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <div className="mini-actions">
            <IconButton
              label="Yatay çevir"
              active={clip.flipH}
              onClick={() => updateClip(clip.id, { flipH: !clip.flipH })}
            >
              <FlipHorizontal2 size={15} />
            </IconButton>
            <IconButton
              label="Dikey çevir"
              active={clip.flipV}
              onClick={() => updateClip(clip.id, { flipV: !clip.flipV })}
            >
              <FlipVertical2 size={15} />
            </IconButton>
            <IconButton
              label="Dönüşümü sıfırla"
              onClick={() =>
                updateClip(clip.id, { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, flipH: false, flipV: false })
              }
            >
              <RotateCcw size={15} />
            </IconButton>
          </div>
          {clip.type !== 'text' && asset?.width && asset?.height ? (
            <div className="fit-actions">
              <button type="button" onClick={() => updateClip(clip.id, { scale: 1, x: 0, y: 0 })}>
                Çerçeveye sığdır
              </button>
              <button
                type="button"
                onClick={() => {
                  const fit = Math.min(project.width / asset.width, project.height / asset.height)
                  const cover = Math.max(project.width / asset.width, project.height / asset.height)
                  updateClip(clip.id, { scale: cover / fit, x: 0, y: 0 })
                }}
              >
                Çerçeveyi doldur
              </button>
            </div>
          ) : null}

          <label className="select-field">
            <span>Karışım modu</span>
            <Select
              value={clip.blendMode}
              options={BLEND_MODES.map((b) => ({ value: b.value, label: b.label }))}
              onChange={(v) => updateClip(clip.id, { blendMode: v as Clip['blendMode'] })}
              ariaLabel="Karışım modu"
            />
          </label>

          {clip.type !== 'text' ? (
            <div className="crop-block">
              <div className="crop-head">
                <span>
                  <Crop size={13} /> Kırpma
                </span>
                <button
                  type="button"
                  onClick={() => updateCrop(clip.id, { top: 0, right: 0, bottom: 0, left: 0 })}
                >
                  Sıfırla
                </button>
              </div>
              <Slider
                label="Üst"
                value={clip.crop.top}
                min={0}
                max={0.45}
                step={0.005}
                onChange={(v) => updateCrop(clip.id, { top: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Alt"
                value={clip.crop.bottom}
                min={0}
                max={0.45}
                step={0.005}
                onChange={(v) => updateCrop(clip.id, { bottom: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Sol"
                value={clip.crop.left}
                min={0}
                max={0.45}
                step={0.005}
                onChange={(v) => updateCrop(clip.id, { left: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Sağ"
                value={clip.crop.right}
                min={0}
                max={0.45}
                step={0.005}
                onChange={(v) => updateCrop(clip.id, { right: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
            </div>
          ) : null}
        </Section>
      ) : null}

      {isVisual ? (
        <Section
          title="Keyframe Animasyonu" tab="basic"
          right={
            <div className="kf-head-actions">
              {isPro ? (
                <button
                  type="button"
                  className={`kf-graph-toggle ${showGraph ? 'active' : ''}`}
                  onClick={() => setShowGraph((v) => !v)}
                  title="Bezier Grafik Editörü"
                >
                  Grafik
                </button>
              ) : null}
              <Diamond size={14} />
            </div>
          }
        >
          {isPro && showGraph ? <GraphEditor clip={clip} localTime={localTime} /> : null}
          <div className="keyframe-rows">
            {KEYFRAME_PROPS.map((p) => {
              const frames = clip.keyframes?.[p.prop] ?? []
              return (
                <div key={p.prop} className="keyframe-row-group">
                  <div className="keyframe-row">
                    <span>{p.label}</span>
                    <em>{frames.length ? `${frames.length} kare` : '—'}</em>
                    <button
                      type="button"
                      title={`${p.label} için imleçte keyframe ekle`}
                      onClick={() => setKeyframe(clip.id, p.prop, playhead, p.get(clip))}
                    >
                      <Diamond size={12} />
                    </button>
                    <button
                      type="button"
                      title={`${p.label} keyframe'lerini temizle`}
                      disabled={!frames.length}
                      onClick={() => clearKeyframes(clip.id, p.prop)}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                  {frames.length > 1 ? (
                    <EasingSelector clipId={clip.id} property={p.prop} />
                  ) : null}
                </div>
              )
            })}
          </div>
          <div className="mini-actions">
            <button type="button" className="panel-action" onClick={() => clearKeyframes(clip.id)}>
              <Trash2 size={12} /> Tüm keyframe'leri temizle
            </button>
          </div>
          <p className="micro-hint">
            İmleci klip üzerinde konumlandırıp elmasa bas. Değerler yumuşak interpolasyonla animasyonlanır.
          </p>
        </Section>
      ) : null}

      {isPro && (isVisual || isAdjustment) ? (
        <Section title="Maske" tab="visual" right={<Crop size={14} />}>
          <label className="select-field">
            <span>Şekil</span>
            <Select
              value={clip.mask?.shape ?? 'none'}
              options={MASK_SHAPES.map((m) => ({ value: m.value, label: m.label }))}
              onChange={(v) => updateMask(clip.id, { shape: v as MaskShape })}
              ariaLabel="Maske şekli"
            />
          </label>
          {(clip.mask?.shape ?? 'none') !== 'none' ? (
            <>
              <Slider
                label="Yatay merkez"
                value={clip.mask?.x ?? 0.5}
                min={0}
                max={1}
                step={0.005}
                onChange={(v) => updateMask(clip.id, { x: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Dikey merkez"
                value={clip.mask?.y ?? 0.5}
                min={0}
                max={1}
                step={0.005}
                onChange={(v) => updateMask(clip.id, { y: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Genişlik"
                value={clip.mask?.width ?? 0.6}
                min={0.05}
                max={1.5}
                step={0.005}
                onChange={(v) => updateMask(clip.id, { width: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Yükseklik"
                value={clip.mask?.height ?? 0.6}
                min={0.05}
                max={1.5}
                step={0.005}
                onChange={(v) => updateMask(clip.id, { height: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Döndürme"
                value={clip.mask?.rotation ?? 0}
                min={-180}
                max={180}
                step={1}
                onChange={(v) => updateMask(clip.id, { rotation: v })}
                format={(v) => `${Math.round(v)}°`}
              />
              <Slider
                label="Kenar yumuşatma"
                value={clip.mask?.feather ?? 0}
                min={0}
                max={60}
                step={1}
                onChange={(v) => updateMask(clip.id, { feather: v })}
                format={(v) => `${Math.round(v)} px`}
              />
              <Slider
                label="Köşe yuvarlaklığı"
                value={clip.mask?.cornerRadius ?? DEFAULT_MASK.cornerRadius}
                min={0}
                max={100}
                step={1}
                onChange={(v) => updateMask(clip.id, { cornerRadius: v })}
                format={(v) => `${Math.round(v)} px`}
              />
              <Toggle
                label="Maskeyi ters çevir"
                checked={clip.mask?.invert ?? false}
                onChange={(v) => updateMask(clip.id, { invert: v })}
              />
            </>
          ) : null}
        </Section>
      ) : null}

      {clip.type !== 'text' && clip.type !== 'audio' ? (
        <Section title="Renk Ayarları" tab="color">
          <Slider
            label="Parlaklık"
            value={clip.adjust.brightness}
            min={0.2}
            max={2}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { brightness: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Kontrast"
            value={clip.adjust.contrast}
            min={0.2}
            max={2.5}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { contrast: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Doygunluk"
            value={clip.adjust.saturation}
            min={0}
            max={2.5}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { saturation: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Pozlama"
            value={clip.adjust.exposure}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { exposure: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Parlak alanlar"
            value={clip.adjust.highlights}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { highlights: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Gölgeler"
            value={clip.adjust.shadows}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { shadows: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Beyazlar"
            value={clip.adjust.whites}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { whites: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Siyahlar"
            value={clip.adjust.blacks}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { blacks: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Sıcaklık"
            value={clip.adjust.temperature}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { temperature: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Renk tonu"
            value={clip.adjust.tint}
            min={-1}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { tint: v })}
            format={(v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}`}
          />
          <Slider
            label="Keskinlik"
            value={clip.adjust.sharpness}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { sharpness: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Vinyet"
            value={clip.adjust.vignette}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { vignette: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Gren"
            value={clip.adjust.grain}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateAdjust(clip.id, { grain: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Button
            onClick={() =>
              updateAdjust(clip.id, {
                brightness: 1,
                contrast: 1,
                saturation: 1,
                exposure: 0,
                highlights: 0,
                shadows: 0,
                whites: 0,
                blacks: 0,
                temperature: 0,
                tint: 0,
                sharpness: 0,
                vignette: 0,
                grain: 0,
              })
            }
          >
            <RotateCcw size={13} /> Ayarları sıfırla
          </Button>
          {selectedVisualIds.length > 1 ? (
            <Button
              onClick={() => updateClips(selectedVisualIds, { adjust: { ...clip.adjust } })}
              title="Bu temel renk ayarlarını seçili görsel kliplere uygula"
            >
              Seçili {selectedVisualIds.length} klibe uygula
            </Button>
          ) : null}
        </Section>
      ) : null}

      {(clip.type === 'video' || clip.type === 'image' || clip.type === 'adjustment') ? (
        <Section
          title="Renk Tekerlekleri (Lumetri)" tab="color"
          right={
            <IconButton
              label="Renk tekerleklerini sıfırla"
              onClick={() =>
                updateColorGrade(clip.id, {
                  enabled: colorGrade.enabled,
                  lift: { ...DEFAULT_COLOR_WHEEL },
                  gamma: { ...DEFAULT_COLOR_WHEEL },
                  gain: { ...DEFAULT_COLOR_WHEEL },
                  curves: {
                    master: [...DEFAULT_COLOR_CURVES.master],
                    r: [...DEFAULT_COLOR_CURVES.r],
                    g: [...DEFAULT_COLOR_CURVES.g],
                    b: [...DEFAULT_COLOR_CURVES.b],
                  },
                })
              }
            >
              <RotateCcw size={13} />
            </IconButton>
          }
        >
          <div className="field-row">
            <Toggle
              label="Lumetri açık"
              checked={colorGrade.enabled}
              onChange={(v) => updateColorGrade(clip.id, { enabled: v })}
            />
            <Toggle label="Histogram" checked={showScope} onChange={setShowScope} />
          </div>
          {showScope ? <ColorScope /> : null}
          <div className="color-wheels-grid">
            <ColorWheelControl
              label="Gölgeler"
              value={colorGrade.lift}
              disabled={!colorGrade.enabled}
              onChange={(lift) => updateColorGrade(clip.id, { enabled: true, lift })}
            />
            <ColorWheelControl
              label="Orta Tonlar"
              value={colorGrade.gamma}
              disabled={!colorGrade.enabled}
              onChange={(gamma) => updateColorGrade(clip.id, { enabled: true, gamma })}
            />
            <ColorWheelControl
              label="Parlaklar"
              value={colorGrade.gain}
              disabled={!colorGrade.enabled}
              onChange={(gain) => updateColorGrade(clip.id, { enabled: true, gain })}
            />
          </div>
          <CurvesEditor
            value={colorGrade.curves}
            disabled={!colorGrade.enabled}
            onChange={(curves) => updateColorGrade(clip.id, { enabled: true, curves })}
          />
          <p className="micro-hint">
            Tekerleği sürükleyerek ton ver, sıfırlamak için çift tıkla. Alttaki kaydırıcı Luma ayarlar.
            {isPro ? '' : ' Daha gelişmiş kurgu araçları için Pro çalışma moduna geçebilirsin.'}
          </p>
          {selectedVisualIds.length > 1 ? (
            <Button
              onClick={() => updateClips(selectedVisualIds, { colorGrade: JSON.parse(JSON.stringify(colorGrade)) })}
              title="Bu Lumetri ayarlarını seçili görsel kliplere uygula"
            >
              Lumetri’yi seçili {selectedVisualIds.length} klibe uygula
            </Button>
          ) : null}
        </Section>
      ) : null}

      {isPro && clip.type !== 'text' && clip.type !== 'audio' ? (
        <Section title="3D LUT" tab="color" right={<Wand2 size={14} />}>
          <label className="select-field">
            <span>LUT dosyası</span>
            <Select
              value={clip.lutId ?? ''}
              options={[{ value: '', label: 'Yok' }, ...luts.map((l) => ({ value: l.id, label: l.title }))]}
              onChange={(v) => setLut(clip.id, v || undefined, clip.lutAmount ?? 1)}
              ariaLabel="LUT dosyası"
            />
          </label>
          {clip.lutId ? (
            <Slider
              label="LUT yoğunluğu"
              value={clip.lutAmount ?? 1}
              min={0}
              max={1}
              step={0.01}
              onChange={(v) => setLut(clip.id, clip.lutId, v)}
              format={(v) => `${Math.round(v * 100)}%`}
            />
          ) : null}
          {!luts.length ? (
            <p className="micro-hint">Kitaplık sekmesinden Adobe/Premiere uyumlu .cube LUT yükle.</p>
          ) : (
            <p className="micro-hint">LUT, renk ayarlarından sonra uygulanır ve dışa aktarmaya dahil edilir.</p>
          )}
        </Section>
      ) : null}

      {clip.type !== 'audio' ? (
        <Section
          title="Efektler" tab="fx"
          right={
            <IconButton label="Efekt ekle" onClick={() => useEditor.getState().setLeftTab('effects')}>
              <Plus size={14} />
            </IconButton>
          }
        >
          <div className="filter-line">
            <span>{filter.name}</span>
            <button type="button" onClick={() => updateClip(clip.id, { filterId: 'none', filterAmount: 1 })}>
              Kaldır
            </button>
          </div>
          {clip.effects.length === 0 ? (
            <p className="micro-hint">Henüz efekt yok. Soldaki Efekt sekmesinden ekleyebilirsin.</p>
          ) : (
            <div className="fx-stack">
              {clip.effects.map((fx, idx) => {
                const def = EFFECT_MAP[fx.type]
                return (
                  <div key={fx.id} className={`fx-item ${fx.enabled ? '' : 'off'}`}>
                    <div className="fx-item-head">
                      <button
                        type="button"
                        className={`fx-dot ${fx.enabled ? 'on' : ''}`}
                        title={fx.enabled ? 'Kapat' : 'Aç'}
                        onClick={() => updateEffect(clip.id, fx.id, { enabled: !fx.enabled })}
                      />
                      <span>{def?.name ?? fx.type}</span>
                      <button
                        type="button"
                        className="fx-move"
                        title="Yukarı taşı"
                        disabled={idx === 0}
                        onClick={() => useEditor.getState().reorderEffect(clip.id, fx.id, -1)}
                      >
                        <ChevronUp size={12} />
                      </button>
                      <button
                        type="button"
                        className="fx-move"
                        title="Aşağı taşı"
                        disabled={idx === clip.effects.length - 1}
                        onClick={() => useEditor.getState().reorderEffect(clip.id, fx.id, 1)}
                      >
                        <ChevronDown size={12} />
                      </button>
                      <button
                        type="button"
                        className="fx-move"
                        title="Varsayılana sıfırla"
                        onClick={() => updateEffect(clip.id, fx.id, { params: effectDefaults(fx.type) })}
                      >
                        <RotateCcw size={11} />
                      </button>
                      <button
                        type="button"
                        className="fx-remove"
                        title="Kaldır"
                        onClick={() => useEditor.getState().removeEffect(clip.id, fx.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                    {def?.params.map((p) => {
                      if (p.kind === 'curve') {
                        return null
                      }
                      if (p.kind === 'color') {
                        return (
                          <ColorField
                            key={p.key}
                            label={p.label}
                            value={String(fx.params[p.key] ?? p.default)}
                            onChange={(v) => updateEffect(clip.id, fx.id, { params: { ...fx.params, [p.key]: v } })}
                          />
                        )
                      }
                      if (p.kind === 'toggle') {
                        return (
                          <Toggle
                            key={p.key}
                            label={p.label}
                            checked={Boolean(fx.params[p.key] ?? p.default)}
                            onChange={(v) => updateEffect(clip.id, fx.id, { params: { ...fx.params, [p.key]: v } })}
                          />
                        )
                      }
                      if (p.kind === 'select') {
                        return (
                          <label key={p.key} className="select-field">
                            <span>{p.label}</span>
                            <Select
                              value={String(fx.params[p.key] ?? p.default)}
                              options={(p.options ?? []).map((o) => ({ value: o.value, label: o.label }))}
                              onChange={(v) =>
                                updateEffect(clip.id, fx.id, { params: { ...fx.params, [p.key]: v } })
                              }
                              ariaLabel={p.label}
                            />
                          </label>
                        )
                      }
                      const frames = fx.keyframes?.[p.key] ?? []
                      const hasKf = frames.length > 0
                      const atKf = frames.some((f) => Math.abs(f.time - localTime) <= 0.04)
                      const baseVal = Number(fx.params[p.key] ?? p.default)
                      const currentVal = hasKf ? evaluateKeyframes(frames, localTime, baseVal) : baseVal
                      return (
                        <div key={p.key} className="fx-param-row">
                          <Slider
                            label={p.label}
                            value={currentVal}
                            min={p.min}
                            max={p.max}
                            step={p.step}
                            onChange={(v) => updateEffect(clip.id, fx.id, { params: { ...fx.params, [p.key]: v } })}
                            format={(v) => (p.max <= 1 ? `${Math.round(v * 100)}%` : v.toFixed(p.step < 1 ? 2 : 0))}
                          />
                          <button
                            type="button"
                            className={`fx-kf-btn ${atKf ? 'active' : hasKf ? 'has-kf' : ''}`}
                            title={
                              atKf
                                ? `${p.label} keyframe'ini kaldır`
                                : `${p.label} için imleçte keyframe ekle`
                            }
                            onClick={() =>
                              useEditor.getState().toggleEffectKeyframe(clip.id, fx.id, p.key, localTime, currentVal)
                            }
                          >
                            <Diamond size={11} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </Section>
      ) : null}

      {clip.type === 'video' || clip.type === 'image' ? (
        <Section
          title="Yeşil Perde / Chroma" tab="visual"
          right={<SlidersHorizontal size={14} />}
        >
          <Toggle
            label="Chroma key açık"
            checked={clip.chroma.enabled}
            onChange={(v) => updateChroma(clip.id, { enabled: v })}
          />
          {clip.chroma.enabled ? (
            <>
              <ColorField
                label="Perde rengi"
                value={clip.chroma.color}
                onChange={(v) => updateChroma(clip.id, { color: v })}
              />
              <Slider
                label="Benzerlik"
                value={clip.chroma.similarity}
                min={0.01}
                max={1}
                step={0.01}
                onChange={(v) => updateChroma(clip.id, { similarity: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Yumuşaklık"
                value={clip.chroma.smoothness}
                min={0.005}
                max={0.6}
                step={0.005}
                onChange={(v) => updateChroma(clip.id, { smoothness: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Renk taşması"
                value={clip.chroma.spill}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => updateChroma(clip.id, { spill: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <p className="micro-hint">Yeşil/mavi perdeyi kaldırmak için perde rengini seç ve benzerliği ayarla.</p>
            </>
          ) : null}
        </Section>
      ) : null}

      <Section title="Geçiş" tab="finish">
        <label className="select-field">
          <span>Giriş geçişi</span>
          <Select
            value={clip.transitionIn.kind}
            options={[
              ...(!TRANSITION_KINDS.has(clip.transitionIn.kind)
                ? [{ value: clip.transitionIn.kind, label: clip.transitionIn.kind }]
                : []),
              ...Object.entries(TRANSITION_GROUPS).flatMap(([category, items]) =>
                items.map((t) => ({ value: t.kind, label: t.label, hint: category })),
              ),
            ]}
            onChange={(v) =>
              updateClip(clip.id, {
                transitionIn: {
                  kind: v as TransitionKind,
                  duration: clip.transitionIn.duration || 0.6,
                },
              })
            }
            ariaLabel="Giriş geçişi"
          />
        </label>
        <Slider
          label="Giriş süresi"
          value={clip.transitionIn.duration}
          min={0}
          max={2.5}
          step={0.05}
          disabled={clip.transitionIn.kind === 'none'}
          onChange={(v) => updateClip(clip.id, { transitionIn: { ...clip.transitionIn, duration: v } })}
          format={(v) => `${v.toFixed(2)} sn`}
        />
        <label className="select-field">
          <span>Çıkış geçişi</span>
          <Select
            value={clip.transitionOut.kind}
            options={[
              ...(!TRANSITION_KINDS.has(clip.transitionOut.kind)
                ? [{ value: clip.transitionOut.kind, label: clip.transitionOut.kind }]
                : []),
              ...Object.entries(TRANSITION_GROUPS).flatMap(([category, items]) =>
                items.map((t) => ({ value: t.kind, label: t.label, hint: category })),
              ),
            ]}
            onChange={(v) =>
              updateClip(clip.id, {
                transitionOut: {
                  kind: v as TransitionKind,
                  duration: clip.transitionOut.duration || 0.6,
                },
              })
            }
            ariaLabel="Çıkış geçişi"
          />
        </label>
        <Slider
          label="Çıkış süresi"
          value={clip.transitionOut.duration}
          min={0}
          max={2.5}
          step={0.05}
          disabled={clip.transitionOut.kind === 'none'}
          onChange={(v) => updateClip(clip.id, { transitionOut: { ...clip.transitionOut, duration: v } })}
          format={(v) => `${v.toFixed(2)} sn`}
        />
        <p className="micro-hint">Aynı kanalda klipleri üst üste bindirirsen otomatik çapraz geçiş oluşur.</p>
      </Section>

      {hasAudio ? (
        <Section
          title="Ses" tab="audio"
          right={
            <IconButton
              label="Sessiz"
              active={clip.muted}
              onClick={() => updateClip(clip.id, { muted: !clip.muted })}
            >
              <VolumeX size={14} />
            </IconButton>
          }
        >
          <Slider
            className="clip-volume-slider"
            label="Ses seviyesi"
            value={clip.volume}
            min={0}
            max={2}
            step={0.01}
            disabled={clip.muted}
            onChange={(v) => updateClip(clip.id, { volume: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Ses girişi"
            value={clip.audioFadeIn}
            min={0}
            max={5}
            step={0.05}
            onChange={(v) => updateClip(clip.id, { audioFadeIn: v })}
            format={(v) => `${v.toFixed(2)} sn`}
          />
          <Slider
            label="Ses çıkışı"
            value={clip.audioFadeOut}
            min={0}
            max={5}
            step={0.05}
            onChange={(v) => updateClip(clip.id, { audioFadeOut: v })}
            format={(v) => `${v.toFixed(2)} sn`}
          />
          <div className="audio-fx-head">Ses İşleme</div>
          <Slider
            label="Bas"
            value={clip.audioEq?.low ?? 0}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted}
            onChange={(v) => updateClip(clip.id, { audioEq: { ...(clip.audioEq ?? { low: 0, mid: 0, high: 0 }), low: v } })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Orta"
            value={clip.audioEq?.mid ?? 0}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted}
            onChange={(v) => updateClip(clip.id, { audioEq: { ...(clip.audioEq ?? { low: 0, mid: 0, high: 0 }), mid: v } })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Tiz"
            value={clip.audioEq?.high ?? 0}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted}
            onChange={(v) => updateClip(clip.id, { audioEq: { ...(clip.audioEq ?? { low: 0, mid: 0, high: 0 }), high: v } })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Kompresör"
            value={clip.audioComp ?? 0}
            min={0}
            max={1}
            step={0.01}
            disabled={clip.muted}
            onChange={(v) => updateClip(clip.id, { audioComp: v })}
            format={(v) => (v < 0.01 ? 'Kapalı' : `${Math.round(v * 100)}%`)}
          />
          <div className="field-row">
            <Button
              onClick={() => updateClip(clip.id, { audioEq: { low: -2, mid: 3, high: 2 }, audioComp: 0.5 })}
              title="Konuşmayı öne çıkar"
            >
              Vokal
            </Button>
            <Button
              onClick={() => updateClip(clip.id, { audioEq: { low: 3, mid: -2, high: 1 }, audioComp: 0.3 })}
              title="Müzik için yumuşak EQ"
            >
              Müzik
            </Button>
            <Button onClick={() => updateClip(clip.id, { audioEq: { low: 0, mid: 0, high: 0 }, audioComp: 0 })}>
              Sıfırla
            </Button>
          </div>
        </Section>
      ) : null}

      {isPro && hasAudio ? (
        <Section title="Pro Ses Stüdyosu (Pro FX · EQ & Kompresör)" right={<SlidersHorizontal size={14} />} tab="audio" className="pro-studio-card">
          <Toggle
            label="Pro Ses FX açık"
            checked={audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { enabled: v })}
          />
          <div className="audio-presets">
            <button
              type="button"
              onClick={() => updateAudioFx(clip.id, { enabled: true, eqLow: 0, eqMid: 0, eqHigh: 0, compressor: 0 })}
            >
              Düz
            </button>
            <button
              type="button"
              onClick={() =>
                updateAudioFx(clip.id, {
                  enabled: true,
                  eqLow: -2.5,
                  eqMid: 3.5,
                  eqHigh: 2,
                  compressor: 0.55,
                  denoise: 0,
                  voiceEnhance: true,
                })
              }
            >
              Podcast
            </button>
            <button
              type="button"
              onClick={() =>
                updateAudioFx(clip.id, {
                  enabled: true,
                  eqLow: -1.5,
                  eqMid: 2.5,
                  eqHigh: 1,
                  compressor: 0.45,
                  denoise: 0.55,
                  voiceEnhance: true,
                })
              }
            >
              Vokal Temiz
            </button>
            <button
              type="button"
              onClick={() =>
                updateAudioFx(clip.id, {
                  enabled: true,
                  eqLow: 3.5,
                  eqMid: -1.5,
                  eqHigh: 2,
                  compressor: 0.35,
                  denoise: 0,
                  voiceEnhance: false,
                })
              }
            >
              Sinematik
            </button>
            <button
              type="button"
              title="Klip sesini -14 LUFS yayın seviyesine eşitle"
              onClick={() => void useEditor.getState().normalizeClipLoudness(clip.id, -14)}
            >
              -14 LUFS
            </button>
          </div>
          <Slider
            label="Gürültü Azaltma"
            value={audioFx.denoise ?? 0}
            min={0}
            max={1}
            step={0.01}
            disabled={clip.muted || !audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { denoise: v })}
            format={(v) => (v < 0.01 ? '0%' : `${Math.round(v * 100)}%`)}
          />
          <Toggle
            label="Ses Netleştirme (Vokal)"
            checked={!!audioFx.voiceEnhance}
            onChange={(v) => updateAudioFx(clip.id, { voiceEnhance: v })}
          />
          <Slider
            label="Bas 120Hz"
            value={audioFx.eqLow}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted || !audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { eqLow: v })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Orta 1.2kHz"
            value={audioFx.eqMid}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted || !audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { eqMid: v })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Tiz 6.5kHz"
            value={audioFx.eqHigh}
            min={-12}
            max={12}
            step={0.5}
            disabled={clip.muted || !audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { eqHigh: v })}
            format={(v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`}
          />
          <Slider
            label="Kompresör"
            value={audioFx.compressor}
            min={0}
            max={1}
            step={0.01}
            disabled={clip.muted || !audioFx.enabled}
            onChange={(v) => updateAudioFx(clip.id, { compressor: v })}
            format={(v) => (v < 0.01 ? '0%' : `${Math.round(v * 100)}%`)}
          />
        </Section>
      ) : null}

      {clip.type === 'video' || clip.type === 'image' ? (
        <Section title="Hızlı Kurgu & Sansür" tab="fx" right={<Sparkles size={14} />}>
          {clip.type === 'video' ? (
            <div className="audio-presets">
              <button type="button" onClick={() => useEditor.getState().detachAudio(clip.id)}>
                Sesi Ayır
              </button>
              <button type="button" onClick={() => useEditor.getState().applyJLCut(clip.id, 'j', 0.5)}>
                J-Cut
              </button>
              <button type="button" onClick={() => useEditor.getState().applyJLCut(clip.id, 'l', 0.5)}>
                L-Cut
              </button>
              <button type="button" onClick={() => void useEditor.getState().detectScenesForSelected('split')}>
                Sahne Böl
              </button>
            </div>
          ) : null}
          <Button
            variant="soft"
            className="wide"
            onClick={() => useEditor.getState().addPrivacyBox(clip.id)}
          >
            <Plus size={13} /> Sansür / Bulanıklık Kutusu Ekle
          </Button>
          {(clip.privacyBoxes ?? []).map((box, idx) => (
            <div key={box.id} className="privacy-box-card">
              <div className="stat-row" style={{ marginBottom: 6 }}>
                <span>Sansür #{idx + 1}</span>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ padding: '2px 6px', fontSize: 11 }}
                  onClick={() => useEditor.getState().removePrivacyBox(clip.id, box.id)}
                >
                  <Trash2 size={11} />
                </button>
              </div>
              <Segmented
                value={box.mode}
                options={[
                  { value: 'blur', label: 'Bulanık' },
                  { value: 'pixelate', label: 'Mozaik' },
                ]}
                onChange={(mode) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { mode })}
              />
              <Slider
                label="X Konum"
                value={box.x}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { x: v }, false)}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Y Konum"
                value={box.y}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { y: v }, false)}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Genişlik"
                value={box.width}
                min={0.04}
                max={0.9}
                step={0.01}
                onChange={(v) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { width: v }, false)}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Yükseklik"
                value={box.height}
                min={0.04}
                max={0.9}
                step={0.01}
                onChange={(v) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { height: v }, false)}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Şiddet"
                value={box.amount}
                min={0.1}
                max={1}
                step={0.02}
                onChange={(v) => useEditor.getState().updatePrivacyBox(clip.id, box.id, { amount: v }, false)}
                format={(v) => `${Math.round(v * 100)}%`}
              />
            </div>
          ))}
        </Section>
      ) : null}

      {clip.type === 'text' && text ? (
        <Section title="Yazı" tab="finish" right={<Sparkles size={14} />}>
          <textarea
            className="text-input"
            value={text.content}
            rows={3}
            onChange={(e) => updateText(clip.id, { content: e.target.value })}
          />
          <label className="select-field">
            <span>Yazı tipi</span>
            <Select
              value={text.fontFamily}
              options={fontOptions(fonts).map((f) => ({ value: f.value, label: f.label }))}
              onChange={(v) => updateText(clip.id, { fontFamily: v })}
              ariaLabel="Yazı tipi"
            />
          </label>
          <Slider
            label="Boyut"
            value={text.fontSize}
            min={18}
            max={320}
            step={1}
            onChange={(v) => updateText(clip.id, { fontSize: v })}
            format={(v) => `${Math.round(v)} px`}
          />
          <div className="mini-actions">
            <IconButton
              label="Kalın"
              active={text.bold}
              onClick={() => updateText(clip.id, { bold: !text!.bold })}
            >
              <b>B</b>
            </IconButton>
            <IconButton
              label="İtalik"
              active={text.italic}
              onClick={() => updateText(clip.id, { italic: !text!.italic })}
            >
              <i>I</i>
            </IconButton>
            <IconButton
              label="Büyük harf"
              active={text.uppercase}
              onClick={() => updateText(clip.id, { uppercase: !text!.uppercase })}
            >
              <span style={{ fontSize: 11, fontWeight: 800 }}>AA</span>
            </IconButton>
            <Segmented
              options={[
                { value: 'left', label: 'Sol' },
                { value: 'center', label: 'Orta' },
                { value: 'right', label: 'Sağ' },
              ]}
              value={text.align}
              onChange={(v) => updateText(clip.id, { align: v })}
            />
          </div>
          <ColorField label="Renk" value={text.color} onChange={(v) => updateText(clip.id, { color: v })} />
          <Toggle
            label="Gradyan dolgu"
            checked={text.gradient}
            onChange={(v) => updateText(clip.id, { gradient: v })}
          />
          {text.gradient ? (
            <ColorField
              label="Gradyan rengi"
              value={text.gradientColor}
              onChange={(v) => updateText(clip.id, { gradientColor: v })}
            />
          ) : null}
          <Toggle
            label="Karaoke (kelime vurgusu)"
            checked={text.karaoke}
            onChange={(v) => updateText(clip.id, { karaoke: v })}
          />
          {text.karaoke ? (
            <ColorField
              label="Vurgu rengi"
              value={text.karaokeColor}
              onChange={(v) => updateText(clip.id, { karaokeColor: v })}
            />
          ) : null}
          <ColorField
            label="Arka plan"
            value={text.bgColor}
            onChange={(v) => updateText(clip.id, { bgColor: v })}
          />
          <Slider
            label="Arka plan yoğunluğu"
            value={text.bgOpacity}
            min={0}
            max={1}
            step={0.01}
            onChange={(v) => updateText(clip.id, { bgOpacity: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Arka plan köşe yuvarlaklığı"
            value={text.bgRadius}
            min={0}
            max={80}
            step={1}
            onChange={(v) => updateText(clip.id, { bgRadius: v })}
            format={(v) => `${Math.round(v)} px`}
          />
          <ColorField
            label="Kontur"
            value={text.strokeColor}
            onChange={(v) => updateText(clip.id, { strokeColor: v })}
          />
          <Slider
            label="Kontur kalınlığı"
            value={text.strokeWidth}
            min={0}
            max={24}
            step={0.5}
            onChange={(v) => updateText(clip.id, { strokeWidth: v })}
            format={(v) => `${v} px`}
          />
          <Slider
            label="Harf aralığı"
            value={text.letterSpacing}
            min={-4}
            max={32}
            step={0.5}
            onChange={(v) => updateText(clip.id, { letterSpacing: v })}
            format={(v) => `${v} px`}
          />
          <Slider
            label="Satır yüksekliği"
            value={text.lineHeight}
            min={0.8}
            max={2.2}
            step={0.01}
            onChange={(v) => updateText(clip.id, { lineHeight: v })}
            format={(v) => v.toFixed(2)}
          />
          <Toggle
            checked={text.shadow}
            onChange={(v) => updateText(clip.id, { shadow: v })}
            label="Gölge"
          />
          {text.shadow ? (
            <>
              <ColorField
                label="Gölge rengi"
                value={text.shadowColor}
                onChange={(v) => updateText(clip.id, { shadowColor: v })}
              />
              <Slider
                label="Gölge bulanıklığı"
                value={text.shadowBlur}
                min={0}
                max={60}
                step={1}
                onChange={(v) => updateText(clip.id, { shadowBlur: v })}
                format={(v) => `${Math.round(v)} px`}
              />
              <div className="field-row">
                <NumberField
                  label="Gölge X"
                  value={text.shadowOffsetX}
                  step={1}
                  onChange={(v) => updateText(clip.id, { shadowOffsetX: v })}
                  suffix="px"
                />
                <NumberField
                  label="Gölge Y"
                  value={text.shadowOffsetY}
                  step={1}
                  onChange={(v) => updateText(clip.id, { shadowOffsetY: v })}
                  suffix="px"
                />
              </div>
            </>
          ) : null}
          <label className="select-field">
            <span>Giriş animasyonu</span>
            <Select
              value={text.animation}
              options={TEXT_ANIMATIONS.map((a) => ({ value: a.value, label: a.label }))}
              onChange={(v) => updateText(clip.id, { animation: v as TextAnimation })}
              ariaLabel="Giriş animasyonu"
            />
          </label>
          <label className="select-field">
            <span>Çıkış animasyonu</span>
            <Select
              value={text.animationOut}
              options={TEXT_ANIMATIONS.map((a) => ({ value: a.value, label: a.label }))}
              onChange={(v) => updateText(clip.id, { animationOut: v as TextAnimation })}
              ariaLabel="Çıkış animasyonu"
            />
          </label>
          <Slider
            label="Animasyon süresi"
            value={text.animationDuration}
            min={0.1}
            max={2}
            step={0.05}
            onChange={(v) => updateText(clip.id, { animationDuration: v })}
            format={(v) => `${v.toFixed(2)} sn`}
          />
        </Section>
      ) : null}
      </SectionTabsContext.Provider>
      {!isPro ? (
        <div className="express-pro-hint">
          <span>Express Modu aktif (sade görünüm)</span>
          <button type="button" onClick={() => setWorkspaceMode('pro')}>
            Pro’ya Geç
          </button>
        </div>
      ) : null}
    </div>
  )
}

type ProjectTab = 'view' | 'tracks' | 'brand' | 'library'

const PROJECT_TABS: Array<{ id: ProjectTab; label: string }> = [
  { id: 'view', label: 'Görünüm' },
  { id: 'tracks', label: 'Kanallar' },
  { id: 'brand', label: 'Marka' },
  { id: 'library', label: 'Kütüphane' },
]

function ProjectInspector() {
  const [tab, setTab] = useState<ProjectTab>('view')
  const project = useEditor((s) => s.project)
  const assets = useEditor((s) => s.assets)
  const setProjectSettings = useEditor((s) => s.setProjectSettings)
  const addTrack = useEditor((s) => s.addTrack)

  const presets = [
    { label: '16:9', w: 1920, h: 1080 },
    { label: '9:16', w: 1080, h: 1920 },
    { label: '1:1', w: 1080, h: 1080 },
    { label: '4:5', w: 1080, h: 1350 },
    { label: '21:9', w: 2560, h: 1080 },
  ]
  const ratioGcd = (() => {
    let a = Math.abs(Math.round(project.width))
    let b = Math.abs(Math.round(project.height))
    while (b) {
      const t = b
      b = a % b
      a = t
    }
    return a || 1
  })()

  return (
    <div className="inspector-body ep-insp-body">
      <div className="inspector-title">
        <div>
          <h3>Proje Ayarları</h3>
          <span>
            {project.clips.length} klip · {formatTime(projectDuration(project))}
          </span>
        </div>
      </div>

      <div className="ep-proj-summary" aria-label="Proje özeti">
        <div>
          <span>Çözünürlük</span>
          <strong>
            {project.width}×{project.height}
          </strong>
        </div>
        <div>
          <span>Oran</span>
          <strong>
            {Math.round(project.width / ratioGcd)}:{Math.round(project.height / ratioGcd)}
          </strong>
        </div>
        <div>
          <span>Kare hızı</span>
          <strong>{project.fps} fps</strong>
        </div>
        <div>
          <span>Süre</span>
          <strong>{formatTime(projectDuration(project), true, project.fps)}</strong>
        </div>
        <div>
          <span>Klip</span>
          <strong>{project.clips.length}</strong>
        </div>
        <div>
          <span>Kanal</span>
          <strong>{project.tracks.length}</strong>
        </div>
      </div>

      <InspectorTabBar
        tabs={PROJECT_TABS}
        active={tab}
        onChange={(id) => setTab(id as ProjectTab)}
      />
      <SectionTabsContext.Provider value={tab}>
      <Section title="Görünüm" tab="view">
        <div className="aspect-grid">
          {presets.map((p) => (
            <button
              key={p.label}
              type="button"
              className={project.width === p.w && project.height === p.h ? 'active' : ''}
              onClick={() => setProjectSettings({ width: p.w, height: p.h })}
            >
              <span>{p.label}</span>
              <em>
                {p.w}×{p.h}
              </em>
            </button>
          ))}
        </div>
        <div className="field-row">
          <NumberField
            label="Genişlik"
            value={project.width}
            min={64}
            max={7680}
            step={2}
            onChange={(v) => setProjectSettings({ width: Math.round(v / 2) * 2 })}
          />
          <NumberField
            label="Yükseklik"
            value={project.height}
            min={64}
            max={4320}
            step={2}
            onChange={(v) => setProjectSettings({ height: Math.round(v / 2) * 2 })}
          />
        </div>
        <label className="select-field">
          <span>Kare hızı</span>
          <Select
            value={String(project.fps)}
            options={[24, 25, 30, 50, 60].map((f) => ({ value: String(f), label: String(f) + ' fps' }))}
            onChange={(v) => setProjectSettings({ fps: parseInt(v, 10) })}
            ariaLabel="Kare hızı"
          />
        </label>
        <ColorField
          label="Arka plan"
          value={project.background}
          onChange={(v) => setProjectSettings({ background: v })}
        />
        <Toggle
          label="Akıllı bulanık arka plan (9:16 dolgu)"
          checked={!!project.blurBackground}
          onChange={(v) => setProjectSettings({ blurBackground: v })}
        />
      </Section>

      <Section title="Filigran (Logo / Yazı)" tab="view" right={<Sparkles size={14} />}>
        {(() => {
          const wm: WatermarkConfig = project.watermark ?? DEFAULT_WATERMARK
          const updateWm = (patch: Partial<WatermarkConfig>) => {
            setProjectSettings({ watermark: { ...wm, ...patch } })
          }
          const positions: Array<{ id: WatermarkPosition; label: string }> = [
            { id: 'tl', label: 'Sol Üst' },
            { id: 'tr', label: 'Sağ Üst' },
            { id: 'bl', label: 'Sol Alt' },
            { id: 'br', label: 'Sağ Alt' },
            { id: 'center', label: 'Orta' },
          ]
          return (
            <>
              <Toggle
                label="Filigran açık (tüm çıktıya)"
                checked={wm.enabled}
                onChange={(v) => updateWm({ enabled: v })}
              />
              {wm.enabled ? (
                <>
                  <Segmented
                    value={wm.kind}
                    options={[
                      { value: 'text', label: 'Yazı' },
                      { value: 'image', label: 'Logo' },
                    ]}
                    onChange={(kind) => updateWm({ kind })}
                  />
                  {wm.kind === 'text' ? (
                    <>
                      <input
                        className="text-input"
                        style={{ minHeight: 32, padding: '6px 8px' }}
                        value={wm.text}
                        placeholder="Filigran metni (örn. @kanal)"
                        onChange={(e) => updateWm({ text: e.target.value })}
                      />
                      <ColorField
                        label="Renk"
                        value={wm.color}
                        onChange={(v) => updateWm({ color: v })}
                      />
                    </>
                  ) : (
                    <div className="field-row" style={{ alignItems: 'center' }}>
                      <label className="btn-soft" style={{ cursor: 'pointer', flex: 1, textAlign: 'center', padding: '6px 10px', borderRadius: 6, fontSize: 11 }}>
                        Logo Seç (PNG/WEBP)
                        <input
                          type="file"
                          accept="image/*"
                          style={{ display: 'none' }}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (!f) return
                            const reader = new FileReader()
                            reader.onload = () => {
                              if (typeof reader.result === 'string') {
                                updateWm({ imageUrl: reader.result, kind: 'image' })
                              }
                            }
                            reader.readAsDataURL(f)
                            e.target.value = ''
                          }}
                        />
                      </label>
                      {wm.imageUrl ? (
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => updateWm({ imageUrl: undefined })}
                        >
                          Sil
                        </button>
                      ) : null}
                    </div>
                  )}
                  <label className="select-field">
                    <span>Konum</span>
                    <Select
                      value={wm.position}
                      disabled={wm.tiled}
                      options={positions.map((pos) => ({ value: pos.id, label: pos.label }))}
                      onChange={(v) => updateWm({ position: v as WatermarkPosition })}
                      ariaLabel="Filigran konumu"
                    />
                  </label>
                  <Toggle
                    label="Tekrarlı (Döşeme / Koruma)"
                    checked={wm.tiled}
                    onChange={(v) => updateWm({ tiled: v })}
                  />
                  <Slider
                    label="Opaklık"
                    value={wm.opacity}
                    min={0.05}
                    max={1}
                    step={0.01}
                    onChange={(v) => updateWm({ opacity: v })}
                    format={(v) => `${Math.round(v * 100)}%`}
                  />
                  <Slider
                    label="Boyut"
                    value={wm.scale}
                    min={0.3}
                    max={3}
                    step={0.05}
                    onChange={(v) => updateWm({ scale: v })}
                    format={(v) => `${Math.round(v * 100)}%`}
                  />
                  <Slider
                    label="Açı"
                    value={wm.rotation}
                    min={-180}
                    max={180}
                    step={1}
                    onChange={(v) => updateWm({ rotation: v })}
                    format={(v) => `${Math.round(v)}°`}
                  />
                </>
              ) : null}
            </>
          )
        })()}
      </Section>

      <Section title="Kanallar" tab="tracks">
        <div className="stat-row">
          <span>Video</span>
          <strong>{project.tracks.filter((t) => t.type === 'video').length}</strong>
        </div>
        <div className="stat-row">
          <span>Yazı</span>
          <strong>{project.tracks.filter((t) => t.type === 'text').length}</strong>
        </div>
        <div className="stat-row">
          <span>Ses</span>
          <strong>{project.tracks.filter((t) => t.type === 'audio').length}</strong>
        </div>
        <div className="track-add-row">
          <button type="button" onClick={() => addTrack('video')}>
            + Video
          </button>
          <button type="button" onClick={() => addTrack('text')}>
            + Yazı
          </button>
          <button type="button" onClick={() => addTrack('audio')}>
            + Ses
          </button>
        </div>
      </Section>

      <Section title="Ses" tab="tracks">
        <Slider
          label="Ana ses"
          value={project.masterVolume}
          min={0}
          max={1.5}
          step={0.01}
          onChange={(v) => setProjectSettings({ masterVolume: v })}
          format={(v) => `${Math.round(v * 100)}%`}
        />
      </Section>

      <Section title="Marka Kiti (Brand Kit)" tab="brand" right={<Sparkles size={14} />}>
        <BrandKitSection />
      </Section>

      <Section title="Kütüphane" tab="library">
        <div className="stat-row">
          <span>Medya</span>
          <strong>{assets.length}</strong>
        </div>
        <div className="stat-row">
          <span>Klip</span>
          <strong>{project.clips.length}</strong>
        </div>
        <div className="stat-row">
          <span>Süre</span>
          <strong>{formatTime(projectDuration(project), true, project.fps)}</strong>
        </div>
        <Button
          variant="soft"
          className="wide"
          onClick={() => void useEditor.getState().collectPackProject()}
          title="Projeyi ve kullanılan tüm yerel medya dosyalarını taşınabilir tek bir klasörde topla"
        >
          Projeyi Paketle (Taşınabilir Klasör)
        </Button>
      </Section>
      </SectionTabsContext.Provider>

      <Button
        variant="danger"
        className="wide"
        onClick={() => {
          if (window.confirm('Tüm zaman çizelgesi temizlensin mi?')) useEditor.getState().resetProject()
        }}
      >
        Zaman çizelgesini temizle
      </Button>
    </div>
  )
}

function BrandKitSection() {
  const [kit, setKit] = useState<BrandKit>(() => loadBrandKit())
  const patch = (p: Partial<BrandKit>) => {
    setKit((prev) => {
      const next = { ...prev, ...p }
      saveBrandKit(next)
      return next
    })
  }
  return (
    <>
      <input
        className="text-input"
        style={{ minHeight: 30, padding: '5px 8px' }}
        value={kit.name}
        placeholder="Kanal / Marka adı"
        onChange={(e) => patch({ name: e.target.value })}
      />
      <input
        className="text-input"
        style={{ minHeight: 30, padding: '5px 8px' }}
        value={kit.handle}
        placeholder="@kullaniciadi"
        onChange={(e) => patch({ handle: e.target.value })}
      />
      <ColorField label="Ana renk" value={kit.primaryColor} onChange={(v) => patch({ primaryColor: v })} />
      <ColorField label="Vurgu rengi" value={kit.accentColor} onChange={(v) => patch({ accentColor: v })} />
      <div className="audio-presets">
        <button type="button" onClick={() => useEditor.getState().applyBrandKitToProject(false)}>
          Filigran Uygula
        </button>
        <button type="button" onClick={() => useEditor.getState().applyBrandKitToProject(true)}>
          + Alt Bant Ekle
        </button>
      </div>
    </>
  )
}

export function Inspector() {
  const selected = useEditor((s) => s.selected)
  const project = useEditor((s) => s.project)
  const rightCollapsed = useLayout((s) => s.rightCollapsed)
  const setRightCollapsed = useLayout((s) => s.setRightCollapsed)
  const clips = project.clips.filter((c) => selected.includes(c.id))

  if (rightCollapsed) {
    return (
      <aside className="inspector ep-inspector is-collapsed" data-panel="inspector" aria-label="Denetçi (daraltılmış)">
        <IconButton
          label="Denetçiyi genişlet"
          title="Denetçiyi genişlet"
          className="ep-insp-rail-expand"
          onClick={() => setRightCollapsed(false)}
        >
          <PanelRightOpen size={16} />
        </IconButton>
        <span className="ep-insp-rail-label" aria-hidden>
          Denetçi
        </span>
      </aside>
    )
  }

  const kindLabel = clips.length === 1 ? 'Klip' : clips.length > 1 ? `${clips.length} klip` : 'Proje'

  return (
    <aside className="inspector ep-inspector" data-panel="inspector">
      <div className="ep-insp-head">
        <span className="ep-insp-head-title">Denetçi</span>
        <span className="ep-insp-head-meta">{kindLabel}</span>
        <IconButton
          size="sm"
          label="Denetçiyi daralt"
          title="Denetçiyi daralt"
          className="ep-insp-collapse"
          onClick={() => setRightCollapsed(true)}
        >
          <PanelRightClose size={14} />
        </IconButton>
      </div>
      <div className="ep-insp-scroll">
        {clips.length === 1 ? <ClipInspector clip={clips[0]} /> : null}
        {clips.length > 1 ? (
          <div className="inspector-body">
            <div className="inspector-title">
              <div>
                <h3>{clips.length} klip seçili</h3>
                <span>Toplu işlem</span>
              </div>
            </div>
            <Section title="Toplu">
              <Slider
                label="Opaklık"
                value={clips[0].opacity}
                min={0}
                max={1}
                step={0.01}
                onChange={(v) => useEditor.getState().updateClips(selected, { opacity: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <Slider
                label="Ses"
                value={clips[0].volume}
                min={0}
                max={2}
                step={0.01}
                onChange={(v) => useEditor.getState().updateClips(selected, { volume: v })}
                format={(v) => `${Math.round(v * 100)}%`}
              />
              <div className="field-row">
                <Button onClick={() => useEditor.getState().applyTransition('both', 'fade', 0.6)}>Fade geçiş</Button>
                <Button onClick={() => useEditor.getState().addEffect('glow')}>Parlama</Button>
              </div>
            </Section>
            <Button className="wide" onClick={() => useEditor.getState().rippleDeleteSelected()}>
              Sil — boşluğu kapat
            </Button>
            <Button variant="danger" className="wide" onClick={() => useEditor.getState().deleteSelected()}>
              Sil — boşluk kalsın
            </Button>
          </div>
        ) : null}
        {clips.length === 0 ? <ProjectInspector /> : null}
      </div>
    </aside>
  )
}
