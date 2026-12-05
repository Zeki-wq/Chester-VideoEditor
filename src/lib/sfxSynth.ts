/**
 * Chester SFX Synthesizer — Kilnframe DSP portu (Web Audio API)
 * Lisans: Apache-2.0 (kilnframe) — clean-room TypeScript portu
 * Orijinal: packages/sfx/src/{synths,dsp,constants}.ts
 */

const SAMPLE_RATE = 48000;

function samples(seconds: number): number {
  return Math.round(seconds * SAMPLE_RATE);
}

// ---------- DSP Yardımcıları ----------

function whiteNoise(length: number, rng: () => number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = rng() * 2 - 1;
  return out;
}

function band(input: Float32Array, lo: number, hi: number): Float32Array {
  // Basit FIR band-pass (kilnframe FFT tabanlıydı, burada CPU dostu IIR yaklaşımı)
  // 2nd order Butterworth bandpass approximation
  const out = new Float32Array(input.length);
  const wc1 = 2 * Math.PI * lo / SAMPLE_RATE;
  const wc2 = 2 * Math.PI * hi / SAMPLE_RATE;

  // Simplified: cascade highpass @ lo then lowpass @ hi
  // Highpass
  let hp1 = 0, hp2 = 0;
  const alphaHP = Math.tan(wc1 / 2);
  const a0HP = 1 + alphaHP;
  const a1HP = -2 * Math.cos(wc1) / a0HP;
  const a2HP = (1 - alphaHP) / a0HP;
  const b0HP = 1 / a0HP;
  const b1HP = -2 / a0HP;
  const b2HP = 1 / a0HP;

  const hpOut = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0HP * x + b1HP * hp1 + b2HP * hp2 - a1HP * (hpOut[i - 1] ?? 0) - a2HP * (hpOut[i - 2] ?? 0);
    hpOut[i] = y;
    hp2 = hp1; hp1 = x;
  }

  // Lowpass
  let lp1 = 0, lp2 = 0;
  const alphaLP = Math.tan(wc2 / 2);
  const a0LP = 1 + alphaLP;
  const a1LP = -2 * Math.cos(wc2) / a0LP;
  const a2LP = (1 - alphaLP) / a0LP;
  const b0LP = alphaLP / a0LP;
  const b1LP = 2 * alphaLP / a0LP;
  const b2LP = alphaLP / a0LP;

  for (let i = 0; i < hpOut.length; i++) {
    const x = hpOut[i];
    const y = b0LP * x + b1LP * lp1 + b2LP * lp2 - a1LP * (out[i - 1] ?? 0) - a2LP * (out[i - 2] ?? 0);
    out[i] = y;
    lp2 = lp1; lp1 = x;
  }

  return out;
}

function highpass(input: Float32Array, freq: number): Float32Array {
  const out = new Float32Array(input.length);
  const wc = 2 * Math.PI * freq / SAMPLE_RATE;
  const alpha = Math.tan(wc / 2);
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(wc) / a0;
  const a2 = (1 - alpha) / a0;
  const b0 = 1 / a0;
  const b1 = -2 / a0;
  const b2 = 1 / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

function lowpass(input: Float32Array, freq: number): Float32Array {
  const out = new Float32Array(input.length);
  const wc = 2 * Math.PI * freq / SAMPLE_RATE;
  const alpha = Math.tan(wc / 2);
  const a0 = 1 + alpha;
  const a1 = -2 * Math.cos(wc) / a0;
  const a2 = (1 - alpha) / a0;
  const b0 = alpha / a0;
  const b1 = 2 * alpha / a0;
  const b2 = alpha / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < input.length; i++) {
    const x = input[i];
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

function multiply(a: Float32Array, b: Float32Array): Float32Array {
  const len = Math.min(a.length, b.length);
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = a[i] * b[i];
  return out;
}

function rms(input: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < input.length; i++) sum += input[i] * input[i];
  return Math.sqrt(sum / input.length);
}

function expEnvelope(length: number, decay: number): Float32Array {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / SAMPLE_RATE;
    out[i] = Math.exp(-t / decay);
  }
  return out;
}

function softClip(input: Float32Array, drive = 1.6): Float32Array {
  const out = new Float32Array(input.length);
  const norm = Math.tanh(drive);
  for (let i = 0; i < input.length; i++) {
    out[i] = Math.tanh(input[i] * drive) / norm;
  }
  return out;
}

