(async () => {
  const { useEditor, exportProject } = window.__kurgu
  const st = useEditor.getState()
  st.resetProject()
  useEditor.getState().addTextClip({ content: 'Kurgu testi', fontSize: 140, bold: true, animation: 'fade' })
  const clip = useEditor.getState().project.clips[0]
  useEditor.getState().updateClip(clip.id, { duration: 3, fadeIn: 0.4, fadeOut: 0.4 })
  const s = useEditor.getState()
  const t0 = performance.now()
  const blob = await exportProject(
    s.project,
    s.assets,
    { width: 1280, height: 720, fps: 30, bitrate: 6000000 },
    () => {},
    () => false,
  )
  const ms = Math.round(performance.now() - t0)
  const path = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode\\kurgu-test.mp4'
  await window.kurgu.writeStart(path)
  const CH = 4 * 1024 * 1024
  for (let off = 0; off < blob.size; off += CH) {
    const chunk = new Uint8Array(await blob.slice(off, off + CH).arrayBuffer())
    await window.kurgu.writeChunk(path, chunk)
  }
  await window.kurgu.writeEnd(path)
  return JSON.stringify({ ok: true, size: blob.size, ms, path })
})()
