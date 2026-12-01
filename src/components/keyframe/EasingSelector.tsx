import { useMemo } from 'react'
import { useEditor } from '../../store'
import type { Clip } from '../../types'
import { EASING_PRESETS, findPreset, toCssCubicBezier, generateBounceCurve, generateElasticCurve, type EasingPreset } from '../../lib/easingPresets'
import { Button, Select } from '../ui'

interface EasingSelectorProps {
  clipId: string
  property: keyof Partial<Clip['keyframes']>
  keyframeIndex: number
}

export function EasingSelector({ clipId, property, keyframeIndex }: EasingSelectorProps) {
  const clip = useEditor(s => s.project.clips.find(c => c.id === clipId))
  const updateClip = useEditor(s => s.updateClip)

  const keyframes = (clip?.keyframes as Record<string, any>) || {}
  const propsKey = property as keyof Record<string, any>
  const kf = keyframes[propsKey]?.[keyframeIndex]
  const currentEasing = kf?.easing || 'linear'

  const presets = useMemo(() => EASING_PRESETS, [])
  const presetOptions = useMemo(() => [
    { value: '', label: '— Easing seçin —' },
    ...presets.map(p => ({ value: p.name, label: `${p.name} (${p.category})` }))
  ], [presets])

  const handlePresetChange = (presetName: string) => {
    if (!presetName || !clip) return
    const preset = findPreset(presetName)
    if (!preset) return

    const newKeyframes: Record<string, any> = Object.assign({}, keyframes)
    newKeyframes[keyframeIndex] = { ...(newKeyframes[keyframeIndex] ?? {}), easing: presetName }
    
    updateClip(clipId, { 
      keyframes: { ...clip.keyframes, [propsKey]: newKeyframes } 
    }, true)
  }

  const handleCustomBounce = () => {
    if (!clip) return
    const bounces = parseInt(prompt('Zıplama sayısı (1-5):', '3') || '3')
    const height = parseFloat(prompt('Yükseklik (0.1-1):', '0.5') || '0.5')
    const friction = parseFloat(prompt('Sönümleme (0.1-1):', '0.5') || '0.5')
    
    if (isNaN(bounces) || isNaN(height) || isNaN(friction)) return

    const points = generateBounceCurve(bounces, height, friction)
    const customName = `Bounce ${bounces}x`
    
    const newKeyframes: Record<string, any> = { ...keyframes }
    const existing = newKeyframes[propsKey] ?? {}
    newKeyframes[propsKey] = { ...existing, easing: customName, customEasing: points }
    
    updateClip(clipId, { 
      keyframes: { ...clip.keyframes, [propsKey]: newKeyframes } 
    }, true)
  }

  const handleCustomElastic = () => {
    if (!clip) return
    const friction = parseFloat(prompt('Sönümleme (0.1-1):', '0.5') || '0.5')
    const anticipate = parseFloat(prompt('Geri çekilme (0-1):', '0.3') || '0.3')
    
    if (isNaN(friction) || isNaN(anticipate)) return

    const points = generateElasticCurve(friction, anticipate)
    const customName = 'Elastic Custom'
    
    const newKeyframes: Record<string, any> = { ...keyframes }
    const existing = newKeyframes[propsKey] ?? {}
    newKeyframes[propsKey] = { ...existing, easing: customName, customEasing: points }
    
    updateClip(clipId, { 
      keyframes: { ...clip.keyframes, [propsKey]: newKeyframes } 
    }, true)
  }

  const currentPreset = findPreset(currentEasing)
  const isCustom = !!kf?.customEasing

  return (
    <div className="easing-selector" style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
      <Select
        value={isCustom ? 'custom' : currentEasing}
        options={presetOptions}
        onChange={handlePresetChange}
        style={{ minWidth: 140, flex: 1 }}
        placeholder="Easing"
      />
      
      {isCustom && (
        <span className="custom-badge" style={{ 
          fontSize: 10, padding: '2px 6px', background: 'var(--accent-soft)', 
          color: 'var(--accent)', borderRadius: 999, fontFamily: 'var(--mono)' 
        }}>
          Özel
        </span>
      )}

      <Button 
        variant="ghost" 
        size="sm" 
        onClick={handleCustomBounce} 
        title="Bounce eğrisi oluştur"
        className="px-2 py-1 text-xs"
      >
        ⟲ Bounce
      </Button>
      
      <Button 
        variant="ghost" 
        size="sm" 
        onClick={handleCustomElastic} 
        title="Elastic eğrisi oluştur"
        className="px-2 py-1 text-xs"
      >
        ⟲ Elastic
      </Button>

      {currentPreset?.bezier && (
        <div className="easing-preview" style={{ 
          width: 40, height: 24, border: '1px solid var(--line)', borderRadius: 3, 
          background: 'var(--panel2)', position: 'relative', flexShrink: 0 
        }}>
          <canvas width={40} height={24} style={{ width: '100%', height: '100%', display: 'block' }} 
            ref={canvas => {
              if (canvas && currentPreset.bezier) drawBezier(canvas, currentPreset.bezier)
            }} 
          />
        </div>
      )}
    </div>
  )
}

function drawBezier(canvas: HTMLCanvasElement, bezier: [number, number, number, number]) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  
  const w = canvas.width
  const h = canvas.height
  const [x1, y1, x2, y2] = bezier
  
  ctx.clearRect(0, 0, w, h)
  
  // Grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)'
  ctx.lineWidth = 1
  for (let i = 1; i < 4; i++) {
    ctx.beginPath()
    ctx.moveTo(0, h * i / 4)
    ctx.lineTo(w, h * i / 4)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(w * i / 4, 0)
    ctx.lineTo(w * i / 4, h)
    ctx.stroke()
  }
  
  // Diagonal
  ctx.strokeStyle = 'rgba(255,255,255,0.1)'
  ctx.beginPath()
  ctx.moveTo(0, h)
  ctx.lineTo(w, 0)
  ctx.stroke()
  
  // Curve
  ctx.strokeStyle = 'var(--accent)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(0, h)
  for (let i = 0; i <= 20; i++) {
    const t = i / 20
    const x = cubicBezier(t, 0, x1, x2, 1)
    const y = cubicBezier(t, 1, y1, y2, 0)
    ctx.lineTo(x * w, y * h)
  }
  ctx.stroke()
  
  // Control points
  ctx.fillStyle = 'var(--accent)'
  ctx.beginPath()
  ctx.arc(x1 * w, (1 - y1) * h, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x2 * w, (1 - y2) * h, 3, 0, Math.PI * 2)
  ctx.fill()
  
  // Lines from anchors
  ctx.strokeStyle = 'rgba(255,255,255,0.2)'
  ctx.setLineDash([2, 2])
  ctx.beginPath()
  ctx.moveTo(0, h)
  ctx.lineTo(x1 * w, (1 - y1) * h)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(w, 0)
  ctx.lineTo(x2 * w, (1 - y2) * h)
  ctx.stroke()
  ctx.setLineDash([])
}

function cubicBezier(t: number, p0: number, p1: number, p2: number, p3: number): number {
  const u = 1 - t
  const uu = u * u
  const uuu = uu * u
  const tt = t * t
  const ttt = tt * t
  return uuu * p0 + 3 * uu * t * p1 + 3 * u * tt * p2 + ttt * p3
}