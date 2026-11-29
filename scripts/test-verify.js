(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const path = dir + '\\kurgu-stream.mp4'
  const url = window.kurgu.mediaUrl(path)
  const buf = await (await fetch(url)).arrayBuffer()

  const ac = new AudioContext()
  const audio = await ac.decodeAudioData(buf.slice(0)).catch(() => null)
  let rms = 0
  let peak = 0
  if (audio) {
    const d = audio.getChannelData(0)
    let sum = 0
    for (let i = 0; i < d.length; i++) {
      sum += d[i] * d[i]
      peak = Math.max(peak, Math.abs(d[i]))
    }
    rms = Math.sqrt(sum / d.length)
  }
  await ac.close()

  const frame = await new Promise((resolve) => {
    const v = document.createElement('video')
    v.muted = true
    v.preload = 'auto'
    v.crossOrigin = 'anonymous'
    v.src = url
    v.onloadeddata = () => {
      v.currentTime = 1.0
    }
    v.onseeked = () => {
      const c = document.createElement('canvas')
      c.width = v.videoWidth
      c.height = v.videoHeight
      const ctx = c.getContext('2d')
      ctx.drawImage(v, 0, 0)
      // alt-orta bölge: yazı katmanı (y = 0.32 → merkezin altında)
      const x0 = Math.round(c.width * 0.2)
      const x1 = Math.round(c.width * 0.8)
      const y0 = Math.round(c.height * 0.68)
      const y1 = Math.round(c.height * 0.96)
      const d = ctx.getImageData(x0, y0, x1 - x0, y1 - y0).data
      let white = 0
      let sum = 0
      for (let i = 0; i < d.length; i += 4) {
        sum += d[i] + d[i + 1] + d[i + 2]
        if (d[i] > 230 && d[i + 1] > 230 && d[i + 2] > 230) white += 1
      }
      resolve({ white, avg: Math.round(sum / (d.length / 4) / 3) })
    }
    v.onerror = () => resolve({ err: 'video hata' })
    setTimeout(() => resolve({ err: 'zaman aşımı' }), 8000)
  })

  return JSON.stringify({
    size: buf.byteLength,
    audio: audio ? `${audio.numberOfChannels}ch ${audio.duration.toFixed(2)}s rms=${rms.toFixed(4)} peak=${peak.toFixed(3)}` : 'yok',
    frame,
  })
})()
