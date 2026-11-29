(async () => {
  const { buildAsset } = window.__kurgu
  const a = await buildAsset({
    name: 'kurgu-test.mp4',
    path: 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode\\kurgu-test.mp4',
  })
  return JSON.stringify({
    duration: a.duration,
    width: a.width,
    height: a.height,
    thumb: !!a.thumbnail,
    hasAudio: a.hasAudio,
  })
})()
