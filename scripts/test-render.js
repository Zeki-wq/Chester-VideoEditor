(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  const clip = st().project.clips[0]
  st().updateClip(clip.id, { inPoint: 0.5, duration: 2 })
  st().addTextClip({ content: 'MMMM', fontSize: 220, bold: true, color: '#ffffff' })
  const text = st().project.clips[1]
  st().updateClip(text.id, { start: 0, duration: 2, y: 0 })

  st().setPlaying(false)
  st().setPlayhead(1)
  await new Promise((r) => setTimeout(r, 1200))

  const canvas = document.querySelector('.preview-frame canvas')
  if (!canvas) return JSON.stringify({ err: 'canvas yok' })
  const ctx = canvas.getContext('2d')
  const read = () => {
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let sum = 0
    let white = 0
    for (let i = 0; i < d.length; i += 4) {
      sum += d[i] + d[i + 1] + d[i + 2]
      if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) white += 1
    }
    return { avg: Math.round(sum / (d.length / 4) / 3), white }
  }

  let withText
  try {
    withText = read()
  } catch (e) {
    return JSON.stringify({ tainted: String(e) })
  }

  st().updateText(text.id, { content: '' })
  await new Promise((r) => setTimeout(r, 900))
  const withoutText = read()

  const filters = ['none', 'warm', 'cinematic', 'mono']
  const probe = {}
  for (const f of filters) {
    st().updateClip(clip.id, { filterId: f, filterAmount: 1 })
    await new Promise((r) => setTimeout(r, 500))
    probe[f] = read()
  }

  return JSON.stringify({
    canvas: canvas.width + 'x' + canvas.height,
    withText,
    withoutText,
    textDelta: withText.avg - withoutText.avg,
    whiteDelta: withText.white - withoutText.white,
    probe,
  })
})()
