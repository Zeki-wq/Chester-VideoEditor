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
  const dragRange = async (el, v) => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
    setVal(el, v)
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
    await wait(160)
  }
  const failures = []
  const check = (name, cond, detail) => {
    if (!cond) failures.push({ name, detail })
  }
  const trackOf = (id) => st().project.tracks.find((t) => t.id === id)
  const clipOf = (id) => st().project.clips.find((c) => c.id === id)
  try {
    localStorage.clear()
    st().setTheme('studio')
    const a = await k.buildAsset({ name: 'sfx-swoosh-01.wav', path: base + 'sfx-swoosh-01.wav' })
    st().addAsset(a)
    await wait(400)
    st().setView('editor')
    await wait(400)
    st().addAssetToTimeline(a.id, undefined, 0.2)
    await wait(700)
    const audioTrack = st().project.tracks.find((t) => t.type === 'audio')
    const out = {}

    // 1) Track gain fader in track header
    const gainInput = qa('.track-gain-slider').find(
      (i) => i.closest('.track-head')?.querySelector('.track-name')?.textContent === audioTrack.name,
    )
    check('track gain fader exists', !!gainInput, null)
    if (gainInput) {
      const initial = trackOf(audioTrack.id).gain
      await dragRange(gainInput, 1.5)
      out.gain = { initial, drag: trackOf(audioTrack.id).gain }
      check('track gain drag updates gain', out.gain.drag === 1.5, out.gain)
      st().undo()
      await wait(140)
      out.gain.undo = trackOf(audioTrack.id).gain
      check('track gain undo restores initial', out.gain.undo === initial, out.gain)
      st().redo()
      await wait(140)
      out.gain.redo = trackOf(audioTrack.id).gain
      check('track gain redo restores drag', out.gain.redo === 1.5, out.gain)
    }

    // 2) Mixer strip controls
    st().setDrawer('mixer')
    await wait(500)
    const strip = q(`[data-mixer-track="${audioTrack.id}"]`)
    check('mixer strip renders', !!strip, audioTrack.id)
    const panInput = strip?.querySelector('.mixer-pan input')
    if (panInput) {
      const initial = trackOf(audioTrack.id).pan
      await dragRange(panInput, -0.7)
      out.pan = { initial, drag: trackOf(audioTrack.id).pan }
      check('mixer pan drag updates pan', out.pan.drag === -0.7, out.pan)
      st().undo()
      await wait(140)
      out.pan.undo = trackOf(audioTrack.id).pan
      check('mixer pan undo restores initial', out.pan.undo === initial, out.pan)
      st().redo()
      await wait(140)
      out.pan.redo = trackOf(audioTrack.id).pan
      check('mixer pan redo restores drag', out.pan.redo === -0.7, out.pan)
    } else {
      check('mixer pan input exists', false, null)
    }

    const mixerButtons = strip ? [...strip.querySelectorAll('.mixer-btns button')] : []
    const buttonChecks = [
      ['mute', 'muted', 0],
      ['solo', 'solo', 1],
      ['duck', 'ducking', 2],
    ]
    for (const [label, field, index] of buttonChecks) {
      const btn = mixerButtons[index]
      if (!btn) {
        check(`mixer ${label} button exists`, false, index)
        continue
      }
      const before = trackOf(audioTrack.id)[field]
      btn.click()
      await wait(150)
      const afterClick = trackOf(audioTrack.id)[field]
      st().undo()
      await wait(140)
      const afterUndo = trackOf(audioTrack.id)[field]
      st().redo()
      await wait(140)
      const afterRedo = trackOf(audioTrack.id)[field]
      out[label] = { before, afterClick, afterUndo, afterRedo }
      check(`track ${label} toggles`, afterClick !== before, out[label])
      check(`track ${label} undo restores`, afterUndo === before, out[label])
      check(`track ${label} redo restores`, afterRedo === afterClick, out[label])
    }

    // 3) Master fader in mixer
    const masterFader = q('.mixer-master .mixer-fader')
    check('mixer master fader exists', !!masterFader, null)
    if (masterFader) {
      const initial = st().project.masterVolume
      await dragRange(masterFader, 0.6)
      out.master = { initial, drag: st().project.masterVolume }
      check('mixer master drag updates', out.master.drag === 0.6, out.master)
      st().undo()
      await wait(140)
      out.master.undo = st().project.masterVolume
      check('mixer master undo restores', out.master.undo === initial, out.master)
      st().redo()
      await wait(140)
      out.master.redo = st().project.masterVolume
      check('mixer master redo restores', out.master.redo === 0.6, out.master)
    }

    // 4) Master mute in mixer
    const masterMuteBtn = q('.mixer-master .mixer-btns button')
    if (masterMuteBtn) {
      const before = st().project.masterVolume
      masterMuteBtn.click()
      await wait(150)
      out.masterMute = { before, click: st().project.masterVolume }
      st().undo()
      await wait(140)
      out.masterMute.undo = st().project.masterVolume
      st().redo()
      await wait(140)
      out.masterMute.redo = st().project.masterVolume
      check('master mute zeroes volume', out.masterMute.click === 0, out.masterMute)
      check('master mute undo restores', out.masterMute.undo === before, out.masterMute)
      check('master mute redo re-mutes', out.masterMute.redo === 0, out.masterMute)
    }

    // 5) Clip volume in Inspector
    const clip = st().project.clips.find((c) => c.type === 'audio')
    st().selectClip(clip.id)
    await wait(450)
    const sesTab = qa('.inspector-tabs button').find((b) => b.textContent?.trim() === 'Ses')
    if (sesTab && !sesTab.classList.contains('active')) {
      sesTab.click()
      await wait(250)
    }
    const clipVolInput = q('.clip-volume-slider input[type=range]')
    check('clip volume slider exists', !!clipVolInput, null)
    if (clipVolInput) {
      const before = clipOf(clip.id).volume
      // Multi-change drag must undo in a single step
      clipVolInput.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
      setVal(clipVolInput, 0.7)
      await wait(60)
      setVal(clipVolInput, 0.4)
      await wait(60)
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }))
      await wait(160)
      out.clipVol = { before, drag: clipOf(clip.id).volume }
      st().undo()
      await wait(140)
      out.clipVol.undo = clipOf(clip.id).volume
      st().redo()
      await wait(140)
      out.clipVol.redo = clipOf(clip.id).volume
      check('clip volume drag updates', out.clipVol.drag === 0.4, out.clipVol)
      check('clip volume multi-change undo is one step', out.clipVol.undo === before, out.clipVol)
      check('clip volume redo restores', out.clipVol.redo === 0.4, out.clipVol)
    }

    // 6) Master volume in transport popover
    const masterVolBtn = q('.master-vol-btn')
    check('transport master button exists', !!masterVolBtn, null)
    if (masterVolBtn) {
      masterVolBtn.click()
      await wait(220)
      const popoverInput = q('.master-vol-pop input[type=range]')
      check('transport master popover input exists', !!popoverInput, null)
      if (popoverInput) {
        const before = st().project.masterVolume
        await dragRange(popoverInput, 0.8)
        out.transportMaster = { before, drag: st().project.masterVolume }
        check('transport master drag updates', out.transportMaster.drag === 0.8, out.transportMaster)
        st().undo()
        await wait(140)
        out.transportMaster.undo = st().project.masterVolume
        check('transport master undo restores', out.transportMaster.undo === before, out.transportMaster)
        st().redo()
        await wait(140)
        out.transportMaster.redo = st().project.masterVolume
        check('transport master redo restores', out.transportMaster.redo === 0.8, out.transportMaster)
      }
      masterVolBtn.click()
      await wait(100)
    }

    return JSON.stringify({ ok: failures.length === 0, failures, ...out })
  } catch (e) {
    return 'ERR ' + (e && e.stack ? e.stack : String(e))
  }
})()
