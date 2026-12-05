/**
 * Chester SFX Palette — Kilnframe sfx.json şeması + validasyon + yükleyici
 * Lisans: Apache-2.0 (kilnframe) — clean-room TypeScript portu
 * Orijinal: packages/sfx/src/palette.ts
 */

import { SYNTHS, SynthParams, renderPaletteSound, createWavBlob, playWavBlob, renderSfx } from './sfxSynth';

// ---------- Tipler ----------

export interface PaletteSound {
  synth: string;
  params?: SynthParams;
  /** Trim added on top of each cue's own gain (dB) */
  gain_db?: number;
}

export interface SfxPalette {
  version: 1;
  /** Master trim for all effects; about -20 LU under speech */
  master_db: number;
  /** Stereo spread: each cue gets a seeded pan in [-pan, pan] */
  pan: number;
  room: { enabled: boolean; db: number };
  sounds: Record<string, PaletteSound>;
  /** Story mode: a short English brief for the music bed */
  music?: string;
}

// ---------- Validasyon ----------

export class PaletteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaletteError';
  }
}

/** Validates a parsed sfx.json without extra dependencies */
export function parsePalette(data: unknown, source = 'sfx.json'): SfxPalette {
  const fail = (msg: string): never => {
    throw new PaletteError(`${source}: ${msg}`);
  };

  if (typeof data !== 'object' || data === null) fail('must be a JSON object');
  const d = data as Record<string, unknown>;

  if (d.version !== 1) fail('"version" must be 1');
  if (typeof d.master_db !== 'number' || d.master_db > 0) fail('"master_db" must be a number <= 0');
  if (typeof d.pan !== 'number' || d.pan < 0 || d.pan > 1) fail('"pan" must be between 0 and 1');

  const room = d.room as Record<string, unknown> | undefined;
  if (!room || typeof room.enabled !== 'boolean' || typeof room.db !== 'number') {
    fail('"room" must be { "enabled": boolean, "db": number }');
  }

  const sounds = d.sounds as Record<string, unknown>;
  if (!sounds || typeof sounds !== 'object' || Object.keys(sounds).length === 0) {
    fail('"sounds" must list at least one sound');
  }

  for (const [name, s] of Object.entries(sounds as Record<string, unknown>)) {
    const sound = s as Record<string, unknown>;
    if (typeof sound.synth !== 'string' || !(sound.synth in SYNTHS)) {
      fail(`sound "${name}" uses unknown synth "${String(sound.synth)}". Available: ${Object.keys(SYNTHS).join(', ')}`);
    }
    if (sound.params !== undefined) {
      if (typeof sound.params !== 'object' || sound.params === null) {
        fail(`sound "${name}": "params" must be an object`);
      }
      for (const [k, v] of Object.entries(sound.params as Record<string, unknown>)) {
        if (typeof v !== 'number') fail(`sound "${name}": param "${k}" must be a number`);
      }
    }
    if (sound.gain_db !== undefined && typeof sound.gain_db !== 'number') {
      fail(`sound "${name}": "gain_db" must be a number`);
    }
  }

  if (d.music !== undefined && typeof d.music !== 'string') fail('"music" must be a string');

  return d as unknown as SfxPalette;
}

// ---------- Kilnframe 11 Stili için Varsayılan Paletler ----------

