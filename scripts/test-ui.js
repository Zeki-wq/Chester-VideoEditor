(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })

  useEditor.getState().resetProject()
  useEditor.getState().addAsset(asset)
  const first = useEditor.getState().project.clips[0]
  useEditor.getState().updateClip(first.id, {
    duration: 3.2,
    filterId: 'cinematic',
    filterAmount: 0.9,
    fadeIn: 0.3,
  })

  useEditor.getState().addTextClip({
    content: 'GÜN BATIMI',
    fontSize: 104,
    bold: true,
    letterSpacing: 2,
    animation: 'fade',
  })
  const textClip = useEditor.getState().project.clips[1]
  useEditor.getState().updateClip(textClip.id, { start: 0.2, duration: 2.8, y: 0.3 })

  useEditor.getState().setPlayhead(1.5)
  useEditor.getState().setPlaying(false)
  await new Promise((r) => setTimeout(r, 1400))
  return JSON.stringify({ clips: useEditor.getState().project.clips.length })
})()
