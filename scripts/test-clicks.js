(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const log = []
  const t0 = performance.now()
  const rec = (type) => (e) => {
    const el = e.target
    log.push(
      Math.round(performance.now() - t0) +
        ' ' +
        type +
        ' <' +
        (el.tagName || '?') +
        '> ' +
        String(el.className || '').slice(0, 40) +
        ' "' +
        String(el.textContent || '').trim().slice(0, 20) +
        '"',
    )
  }
  for (const type of ['click', 'pointerdown', 'keydown']) {
    window.addEventListener(type, rec(type), true)
  }

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  await sleep(300)
  document.querySelector('.export-btn').dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await sleep(3000)

  const active = [...document.querySelectorAll('.export-option.active')].map((b) => b.textContent.trim())
  return JSON.stringify({ active, log: log.slice(-14) })
})()
