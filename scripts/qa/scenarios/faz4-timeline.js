(async () => {
  const k = window.__kurgu
  const st = () => k.useEditor.getState()
  const THEME = 'studio'
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const base = decodeURIComponent(new URL('./spunkram/', location.href).pathname).replace(/^\/([A-Za-z]:)/, '$1')
  const q = (s) => document.querySelector(s)
  const qa = (s) => [...document.querySelectorAll(s)]
  const rect = (el) => el?.getBoundingClientRect()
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
    await wait(450)

    const vpath = base + 'bokeh-01.mp4'
    const vstat = await k.bridge.fileStat(vpath)
    const apath = base + 'sfx-swoosh-01.wav'
    const astat = await k.bridge.fileStat(apath)
    await st().importSources([
      { name: 'bokeh-01.mp4', path: vpath, size: vstat.size },
      { name: 'sfx-swoosh-01.wav', path: apath, size: astat.size },
    ])
    await wait(500)
    const vid = st().assets.find((a) => a.kind === 'video')
    const aud = st().assets.find((a) => a.kind === 'audio')
    st().addAssetToTimeline(vid.id)
    await wait(350)
    st().addAssetToTimeline(aud.id)
    await wait(350)
    st().addTextClip()
    st().addMarker(1.2, 'Vurgu')
    await wait(350)

    // 1) Tek satır 34px dock: sekans sekmeleri + araçlar + zoom + görünüm
    const timeline = q('.timeline')
    const toolbar = q('.tl-toolbar.ep-tl-toolbar')
    const tb = rect(toolbar)
    out.toolbarH = tb?.height
    check('timeline toolbar is 34px single row', !!tb && Math.abs(tb.height - 34) <= 0.6, out.toolbarH)
    check('sequence tabs integrated in toolbar', !!q('.ep-tl-toolbar .seq-tabs.ep-seq-tabs .seq-tab.active'), null)
    check('sequence add button inside toolbar', !!q('.ep-tl-toolbar .seq-add-btn.ep-seq-add'), null)
    check('view switch inside toolbar', !!q('.ep-tl-toolbar .tl-view-switch.ep-tl-view-switch button.active'), null)
    const toolSwitch = q('.ep-tl-toolbar .tool-switch')
    out.toolSwitchH = rect(toolSwitch)?.height
    check('tool switch sits in toolbar row', !!toolSwitch && Math.abs(rect(toolSwitch).height - 30) <= 2.5, out.toolSwitchH)
    const toolBtns = qa('.ep-tl-tools .icon-btn').filter((b) => rect(b).width > 0)
    const smallTool = toolBtns.filter((b) => rect(b).width < 27.5 || rect(b).height < 27.5)
    check('toolbar icon targets >= 28px', toolBtns.length >= 10 && smallTool.length === 0, {
      count: toolBtns.length,
      small: smallTool.map((b) => b.getAttribute('aria-label')),
    })
    const titled = toolBtns.filter((b) => /\([A-Za-z+]+\)/.test(b.getAttribute('title') || ''))
    check('toolbar tools carry shortcut hints in tooltip', titled.length >= 8, { titled: titled.length, total: toolBtns.length })
    const activeTool = q('.ep-tl-toolbar .tool-switch button.active')
    out.activeTool = activeTool?.getAttribute('title')
    check('single active tool uses accent only', !!activeTool && /Seçim/.test(out.activeTool || ''), out.activeTool)

    // zoom kümesi her genişlikte görünür ve erişilebilir
    const zoom = q('.ep-tl-zoom')
    const zr = rect(zoom)
    const fitBtn = qa('.ep-tl-zoom .icon-btn').find((b) => (b.getAttribute('title') || '').includes('Sığdır'))
    const zrange = q('.ep-tl-zoom input[type=range]')
    out.zoom = { left: Math.round(zr?.left || 0), right: Math.round(zr?.right || 0), w: Math.round(zr?.width || 0), vw: innerWidth }
    check('zoom cluster fully visible inside viewport', !!zr && zr.right <= innerWidth + 0.5 && zr.left >= 0, out.zoom)
    check('zoom cluster pinned inside toolbar', !!zr && !!tb && zr.right <= tb.right + 0.5 && zr.bottom <= tb.bottom + 0.5, out.zoom)
    check('fit-zoom button accessible', !!fitBtn && rect(fitBtn).width >= 27.5 && rect(fitBtn).height >= 27.5, fitBtn ? rect(fitBtn) : null)
    check('zoom slider has usable width', !!zrange && rect(zrange).width >= 50, zrange ? rect(zrange).width : null)
    const tools = q('.ep-tl-tools')
    out.tools = { sw: tools?.scrollWidth, cw: tools?.clientWidth, overflowX: tools ? getComputedStyle(tools).overflowX : null }
    if (out.tools.sw > out.tools.cw + 1) {
      check('overflowing tools scroll horizontally', /auto|scroll/.test(out.tools.overflowX || ''), out.tools)
    }
    check('document has no horizontal overflow', document.documentElement.scrollWidth <= innerWidth + 1, {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
    })

    // sekans işlemleri korunur: ekle, geç, sil
    const before = st().project.sequences?.length || 1
    q('.ep-tl-toolbar .ep-seq-add').click()
    await wait(250)
    const afterAdd = st().project.sequences?.length || 1
    check('Yeni Sekans adds a sequence', afterAdd === before + 1, { before, afterAdd })
    const tabs = qa('.ep-seq-tabs .seq-tab')
    check('new sequence tab rendered in toolbar', tabs.length === before + 1, tabs.length)
    const newSeq = st().project.sequences[st().project.sequences.length - 1]
    const newTab = qa('.ep-seq-tabs .seq-tab').find((t) => (t.textContent || '').includes(newSeq.name))
    newTab?.querySelector('.seq-tab-btn')?.click()
    await wait(180)
    check('sequence tab switches active sequence', st().project.activeSequenceId === newSeq.id, st().project.activeSequenceId)
    await wait(120)
    const delBtn = newTab?.querySelector('.seq-tab-act.danger')
    delBtn?.click()
    await wait(250)
    check('sequence delete control works', (st().project.sequences?.length || 1) === before, st().project.sequences?.length)
    const clip = st().project.clips.find((c) => c.type === 'video')
    st().selectClip(clip.id)
    st().setPlayhead(0.8)
    await wait(450)

    // 2) Cetvel 24px, satır 36px, başlık 224–240px
    const ruler = q('.tl-ruler')
    const corner = q('.tl-corner')
    const headers = q('.tl-headers')
    out.rulerH = rect(ruler)?.height
    out.cornerH = rect(corner)?.height
    out.headersW = Math.round(rect(headers)?.width || 0)
    check('ruler is 24px', Math.abs((out.rulerH || 0) - 24) <= 0.6, out.rulerH)
    check('corner aligns with 24px ruler', Math.abs((out.cornerH || 0) - 24) <= 0.6, out.cornerH)
    check('track header column 224–240px', out.headersW >= 224 && out.headersW <= 240, out.headersW)

    const heads = qa('.track-head').filter((h) => rect(h).height > 0)
    const headH = heads.map((h) => Math.round(rect(h).height * 10) / 10)
    out.headH = headH
    check('track heads are 36px rows', heads.length >= 5 && headH.every((h) => Math.abs(h - 36) <= 0.6), headH)
    const lanes = qa('.tl-lanes .lane')
    const laneH = lanes.map((l) => Math.round(rect(l).height * 10) / 10)
    out.laneH = laneH
    check('timeline lanes are 36px rows', lanes.length >= 5 && laneH.every((h) => Math.abs(h - 36) <= 0.6), laneH)
    const striped = lanes.filter((l) => getComputedStyle(l).backgroundImage !== 'none')
    check('lane striped backgrounds removed', striped.length === 0, striped.length)
    const laneBorder = lanes[0] ? getComputedStyle(lanes[0]).borderBottomWidth : null
    check('lanes separated by 1px dividers', laneBorder === '1px', laneBorder)

    // 3) Kanal başlıkları: tip noktası + ad + ⋯ ; M/S/(D) + gain her zaman görünür
    const sampleHead = heads.find((h) => h.classList.contains('audio')) || heads[0]
    check('track head has type dot + name + ⋯ menu', !!sampleHead?.querySelector('.track-dot') && !!sampleHead?.querySelector('.track-name') && !!sampleHead?.querySelector('.track-more-btn'), null)
    const audioHead = heads.find((h) => h.classList.contains('audio'))
    const audioHeads = heads.filter((h) => h.classList.contains('video') || h.classList.contains('audio'))
    const textHeads = heads.filter((h) => h.classList.contains('text'))
    const trackBtns = qa('.track-head .track-btn').filter((b) => rect(b).width > 0)
    const smallTrackBtns = trackBtns.filter((b) => rect(b).width < 19.5 || rect(b).height < 19.5)
    out.trackBtnCount = trackBtns.length
    check('M/S/(D) buttons always visible with 20px+ targets', trackBtns.length >= audioHeads.length * 2 && smallTrackBtns.length === 0 && audioHeads.every((h) => !!h.querySelector('.track-audio')), {
      count: trackBtns.length,
      small: smallTrackBtns.length,
      audioHeads: audioHeads.length,
      textHeads: textHeads.length,
    })
    check('text track heads keep dot + name + ⋯ without audio controls', textHeads.every((h) => !!h.querySelector('.track-dot') && !!h.querySelector('.track-name') && !!h.querySelector('.track-more-btn') && !h.querySelector('.track-audio')), textHeads.length)
    check('audio track exposes duck button (D)', !!audioHead && qa('.track-btn').some((b) => (b.textContent || '').trim() === 'D' && audioHead.contains(b)), null)
    const gains = qa('.track-head .track-gain-slider')
    const visibleGains = gains.filter((g) => rect(g).width >= 30 && rect(g).height >= 19)
    out.gainCount = gains.length
    check('gain fader always visible on every audio-capable track head', gains.length === audioHeads.length && visibleGains.length === gains.length, {
      gains: gains.length,
      visible: visibleGains.length,
      audioHeads: audioHeads.length,
    })
    const dbLabels = qa('.track-head .track-db').filter((d) => /dB/.test(d.textContent || ''))
    check('gain dB readout visible', dbLabels.length >= audioHeads.length, dbLabels.length)

    // 4) Klipler: düz ton, 4px radius, ince seçim halkası, filmstrip/waveform önde, fade handle
    const clips = qa('.clip').filter((c) => rect(c).width > 0)
    out.clipCount = clips.length
    check('clips render on timeline', clips.length >= 2, clips.length)
    const radii = clips.map((c) => parseFloat(getComputedStyle(c).borderRadius))
    check('clips use 4px radius', radii.every((r) => Math.abs(r - 4) <= 0.1), radii)
    const clipBgs = clips.map((c) => getComputedStyle(c).backgroundImage)
    check('clips are flat tone (no gradients)', clipBgs.every((b) => b === 'none'), clipBgs)
    const selected = q('.clip.selected')
    const selStyle = selected ? getComputedStyle(selected) : null
    out.selectedRing = selStyle ? { borderColor: selStyle.borderTopColor, shadow: selStyle.boxShadow } : null
    check('selected clip shows thin accent ring', !!selStyle && /inset/.test(selStyle.boxShadow || ''), out.selectedRing)
    const film = q('.clip .clip-filmstrip, .clip .clip-thumb')
    const wave = q('.clip .clip-waveform')
    check('filmstrip layer present above flat tone', !!film && Number(getComputedStyle(film).zIndex) >= 1, film ? getComputedStyle(film).zIndex : null)
    check('waveform layer present above flat tone', !!wave && Number(getComputedStyle(wave).zIndex) >= 1, wave ? getComputedStyle(wave).zIndex : null)
    const fades = qa('.clip .clip-fade.in, .clip .clip-fade.out')
    const fadeHit = fades.filter((f) => getComputedStyle(f).pointerEvents === 'auto')
    check('fade handles exist and remain interactive', fades.length >= 6 && fadeHit.length === fades.length, {
      fades: fades.length,
      hit: fadeHit.length,
    })

    // 5) Playhead 1.5px aksan + küçük tutamaç
    const head = q('.playhead')
    const headStyle = head ? getComputedStyle(head) : null
    out.playhead = headStyle ? { w: headStyle.width, bg: headStyle.backgroundColor } : null
    check('playhead is 1.5px accent line', !!headStyle && headStyle.width === '1.5px', out.playhead)
    check('playhead has small handle + time chip', !!q('.playhead .playhead-head') && !!q('.playhead .playhead-time'), null)
    check('ruler marker rendered', qa('.tl-marker').length >= 1, qa('.tl-marker').length)

    // drop indicator (sürükleme üzerine vurgu)
    const laneTarget = lanes.find((l) => l.classList.contains('video'))
    if (laneTarget) {
      const dt = new DataTransfer()
      dt.setData('application/x-kurgu-asset', vid.id)
      const lr = rect(laneTarget)
      laneTarget.dispatchEvent(
        new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: lr.left + 80, clientY: lr.top + 10 }),
      )
      await wait(120)
      const gotDropClass = laneTarget.classList.contains('drop-target')
      const dropShadow = getComputedStyle(laneTarget).boxShadow
      laneTarget.dispatchEvent(new DragEvent('dragleave', { bubbles: true, cancelable: true, dataTransfer: dt, relatedTarget: document.body }))
      await wait(120)
      out.drop = { gotDropClass, dropShadow, cleared: !laneTarget.classList.contains('drop-target') }
      check('drag-over lane shows clear drop target indicator', gotDropClass && dropShadow !== 'none', out.drop)
      check('drag-leave clears drop indicator', out.drop.cleared, null)
    }

    // 6) Mikser: token dili, dB skalası, dikey fader, master VU, M/S/D
    st().setDrawer('mixer')
    await wait(600)
    const mixer = q('.mixer')
    out.mixer = {
      view: !!q('.mixer-view'),
      strips: qa('.mixer-strip').length,
      verticalFaders: qa('.mixer-strip .mixer-fader').filter((f) => rect(f).height > rect(f).width).length,
      scales: qa('.mixer-strip .mixer-scale span').length,
      db: q('.mixer-strip .mixer-db')?.textContent,
      msBtns: qa('.mixer-strip .mixer-btns button').filter((b) => rect(b).width >= 23.5).length,
      master: !!q('.mixer-master'),
      vuCols: qa('.mixer-master .mixer-vu-col').length,
      vuFill: qa('.mixer-master .mixer-vu-fill').length,
      masterFader: !!q('.mixer-master .mixer-fader'),
      masterScale: qa('.mixer-master .mixer-scale span').length,
      viewOverflow: q('.mixer-view') ? getComputedStyle(q('.mixer-view')).overflowX : null,
    }
    check('mixer view swaps tools for mixer bank', !!q('.timeline.is-mixer') && !q('.ep-tl-tools') && !!q('.mixer'), null)
    check('mixer strips render for non-text tracks', out.mixer.strips >= 5, out.mixer.strips)
    check('mixer faders are vertical', out.mixer.verticalFaders === out.mixer.strips, out.mixer)
    check('mixer strips show real dB scale ticks', out.mixer.scales === out.mixer.strips * 5, out.mixer.scales)
    check('mixer dB readout formatted', /dB/.test(out.mixer.db || ''), out.mixer.db)
    check('mixer M/S buttons have >=24px targets', out.mixer.msBtns >= out.mixer.strips * 2, out.mixer.msBtns)
    check('master strip with dual VU meter', out.mixer.master && out.mixer.vuCols === 2 && out.mixer.vuFill === 2, out.mixer)
    check('master strip has vertical fader + dB scale', out.mixer.masterFader && out.mixer.masterScale === 5, out.mixer)
    check('mixer keeps horizontal scrolling', /auto|scroll/.test(out.mixer.viewOverflow || ''), out.mixer.viewOverflow)
    const mixerStripStyle = q('.mixer-strip') ? getComputedStyle(q('.mixer-strip')) : null
    check('mixer strips use flat surface + hairline border', !!mixerStripStyle && mixerStripStyle.backgroundImage === 'none', mixerStripStyle?.backgroundImage)
    check('mixer view keeps zoom/view controls in toolbar shell', !!q('.ep-tl-view-switch button.active') && (q('.ep-tl-view-switch button.active')?.textContent || '').includes('Mikser'), null)

    // return to timeline
    st().setDrawer(null)
    await wait(450)
    check('timeline view restores after mixer', !!q('.ep-tl-toolbar') && !!q('.tl-ruler'), null)

    // screenshot için son durum
    st().selectClip(clip.id)
    st().setPlayhead(0.8)
    await wait(350)
    out.final = {
      clips: st().project.clips.length,
      tracks: st().project.tracks.length,
      selected: st().selected.length,
      playhead: Math.round(st().playhead * 100) / 100,
    }
    return JSON.stringify({ ok: failures.length === 0, failures, ...out })
  } catch (e) {
    return 'ERR ' + (e && e.stack ? e.stack : String(e))
  }
})()
