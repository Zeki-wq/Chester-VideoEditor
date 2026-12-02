import { useState } from 'react'
import { ArrowRight, Layers, Loader2 } from 'lucide-react'
import { useEditor } from '../../store'
import {
  getAllStylePacks,
  mapEffectId,
  mapTextAnimation,
  mapTransitionKind,
  STYLE_PACKS,
  type StylePack,
} from '../../lib/stylePacks'
import { loadPalette } from '../../lib/sfxPalette'
import { makeEffect } from '../../lib/effects'
import { uid } from '../../lib/time'
import { Button } from '../ui'

export function StylePackPanel() {
  const selected = useEditor((s) => s.selected)
  const setLeftTab = useEditor((s) => s.setLeftTab)
  const notify = useEditor((s) => s.notify)
  const [applied, setApplied] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const packs = getAllStylePacks()

  const applyPack = (pack: StylePack) => {
    const st = useEditor.getState()
    const ids = st.selected
    if (!ids.length) {
      notify('Önce zaman çizelgesinden klip seç')
      return
    }
    setBusy(true)
    try {
      st.pushHistory(true)
      const inKind = mapTransitionKind(pack.transitions.in[0])
      const outKind = mapTransitionKind(pack.transitions.out[0])
      const effectIds = pack.effects
        .map(mapEffectId)
        .filter((id): id is string => !!id)
      for (const clip of st.project.clips.filter((c) => ids.includes(c.id))) {
        if (clip.type === 'audio') continue
        const existing = new Set(clip.effects.map((e) => e.type))
        const additions = effectIds
          .filter((id) => !existing.has(id))
          .map((id) => makeEffect(id, uid('fx')))
        st.updateClip(
          clip.id,
          {
            filterId: pack.colorGrade,
            filterAmount: Math.max(clip.filterAmount, 0.8),
            effects: [...clip.effects, ...additions],
            transitionIn: { kind: inKind, duration: 0.6 },
            transitionOut: { kind: outKind, duration: 0.6 },
          },
          false,
        )
        if (clip.type === 'text') {
          st.updateText(
            clip.id,
            {
              animation: mapTextAnimation(pack.textAnimations.title),
              animationOut: mapTextAnimation(pack.textAnimations.lowerThird),
            },
            false,
          )
        }
      }
      loadPalette(pack.sfxPalette)
      setApplied(pack.id)
      notify(`“${pack.name}” paketi uygulandı`)
    } catch (err) {
      console.warn('Stil paketi uygulanamadı', err)
      notify('Stil paketi uygulanamadı')
    } finally {
      setBusy(false)
    }
  }

  const openSfx = (packId: string) => {
    const pack = STYLE_PACKS[packId]
    try {
      loadPalette(pack.sfxPalette)
      setLeftTab('sfx')
      notify(`SFX paleti hazır: ${pack.sfxPalette}`)
    } catch (err) {
      console.warn(err)
    }
  }

  return (
    <div className="style-pack-panel">
      <div className="panel-subhead" style={{ marginTop: 6 }}>
        <span>Stil Paketleri</span>
        <Layers size={13} />
      </div>
      <p className="panel-hint">
        Seçili kliplere renk, efekt ve geçiş seti uygular. 11 hazır stil.
      </p>

      <div className="style-pack-list">
        {packs.map((pack) => (
          <div key={pack.id} className={`style-pack-card ${applied === pack.id ? 'active' : ''}`}>
            <div className="style-pack-head">
              <strong>{pack.name}</strong>
              <span className="style-pack-tag">{pack.colorGrade}</span>
            </div>
            <p>{pack.description}</p>
            <div className="style-pack-tags">
              {pack.tags.slice(0, 4).map((t) => (
                <em key={t}>{t}</em>
              ))}
            </div>
            <div className="style-pack-actions">
              <Button
                variant="soft"
                onClick={() => applyPack(pack)}
                disabled={busy || !selected.length}
                title={selected.length ? 'Seçili kliplere uygula' : 'Önce klip seç'}
              >
                {busy && applied === pack.id ? <Loader2 size={12} className="spin" /> : <ArrowRight size={12} />} Uygula
              </Button>
              <Button variant="ghost" onClick={() => openSfx(pack.id)} title="Bu stilin SFX paletini aç">
                SFX
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