/** Kilnframe stil paletleri (sfx.json içeriği) */
export const KILNFRAME_PALETTES: Record<string, SfxPalette> = {
  'sinematik-pro': {
    version: 1,
    master_db: -4,
    pan: 0.25,
    room: { enabled: true, db: -28 },
    sounds: {
      'Bass Drop (Boom)': { synth: 'subDrop', params: { dur: 1.35 }, gain_db: 0 },
      'Fragman Darbesi': { synth: 'impact', params: { dur: 1.4 }, gain_db: 0 },
      'Gerilim Yükselişi': { synth: 'riser', params: { dur: 1.6 }, gain_db: -2 },
      'Hızlı Whip Swoosh': { synth: 'whipWhoosh', params: { dur: 0.36 }, gain_db: -1 },
      'Kaset Duruşu (Tape)': { synth: 'tapeStop', params: { dur: 0.55 }, gain_db: -2 },
    },
    music: 'Sinematik kurgu, fragman ve geçiş vurguları için yüksek kaliteli katmanlı sesler',
  },
  'sosyal-medya-viral': {
    version: 1,
    master_db: -5,
    pan: 0.35,
    room: { enabled: false, db: -36 },
    sounds: {
      'DSLR Deklanşör': { synth: 'shutter', gain_db: 0 },
      'Glitch Kıvılcım': { synth: 'glitchZap', params: { dur: 0.34 }, gain_db: -1 },
      'Sihirli Parıltı': { synth: 'magicSparkle', params: { dur: 0.85 }, gain_db: -2 },
      'Keskin Swoosh': { synth: 'whipWhoosh', params: { dur: 0.28 }, gain_db: 0 },
      'Pop Vurgu': { synth: 'pop', params: { freq: 640 }, gain_db: 4 },
    },
    music: 'Reels, Shorts ve TikTok kurguları için enerjik viral ses efektleri',
  },
  'navy-clay': {
    version: 1,
    master_db: -22,
    pan: 0.3,
    room: { enabled: true, db: -35 },
    sounds: {
      'thock-main': { synth: 'thock', params: { size: 1.2 }, gain_db: -3 },
      'thock-small': { synth: 'thock', params: { size: 0.6 }, gain_db: -6 },
      'paper-rustle': { synth: 'paper', gain_db: -4 },
      'whoosh-slow': { synth: 'whoosh', params: { dur: 1.2, lo: 200, hi: 1800 }, gain_db: -5 },
      'chime-soft': { synth: 'chime', params: { freq: 660 }, gain_db: -8 },
    },
    music: 'Low navy clay ambience, warm muted tones, slow tempo, subtle texture',
  },
  'flat-infographic': {
    version: 1,
    master_db: -20,
    pan: 0.4,
    room: { enabled: false, db: -40 },
    sounds: {
      'pop-data': { synth: 'pop', params: { freq: 720 }, gain_db: -2 },
      'click-ui': { synth: 'click', params: { gap: 0.02, count: 2 }, gain_db: -4 },
      'whoosh-transition': { synth: 'whoosh', params: { dur: 0.6, lo: 400, hi: 3000 }, gain_db: -3 },
      'shimmer-highlight': { synth: 'shimmer', params: { dur: 0.8 }, gain_db: -6 },
    },
    music: 'Clean electronic, minimal pulses, steady rhythm, corporate feel',
  },
  'kinetic-typography': {
    version: 1,
    master_db: -18,
    pan: 0.5,
    room: { enabled: false, db: -40 },
    sounds: {
      'pop-punch': { synth: 'pop', params: { freq: 580 }, gain_db: 0 },
      'click-double': { synth: 'click', params: { gap: 0.015, count: 3 }, gain_db: -2 },
      'whoosh-fast': { synth: 'whoosh', params: { dur: 0.4, lo: 600, hi: 4000, peak: 0.4 }, gain_db: -1 },
      'scratch-text': { synth: 'scratch', params: { dur: 0.2, lo: 2000, hi: 7000 }, gain_db: -4 },
    },
    music: 'High energy, percussive, syncopated, driving tempo',
  },
  'whiteboard': {
    version: 1,
    master_db: -24,
    pan: 0.2,
    room: { enabled: true, db: -30 },
    sounds: {
      'scratch-pen': { synth: 'scratch', params: { dur: 0.5, lo: 1000, hi: 5000 }, gain_db: -2 },
      'paper-flip': { synth: 'paper', gain_db: -5 },
      'thock-marker': { synth: 'thock', params: { size: 0.8 }, gain_db: -4 },
      'pop-dot': { synth: 'pop', params: { freq: 880 }, gain_db: -6 },
    },
    music: 'Gentle acoustic, pencil-on-paper texture, slow thoughtful pace',
  },
  'paper-cut': {
    version: 1,
    master_db: -20,
    pan: 0.35,
    room: { enabled: true, db: -32 },
    sounds: {
      'paper-layer': { synth: 'paper', gain_db: -1 },
      'whoosh-layer': { synth: 'whoosh', params: { dur: 0.7, lo: 300, hi: 2000 }, gain_db: -3 },
      'click-snip': { synth: 'click', params: { gap: 0.01, count: 1 }, gain_db: -2 },
      'thock-settle': { synth: 'thock', params: { size: 1.5 }, gain_db: -5 },
    },
    music: 'Organic, layered textures, soft percussion, natural reverb',
  },
  'halftone-collage': {
    version: 1,
    master_db: -19,
    pan: 0.45,
    room: { enabled: false, db: -40 },
    sounds: {
      'pop-half': { synth: 'pop', params: { freq: 660 }, gain_db: -1 },
      'click-tape': { synth: 'click', params: { gap: 0.03, count: 2 }, gain_db: -3 },
      'whoosh-tear': { synth: 'whoosh', params: { dur: 0.5, lo: 500, hi: 3500 }, gain_db: -2 },
      'scratch-rough': { synth: 'scratch', params: { dur: 0.3, lo: 1500, hi: 6000 }, gain_db: -4 },
    },
    music: 'Vintage radio, halftone rhythm, lo-fi warmth, tape saturation',
  },
  'retro-risograph': {
    version: 1,
    master_db: -21,
    pan: 0.3,
    room: { enabled: true, db: -35 },
    sounds: {
      'thock-drum': { synth: 'thock', params: { size: 1.3 }, gain_db: -2 },
      'paper-feed': { synth: 'paper', gain_db: -4 },
      'click-mech': { synth: 'click', params: { gap: 0.025, count: 2 }, gain_db: -3 },
      'shimmer-ink': { synth: 'shimmer', params: { dur: 1 }, gain_db: -6 },
    },
    music: 'Analog synth, risograph rhythm, warm drift, 80s underground',
  },
  'glass-interface': {
    version: 1,
    master_db: -23,
    pan: 0.25,
    room: { enabled: false, db: -40 },
    sounds: {
      'pop-glass': { synth: 'pop', params: { freq: 1200 }, gain_db: -1 },
      'shimmer-pane': { synth: 'shimmer', params: { dur: 1.2 }, gain_db: -3 },
      'click-touch': { synth: 'click', params: { gap: 0.018, count: 1 }, gain_db: -4 },
      'whoosh-swipe': { synth: 'whoosh', params: { dur: 0.3, lo: 800, hi: 5000 }, gain_db: -2 },
    },
    music: 'Glassy pads, crystalline textures, slow evolution, spatial',
  },
  'technical-drawing': {
    version: 1,
    master_db: -22,
    pan: 0.2,
    room: { enabled: true, db: -38 },
    sounds: {
      'scratch-pencil': { synth: 'scratch', params: { dur: 0.4, lo: 2000, hi: 6000 }, gain_db: -2 },
      'click-snap': { synth: 'click', params: { gap: 0.015, count: 1 }, gain_db: -3 },
      'thock-ruler': { synth: 'thock', params: { size: 0.7 }, gain_db: -5 },
      'whoosh-line': { synth: 'whoosh', params: { dur: 0.6, lo: 400, hi: 2500 }, gain_db: -4 },
    },
    music: 'Precise, metronomic, minimal clicks, blueprint atmosphere',
  },
  'editorial-newspaper': {
    version: 1,
    master_db: -20,
    pan: 0.4,
    room: { enabled: true, db: -30 },
    sounds: {
      'paper-rustle': { synth: 'paper', gain_db: 0 },
      'thock-press': { synth: 'thock', params: { size: 1.4 }, gain_db: -2 },
      'click-type': { synth: 'click', params: { gap: 0.02, count: 4 }, gain_db: -3 },
      'whoosh-fold': { synth: 'whoosh', params: { dur: 0.8, lo: 250, hi: 1500 }, gain_db: -4 },
    },
    music: 'Newsroom bustle, typewriter rhythm, paper texture, urgent pace',
  },
  'isometric': {
    version: 1,
    master_db: -21,
    pan: 0.35,
    room: { enabled: false, db: -40 },
    sounds: {
      'pop-block': { synth: 'pop', params: { freq: 520 }, gain_db: -1 },
      'click-grid': { synth: 'click', params: { gap: 0.02, count: 2 }, gain_db: -3 },
      'whoosh-axis': { synth: 'whoosh', params: { dur: 0.5, lo: 450, hi: 2800 }, gain_db: -2 },
      'chime-corner': { synth: 'chime', params: { freq: 760 }, gain_db: -5 },
    },
    music: 'Geometric, grid-aligned pulses, isometric perspective, steady',
  },
};

