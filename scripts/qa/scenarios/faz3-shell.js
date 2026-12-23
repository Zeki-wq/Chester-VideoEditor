(async () => {
  const k = window.__kurgu
  const st = () => k.useEditor.getState()
  const THEME = 'studio'
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const base = decodeURIComponent(new URL('./spunkram/', location.href).pathname).replace(/^\/([A-Za-z]:)/, '$1')
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const rect = (el) => el?.getBoundingClientRect()
  const layout = () => {
    try {
      return JSON.parse(localStorage.getItem('chester.layout.v1') || 'null')
    } catch {
      return null
    }
  }
  const failures = []
  const check = (name, cond, detail) => {
    if (!cond) failures.push({ name, detail })
  }
  const out = { viewport: { w: innerWidth, h: innerHeight } }
  try {
    localStorage.clear()
    st().setTheme(THEME)
    st().discardAutosave()
    st().newProject()
    await wait(500)

    // 1) Kabuk: topbar 44px, taşma yok, ikon hedefleri
    const topbar = q('.topbar.ep-topbar')
    const topRect = rect(topbar)
    out.topbarH = topRect?.height
    check('editor topbar 44px', !!topRect && Math.abs(topRect.height - 44) < 0.6, out.topbarH)
    check('topbar no overflow', topbar.scrollWidth <= topbar.clientWidth + 1, { sw: topbar.scrollWidth, cw: topbar.clientWidth })
    check('document has no horizontal overflow', document.documentElement.scrollWidth <= innerWidth + 1, {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
    })
    const appBody = q('.app-body')
    check('app-body no horizontal overflow', appBody.scrollWidth <= appBody.clientWidth + 1, {
      sw: appBody.scrollWidth,
      cw: appBody.clientWidth,
    })
    const topIcons = qa('.ep-topbar .icon-btn').filter((b) => rect(b).width > 0)
    const smallTopIcons = topIcons.filter((b) => rect(b).width < 27.5 || rect(b).height < 27.5)
    check('topbar icon targets >= 28px', smallTopIcons.length === 0, smallTopIcons.map((b) => b.getAttribute('aria-label')))
    check('topbar export button present', !!q('.ep-topbar .export-btn'), null)
    check('topbar command trigger present', !!q('.ep-topbar .ep-cmd-btn'), null)

    // 2) Varsayılan panel genişlikleri + resizer'lar
    const left = q('.left-panel')
    const insp = q('.inspector')
    const preview = q('.preview-panel')
    out.leftW = Math.round(rect(left)?.width || 0)
    out.inspW = Math.round(rect(insp)?.width || 0)
    out.previewW = Math.round(rect(preview)?.width || 0)
    check('left panel default 304px', Math.abs(out.leftW - 304) <= 1, out.leftW)
    check('inspector default 320px', Math.abs(out.inspW - 320) <= 1, out.inspW)
    check('preview gets remaining space', out.previewW > 300, out.previewW)

    const rl = q('.ep-resizer-left')
    const rr = q('.ep-resizer-right')
    check('left resizer separator exists', rl?.getAttribute('role') === 'separator', rl?.outerHTML?.slice(0, 80))
    check('right resizer separator exists', rr?.getAttribute('role') === 'separator', rr?.outerHTML?.slice(0, 80))
    rl.focus()
    rl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await wait(120)
    out.afterLeftKey = { w: Math.round(rect(left)?.width || 0), stored: layout() }
    check('left resizer keyboard grows panel', Math.abs(out.afterLeftKey.w - 308) <= 1, out.afterLeftKey)
    check('left width persisted', layout()?.leftWidth === 308, layout())
    rr.focus()
    rr.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await wait(120)
    out.afterRightKey = { w: Math.round(rect(insp)?.width || 0), stored: layout() }
    check('right resizer keyboard grows inspector', Math.abs(out.afterRightKey.w - 324) <= 1, out.afterRightKey)
    rl.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    rr.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    await wait(120)
    check('double click resets widths', Math.abs(rect(left).width - 304) <= 1 && Math.abs(rect(insp).width - 320) <= 1, {
      left: rect(left).width,
      right: rect(insp).width,
    })

    // 3) Daralt / genişlet (sol + sağ) ve kalıcılık
    q('.ep-tab-collapse').click()
    await wait(150)
    const railL = q('.left-panel.ep-left-rail.is-collapsed')
    out.railLW = Math.round(rect(railL)?.width || 0)
    check('left panel collapses to 44px rail', !!railL && Math.abs(out.railLW - 44) <= 1, out.railLW)
    check('left resizer hidden when collapsed', !q('.ep-resizer-left'), null)
    check('left collapsed persisted', layout()?.leftCollapsed === true, layout())
    check('rail has expand button', !!q('.ep-rail-expand'), null)
    q('.ep-rail-expand').click()
    await wait(150)
    check('left panel expands again', Math.abs(rect(q('.left-panel')).width - 304) <= 1 && layout()?.leftCollapsed === false, layout())

    q('.ep-insp-collapse').click()
    await wait(150)
    const railR = q('.inspector.ep-inspector.is-collapsed')
    out.railRW = Math.round(rect(railR)?.width || 0)
    check('inspector collapses to 44px rail', !!railR && Math.abs(out.railRW - 44) <= 1, out.railRW)
    check('right resizer hidden when collapsed', !q('.ep-resizer-right'), null)
    check('right collapsed persisted', layout()?.rightCollapsed === true, layout())
    q('.ep-insp-rail-expand').click()
    await wait(150)
    check('inspector expands again', Math.abs(rect(q('.inspector')).width - 320) <= 1 && layout()?.rightCollapsed === false, layout())

    // 4) Sol panel sekmeleri (40px ray + 2px aksan çizgisi) ve medya araçları
    const tabs = q('.panel-tabs.ep-panel-tabs')
    out.tabsH = rect(tabs)?.height
    check('left tab rail 40px', Math.abs(out.tabsH - 40) <= 0.6, out.tabsH)
    const mediaTab = qa('.panel-tabs.ep-panel-tabs button').find((b) => (b.textContent || '').includes('Medya'))
    mediaTab?.click()
    await wait(200)
    check('media tab activates', st().leftTab === 'media', st().leftTab)
    const activeTab = q('.ep-panel-tabs button.active')
    const after = activeTab ? getComputedStyle(activeTab, '::after') : null
    check('active tab has 2px accent line', !!after && after.height === '2px' && after.backgroundColor !== 'rgba(0, 0, 0, 0)', after ? { h: after.height, bg: after.backgroundColor } : null)

    const vpath = base + 'bokeh-01.mp4'
    const vstat = await k.bridge.fileStat(vpath)
    const apath = base + 'sfx-swoosh-01.wav'
    const astat = await k.bridge.fileStat(apath)
    await st().importSources([
      { name: 'bokeh-01.mp4', path: vpath, size: vstat.size },
      { name: 'sfx-swoosh-01.wav', path: apath, size: astat.size },
    ])
    await wait(700)
    const grid = q('.asset-list.ep-asset-list.is-grid')
    out.assetCount = qa('.asset-row').length
    check('asset list defaults to grid', !!grid && out.assetCount === 2, { grid: !!grid, count: out.assetCount })
    check('grid uses two columns', !!grid && getComputedStyle(grid).gridTemplateColumns.split(' ').length === 2, grid ? getComputedStyle(grid).gridTemplateColumns : null)
    check('import zone compact present', !!q('.import-zone.ep-import'), null)
    const wave = q('.asset-thumb-fallback.is-audio svg.asset-wave')
    check('audio asset has waveform fallback', !!wave, null)

    const listBtn = qa('.ep-view-toggle .icon-btn').find((b) => (b.getAttribute('aria-label') || b.getAttribute('title') || '').includes('Liste'))
    listBtn?.click()
    await wait(180)
    out.viewStored = localStorage.getItem('chester.mediaView.v1')
    check('list view toggles + persists', !!q('.asset-list.is-list') && out.viewStored === 'list', out.viewStored)
    const listThumb = q('.asset-row.is-list .asset-thumb')
    out.listThumbW = Math.round(rect(listThumb)?.width || 0)
    check('list row thumb compact (<= 72px)', out.listThumbW > 0 && out.listThumbW <= 72, out.listThumbW)

    q('.ep-media-sort .ui-select-btn')?.click()
    await wait(160)
    const nameOpt = qa('.ui-select-menu [role=option]').find((o) => (o.textContent || '').includes('Ad (A'))
    nameOpt?.click()
    await wait(160)
    out.sortStored = localStorage.getItem('chester.mediaSort.v1')
    const names = qa('.asset-row .asset-name').map((n) => n.textContent || '')
    const sortedNames = [...names].sort((a, b) => a.localeCompare(b, 'tr'))
    out.assetNames = names
    check('sort select persists choice', out.sortStored === 'name', out.sortStored)
    check('sort orders assets alphabetically', names.length === 2 && names.join('|') === sortedNames.join('|'), names)

    // 5) Önizleme: 44px transport + mono zaman kodu + izleyici araç çubuğu
    const transport = q('.transport')
    out.transportH = rect(transport)?.height
    check('transport is 44px', Math.abs(out.transportH - 44) <= 0.6, out.transportH)
    const timeEl = q('.transport-time')
    out.transportFont = timeEl ? getComputedStyle(timeEl).fontFamily : ''
    check('timecode uses mono font', /JetBrains Mono/i.test(out.transportFont), out.transportFont)
    check('master volume button present', !!q('.master-vol-btn'), null)
    const viewerBar = q('.preview-tools.ep-viewer-bar')
    check('viewer toolbar visible', !!viewerBar && getComputedStyle(viewerBar).opacity === '1' && rect(viewerBar).height >= 28, viewerBar ? { o: getComputedStyle(viewerBar).opacity, h: rect(viewerBar).height } : null)

    // 6) Inspector: proje özeti, katlanabilir bölüm + kalıcılık, yapışkan sekmeler
    useEditorSelectNone()
    function useEditorSelectNone() {
      k.useEditor.setState({ selected: [] })
    }
    await wait(250)
    const summary = q('.ep-proj-summary')
    out.summaryCells = qa('.ep-proj-summary > div').length
    check('project summary shows 6 compact cells', !!summary && out.summaryCells === 6, out.summaryCells)
    check('project summary includes resolution', (summary?.textContent || '').includes('1920×1080'), summary?.textContent)
    const firstSection = q('.ep-inspector .ui-collapsible.inspector-section')
    const secTitle = firstSection?.querySelector('h4')?.textContent || ''
    check('project view section renders as collapsible', !!firstSection && secTitle === 'Görünüm', secTitle)
    const collapseKey = `chester.collapse.v1:section:${secTitle}`
    firstSection?.querySelector('.ui-collapsible-head')?.click()
    await wait(160)
    out.sectionCollapsed = { cls: q('.ep-inspector .ui-collapsible.inspector-section')?.className, stored: localStorage.getItem(collapseKey) }
    check('section collapse persists to localStorage', out.sectionCollapsed.stored === '1' && /is-collapsed/.test(out.sectionCollapsed.cls || ''), out.sectionCollapsed)
    q('.ep-inspector .ui-collapsible.inspector-section .ui-collapsible-head')?.click()
    await wait(160)
    check('section re-expands', localStorage.getItem(collapseKey) === '0', localStorage.getItem(collapseKey))
    const inspTabs = q('.ep-inspector .inspector-tabs')
    check('inspector tabs sticky', !!inspTabs && getComputedStyle(inspTabs).position === 'sticky', inspTabs ? getComputedStyle(inspTabs).position : null)
    const tabActive = q('.ep-inspector .inspector-tabs button.active')
    const tabAfter = tabActive ? getComputedStyle(tabActive, '::after') : null
    check('inspector active tab has 2px accent line', !!tabAfter && tabAfter.height === '2px', tabAfter ? tabAfter.height : null)

    // klip seçimi -> sekme rayı + alan yerleşimi
    const videoAsset = st().assets.find((a) => a.kind === 'video')
    st().addAssetToTimeline(videoAsset.id)
    await wait(500)
    const clip = st().project.clips.find((c) => c.type === 'video')
    st().selectClip(clip.id)
    await wait(450)
    const clipTabs = qa('.ep-inspector .inspector-tabs button')
    out.clipTabCount = clipTabs.length
    check('clip inspector tabs render', out.clipTabCount >= 4, out.clipTabCount)
    const selField = q('.ep-inspector .select-field')
    out.selectFieldCols = selField ? getComputedStyle(selField).gridTemplateColumns : null
    check('inspector select fields are label-left / control-right', !!selField && getComputedStyle(selField).gridTemplateColumns.split(' ').length === 2, out.selectFieldCols)
    const fieldRow = q('.ep-inspector .field-row')
    const rowKids = fieldRow ? [...fieldRow.children].map((c) => Math.round(rect(c).top)) : []
    check('inspector 2-column rows align on one line', rowKids.length >= 2 && rowKids[0] === rowKids[1], rowKids)
    check('inspector section collapse button present', qa('.ep-inspector .ui-collapsible-head').length >= 1, null)

    // 7) Pencere menüsü: Düzeni Sıfırla
    localStorage.setItem('chester.timelineHeight.v1', '520')
    q('.ep-window-btn').click()
    await wait(220)
    const winItems = qa('[role=menuitem]')
    out.windowMenu = winItems.map((m) => (m.textContent || '').trim()).slice(0, 10)
    const resetItem = winItems.find((m) => /Düzeni Sıfırla/i.test(m.textContent || ''))
    check('window menu has Düzeni Sıfırla', !!resetItem, out.windowMenu)
    // önce genişliği boz
    k.useLayout.getState().setLeftWidth(320)
    k.useLayout.getState().setLeftCollapsed(true)
    await wait(120)
    resetItem?.click()
    await wait(300)
    out.afterReset = { layout: layout(), leftW: Math.round(rect(q('.left-panel'))?.width || 0), inspW: Math.round(rect(q('.inspector'))?.width || 0) }
    check('layout reset restores default widths', layout()?.leftWidth === 304 && layout()?.rightWidth === 320 && layout()?.leftCollapsed === false && layout()?.rightCollapsed === false, out.afterReset)
    check('layout reset re-expands panels', out.afterReset.leftW === 304 && out.afterReset.inspW === 320, out.afterReset)
    check('layout reset clears timeline height key', localStorage.getItem('chester.timelineHeight.v1') === null, localStorage.getItem('chester.timelineHeight.v1'))

    // 8) Toast primitive
    st().notify('Faz 3 toast testi')
    await wait(160)
    check('toast renders via primitive', !!q('.ui-toast'), null)

    // ekran görüntüsü için düzeni toparla: medya sekmesi, liste görünümü kalsın
    k.useEditor.setState({ selected: [clip.id] })
    mediaTab?.click()
    await wait(300)
    out.final = { leftTab: st().leftTab, selected: st().selected.length, leftW: Math.round(rect(q('.left-panel')).width), inspW: Math.round(rect(q('.inspector')).width) }
    return JSON.stringify({ ok: failures.length === 0, failures, ...out })
  } catch (e) {
    return 'ERR ' + (e && e.stack ? e.stack : String(e))
  }
})()
