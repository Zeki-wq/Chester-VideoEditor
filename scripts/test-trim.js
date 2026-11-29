(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor, exportProject } = window.__kurgu
  const CH = 4 * 1024 * 1024
  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })

  useEditor.getState().resetProject()
  useEditor.getState().addAsset(asset)
  const clipId = useEditor.getState().project.clips[0].id
  useEditor.getState().updateClip(clipId, { inPoint: 0.5, duration: 2, start: 0 })

  const p = useEditor.getState().project
  const t0 = performance.now()
  const out = await exportProject(p, useEditor.getState().assets, { width: 1920, height: 1080, fps: 30, bitrate: 12_000_000 }, () => {}, () => false)
  const ms = Math.round(performance.now() - t0)
  const outPath = dir + '\\kurgu-trim-test.mp4'
  await window.kurgu.writeStart(outPath)
  for (let off = 0; off < out.size; off += CH) {
    await window.kurgu.writeChunk(outPath, new Uint8Array(await out.slice(off, off + CH).arrayBuffer()))
  }
  await window.kurgu.writeEnd(outPath)

  const check = await buildAsset({ name: 'kurgu-trim-test.mp4', path: outPath })
  const ac = new AudioContext()
  const decoded = await ac.decodeAudioData(await (await fetch(check.url)).arrayBuffer()).catch(() => null)
  await ac.close()

  let uhd = 'skip'
  try {
    const u = await exportProject(p, useEditor.getState().assets, { width: 3840, height: 2160, fps: 30, bitrate: 40_000_000 }, () => {}, () => false)
    uhd = 'ok ' + u.size
  } catch (e) {
    uhd = 'fail ' + (e && e.message)
  }

  return JSON.stringify({
    outSize: out.size,
    outDuration: check.duration,
    outDims: check.width + 'x' + check.height,
    outAudio: decoded ? decoded.numberOfChannels + 'ch ' + Math.round(decoded.duration * 100) / 100 + 's' : 'yok',
    encodeMs: ms,
    uhd,
  })
})()
