(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor, exportProject, createFileSink } = window.__kurgu
  const st = () => useEditor.getState()

  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })
  st().resetProject()
  st().addAsset(asset)
  const first = st().project.clips[0]
  st().updateClip(first.id, { inPoint: 0.4, duration: 2.6, fadeIn: 0.3, filterId: 'warm', filterAmount: 0.7 })
  st().addTextClip({ content: 'AKIŞ TESTİ', fontSize: 96, bold: true, animation: 'fade' })
  const text = st().project.clips[1]
  st().updateClip(text.id, { start: 0.3, duration: 2, y: 0.32 })

  const sample = (url) =>
    new Promise((resolve) => {
      const v = document.createElement('video')
      v.muted = true
      v.preload = 'auto'
      v.src = url
      v.onloadeddata = () => {
        v.currentTime = Math.min(v.duration * 0.55, Math.max(0, v.duration - 0.2))
      }
      v.onseeked = () => {
        const c = document.createElement('canvas')
        c.width = 64
        c.height = 36
        const ctx = c.getContext('2d')
        ctx.drawImage(v, 0, 0, 64, 36)
        const d = ctx.getImageData(0, 0, 64, 36).data
        let sum = 0
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
        resolve({ sum, t: v.currentTime, w: v.videoWidth, h: v.videoHeight })
      }
      v.onerror = () => resolve({ sum: -1 })
      setTimeout(() => resolve({ sum: -2 }), 6000)
    })

  const outPath = dir + '\\kurgu-stream.mp4'
  const phases = []
  const t0 = performance.now()
  const res = await exportProject(
    st().project,
    st().assets,
    { width: 1920, height: 1080, fps: 30, bitrate: 12_000_000 },
    (p) => {
      if (!phases.includes(p.phase)) phases.push(p.phase)
    },
    () => false,
    createFileSink(outPath),
  )
  const ms = Math.round(performance.now() - t0)

  const check = await buildAsset({ name: 'kurgu-stream.mp4', path: outPath })
  const buf = await (await fetch(check.url)).arrayBuffer()
  const frame = await sample(check.url)
  const ac = new AudioContext()
  const decoded = await ac.decodeAudioData(buf.slice(0)).catch(() => null)
  await ac.close()

  const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 12)))
  const tailStart = Math.max(0, buf.byteLength - 512)
  const tail = new TextDecoder('latin1').decode(new Uint8Array(buf.slice(tailStart)))

  const cancelPath = dir + '\\kurgu-cancel.mp4'
  let calls = 0
  let cancelErr = 'none'
  try {
    await exportProject(
      st().project,
      st().assets,
      { width: 1280, height: 720, fps: 30, bitrate: 6_000_000 },
      () => {
        calls += 1
      },
      () => calls > 4,
      createFileSink(cancelPath),
    )
  } catch (e) {
    cancelErr = e && e.name
  }
  const cancelExists = await fetch(window.kurgu.mediaUrl(cancelPath))
    .then((r) => r.ok)
    .catch(() => false)

  return JSON.stringify({
    phases,
    size: res.size,
    bytesOnDisk: buf.byteLength,
    frames: res.frames,
    ms,
    outDuration: check.duration,
    outDims: check.width + 'x' + check.height,
    audio: decoded ? decoded.numberOfChannels + 'ch ' + Math.round(decoded.duration * 100) / 100 + 's' : 'yok',
    sampleSum: frame.sum,
    sampleT: frame.t,
    head: head.replace(/[^\x20-\x7e]/g, '.'),
    moovAtEnd: tail.includes('moov'),
    cancelErr,
    cancelFileGone: !cancelExists,
    cancelPath,
    outPath,
  })
})()
