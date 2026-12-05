import { useEffect, useRef, useState } from 'react'

type ScopeMode = 'histogram' | 'parade' | 'vectorscope'

const SAMPLE_W = 128
const SAMPLE_H = 72
const SCOPE_W = 240
const SCOPE_H = 96
const BINS = 64

export function ColorScope({ selector = '.preview-stage canvas' }: { selector?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [mode, setMode] = useState<ScopeMode>('histogram')
  const [tainted, setTainted] = useState(false)

  useEffect(() => {
    const sampleCanvas = document.createElement('canvas')
    sampleCanvas.width = SAMPLE_W
    sampleCanvas.height = SAMPLE_H
    const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true })

    const rBins = new Uint32Array(BINS)
    const gBins = new Uint32Array(BINS)
    const bBins = new Uint32Array(BINS)
    const lBins = new Uint32Array(BINS)

    const drawGrid = (ctx: CanvasRenderingContext2D, m: ScopeMode) => {
      ctx.fillStyle = '#0d0f13'
      ctx.fillRect(0, 0, SCOPE_W, SCOPE_H)
      ctx.strokeStyle = 'rgba(255,255,255,0.07)'
      ctx.lineWidth = 1

      if (m === 'vectorscope') {
        const cx = SCOPE_W / 2
        const cy = SCOPE_H / 2
        const rad = Math.min(cx, cy) - 5
        ctx.beginPath()
        ctx.arc(cx, cy, rad, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(cx, cy, rad * 0.5, 0, Math.PI * 2)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(cx - rad, cy)
        ctx.lineTo(cx + rad, cy)
        ctx.moveTo(cx, cy - rad)
        ctx.lineTo(cx, cy + rad)
        ctx.stroke()
        // Cilt tonu referans çizgisi (I-line ~ 123 deg)
        const skinAng = (-123 * Math.PI) / 180
        ctx.strokeStyle = 'rgba(242, 193, 78, 0.35)'
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(skinAng) * rad, cy + Math.sin(skinAng) * rad)
        ctx.stroke()
        return
      }

      const cols = m === 'parade' ? 3 : 4
      for (let i = 1; i < cols; i++) {
        const x = Math.round((SCOPE_W * i) / cols) + 0.5
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, SCOPE_H)
        ctx.stroke()
      }
      for (let i = 1; i < 4; i++) {
        const y = Math.round((SCOPE_H * i) / 4) + 0.5
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(SCOPE_W, y)
        ctx.stroke()
      }
    }

    const drawCurve = (
      ctx: CanvasRenderingContext2D,
      bins: Uint32Array,
      maxVal: number,
      stroke: string,
      fill: string,
    ) => {
      ctx.beginPath()
      ctx.moveTo(0, SCOPE_H)
      for (let i = 0; i < BINS; i++) {
        const x = (i / (BINS - 1)) * SCOPE_W
        const norm = maxVal > 0 ? Math.min(1, Math.log1p(bins[i]) / Math.log1p(maxVal)) : 0
        const y = SCOPE_H - norm * (SCOPE_H - 6)
        ctx.lineTo(x, y)
      }
      ctx.lineTo(SCOPE_W, SCOPE_H)
      ctx.closePath()
      ctx.fillStyle = fill
      ctx.fill()

      ctx.beginPath()
      for (let i = 0; i < BINS; i++) {
        const x = (i / (BINS - 1)) * SCOPE_W
        const norm = maxVal > 0 ? Math.min(1, Math.log1p(bins[i]) / Math.log1p(maxVal)) : 0
        const y = SCOPE_H - norm * (SCOPE_H - 6)
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = stroke
      ctx.lineWidth = 1.25
      ctx.stroke()
    }

    const tick = () => {
      const out = canvasRef.current
      if (!out || !sctx) return
      const ctx = out.getContext('2d')
      if (!ctx) return

      drawGrid(ctx, mode)

      const src = document.querySelector<HTMLCanvasElement>(selector)
      if (!src || src.width === 0 || src.height === 0) return

      let data: Uint8ClampedArray
      try {
        sctx.clearRect(0, 0, SAMPLE_W, SAMPLE_H)
        sctx.drawImage(src, 0, 0, SAMPLE_W, SAMPLE_H)
        data = sctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data
        if (tainted) setTainted(false)
      } catch {
        setTainted(true)
        return
      }

      if (mode === 'histogram') {
        rBins.fill(0)
        gBins.fill(0)
        bBins.fill(0)
        lBins.fill(0)

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const luma = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b)
          rBins[r >> 2]++
          gBins[g >> 2]++
          bBins[b >> 2]++
          lBins[Math.min(255, luma) >> 2]++
        }

        let maxVal = 1
        for (let i = 1; i < BINS - 1; i++) {
          if (rBins[i] > maxVal) maxVal = rBins[i]
          if (gBins[i] > maxVal) maxVal = gBins[i]
          if (bBins[i] > maxVal) maxVal = bBins[i]
          if (lBins[i] > maxVal) maxVal = lBins[i]
        }

        ctx.save()
        ctx.globalCompositeOperation = 'screen'
        drawCurve(ctx, rBins, maxVal, 'rgba(239, 68, 68, 0.9)', 'rgba(239, 68, 68, 0.22)')
        drawCurve(ctx, gBins, maxVal, 'rgba(34, 197, 94, 0.9)', 'rgba(34, 197, 94, 0.22)')
        drawCurve(ctx, bBins, maxVal, 'rgba(59, 130, 246, 0.9)', 'rgba(59, 130, 246, 0.22)')
        ctx.globalCompositeOperation = 'source-over'
        drawCurve(ctx, lBins, maxVal, 'rgba(255, 255, 255, 0.55)', 'rgba(255, 255, 255, 0.06)')
        ctx.restore()
        return
      }

      if (mode === 'parade') {
        const thirdW = SCOPE_W / 3
        ctx.save()
        ctx.globalCompositeOperation = 'lighter'
        for (let y = 0; y < SAMPLE_H; y += 2) {
          for (let x = 0; x < SAMPLE_W; x += 2) {
            const i = (y * SAMPLE_W + x) * 4
            const nx = (x / SAMPLE_W) * (thirdW - 4) + 2
            const yr = SCOPE_H - 2 - (data[i] / 255) * (SCOPE_H - 4)
            const yg = SCOPE_H - 2 - (data[i + 1] / 255) * (SCOPE_H - 4)
            const yb = SCOPE_H - 2 - (data[i + 2] / 255) * (SCOPE_H - 4)
            ctx.fillStyle = 'rgba(239, 68, 68, 0.22)'
            ctx.fillRect(nx, yr, 1.5, 1.5)
            ctx.fillStyle = 'rgba(34, 197, 94, 0.22)'
            ctx.fillRect(thirdW + nx, yg, 1.5, 1.5)
            ctx.fillStyle = 'rgba(59, 130, 246, 0.22)'
            ctx.fillRect(thirdW * 2 + nx, yb, 1.5, 1.5)
          }
        }
        ctx.restore()
        return
      }

      // Vectorscope (BT.709 Cb/Cr)
      const cx = SCOPE_W / 2
      const cy = SCOPE_H / 2
      const rad = Math.min(cx, cy) - 6
      ctx.save()
      ctx.globalCompositeOperation = 'lighter'
      for (let i = 0; i < data.length; i += 8) {
        const r = data[i] / 255
        const g = data[i + 1] / 255
        const b = data[i + 2] / 255
        const cb = -0.1146 * r - 0.3854 * g + 0.5 * b
        const cr = 0.5 * r - 0.4542 * g - 0.0458 * b
        const px = cx + cb * 2 * rad
        const py = cy - cr * 2 * rad
        ctx.fillStyle = `rgba(${Math.round(60 + r * 195)}, ${Math.round(60 + g * 195)}, ${Math.round(60 + b * 195)}, 0.26)`
        ctx.fillRect(px, py, 1.5, 1.5)
      }
      ctx.restore()
    }

    tick()
    const timer = window.setInterval(tick, 200)
    return () => window.clearInterval(timer)
  }, [selector, mode, tainted])

  return (
    <div className="color-scope-box">
      <div className="color-scope-head">
        <div className="scope-tabs" role="tablist" aria-label="Scope Modu">
          <button type="button" className={mode === 'histogram' ? 'active' : ''} onClick={() => setMode('histogram')}>
            Histogram
          </button>
          <button type="button" className={mode === 'parade' ? 'active' : ''} onClick={() => setMode('parade')}>
            Parade
          </button>
          <button type="button" className={mode === 'vectorscope' ? 'active' : ''} onClick={() => setMode('vectorscope')}>
            Vector
          </button>
        </div>
        <span className="color-scope-legend">
          <i style={{ background: '#ef4444' }} />R
          <i style={{ background: '#22c55e' }} />G
          <i style={{ background: '#3b82f6' }} />B
        </span>
      </div>
      <canvas ref={canvasRef} width={SCOPE_W} height={SCOPE_H} />
      {tainted ? <span className="color-scope-warn">Dış kaynaklı medya örneklenemiyor</span> : null}
    </div>
  )
}
