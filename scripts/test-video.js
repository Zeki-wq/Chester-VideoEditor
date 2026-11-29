(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const srcPath = dir + '\\source-test.webm'
  const outPath = dir + '\\kurgu-video-test.mp4'

  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const ctx = canvas.getContext('2d')
  const stream = canvas.captureStream(30)
  const ac = new AudioContext()
  await ac.resume()
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  gain.gain.value = 0.08
  const dest = ac.createMediaStreamDestination()
  osc.frequency.value = 440
  osc.connect(gain)
  gain.connect(dest)
  osc.start()
  for (const t of dest.stream.getAudioTracks()) stream.addTrack(t)

  const rec = new MediaRecorder(stream, {
    mimeType: 'video/webm;codecs=vp8,opus',
    videoBitsPerSecond: 3_000_000,
  })
  const chunks = []
  rec.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data)
  }
  const stopped = new Promise((r) => (rec.onstop = r))
  rec.start()

  const t0 = performance.now()
  await new Promise((resolve) => {
    const draw = () => {
      const t = (performance.now() - t0) / 1000
      ctx.fillStyle = `hsl(${(t * 90) % 360} 70% 45%)`
      ctx.fillRect(0, 0, 640, 360)
      ctx.fillStyle = '#fff'
      ctx.font = 'bold 52px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText('TEST ' + t.toFixed(1), 320, 200)
      if (t < 4) requestAnimationFrame(draw)
      else resolve()
    }
    draw()
  })
  rec.stop()
  await stopped
  osc.stop()
  await ac.close()

  const blob = new Blob(chunks, { type: 'video/webm' })
  const CH = 4 * 1024 * 1024
  await window.kurgu.writeStart(srcPath)
  for (let off = 0; off < blob.size; off += CH) {
    await window.kurgu.writeChunk(srcPath, new Uint8Array(await blob.slice(off, off + CH).arrayBuffer()))
  }
  await window.kurgu.writeEnd(srcPath)

  const { buildAsset, useEditor, exportProject } = window.__kurgu
  const asset = await buildAsset({ name: 'source-test.webm', path: srcPath })
  useEditor.getState().resetProject()
  useEditor.getState().addAsset(asset)
  const st = useEditor.getState()
  const clip = st.project.clips[0]
  useEditor.getState().updateClip(clip.id, { start: 0, inPoint: 0.5, duration: 2.5, fadeIn: 0.3 })

  const out = await exportProject(
    st.project,
    st.assets,
    { width: 960, height: 540, fps: 30, bitrate: 5_000_000 },
    () => {},
    () => false,
  )
  await window.kurgu.writeStart(outPath)
  for (let off = 0; off < out.size; off += CH) {
    await window.kurgu.writeChunk(outPath, new Uint8Array(await out.slice(off, off + CH).arrayBuffer()))
  }
  await window.kurgu.writeEnd(outPath)

  const check = await buildAsset({ name: 'kurgu-video-test.mp4', path: outPath })
  const ac2 = new AudioContext()
  const decoded = await ac2.decodeAudioData(await (await fetch(check.url)).arrayBuffer()).catch(() => null)
  await ac2.close()

  return JSON.stringify({
    srcSize: blob.size,
    srcDuration: asset.duration,
    srcDims: asset.width + 'x' + asset.height,
    outSize: out.size,
    outDuration: check.duration,
    outDims: check.width + 'x' + check.height,
    outAudio: decoded ? decoded.numberOfChannels + 'ch ' + Math.round(decoded.duration * 100) / 100 + 's' : 'yok',
    outPath,
  })
})()