function normalizePeak(input: Float32Array, target = 0.92): Float32Array {
  let peak = 0;
  for (let i = 0; i < input.length; i++) {
    const a = Math.abs(input[i]);
    if (a > peak) peak = a;
  }
  if (peak < 1e-6) return input;
  const k = target / peak;
  const out = new Float32Array(input.length);
  for (let i = 0; i < input.length; i++) out[i] = input[i] * k;
  return out;
}

function sweptSine(freqFn: (i: number) => number, length: number): Float32Array {
  const out = new Float32Array(length);
  let phase = 0;
  for (let i = 0; i < length; i++) {
    const f = freqFn(i);
    phase += 2 * Math.PI * f / SAMPLE_RATE;
    out[i] = Math.sin(phase);
  }
  return out;
}

// ---------- Synth Parametre Tipi ----------
export interface SynthParams {
  [key: string]: number;
}

type Rng = () => number;
type SynthFn = (params: SynthParams, rng: Rng) => Float32Array;

// ---------- 8 Ana Synth + Room Tone ----------

/** Kilinç/çamur sesi — size parametresi ile frekans kontrolü */
export const thock: SynthFn = (p, rnd) => {
  const size = p.size ?? 1;
  const n = samples(0.28);
  const f0 = 150 / Math.pow(size, 0.4);
  const body = multiply(
    sweptSine((i) => f0 * (1 + 0.8 * Math.exp(-i / SAMPLE_RATE / 0.012)), n),
    expEnvelope(n, 0.045)
  );
  const click = multiply(band(whiteNoise(n, rnd), 500, 2500), expEnvelope(n, 0.006));
  const g = Math.sqrt(size);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = (body[i] * 0.9 + click[i] * 0.35) * g;
  return out;
};

/** Kağıt düşme — parlak noise burst + küçük thock */
export const paper: SynthFn = (_p, rnd) => {
  const n = samples(0.3);
  const x = multiply(band(whiteNoise(n, rnd), 900, 5000), expEnvelope(n, 0.05));
  const fade = samples(0.004);
  for (let i = 0; i < fade; i++) x[i] *= i / fade;
  const th = thock({ size: 0.6 }, rnd);
  for (let i = 0; i < n; i++) x[i] = x[i] * 0.5 + (th[i] ?? 0) * 0.5;
  return x;
};

/** Whoosh — frekans süpürülmesi (lo→hi) */
export const whoosh: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 0.8;
  const lo = p.lo ?? 300;
  const hi = p.hi ?? 2600;
  const peak = p.peak ?? 0.6;
  const n = samples(dur);
  const noise = whiteNoise(n, rnd);
  const a = band(noise, lo, lo * 3);
  const b = band(noise, hi / 3, hi);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const rise = Math.sin((Math.PI * Math.min(1, t / peak)) / 2) ** 2;
    const fall = t > peak ? Math.cos(((Math.PI / 2) * (t - peak)) / (1 - peak)) ** 2 : 1;
    out[i] = (a[i] * (1 - t) + b[i] * t) * rise * fall;
  }
  return out;
};

/** Yumuşak pop — yükselen ton + hızlı envelope */
export const pop: SynthFn = (p) => {
  const f = p.freq ?? 620;
  const n = samples(0.09);
  const tone = sweptSine((i) => f * (1 + (0.5 * i) / SAMPLE_RATE / 0.09), n);
  const env = expEnvelope(n, 0.02);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = tone[i] * env[i] * Math.min(1, i / SAMPLE_RATE / 0.003);
  return out;
};

/** Çift tık — iki hızlı burst */
export const click: SynthFn = (p, rnd) => {
  const gap = p.gap ?? 0.028;
  const count = Math.max(1, Math.round(p.count ?? 2));
  const m = samples(0.008);
  const n = samples(gap * (count - 1) + 0.032);
  const out = new Float32Array(n);
  for (let c = 0; c < count; c++) {
    const burst = multiply(band(whiteNoise(m, rnd), 1800, 6000), expEnvelope(m, 0.0015));
    const off = samples(c * gap);
    for (let i = 0; i < m && off + i < n; i++) out[off + i] += burst[i];
  }
  return out;
};

/** Shimmer — yükselen fifth parıltısı */
export const shimmer: SynthFn = (p) => {
  const dur = p.dur ?? 1;
  const n = samples(dur);
  const f = (i: number) => 520 + 260 * (i / n);
  const a = sweptSine(f, n);
  const b = sweptSine((i) => f(i) * 1.5, n);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = (a[i] + 0.4 * b[i]) * Math.sin((Math.PI * i) / n) ** 1.5 * 0.35;
  }
  return out;
};

