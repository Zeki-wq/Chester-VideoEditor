(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const { buildAsset, useEditor } = window.__kurgu
  const asset = await buildAsset({ name: 'source-test.webm', path: dir + '\\source-test.webm' })

  useEditor.getState().resetProject()
  useEditor.getState().addAsset(asset)
  useEditor.getState().addAssetToTimeline(asset.id)

  const clips = useEditor.getState().project.clips
  useEditor.getState().updateClip(clips[0].id, { filterId: 'warm', filterAmount: 0.85, duration: 2.6 })
  useEditor.getState().setLeftTab('media')
  useEditor.getState().selectClip(clips[0].id)
  useEditor.getState().setPlayhead(1.2)

  const before = useEditor.getState().playhead
  useEditor.getState().setPlaying(true)
  await new Promise((r) => setTimeout(r, 1300))
  const during = useEditor.getState().playhead
  useEditor.getState().setPlaying(false)
  useEditor.getState().setPlayhead(1.2)
  await new Promise((r) => setTimeout(r, 900))

  return JSON.stringify({ advanced: +(during - before).toFixed(2), clips: clips.length })
})()
