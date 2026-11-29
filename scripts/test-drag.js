(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const st = () => useEditor.getState()
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
  const round = (n) => Math.round(n * 100) / 100

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  const id = st().project.clips[0].id
  st().updateClip(id, { start: 0, inPoint: 0.5, duration: 2, speed: 1, x: 0, y: 0 })
  st().setPlayhead(0)
  if (st().snap) st().toggleSnap()
  await sleep(500)

  const clipEl = document.querySelector('.clip')
  const clipRect = clipEl.getBoundingClientRect()
  const fire = (target, type, x, y) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        composed: true,
        clientX: x,
        clientY: y,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
        pointerId: 1,
        isPrimary: true,
        pointerType: 'mouse',
      }),
    )

  // 1) taşıma
  const cx = clipRect.left + clipRect.width / 2
  const cy = clipRect.top + clipRect.height / 2
  fire(clipEl, 'pointerdown', cx, cy)
  fire(window, 'pointermove', cx + 180, cy)
  fire(window, 'pointerup', cx + 180, cy)
  await sleep(150)
  const moved = { ...st().project.clips[0] }

  // 2) sağ kırpma
  st().updateClip(id, { start: 2, inPoint: 0.5, duration: 2 }, false)
  await sleep(200)
  let el = document.querySelector('.clip')
  let r = el.getBoundingClientRect()
  const right = el.querySelector('.trim-handle.right')
  fire(right, 'pointerdown', r.right - 3, r.top + r.height / 2)
  fire(window, 'pointermove', r.right - 3 - 90, r.top + r.height / 2)
  fire(window, 'pointerup', r.right - 3 - 90, r.top + r.height / 2)
  await sleep(150)
  const trimmedR = { ...st().project.clips[0] }

  // 3) sol kırpma
  st().updateClip(id, { start: 2, inPoint: 0.5, duration: 2 }, false)
  await sleep(200)
  el = document.querySelector('.clip')
  r = el.getBoundingClientRect()
  const left = el.querySelector('.trim-handle.left')
  fire(left, 'pointerdown', r.left + 3, r.top + r.height / 2)
  fire(window, 'pointermove', r.left + 3 + 90, r.top + r.height / 2)
  fire(window, 'pointerup', r.left + 3 + 90, r.top + r.height / 2)
  await sleep(150)
  const trimmedL = { ...st().project.clips[0] }

  // 4) bölme
  st().updateClip(id, { start: 0, inPoint: 0, duration: 3 }, false)
  st().setPlayhead(1.5)
  st().clearSelection()
  st().splitAtPlayhead()
  await sleep(200)
  const split = st().project.clips.map((c) => ({
    start: round(c.start),
    dur: round(c.duration),
    inPoint: round(c.inPoint),
  }))
  st().undo()
  await sleep(100)
  const afterUndo = st().project.clips.length

  // 5) önizlemede sürükleme
  st().updateClip(id, { x: 0, y: 0 }, false)
  st().selectClip(id)
  st().setPlayhead(0.8)
  await sleep(600)
  const canvas = document.querySelector('.preview-frame canvas')
  const cr = canvas.getBoundingClientRect()
  fire(canvas, 'pointerdown', cr.left + cr.width / 2, cr.top + cr.height / 2)
  fire(canvas, 'pointermove', cr.left + cr.width / 2 + 100, cr.top + cr.height / 2 + 30)
  fire(canvas, 'pointerup', cr.left + cr.width / 2 + 100, cr.top + cr.height / 2 + 30)
  await sleep(200)
  const movedPreview = { x: round(st().project.clips[0].x), y: round(st().project.clips[0].y) }

  return JSON.stringify({
    moved: { start: round(moved.start), duration: round(moved.duration) },
    trimmedR: { start: round(trimmedR.start), duration: round(trimmedR.duration) },
    trimmedL: {
      start: round(trimmedL.start),
      duration: round(trimmedL.duration),
      inPoint: round(trimmedL.inPoint),
    },
    split,
    afterUndo,
    movedPreview,
    zoom: st().zoom,
  })
})()