/** Çınlama — 3 decaying partial */
export const chime: SynthFn = (p) => {
  const base = p.freq ?? 880;
  const n = samples(0.9);
  const out = new Float32Array(n);
  const partials: [number, number, number][] = [
    [1, 0.6, 0.35],
    [1.5, 0.35, 0.25],
    [2, 0.15, 0.15],
  ];
  for (const [ratio, amp, decay] of partials) {
    const env = expEnvelope(n, decay);
    for (let i = 0; i < n; i++) {
      out[i] += amp * Math.sin((2 * Math.PI * base * ratio * i) / SAMPLE_RATE) * env[i];
    }
  }
  for (let i = 0; i < n; i++) out[i] *= Math.min(1, i / SAMPLE_RATE / 0.004);
  return out;
};

/** Kalem/kürkçü çizgisi — band noise + amplitude flutter */
export const scratch: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 0.4;
  const lo = p.lo ?? 1500;
  const hi = p.hi ?? 6000;
  const n = samples(dur);
  const x = band(whiteNoise(n, rnd), lo, hi);
  const step = samples(0.012);
  let level = 0.5, target = 0.5;
  for (let i = 0; i < n; i++) {
    if (i % step === 0) target = 0.25 + rnd() * 0.75;
    level += (target - level) * 0.01;
    const edge = Math.min(1, i / samples(0.01), (n - 1 - i) / samples(0.03));
    x[i] *= level * edge * 0.6;
  }
  return x;
};

/** Oda tonu — brown noise 30-400Hz, RMS normalize */
export function roomTone(durationS: number, rnd: Rng): Float32Array {
  const n = samples(durationS);
  const w = whiteNoise(n, rnd);
  let acc = 0;
  const brown = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    acc = acc * 0.999 + w[i] * 0.02;
    brown[i] = acc;
  }
  const x = highpass(lowpass(brown, 400), 30);
  const r = rms(x) + 1e-9;
  for (let i = 0; i < n; i++) x[i] /= r;
  return x;
}

// ---------- Chester 3.0 Sinematik & Viral Pro Synth'ler ----------

/** Sinematik Sub-Bass Drop / Boom (110Hz -> 34Hz + sıcak doygunluk) */
export const subDrop: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 1.35;
  const n = samples(dur);
  const fStart = p.startFreq ?? 115;
  const fEnd = p.endFreq ?? 34;
  const body = sweptSine((i) => {
    const t = i / SAMPLE_RATE;
    return fEnd + (fStart - fEnd) * Math.exp(-t / 0.16);
  }, n);
  const harm = sweptSine((i) => {
    const t = i / SAMPLE_RATE;
    return (fEnd + (fStart - fEnd) * Math.exp(-t / 0.16)) * 2;
  }, n);
  const punch = multiply(band(whiteNoise(n, rnd), 80, 900), expEnvelope(n, 0.035));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t / (dur * 0.45));
    out[i] = (body[i] * 0.85 + harm[i] * 0.22) * attack * decay + punch[i] * 0.4;
  }
  return normalizePeak(softClip(out, 1.8), 0.94);
};

/** Gerilim Yükselişi / Riser (Kesim öncesi yükselen harmonik + süpürmeli gürültü) */
export const riser: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 1.6;
  const n = samples(dur);
  const noise = band(whiteNoise(n, rnd), 350, 7500);
  const tone = sweptSine((i) => {
    const u = i / Math.max(1, n - 1);
    return 110 * Math.pow(6.5, u * u);
  }, n);
  const shimmerTone = sweptSine((i) => {
    const u = i / Math.max(1, n - 1);
    return 220 * Math.pow(6.5, u * u);
  }, n);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const env = Math.pow(u, 2.2) * (i > n - samples(0.02) ? (n - i) / samples(0.02) : 1);
    out[i] = (noise[i] * 0.55 + tone[i] * 0.35 + shimmerTone[i] * 0.2) * env;
  }
  return normalizePeak(softClip(out, 1.4), 0.9);
};

/** Fragman Ağır Darbe / Trailer Impact (Sub gövde + metalik transient + kuyruk) */
export const impact: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 1.4;
  const n = samples(dur);
  const sub = multiply(
    sweptSine((i) => 38 + 140 * Math.exp(-(i / SAMPLE_RATE) / 0.028), n),
    expEnvelope(n, 0.38),
  );
  const crack = multiply(band(whiteNoise(n, rnd), 1200, 6500), expEnvelope(n, 0.022));
  const tail = multiply(lowpass(whiteNoise(n, rnd), 900), expEnvelope(n, 0.42));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const atk = Math.min(1, i / samples(0.004));
    out[i] = (sub[i] * 0.8 + crack[i] * 0.65 + tail[i] * 0.45) * atk;
  }
  return normalizePeak(softClip(out, 2.1), 0.95);
};

