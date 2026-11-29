(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  const id = st().project.clips[0].id
  st().updateClip(id, { duration: 2 })
  st().selectClip(id)
  st().setLeftTab('effects')
  await sleep(500)

  const cards = [...document.querySelectorAll('.filter-card')]
  const cardCount = cards.length
  const target = cards.find((c) => !c.className.includes('active'))
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await sleep(300)
  const afterFilter = st().project.clips[0].filterId

  // yoğunluk kaydırıcısı
  const amount = document.querySelector('.effect-amount input[type="range"]')
  let amountValue = null
  if (amount) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(amount, '0.4')
    amount.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(250)
    amountValue = st().project.clips[0].filterAmount
  }

  st().setLeftTab('text')
  await sleep(400)
  const presets = document.querySelectorAll('.text-preset')
  const before = st().project.clips.length
  if (presets.length) presets[0].dispatchEvent(new MouseEvent('click', { bubbles: true }))
  await sleep(400)
  const afterText = {
    clips: st().project.clips.length,
    added: st().project.clips.length - before,
    type: st().project.clips[st().project.clips.length - 1].type,
    content: st().project.clips[st().project.clips.length - 1].text?.content,
  }

  // Inspector: opaklık kaydırıcısı
  st().selectClip(id)
  await sleep(400)
  const labels = [...document.querySelectorAll('.slider')]
  const opacitySlider = labels
    .find((l) => l.textContent.includes('Opaklık'))
    ?.querySelector('input[type="range"]')
  let opacity = null
  if (opacitySlider) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set
    setter.call(opacitySlider, '55')
    opacitySlider.dispatchEvent(new Event('input', { bubbles: true }))
    await sleep(250)
    opacity = st().project.clips.find((c) => c.id === id).opacity
  }

  return JSON.stringify({
    cardCount,
    afterFilter,
    amountValue,
    afterText,
    opacity,
    tabs: [...document.querySelectorAll('.panel-tabs button')].map((b) => b.textContent),
  })
})()
