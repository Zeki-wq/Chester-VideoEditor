(async () => {
  const k = window.__kurgu
  const st = () => k.useEditor.getState()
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
  const key = (el, k, opts = {}) =>
    el?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: k, ...opts }))
  const failures = []
  const check = (name, cond, detail) => {
    if (!cond) failures.push({ name, detail })
  }
  const near = (a, b) => Math.abs((a ?? 0) - b) < 0.011
  try {
    localStorage.clear()
    st().setTheme('studio')
    const a = await k.buildAsset({ name: 'sfx-swoosh-01.wav', path: base + 'sfx-swoosh-01.wav' })
    st().addAsset(a)
    await wait(400)
    st().setView('editor')
    await wait(400)
    st().addAssetToTimeline(a.id, undefined, 0.2)
    await wait(800)
    const clip = () => st().project.clips.find((c) => c.type === 'audio')
    const out = {}

    // Fade handles exist even at 0 fade
    const fi = q('.clip.audio .clip-fade.in')
    const fo = q('.clip.audio .clip-fade.out')
    out.fadeHandles = { in: !!fi, out: !!fo, inHasFadeBefore: fi?.classList.contains('has-fade') }
    check('fade handles render', !!fi && !!fo, out.fadeHandles)
    check('fade handles start empty', !fi?.classList.contains('has-fade'), out.fadeHandles)

    // Pointer drag fade-in
    const r = fi.getBoundingClientRect()
    const x0 = r.left + 3
    const y0 = r.top + r.height / 2
    fi.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: x0, clientY: y0 }))
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: x0 + 90, clientY: y0 }))
    await wait(80)
    const fadeInDrag = clip().audioFadeIn
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: x0 + 90, clientY: y0 }))
    await wait(80)
    st().undo()
    await wait(100)
    const fadeInUndo = clip().audioFadeIn
    st().redo()
    await wait(100)
    const fadeInRedo = clip().audioFadeIn
    out.fadeIn = { drag: fadeInDrag, undo: fadeInUndo, redo: fadeInRedo }
    check('fade-in drag changes value', fadeInDrag > 0.2, out.fadeIn)
    check('fade-in drag undo restores 0', near(fadeInUndo, 0), out.fadeIn)
    check('fade-in drag redo restores value', near(fadeInRedo, fadeInDrag), out.fadeIn)

    // Pointer drag fade-out (drag left)
    const ro = fo.getBoundingClientRect()
    const xo = ro.right - 3
    const yo = ro.top + ro.height / 2
    fo.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: xo, clientY: yo }))
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: xo - 80, clientY: yo }))
    await wait(80)
    const fadeOutDrag = clip().audioFadeOut
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: xo - 80, clientY: yo }))
    await wait(80)
    st().undo()
    await wait(100)
    const fadeOutUndo = clip().audioFadeOut
    st().redo()
    await wait(100)
    const fadeOutRedo = clip().audioFadeOut
    out.fadeOut = { drag: fadeOutDrag, undo: fadeOutUndo, redo: fadeOutRedo }
    check('fade-out drag changes value', fadeOutDrag > 0.2, out.fadeOut)
    check('fade-out drag undo restores 0', near(fadeOutUndo, 0), out.fadeOut)
    check('fade-out drag redo restores value', near(fadeOutRedo, fadeOutDrag), out.fadeOut)

    // Keyboard fade adjust (single undo step)
    const prevIn = clip().audioFadeIn
    const fi2 = q('.clip.audio .clip-fade.in')
    fi2.focus()
    key(fi2, 'ArrowRight')
    await wait(100)
    const fadeInKey = clip().audioFadeIn
    out.fadeKey = { prev: prevIn, after: fadeInKey, focused: document.activeElement === fi2 }
    check('fade keyboard arrow adds 0.1s', near(fadeInKey - prevIn, 0.1), out.fadeKey)
    check('fade handle keeps focus', document.activeElement === fi2, out.fadeKey)
    st().undo()
    await wait(100)
    out.fadeKey.undo = clip().audioFadeIn
    check('fade keyboard undo restores previous', near(out.fadeKey.undo, prevIn), out.fadeKey)
    st().redo()
    await wait(100)
    out.fadeKey.redo = clip().audioFadeIn
    check('fade keyboard redo restores value', near(out.fadeKey.redo, fadeInKey), out.fadeKey)

    // Inspector tabs keyboard navigation (roving tabindex)
    st().selectClip(clip().id)
    await wait(350)
    const activeTab = q('.inspector-tabs button.active')
    out.inspector = { initial: activeTab?.textContent?.trim() }
    activeTab?.focus()
    key(activeTab, 'ArrowRight')
    await wait(120)
    out.inspector.afterRight = q('.inspector-tabs button.active')?.textContent?.trim()
    out.inspector.focusAfterRight = document.activeElement?.textContent?.trim()
    out.inspector.roving = qa('.inspector-tabs button').map((b) => `${b.tabIndex}:${b.textContent?.trim()}`)
    check('inspector active tab starts Ses', out.inspector.initial === 'Ses', out.inspector)
    check('inspector ArrowRight moves to Geçiş/Yazı', out.inspector.afterRight === 'Geçiş/Yazı', out.inspector)
    check('inspector focus follows tab', out.inspector.focusAfterRight === 'Geçiş/Yazı', out.inspector)
    check(
      'inspector uses roving tabindex',
      out.inspector.roving.filter((s) => s.startsWith('0:')).length === 1 &&
        out.inspector.roving.find((s) => s.startsWith('0:')) === '0:Geçiş/Yazı',
      out.inspector.roving,
    )
    key(document.activeElement, 'Home')
    await wait(120)
    out.inspector.afterHome = q('.inspector-tabs button.active')?.textContent?.trim()
    check('inspector Home selects first tab', out.inspector.afterHome === 'Temel', out.inspector)
    key(document.activeElement, 'End')
    await wait(120)
    out.inspector.afterEnd = q('.inspector-tabs button.active')?.textContent?.trim()
    check('inspector End selects last tab', out.inspector.afterEnd === 'Geçiş/Yazı', out.inspector)

    // Timeline / mixer view switch keyboard navigation
    st().setDrawer(null)
    await wait(250)
    const vs0 = q('.tl-view-switch button.active')
    out.view = { initial: vs0?.textContent?.trim() }
    vs0?.focus()
    key(vs0, 'ArrowRight')
    await wait(300)
    out.view.afterRight = {
      drawer: st().drawer,
      active: q('.tl-view-switch button.active')?.textContent?.trim(),
      focused: document.activeElement?.textContent?.trim(),
      mixerVisible: !!q('.mixer-view'),
    }
    check('view ArrowRight opens mixer', out.view.afterRight.drawer === 'mixer' && out.view.afterRight.mixerVisible, out.view.afterRight)
    check('view focus follows to Mikser', out.view.afterRight.focused === 'Mikser' && out.view.afterRight.active === 'Mikser', out.view.afterRight)
    key(document.activeElement, 'ArrowLeft')
    await wait(300)
    out.view.afterLeft = {
      drawer: st().drawer,
      active: q('.tl-view-switch button.active')?.textContent?.trim(),
      focused: document.activeElement?.textContent?.trim(),
      timelineVisible: !!q('.tl-body'),
    }
    check('view ArrowLeft returns to timeline', out.view.afterLeft.drawer === null && out.view.afterLeft.timelineVisible, out.view.afterLeft)
    check(
      'view focus follows to Zaman Çizelgesi',
      out.view.afterLeft.focused === 'Zaman Çizelgesi' && out.view.afterLeft.active === 'Zaman Çizelgesi',
      out.view.afterLeft,
    )

    // Slider drag = single undo step
    st().selectClip(clip().id)
    await wait(250)
    qa('.inspector-tabs button').find((b) => b.textContent?.trim() === 'Ses')?.click()
    await wait(300)
    const vol = q('.clip-volume-slider input[type=range]')
    const initialVol = clip().volume
    vol?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    if (vol) setVal(vol, 0.7)
    await wait(60)
    if (vol) setVal(vol, 0.4)
    await wait(60)
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    await wait(100)
    out.slider = { initial: initialVol, after: clip().volume }
    st().undo()
    await wait(120)
    out.slider.undo = clip().volume
    st().redo()
    await wait(120)
    out.slider.redo = clip().volume
    check('slider input renders and changes volume', near(out.slider.after, 0.4), out.slider)
    check('multi-change slider drag undoes in one step', near(out.slider.undo, initialVol), out.slider)
    check('slider redo restores final value', near(out.slider.redo, 0.4), out.slider)

    return JSON.stringify({ ok: failures.length === 0, failures, ...out })
  } catch (e) {
    return 'ERR ' + (e && e.stack ? e.stack : String(e))
  }
})()