/** Hızlı Whip Swoosh (Kamera geçişi için keskin stereo hava rüzgarı) */
export const whipWhoosh: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 0.36;
  const n = samples(dur);
  const air = band(whiteNoise(n, rnd), 450, 5200);
  const core = sweptSine((i) => {
    const u = i / Math.max(1, n - 1);
    return 180 + Math.sin(u * Math.PI) * 320;
  }, n);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const bell = Math.pow(Math.sin(u * Math.PI), 1.7);
    out[i] = (air[i] * 0.9 + core[i] * 0.25) * bell;
  }
  return normalizePeak(softClip(out, 1.5), 0.92);
};

/** Gerçekçi DSLR Kamera Deklanşörü (Çift mekanik ayna tıklaması) */
export const shutter: SynthFn = (_p, rnd) => {
  const n = samples(0.24);
  const n1 = band(whiteNoise(n, rnd), 1600, 8200);
  const n2 = band(whiteNoise(n, rnd), 2200, 9000);
  const body = sweptSine((i) => 240 * Math.exp(-(i / SAMPLE_RATE) / 0.015), n);
  const out = new Float32Array(n);
  const secondAt = samples(0.068);
  for (let i = 0; i < n; i++) {
    const t1 = i / SAMPLE_RATE;
    const e1 = Math.exp(-t1 / 0.011);
    const t2 = (i - secondAt) / SAMPLE_RATE;
    const e2 = i >= secondAt ? Math.exp(-t2 / 0.014) : 0;
    out[i] = n1[i] * e1 * 0.9 + body[i] * e1 * 0.4 + n2[i] * e2 * 0.75;
  }
  return normalizePeak(softClip(out, 1.7), 0.92);
};

/** Dijital Glitch Kıvılcım (Hızlı frekans atlamalı siber bozulma) */
export const glitchZap: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 0.34;
  const n = samples(dur);
  const raw = whiteNoise(n, rnd);
  const out = new Float32Array(n);
  let hold = 0;
  let stepLen = 8;
  let freq = 600;
  let phase = 0;
  const block = samples(0.025);
  for (let i = 0; i < n; i++) {
    if (i % block === 0) {
      stepLen = 4 + Math.floor(rnd() * 38);
      freq = 180 + rnd() * 2400;
    }
    if (i % stepLen === 0) hold = raw[i];
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.sin((i / n) * Math.PI);
    out[i] = (hold * 0.55 + Math.sign(Math.sin(phase)) * 0.35) * env;
  }
  return normalizePeak(softClip(out, 1.8), 0.9);
};

/** Kaset / Plak Durdurma (Tape Stop) */
export const tapeStop: SynthFn = (p, rnd) => {
  const dur = p.dur ?? 0.55;
  const n = samples(dur);
  const hiss = band(whiteNoise(n, rnd), 800, 4000);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const freq = Math.max(22, 440 * Math.pow(1 - u, 2.1));
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const fade = u > 0.85 ? (1 - u) / 0.15 : 1;
    out[i] = (Math.sin(phase) * 0.6 + Math.sin(phase * 2) * 0.25 + hiss[i] * 0.15) * fade;
  }
  return normalizePeak(softClip(out, 1.4), 0.9);
};

/** Sihirli Parıltı / Bell Arpeji */
export const magicSparkle: SynthFn = (p) => {
  const dur = p.dur ?? 0.85;
  const n = samples(dur);
  const notes = [880, 1108.73, 1318.51, 1760, 2217.46];
  const out = new Float32Array(n);
  const step = samples(0.065);
  for (let idx = 0; idx < notes.length; idx++) {
    const start = idx * step;
    const f = notes[idx];
    for (let i = start; i < n; i++) {
      const t = (i - start) / SAMPLE_RATE;
      const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.28);
      out[i] += (Math.sin(2 * Math.PI * f * t) * 0.6 + Math.sin(4 * Math.PI * f * t) * 0.25) * env;
    }
  }
  return normalizePeak(out, 0.88);
};

// ---------- Synth Registry ----------
export const SYNTHS: Record<string, SynthFn> = {
  thock,
  paper,
  whoosh,
  pop,
  click,
  shimmer,
  chime,
  scratch,
  subDrop,
  riser,
  impact,
  whipWhoosh,
  shutter,
  glitchZap,
  tapeStop,
  magicSparkle,
  // Room tone registry üzerinden de çağrılabilir (renderRoomTone)
  roomTone: (p, rnd) => roomTone(p.duration ?? p.dur ?? 2, rnd),
};

