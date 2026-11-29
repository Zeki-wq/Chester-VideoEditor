(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  st().setPlayhead(1)
  await sleep(400)

  document.querySelector('.export-btn').dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const snap = () =>
    [...document.querySelectorAll('.export-option.active')].map((b) => b.textContent.trim()).join(' | ')
  const first = snap()
  await sleep(2500)
  const second = snap()
  const summary = document.querySelector('.export-summary').textContent.replace(/\s+/g, ' ')
  return JSON.stringify({ first, second, summary, projectFps: st().project.fps })
})()
