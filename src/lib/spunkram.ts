import type { AssetKind } from '../types'
import { bridge } from './media'

/**
 * Spunkram / ATOM demo paketinden gömülen gerçek varlıklar.
 * Dosyalar `public/spunkram` altında durur; üretimde `kurgu-media`
 * protokolü üzerinden okunur, geliştirmede Vite sunucusundan gelir.
 */
export interface SpunkramAsset {
  id: string
  name: string
  file: string
  kind: AssetKind
  group: string
  hint: string
}

export const SPUNKRAM_ASSETS: SpunkramAsset[] = [
  /* ── Overlay videoları ── */
  {
    id: 'spk-bokeh-ll-01',
    name: 'Bokeh LL 01',
    file: 'bokeh-ll-01.mp4',
    kind: 'video',
    group: 'Bokeh',
    hint: 'Yumuşak bokeh ışık overlay’i',
  },
  {
    id: 'spk-bokeh-ll-06',
    name: 'Bokeh LL 06',
    file: 'bokeh-ll-06.mp4',
    kind: 'video',
    group: 'Bokeh',
    hint: 'Sıcak bokeh overlay’i',
  },
  {
    id: 'spk-bokeh-01',
    name: 'Bokeh Geçiş',
    file: 'bokeh-01.mp4',
    kind: 'video',
    group: 'Bokeh',
    hint: 'Bokeh geçiş kaplaması',
  },
  {
    id: 'spk-filmburn-03',
    name: 'Film Burn 03',
    file: 'filmburn-03.mp4',
    kind: 'video',
    group: 'Film Burn',
    hint: 'Gerçek film yanığı overlay’i',
  },
  {
    id: 'spk-glitch-badtv',
    name: 'Glitch Bad TV',
    file: 'glitch-badtv-01.mp4',
    kind: 'video',
    group: 'Glitch',
    hint: 'Bozuk TV paraziti',
  },
  {
    id: 'spk-glitch-vhs',
    name: 'Glitch VHS',
    file: 'glitch-vhs-01.mp4',
    kind: 'video',
    group: 'Glitch',
    hint: 'VHS glitch kaplaması',
  },
  {
    id: 'spk-vhs-overlay-03',
    name: 'VHS Overlay 03',
    file: 'vhs-overlay-03.mp4',
    kind: 'video',
    group: 'VHS',
    hint: 'VHS tarama ve parazit',
  },

  /* ── Ses efektleri ── */
  {
    id: 'spk-sfx-lightleak',
    name: 'Light Leak Bokeh',
    file: 'sfx-lightleak-bokeh.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Işık sızması geçiş sesi',
  },
  {
    id: 'spk-sfx-filmburn',
    name: 'Film Burn SFX',
    file: 'sfx-filmburn-03.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Film yanığı geçiş sesi',
  },
  {
    id: 'spk-sfx-glitch-02',
    name: 'Glitch 02',
    file: 'sfx-glitch-02.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Dijital glitch geçişi',
  },
  {
    id: 'spk-sfx-glitch-06',
    name: 'Glitch 06',
    file: 'sfx-glitch-06.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Ağır glitch geçişi',
  },
  {
    id: 'spk-sfx-glitch-digital',
    name: 'Glitch Digital',
    file: 'sfx-glitch-digital-02.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Dijital veri glitch’i',
  },
  {
    id: 'spk-sfx-glitch-noise',
    name: 'Glitch Noise',
    file: 'sfx-glitch-noise.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Parazit / noise geçişi',
  },
  {
    id: 'spk-sfx-pan-hit',
    name: 'Pan Hit',
    file: 'sfx-pan-hit.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Sert pan vuruşu',
  },
  {
    id: 'spk-sfx-pan-roll',
    name: 'Pan Roll',
    file: 'sfx-pan-roll.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Yuvarlanan pan sesi',
  },
  {
    id: 'spk-sfx-pan-warp-long',
    name: 'Pan Warp Long',
    file: 'sfx-pan-warp-long.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Uzun pan warp',
  },
  {
    id: 'spk-sfx-pan-warp-short',
    name: 'Pan Warp Short',
    file: 'sfx-pan-warp-short.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Kısa pan warp',
  },
  {
    id: 'spk-sfx-zoom-basic',
    name: 'Zoom Basic',
    file: 'sfx-zoom-basic.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Temel zoom geçişi',
  },
  {
    id: 'spk-sfx-zoom-optic',
    name: 'Zoom Optic',
    file: 'sfx-zoom-optic.wav',
    kind: 'audio',
    group: 'Geçiş SFX',
    hint: 'Optik zoom geçişi',
  },
  {
    id: 'spk-sfx-data-01',
    name: 'Data 01',
    file: 'sfx-data-01.wav',
    kind: 'audio',
    group: 'Arayüz SFX',
    hint: 'Veri / arayüz sesi',
  },
  {
    id: 'spk-sfx-data-02',
    name: 'Data 02',
    file: 'sfx-data-02.wav',
    kind: 'audio',
    group: 'Arayüz SFX',
    hint: 'Veri / arayüz sesi 2',
  },
  {
    id: 'spk-sfx-glitch-t2-01',
    name: 'Glitch T2 01',
    file: 'sfx-glitch-t2-01.wav',
    kind: 'audio',
    group: 'Glitch SFX',
    hint: 'Kısa glitch vuruşu',
  },
  {
    id: 'spk-sfx-glitch-t2-02',
    name: 'Glitch T2 02',
    file: 'sfx-glitch-t2-02.wav',
    kind: 'audio',
    group: 'Glitch SFX',
    hint: 'Kısa glitch vuruşu 2',
  },
  {
    id: 'spk-sfx-interface-01',
    name: 'Interface 01',
    file: 'sfx-interface-01.wav',
    kind: 'audio',
    group: 'Arayüz SFX',
    hint: 'Buton / bildirim sesi',
  },
  {
    id: 'spk-sfx-interface-02',
    name: 'Interface 02',
    file: 'sfx-interface-02.wav',
    kind: 'audio',
    group: 'Arayüz SFX',
    hint: 'Buton / bildirim sesi 2',
  },
  {
    id: 'spk-sfx-swoosh-01',
    name: 'Swoosh 01',
    file: 'sfx-swoosh-01.wav',
    kind: 'audio',
    group: 'Swoosh',
    hint: 'Yumuşak swoosh',
  },
  {
    id: 'spk-sfx-swoosh-02',
    name: 'Swoosh 02',
    file: 'sfx-swoosh-02.wav',
    kind: 'audio',
    group: 'Swoosh',
    hint: 'Yumuşak swoosh 2',
  },
]

export function spunkramUrl(file: string): string {
  if (typeof location !== 'undefined' && /^https?:/.test(location.protocol)) {
    return `${import.meta.env.BASE_URL}spunkram/${file}`
  }
  if (bridge?.bundledMediaUrl) return bridge.bundledMediaUrl(`spunkram/${file}`)
  return new URL(`spunkram/${file}`, document.baseURI).href
}

export function spunkramGroups(): Array<{ group: string; items: SpunkramAsset[] }> {
  const order: string[] = []
  const bucket = new Map<string, SpunkramAsset[]>()
  for (const item of SPUNKRAM_ASSETS) {
    if (!bucket.has(item.group)) {
      bucket.set(item.group, [])
      order.push(item.group)
    }
    bucket.get(item.group)!.push(item)
  }
  return order.map((group) => ({ group, items: bucket.get(group)! }))
}