export const SYNTH_NAMES = Object.keys(SYNTHS) as (keyof typeof SYNTHS)[];

// ---------- Master Renderer ----------
export interface RenderOptions {
  masterGainDb?: number;   // default -20 dB (konuşma altı)
  panSpread?: number;      // 0-1, her cue rastgele pan
  roomEnabled?: boolean;   // room tone ekle
  roomGainDb?: number;     // room tone gain
  seed?: number;           // deterministic rng
}

function float32ToInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const v = Math.max(-1, Math.min(1, input[i]));
    out[i] = v < 0 ? v * 32768 : v * 32767;
  }
  return out;
}

export function renderSfx(
  synthName: string,
  params: SynthParams,
  options: RenderOptions = {}
): { buffer: Float32Array; duration: number; sampleRate: number } {
  const synth = SYNTHS[synthName];
  if (!synth) throw new Error(`Unknown synth: ${synthName}`);

  const seed = options.seed ?? Date.now();
  let rngState = seed;
  const rng = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 0x100000000;
  };

  const raw = synth(params, rng);
  const masterGain = Math.pow(10, (options.masterGainDb ?? -20) / 20);
  const out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw[i] * masterGain;

  return { buffer: out, duration: raw.length / SAMPLE_RATE, sampleRate: SAMPLE_RATE };
}

/** Palette sesini render et (gain_db + master_db + pan) */
export function renderPaletteSound(
  sound: { synth: string; params?: SynthParams; gain_db?: number },
  paletteMasterDb: number,
  panSpread: number,
  seed: number
): { buffer: Float32Array; duration: number } {
  const masterDb = paletteMasterDb + (sound.gain_db ?? 0);
  const result = renderSfx(sound.synth, sound.params ?? {}, {
    masterGainDb: masterDb,
    seed,
  });
  return result;
}

/** WAV dosyası oluştur (16-bit PCM, mono) */
export function encodeWav(buffer: Float32Array, sampleRate = SAMPLE_RATE): ArrayBuffer {
  const data = float32ToInt16(buffer);
  const dataBytes = data.byteLength;
  const header = new ArrayBuffer(44);
  const view = new DataView(header);
  let offset = 0;
  const writeString = (s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(offset++, s.charCodeAt(i)); };
  writeString('RIFF');
  view.setUint32(offset, 36 + dataBytes, true); offset += 4;
  writeString('WAVE');
  writeString('fmt ');
  view.setUint32(offset, 16, true); offset += 4;
  view.setUint16(offset, 1, true); offset += 2; // PCM
  view.setUint16(offset, 1, true); offset += 2; // mono
  view.setUint32(offset, sampleRate, true); offset += 4;
  view.setUint32(offset, sampleRate * 2, true); offset += 4; // byteRate
  view.setUint16(offset, 2, true); offset += 2; // blockAlign
  view.setUint16(offset, 16, true); offset += 2; // bitsPerSample
  writeString('data');
  view.setUint32(offset, dataBytes, true); offset += 4;
  const out = new Uint8Array(44 + dataBytes);
  out.set(new Uint8Array(header), 0);
  out.set(new Uint8Array(data.buffer), 44);
  return out.buffer;
}

/** Blob URL oluştur (önizleme/oynatma için) */
export function createWavBlob(buffer: Float32Array, sampleRate = SAMPLE_RATE): Blob {
  return new Blob([encodeWav(buffer, sampleRate)], { type: 'audio/wav' });
}

/** AudioContext'te doğrudan oynat (preview) */
export async function playBuffer(buffer: Float32Array, sampleRate = SAMPLE_RATE): Promise<void> {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate });
  // Use buffer directly - type assertion needed for AudioBuffer compatibility
  const ab = ctx.createBuffer(1, (buffer as any).length, sampleRate);
  ab.copyToChannel(buffer as any, 0);
  const src = ctx.createBufferSource();
  src.buffer = ab;
  src.connect(ctx.destination);
  src.start(0);
  await new Promise(r => src.onended = r);
  await ctx.close();
}

/** Blob URL ile basit oynatma (chromeless) */
export function playWavBlob(blob: Blob): HTMLAudioElement {
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio.oncanplaythrough = () => {
    audio.play();
    audio.onended = () => {
      URL.revokeObjectURL(url);
    };
  };
  audio.onerror = () => URL.revokeObjectURL(url);
  return audio;
}