// ---------- Yükleyici / Yardımcılar ----------

let currentPalette: SfxPalette | null = null;
let currentPaletteName: string | null = null;

/** Palet yükle (isim veya nesne) */
export function loadPalette(input: string | SfxPalette): SfxPalette {
  if (typeof input === 'string') {
    const palette = KILNFRAME_PALETTES[input];
    if (!palette) throw new PaletteError(`Unknown palette: ${input}`);
    currentPalette = palette;
    currentPaletteName = input;
    return palette;
  }
  const parsed = parsePalette(input, 'inline');
  currentPalette = parsed;
  currentPaletteName = 'custom';
  return parsed;
}

/** Mevcut palet */
export function getCurrentPalette(): SfxPalette | null {
  return currentPalette;
}

/** Mevcut palet ismi */
export function getCurrentPaletteName(): string | null {
  return currentPaletteName;
}

/** Tüm palet isimleri */
export function getPaletteNames(): string[] {
  return Object.keys(KILNFRAME_PALETTES);
}

/** Ses önizle (blob URL ile) */
export async function previewSound(soundName: string, palette?: SfxPalette): Promise<HTMLAudioElement> {
  const p = palette ?? currentPalette;
  if (!p) throw new PaletteError('No palette loaded');
  const sound = p.sounds[soundName];
  if (!sound) throw new PaletteError(`Sound not found: ${soundName}`);

  const result = renderPaletteSound(sound, p.master_db, p.pan, Date.now());
  const blob = createWavBlob(result.buffer);
  return playWavBlob(blob);
}

/** Tüm sesleri render et (zip için) */
export async function renderAllSounds(palette?: SfxPalette): Promise<Record<string, Blob>> {
  const p = palette ?? currentPalette;
  if (!p) throw new PaletteError('No palette loaded');

  const out: Record<string, Blob> = {};
  for (const [name, sound] of Object.entries(p.sounds)) {
    const result = renderPaletteSound(sound, p.master_db, p.pan, Date.now());
    out[name] = createWavBlob(result.buffer);
  }
  return out;
}

/** Room tone render et */
export function renderRoomTone(durationS: number, palette?: SfxPalette): Blob {
  const p = palette ?? currentPalette;
  if (!p || !p.room.enabled) throw new PaletteError('Room tone not enabled');

  const { buffer } = renderSfx('roomTone', { duration: durationS }, {
    masterGainDb: p.master_db + p.room.db,
    seed: Date.now(),
  });  return createWavBlob(buffer);
}