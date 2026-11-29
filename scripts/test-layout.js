(async () => {
  const q = (s) => document.querySelector(s)
  const box = (s) => {
    const el = q(s)
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }
  }
  const lanes = [...document.querySelectorAll('.lane')].map((l) => {
    const r = l.getBoundingClientRect()
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }
  })
  const heads = [...document.querySelectorAll('.track-head')].map((l) => Math.round(l.getBoundingClientRect().height))
  const scroll = q('.tl-scroll')
  return JSON.stringify({
    win: { w: innerWidth, h: innerHeight },
    app: box('.app'),
    timeline: box('.timeline'),
    body: box('.tl-body'),
    scroll: box('.tl-scroll'),
    scrollClient: scroll ? { h: scroll.clientHeight, scrollH: scroll.scrollHeight } : null,
    lanes,
    heads,
    docScroll: { h: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight },
  })
})()
