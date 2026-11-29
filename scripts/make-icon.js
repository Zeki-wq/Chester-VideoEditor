(async () => {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 256
  const ctx = c.getContext('2d')
  const r = 58
  ctx.beginPath()
  if (typeof ctx.roundRect === 'function') ctx.roundRect(0, 0, 256, 256, r)
  else ctx.rect(0, 0, 256, 256)
  ctx.save()
  ctx.clip()
  const g = ctx.createLinearGradient(0, 0, 256, 256)
  g.addColorStop(0, '#7c5cff')
  g.addColorStop(0.5, '#b26bff')
  g.addColorStop(1, '#22d3ee')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const rg = ctx.createRadialGradient(86, 40, 6, 86, 40, 210)
  rg.addColorStop(0, 'rgba(255,255,255,0.4)')
  rg.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = rg
  ctx.fillRect(0, 0, 256, 256)
  ctx.fillStyle = '#ffffff'
  ctx.font = '800 152px "Segoe UI", Inter, system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('K', 128, 134)
  ctx.restore()
  return c.toDataURL('image/png')
})()
