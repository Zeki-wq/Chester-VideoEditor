(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  const clip = st().project.clips[0]
  st().updateClip(clip.id, { inPoint: 0.3, duration: 4.2, filterId: 'cinematic', filterAmount: 0.75 })
  st().addTextClip({ content: 'GÜN BATIMI', fontSize: 112, bold: true, letterSpacing: 3, animation: 'fade' })
  const text = st().project.clips[1]
  st().updateClip(text.id, { start: 0.4, duration: 3.2, y: 0.3 })
  st().selectClip(clip.id)
  st().setLeftTab('media')
  st().setPlayhead(1.4)
  st().setPlaying(false)
  await new Promise((r) => setTimeout(r, 1200))

  const btn = document.querySelector('.export-btn')
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await new Promise((r) => setTimeout(r, 900))

  const modal = document.querySelector('.modal')
  return JSON.stringify({
    modal: !!modal,
    title: modal?.querySelector('h3')?.textContent,
    options: document.querySelectorAll('.export-option').length,
    summary: document.querySelector('.export-summary')?.textContent?.replace(/\s+/g, ' ').slice(0, 160),
  })
})()
