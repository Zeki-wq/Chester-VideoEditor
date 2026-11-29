(async () => {
  const dir = 'C:\\Users\\Zeki\\AppData\\Local\\Temp\\opencode'
  const path = dir + '\\kurgu-stream.mp4'
  const url = window.kurgu.mediaUrl(path)

  const buf = await (await fetch(url)).arrayBuffer()
  const bytes = new Uint8Array(buf)
  const boxes = []
  let p = 0
  while (p + 8 <= bytes.length && boxes.length < 12) {
    const size = new DataView(buf, p, 8).getUint32(0)
    const type = String.fromCharCode(bytes[p + 4], bytes[p + 5], bytes[p + 6], bytes[p + 7])
    if (!size || size < 8) break
    boxes.push(type + '@' + p + '+' + size)
    if (type === 'mdat') {
      boxes.push('...')
      p += size
    } else {
      p += size
    }
  }

  const events = []
  const result = await new Promise((resolve) => {
    const v = document.createElement('video')
    v.muted = true
    v.preload = 'auto'
    const push = (n) => events.push(n)
    v.onloadedmetadata = () => push('metadata:' + v.duration.toFixed(2) + ' ' + v.videoWidth + 'x' + v.videoHeight)
    v.onloadeddata = () => push('data')
    v.oncanplay = () => push('canplay')
    v.onseeked = () => push('seeked:' + v.currentTime.toFixed(2))
    v.onerror = () => push('error:' + (v.error && v.error.code) + ':' + (v.error && v.error.message))
    v.src = url
    const t0 = performance.now()
    const tick = () => {
      if (v.readyState >= 2 && !v.dataset.shot) {
        v.dataset.shot = '1'
        const c = document.createElement('canvas')
        c.width = 32
        c.height = 18
        const ctx = c.getContext('2d')
        try {
          ctx.drawImage(v, 0, 0, 32, 18)
          const d = ctx.getImageData(0, 0, 32, 18).data
          let sum = 0
          for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]
          resolve({ sum, ready: v.readyState, t: v.currentTime, ms: Math.round(performance.now() - t0) })
          return
        } catch (e) {
          resolve({ err: String(e) })
          return
        }
      }
      if (performance.now() - t0 > 12000) {
        resolve({ timeout: true, ready: v.readyState, net: v.networkState })
        return
      }
      requestAnimationFrame(tick)
    }
    v.play().catch(() => {})
    tick()
  })

  return JSON.stringify({ boxes, events: events.slice(0, 12), result })
})()
