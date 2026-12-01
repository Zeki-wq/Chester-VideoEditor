import { useState, useCallback, useMemo } from 'react'
import { Film, Music, Loader2, Play, Plus, Volume2, VolumeX } from 'lucide-react'
import { useEditor } from '../../store'
import { KILNFRAME_PALETTES, getPaletteNames, loadPalette, getCurrentPalette, previewSound, type SfxPalette, type PaletteSound } from '../../lib/sfxPalette'
import { buildAsset } from '../../lib/media'
import { Button } from '../ui'

const PALETTE_CATEGORIES: Record<string, string[]> = {
  'Geçiş SFX': ['navy-clay', 'flat-infographic', 'kinetic-typography', 'whiteboard', 'paper-cut', 'halftone-collage', 'retro-risograph', 'glass-interface', 'technical-drawing', 'editorial-newspaper', 'isometric'],
  'Arayüz SFX': ['flat-infographic', 'glass-interface', 'technical-drawing', 'isometric'],
  'Glitch SFX': ['halftone-collage', 'retro-risograph', 'kinetic-typography'],
  'Swoosh / Whoosh': ['navy-clay', 'kinetic-typography', 'whiteboard', 'paper-cut', 'flat-infographic', 'glass-interface'],
}

export function SFXPalettePanel() {
  const [activeCategory, setActiveCategory] = useState('Geçiş SFX')
  const [previewing, setPreviewing] = useState<string | null>(null)
  const [loadingPalette, setLoadingPalette] = useState<string | null>(null)
  const [activePalette, setActivePalette] = useState<string | null>(null)
  const addAsset = useEditor(s => s.addAsset)
  const updateClip = useEditor(s => s.updateClip)

  const paletteNames = useMemo(() => getPaletteNames(), [])
  const categories = useMemo(() => Object.keys(PALETTE_CATEGORIES), [])

  const loadAndSelectPalette = useCallback(async (name: string) => {
    setLoadingPalette(name)
    try {
      loadPalette(name)
      setActivePalette(name)
    } finally {
      setLoadingPalette(null)
    }
  }, [])

  const handleAddSound = useCallback(async (palette: SfxPalette, sound: PaletteSound, soundName: string) => {
    setPreviewing(soundName)
    try {
      const result = await previewSound(soundName, palette)
      // Wait a bit for the sound to start, then create asset
      await new Promise(r => setTimeout(r, 100))
      
      // Create a temporary blob URL for the asset
      const audioSrc = result.src
      const audioEl = audioSrc && typeof audioSrc === 'object' && 'play' in audioSrc ? audioSrc as HTMLAudioElement : null
      const blobUrl = audioEl ? URL.createObjectURL(await fetch(audioEl.src).then(r => r.blob())) : URL.createObjectURL(new Blob())
      const asset = await buildAsset({ 
        name: `${palette.sounds[soundName]?.synth || soundName}.wav`, 
        url: blobUrl 
      })
      addAsset(asset)
      
      // Set volume for audio clips
      const state = useEditor.getState()
      const clip = state.project.clips.at(-1)
      if (clip) {
        updateClip(clip.id, { volume: 0.8 }, false)
      }
    } catch (err) {
      console.error('SFX add failed:', err)
      useEditor.getState().notify('SFX eklenemedi')
    } finally {
      setPreviewing(null)
    }
  }, [addAsset, updateClip])

  const currentPalette = useMemo(() => {
    if (activePalette) return KILNFRAME_PALETTES[activePalette]
    return null
  }, [activePalette])

  return (
    <div className="panel-body" style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Category Tabs */}
      <div className="transition-categories" role="tablist">
        {categories.map(cat => (
          <button
            key={cat}
            role="tab"
            aria-selected={activeCategory === cat}
            className={activeCategory === cat ? 'active' : ''}
            onClick={() => setActiveCategory(cat)}
            type="button"
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Palette Selector */}
      <div style={{ marginBottom: 8 }}>
        <label style={{ fontSize: 10, color: 'var(--muted)', marginBottom: 4, display: 'block' }}>Palet Seç</label>
        <select
          value={activePalette || ''}
          onChange={e => loadAndSelectPalette(e.target.value)}
          disabled={!!loadingPalette}
          style={{
            width: '100%',
            padding: '6px 8px',
            fontSize: 11,
            background: 'var(--panel2)',
            border: '1px solid var(--line)',
            borderRadius: 5,
            color: 'var(--text)',
          }}
        >
          <option value="">— Palet seçin —</option>
          {paletteNames.map(name => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        {loadingPalette && <span style={{ fontSize: 9, color: 'var(--accent)' }}>Yükleniyor...</span>}
      </div>

      {/* Sounds Grid */}
      <div className="sfx-list" style={{ flex: 1, overflow: 'auto' }}>
        {currentPalette ? (
          Object.entries(currentPalette.sounds).map(([soundName, sound]) => (
            <SFXSoundItem
              key={soundName}
              name={soundName}
              sound={sound}
              palette={currentPalette}
              isPreviewing={previewing === soundName}
              onPreview={() => previewSound(soundName, currentPalette).then(a => { setPreviewing(soundName); a.play(); setTimeout(() => setPreviewing(null), 2000) })}
              onAdd={() => handleAddSound(currentPalette, sound, soundName)}
            />
          ))
        ) : (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--muted)', fontSize: 11 }}>
            Bir palet seçin veya "Geçiş SFX" kategorisinden bir stil seçin.
          </div>
        )}
      </div>

      {/* Current Palette Info */}
      {currentPalette && (
        <div style={{ padding: 8, borderTop: '1px solid var(--line)', fontSize: 9, color: 'var(--muted)' }}>
          <strong>{activePalette || 'Bilinmeyen Palet'}</strong> — {Object.keys(currentPalette.sounds).length} ses
          {currentPalette.music && <span> • Müzik: {currentPalette.music.slice(0, 50)}...</span>}
        </div>
      )}
    </div>
  )
}

function SFXSoundItem({ name, sound, palette, isPreviewing, onPreview, onAdd }: {
  name: string
  sound: PaletteSound
  palette: SfxPalette
  isPreviewing: boolean
  onPreview: () => void
  onAdd: () => void
}) {
  const isAudio = true // Tüm SFX ses
  const synthLabel = sound.synth

  return (
    <button
      type="button"
      className="spunkram-item audio"
      disabled={isPreviewing}
      onClick={onAdd}
      title={`${name} — ${synthLabel}${sound.params ? ` (${Object.keys(sound.params).join(', ')})` : ''}`}
    >
      <Music size={13} />
      <span style={{ flex: 1, textTransform: 'capitalize' }}>{name.replace(/-/g, ' ')}</span>
      {isPreviewing ? (
        <Loader2 size={13} className="spin" />
      ) : (
        <>
          <button type="button" className="icon-btn" onClick={e => { e.stopPropagation(); onPreview() }} title="Önizle">
            <Play size={12} />
          </button>
          <Plus size={13} />
        </>
      )}
    </button>
  )
}

// Helper icon button style
const style = document.createElement('style')
style.textContent = `
  .icon-btn {
    background: none; border: none; padding: 2px; cursor: pointer; color: var(--muted);
    display: inline-flex; align-items: center; justify-content: center;
  }
  .icon-btn:hover { color: var(--accent); }
`
if (!document.querySelector('#sfx-panel-styles')) {
  style.id = 'sfx-panel-styles'
  document.head.appendChild(style)
}