import type { TransitionKind } from '../types'

export interface TransitionDef {
  kind: TransitionKind
  label: string
  hint: string
  category: string
  sfxFile?: string
}

export const TRANSITIONS: TransitionDef[] = [
  /* ── Temel ── */
  { kind: 'none', label: 'Yok', hint: 'Geçiş yok', category: 'Temel' },
  { kind: 'fade', label: 'Cross Dissolve', hint: 'Yumuşak sinematik erime', category: 'Temel' },
  { kind: 'flashBlack', label: 'Siyaha Karar', hint: 'Siyahtan geçerek bağlar', category: 'Temel' },
  { kind: 'flashWhite', label: 'Beyaza Parla', hint: 'Keskin pozlama flaşı', category: 'Temel', sfxFile: 'sfx-swoosh-02.wav' },
  { kind: 'lumaFade', label: 'Luma Erime', hint: 'Parlaklık maskeli geçiş', category: 'Temel', sfxFile: 'sfx-swoosh-01.wav' },

  /* ── Kamera ── */
  { kind: 'whipLeft', label: 'Whip Sol', hint: 'Hızlı sola kamera savurma', category: 'Kamera', sfxFile: 'sfx-pan-hit.wav' },
  { kind: 'whipRight', label: 'Whip Sağ', hint: 'Hızlı sağa kamera savurma', category: 'Kamera', sfxFile: 'sfx-pan-hit.wav' },
  { kind: 'whipUp', label: 'Whip Yukarı', hint: 'Hızlı yukarı savurma', category: 'Kamera', sfxFile: 'sfx-pan-warp-short.wav' },
  { kind: 'whipDown', label: 'Whip Aşağı', hint: 'Hızlı aşağı savurma', category: 'Kamera', sfxFile: 'sfx-pan-warp-short.wav' },
  { kind: 'zoomIn', label: 'Optik Zoom İn', hint: 'Radial blur ile yakınlaşma', category: 'Kamera', sfxFile: 'sfx-zoom-optic.wav' },
  { kind: 'zoomOut', label: 'Optik Zoom Out', hint: 'Radial blur ile uzaklaşma', category: 'Kamera', sfxFile: 'sfx-zoom-basic.wav' },
  { kind: 'whipZoom', label: 'Whip Zoom Punch', hint: 'Hızlı zoom-through + RGB', category: 'Kamera', sfxFile: 'sfx-zoom-optic.wav' },
  { kind: 'shakeCut', label: 'Darbe Sarsıntısı', hint: 'Kesimde şok sarsıntı + zoom', category: 'Kamera', sfxFile: 'sfx-pan-hit.wav' },
  { kind: 'cameraBlur', label: 'Kamera Bokeh Odak', hint: '16-tap dairesel odak geçişi', category: 'Kamera', sfxFile: 'sfx-swoosh-01.wav' },
  { kind: 'spinCW', label: 'Spin Saat Yönü', hint: 'Saat yönünde dönüş blur', category: 'Kamera', sfxFile: 'sfx-pan-roll.wav' },
  { kind: 'spinCCW', label: 'Spin Ters Yön', hint: 'Ters yönde dönüş blur', category: 'Kamera', sfxFile: 'sfx-pan-roll.wav' },

  /* ── Işık & Film ── */
  { kind: 'filmBurn', label: '35mm Film Burn', hint: 'Sıcak film pozlama yanığı', category: 'Işık & Film', sfxFile: 'sfx-filmburn-03.wav' },
  { kind: 'burnFlash', label: 'Sıcak Enstantane Flaş', hint: 'Kehribar halation flaş kesimi', category: 'Işık & Film', sfxFile: 'sfx-swoosh-02.wav' },
  { kind: 'lightLeak', label: 'Işık Sızıntısı', hint: 'Organik lens ışık sızıntısı', category: 'Işık & Film', sfxFile: 'sfx-lightleak-bokeh.wav' },
  { kind: 'lightLeakWarm', label: 'Sıcak Sızıntı', hint: 'Altın tonlu ışık sızıntısı', category: 'Işık & Film', sfxFile: 'sfx-filmburn-03.wav' },
  { kind: 'lightLeakCool', label: 'Soğuk Sızıntı', hint: 'Serin tonlu ışık sızıntısı', category: 'Işık & Film', sfxFile: 'sfx-lightleak-bokeh.wav' },

  /* ── Dijital ── */
  { kind: 'glitchCut', label: 'Glitch Kesme', hint: 'Yatay dilimli dijital glitch', category: 'Dijital', sfxFile: 'sfx-glitch-02.wav' },
  { kind: 'glitchRGB', label: 'RGB Ayrışma', hint: 'Renk kanalı kayma geçişi', category: 'Dijital', sfxFile: 'sfx-glitch-digital-02.wav' },
  { kind: 'prism', label: 'Lens Prizma', hint: 'Prizmatik kırılma geçişi', category: 'Dijital', sfxFile: 'sfx-glitch-06.wav' },
  { kind: 'waveWarp', label: 'Sıvı Dalga (Wave)', hint: 'Akışkan lens dalga geçişi', category: 'Dijital', sfxFile: 'sfx-pan-warp-short.wav' },
  { kind: 'dissolvePixel', label: 'Piksel Çözülme', hint: 'Mozaik piksel geçişi', category: 'Dijital', sfxFile: 'sfx-data-01.wav' },

  /* ── Silme ── */
  { kind: 'wipeLeft', label: 'Soldan Sil', hint: 'Yumuşak soldan silme', category: 'Silme', sfxFile: 'sfx-swoosh-01.wav' },
  { kind: 'wipeRight', label: 'Sağdan Sil', hint: 'Yumuşak sağdan silme', category: 'Silme', sfxFile: 'sfx-swoosh-01.wav' },
  { kind: 'wipeUp', label: 'Yukarı Sil', hint: 'Yumuşak yukarı silme', category: 'Silme', sfxFile: 'sfx-swoosh-02.wav' },
  { kind: 'wipeDown', label: 'Aşağı Sil', hint: 'Yumuşak aşağı silme', category: 'Silme', sfxFile: 'sfx-swoosh-02.wav' },
  { kind: 'splitCurtain', label: 'Işıklı Perde Aç', hint: 'İki yana parlayarak açılır', category: 'Silme', sfxFile: 'sfx-swoosh-01.wav' },
  { kind: 'circle', label: 'İris Daire', hint: 'Dairesel iris açılımı', category: 'Silme', sfxFile: 'sfx-interface-01.wav' },
]

export const TRANSITION_CATEGORIES: string[] = Array.from(new Set(TRANSITIONS.map((t) => t.category)))
