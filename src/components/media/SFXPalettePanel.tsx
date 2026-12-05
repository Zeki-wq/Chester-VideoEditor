import { useCallback, useEffect, useState } from 'react'
import { Loader2, Music, Play, Plus, Volume2 } from 'lucide-react'
import { useEditor } from '../../store'
import {
  KILNFRAME_PALETTES,
  getPaletteNames,
  loadPalette,
  previewSound,
  renderRoomTone,
  type SfxPalette,
} from '../../lib/sfxPalette'
import { createWavBlob, renderPaletteSound } from '../../lib/sfxSynth'
import { buildAsset } from '../../lib/media'
import { putBlob } from '../../lib/blobStore'
import { Button } from '../ui'

const PALETTE_LABELS: Record<string, string> = {
  'sinematik-pro': 'Sinematik Pro',
  'sosyal-medya-viral': 'Reels / Viral',
  'navy-clay': 'Yumuşak Kil',
  'flat-infographic': 'İnfografik',
  'kinetic-typography': 'Kinetik Yazı',
  whiteboard: 'Beyaz Tahta',
  'paper-cut': 'Kağıt Kesim',
  'halftone-collage': 'Kolaj',
}

export function SFXPalettePanel() {
  const addAsset = useEditor((s) => s.addAsset)
  const notify = useEditor((s) => s.notify)
  const [activeId, setActiveId] = useState<string | null>('sinematik-pro')
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (activeId) loadPalette(activeId)
  }, [activeId])

  const paletteNames = getPaletteNames()
  const palette: SfxPalette | null = activeId ? KILNFRAME_PALETTES[activeId] ?? null : null

  const selectPalette = useCallback((name: string) => {
    loadPalette(name)
    setActiveId(name)
  }, [])

  const addSound = useCallback(
    async (soundName: string) => {
      if (!palette) return
      const sound = palette.sounds[soundName]
      if (!sound) return
      setBusy(soundName)
      try {
        const result = renderPaletteSound(sound, palette.master_db, palette.pan, Date.now())
        const blob = createWavBlob(result.buffer)
        const url = URL.createObjectURL(blob)
        const asset = await buildAsset({ name: `${soundName}.wav`, url, size: blob.size })
        addAsset(asset)
        void putBlob(asset.id, blob)
        notify(`“${soundName}” zaman çizelgesine eklendi`)
      } catch (err) {
        console.warn('SFX eklenemedi', err)
        notify('SFX eklenemedi')
      } finally {
        setBusy(null)
      }
    },
    [palette, addAsset, notify],
  )

  const addRoomTone = useCallback(async () => {
    if (!palette) return
    if (!palette.room.enabled) {
      notify('Bu paletin oda tonu kapalı')
      return
    }
    setBusy('room-tone')
    try {
      const blob = renderRoomTone(10, palette)
      const url = URL.createObjectURL(blob)
      const asset = await buildAsset({ name: `${activeId}-oda-tonu.wav`, url, size: blob.size })
      addAsset(asset)
      void putBlob(asset.id, blob)
      notify('Oda tonu eklendi (10 sn)')
    } catch (err) {
      console.warn('Oda tonu eklenemedi', err)
      notify('Oda tonu eklenemedi')
    } finally {
      setBusy(null)
    }
  }, [palette, activeId, addAsset, notify])

  const preview = useCallback(
    (soundName: string) => {
      if (!palette) return
      try {
        previewSound(soundName, palette).catch(() => undefined)
      } catch (err) {
        console.warn('Önizleme başarısız', err)
      }
    },
    [palette],
  )

  return (
    <div className="sfx-panel" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="panel-subhead">
        <span>SFX Paletleri</span>
        <Volume2 size={13} />
      </div>
      <p className="panel-hint">Konuşma altında ~-20 dB çalar. Bir palet seç, sesi önizle veya ekle.</p>

      <div className="palette-grid">
        {paletteNames.map((name) => (
          <button
            key={name}
            type="button"
            className={activeId === name ? 'active' : ''}
            onClick={() => selectPalette(name)}
            title={KILNFRAME_PALETTES[name].music ?? name}
          >
            {PALETTE_LABELS[name] ?? name.replace(/-/g, ' ')}
          </button>
        ))}
      </div>

      {palette ? (
        <>
          <div className="sfx-list">
            {Object.entries(palette.sounds).map(([soundName, sound]) => (
              <div key={soundName} className="sfx-row">
                <button
                  type="button"
                  className="sfx-preview"
                  title="Önizle"
                  onClick={() => preview(soundName)}
                >
                  <Play size={11} />
                </button>
                <div className="sfx-meta">
                  <strong>{soundName.replace(/-/g, ' ')}</strong>
                  <em>{sound.synth}</em>
                </div>
                <button
                  type="button"
                  className="sfx-add"
                  title="Zaman çizelgesine ekle"
                  disabled={busy === soundName}
                  onClick={() => void addSound(soundName)}
                >
                  {busy === soundName ? <Loader2 size={13} className="spin" /> : <Plus size={13} />}
                </button>
              </div>
            ))}
          </div>

          <div className="sfx-footer">
            <Button variant="ghost" onClick={() => void addRoomTone()} disabled={busy === 'room-tone'}>
              <Music size={12} /> Oda tonu (10 sn)
            </Button>
            <span className="sfx-info">
              master {palette.master_db} dB • {Object.keys(palette.sounds).length} ses
            </span>
          </div>
        </>
      ) : (
        <p className="panel-hint">Yukarıdan bir palet seç.</p>
      )}
    </div>
  )
}
