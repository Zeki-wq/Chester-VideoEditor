(async () => {
  const k = window.__kurgu
  const st = () => k.useEditor.getState()
  const THEME = 'studio'
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const base = decodeURIComponent(new URL('./spunkram/', location.href).pathname).replace(/^\/([A-Za-z]:)/, '$1')
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const setVal = (el, v) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    set.call(el, String(v))
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }
  const clickTab = (label) => {
    const tab = qa('.hx-lib-tabs .ui-tab').find((b) => (b.textContent || '').includes(label))
    tab?.click()
    return !!tab
  }
  const failures = []
  const check = (name, cond, detail) => {
    if (!cond) failures.push({ name, detail })
  }
  const out = { viewport: { w: innerWidth, h: innerHeight } }
  try {
    localStorage.clear()
    st().setTheme(THEME)
    st().setView('home')
    st().refreshRecents()
    await wait(500)

    // 1) Yapısal kontrol
    const home = q('.home.hx-home')
    check('home renders new hx shell', !!home, null)
    const side = q('.hx-side')
    const stage = q('.hx-stage')
    const topbar = q('.hx-topbar')
    const topRect = topbar?.getBoundingClientRect()
    out.topbarH = topRect?.height
    check('topbar is 44px', !!topRect && Math.abs(topRect.height - 44) < 0.6, out.topbarH)
    check('hero primary action is Yeni Proje Olustur', (q('.hx-primary')?.textContent || '').includes('Yeni Proje Oluştur'), q('.hx-primary')?.textContent)
    out.chips = qa('.hx-chip').length
    check('4 quick format chips', out.chips === 4, out.chips)
    out.flows = qa('.hx-flow').length
    check('6 workflow cards', out.flows === 6, out.flows)
    check('theme picker present in sidebar', !!q('.hx-side-theme .theme-picker-btn'), null)
    check('sidebar new project CTA present', !!q('.hx-cta'), null)
    check('AI connect nav entry present', qa('.hx-nav-item').some((b) => (b.textContent || '').includes('AI Bağla')), null)

    // 2) Duyarlı yerleşim / taşma kontrolü
    const sideRect = side?.getBoundingClientRect()
    out.sideW = Math.round(sideRect?.width || 0)
    const expectedSide = innerWidth >= 1280 ? 228 : 60
    check('sidebar width matches breakpoint', Math.abs(out.sideW - expectedSide) <= 1, { sideW: out.sideW, expectedSide, innerWidth })
    if (innerWidth < 1280) {
      out.railLabelDisplay = getComputedStyle(q('.hx-nav-label')).display
      check('sidebar collapses to icon rail below 1280', out.railLabelDisplay === 'none', out.railLabelDisplay)
      check('rail keeps accessible title tooltips', qa('.hx-nav-item').every((b) => !!b.getAttribute('title')), null)
    }
    const stageRect = stage?.getBoundingClientRect()
    out.stage = stageRect ? { x: Math.round(stageRect.x), w: Math.round(stageRect.width) } : null
    check('no horizontal document overflow', document.documentElement.scrollWidth <= innerWidth + 1, { scrollW: document.documentElement.scrollWidth, innerWidth })
    check('home does not overflow horizontally', (home?.scrollWidth || 0) <= (home?.clientWidth || 0) + 1, { sw: home?.scrollWidth, cw: home?.clientWidth })
    check('stage fits viewport', !!stageRect && stageRect.right <= innerWidth + 1 && stageRect.width >= 300, out.stage)
    for (const sel of ['.hx-start', '.hx-import', '.hx-flows', '.hx-lib']) {
      const r = q(sel)?.getBoundingClientRect()
      check(`${sel} fits stage`, !!r && !!stageRect && r.left >= stageRect.left - 1 && r.right <= stageRect.right + 1, r ? { l: Math.round(r.left), r: Math.round(r.right) } : null)
    }
    const overflowEls = qa('.hx-flow, .hx-card, .hx-chip, .hx-topbar-right').filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.className)
    out.overflowEls = overflowEls
    check('no clipped content inside cards/chips/topbar', overflowEls.length === 0, overflowEls)
    const cover = q('.hx-start')
    check('hero visible in viewport (no collapse)', !!cover && cover.getBoundingClientRect().height >= 150, cover?.getBoundingClientRect().height)

    // 3) Boş durum
    const emptyCard = q('.hx-empty-card')
    check('empty state card renders', !!emptyCard, null)
    const stepCount = document.querySelectorAll('.hx-empty-card .hx-steps li').length
    check('empty state has 3 start steps', stepCount === 3, stepCount)
    check('empty state copy mentions no projects', (emptyCard?.textContent || '').includes('Henüz proje yok'), null)

    // 4) Dolu durum: gerçek video + meta + kapak
    const vpath = base + 'bokeh-01.mp4'
    const vstat = await k.bridge.fileStat(vpath)
    const loaded = await st().importSources([{ name: 'bokeh-01.mp4', path: vpath, size: vstat.size }])
    check('importSources loads sample video', loaded.length === 1 && loaded[0].kind === 'video', loaded.map((a) => a.kind))
    await wait(300)
    const persisted = JSON.parse(localStorage.getItem('chester.recents.v2') || '[]')
    const rec = persisted.find((r) => r.kind === 'video')
    out.recent = rec ? { w: rec.width, h: rec.height, duration: rec.duration, size: rec.size, thumb: rec.thumbnail, updatedAt: rec.updatedAt } : null
    check('video recent persisted in v2 store', !!rec, persisted)
    check('video recent has real metadata', !!rec && rec.width > 0 && rec.height > 0 && rec.duration > 0 && rec.size > 0, out.recent)
    check('thumbnail stored as idb marker, not data url', rec?.thumbnail === 'idb' && !JSON.stringify(persisted).includes('data:image'), rec?.thumbnail)
    check('legacy v1 key not written', localStorage.getItem('chester.recents.v1') === null, null)
    check('Videolar tab switched', clickTab('Videolar'), qa('.hx-lib-tabs .ui-tab').map((b) => b.textContent))
    await wait(800)
    check('filled library shows video card', qa('.hx-card').length === 1, qa('.hx-card').length)
    const chips = qa('.hx-card-chips span').map((s) => s.textContent)
    out.chipsText = chips
    check('card shows resolution/ratio metadata chips', chips.some((c) => /×/.test(c || '')) && chips.some((c) => /\d+:\d+/.test(c || '')), chips)
    const hit = q('.hx-card-hit')
    check('card open area is keyboard focusable', hit?.getAttribute('tabindex') === '0' && hit?.getAttribute('role') === 'button', hit?.getAttribute('tabindex'))

    let img = null
    for (let i = 0; i < 32; i++) {
      img = q('.hx-card img.hx-cover-img')
      if (img && img.complete && img.naturalWidth > 0) break
      await wait(250)
    }
    out.thumbLoaded = !!img && img.complete && img.naturalWidth > 0
    out.thumbSrc = img ? img.src.slice(0, 24) : null
    check('real video thumbnail loaded from cache', out.thumbLoaded, { src: out.thumbSrc })
    check('abstract fallback layer present under cover', !!q('.hx-card .hx-fallback'), null)
    const oldThumb = q('.hx-card .hx-cover-img')
    if (oldThumb) {
      const imgRect = oldThumb.getBoundingClientRect()
      out.thumbBox = { w: Math.round(imgRect.width), h: Math.round(imgRect.height) }
      check('thumbnail fills 16:9 cover box', imgRect.width > 100 && Math.abs(imgRect.width / imgRect.height - 16 / 9) < 0.12, out.thumbBox)
    }

    // 5) Arama: eşleşmeyen + temizleme
    const search = q('.hx-search input')
    check('library search input exists', !!search, null)
    if (search) {
      setVal(search, 'zzzz-yok-boyle-bir-sey')
      await wait(250)
      const nomatch = q('.hx-empty-card .ui-empty')
      check('no-match empty state shown', !!nomatch && (nomatch.textContent || '').includes('Eşleşen kayıt yok'), nomatch?.textContent?.slice(0, 80))
      const clearBtn = qa('.hx-empty-card button').find((b) => (b.textContent || '').includes('Aramayı temizle'))
      clearBtn?.click()
      await wait(250)
      check('search clear restores cards', qa('.hx-card').length === 1, qa('.hx-card').length)
    }

    // 6) Sıralama seçici (Select primitive)
    const sortBtn = q('.hx-sort-select .ui-select-btn')
    check('sort select renders with primitive', !!sortBtn, null)
    if (sortBtn) {
      sortBtn.click()
      await wait(200)
      const opts = qa('[role="option"]')
      out.sortOptions = opts.map((o) => o.textContent)
      check('sort select opens listbox with 4 options', opts.length === 4, out.sortOptions)
      opts.find((o) => (o.textContent || '').includes('Süre'))?.click()
      await wait(150)
      check('sort select closes after choice', qa('[role="listbox"]').length === 0, qa('[role="listbox"]').length)
    }

    // 7) Liste görünümü
    q('[aria-label="Liste görünümü"]')?.click()
    await wait(250)
    const rows = qa('.hx-table .hx-row:not(.hx-row-head)')
    check('list layout shows table row', rows.length === 1, rows.length)
    const tableRect = q('.hx-table')?.getBoundingClientRect()
    check('table fits stage', !!tableRect && !!stageRect && tableRect.right <= stageRect.right + 1, tableRect ? Math.round(tableRect.right) : null)
    const rowOverflow = qa('.hx-row').filter((r) => r.scrollWidth > r.clientWidth + 1).length
    check('table rows do not overflow', rowOverflow === 0, rowOverflow)
    q('[aria-label="Kart görünümü"]')?.click()
    await wait(200)
    check('back to card layout', qa('.hx-card').length === 1, qa('.hx-card').length)

    // 8) Klavye ile kart açma (Enter) → editör
    const hit2 = q('.hx-card-hit')
    hit2?.focus()
    hit2?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    for (let i = 0; i < 60; i++) {
      if (st().view === 'editor' && st().assets.some((a) => a.kind === 'video' && /bokeh-01/i.test(a.name || ''))) break
      await wait(200)
    }
    out.kbOpen = { view: st().view, assets: st().assets.length }
    check('keyboard Enter opens recent video in editor', st().view === 'editor', out.kbOpen)
    check('opened video is added to project assets', st().assets.some((a) => a.kind === 'video' && /bokeh-01/i.test(a.name || '')), st().assets.map((a) => a.name))

    // 9) İş akışı kartı → formatlı yeni proje
    st().setView('home')
    await wait(500)
    const shortFlow = qa('.hx-flow').find((b) => (b.textContent || '').includes('Shorts'))
    check('Shorts workflow card present', !!shortFlow, null)
    shortFlow?.click()
    await wait(300)
    out.workflow = { view: st().view, w: st().project.width, h: st().project.height }
    check('workflow card creates formatted project', st().view === 'editor' && st().project.width === 1080 && st().project.height === 1920, out.workflow)

    // 10) Ekran görüntüsü için ana sayfada dolu kütüphaneye dön
    st().setView('home')
    await wait(600)
    clickTab('Videolar')
    await wait(900)
    return JSON.stringify({ ok: failures.length === 0, failures, ...out })
  } catch (e) {
    return 'ERR ' + (e && e.stack ? e.stack : String(e))
  }
})()
