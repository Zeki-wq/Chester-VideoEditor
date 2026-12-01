/**
 * Chester Silence Detector — Ambar RMS tabanlı sessizlik tespiti + filler word detection
 * Clean-room implementation (matematiksel algoritma, patentlenemez)
 * Orijinal: Robelob/Ambar js/core/audio-analyzer.js
 */

export interface SilenceRange {
  startMs: number;
  endMs: number;
  durationMs: number;
  type: 'silence' | 'filler';
}

export interface SilenceDetectorOptions {
  /** Sessizlik eşiği (dB) — default: -40 */
  thresholdDb?: number;
  /** Frame boyutu (ms) — default: 10 */
  frameMs?: number;
  /** Minimum sessizlik süresi (ms) — default: 1200 */
  minSilenceMs?: number;
  /** Padding (ms) — kesme noktalarına soluk alanı — default: 150 */
  paddingMs?: number;
  /** Clip başlangıç ofseti (ms) — timeline konumuna çevirmek için */
  clipStartMs?: number;
}

const DEFAULT_OPTIONS: Required<SilenceDetectorOptions> = {
  thresholdDb: -40,
  frameMs: 10,
  minSilenceMs: 1200,
  paddingMs: 150,
  clipStartMs: 0,
};

/**
 * AudioBuffer'dan (veya Float32Array'den) sessizlik aralıklarını tespit et
 */
export function detectSilences(
  audioData: Float32Array | AudioBuffer,
  options: SilenceDetectorOptions = {}
): SilenceRange[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // AudioBuffer -> Float32Array (mono, ilk kanal)
  let samples: Float32Array;
  let sampleRate: number;

  if (audioData instanceof AudioBuffer) {
    sampleRate = audioData.sampleRate;
    samples = audioData.getChannelData(0);
  } else {
    // Float32Array girildiyse sample rate varsayılan 48k
    sampleRate = 48000;
    samples = audioData;
  }

  const frameSamples = Math.floor(sampleRate * opts.frameMs / 1000);
  const thresholdLinear = Math.pow(10, opts.thresholdDb / 20);

  const ranges: SilenceRange[] = [];
  let silenceStart: number | null = null;

  // İlk frame kontrolü
  if (frameSamples > 0 && samples.length >= frameSamples) {
    let firstSumSq = 0;
    for (let j = 0; j < frameSamples; j++) firstSumSq += samples[j] * samples[j];
    if (Math.sqrt(firstSumSq / frameSamples) < thresholdLinear) silenceStart = 0;
  }

  for (let i = 0; i < samples.length; i += frameSamples) {
    const frame = samples.subarray(i, i + frameSamples);
    let sumSq = 0;
    for (let j = 0; j < frame.length; j++) sumSq += frame[j] * frame[j];
    const rms = Math.sqrt(sumSq / frame.length);
    const timeMs = (i / sampleRate) * 1000;

    if (rms < thresholdLinear && silenceStart === null) {
      silenceStart = timeMs;
    } else if (rms >= thresholdLinear && silenceStart !== null) {
      if (timeMs - silenceStart >= opts.minSilenceMs) {
        ranges.push({
          startMs: silenceStart,
          endMs: timeMs,
          durationMs: timeMs - silenceStart,
          type: 'silence',
        });
      }
      silenceStart = null;
    }
  }

  // Sessizlik clip sonunda bitiyorsa
  if (silenceStart !== null) {
    const endMs = (samples.length / sampleRate) * 1000;
    if (endMs - silenceStart >= opts.minSilenceMs) {
      ranges.push({
        startMs: silenceStart,
        endMs,
        durationMs: endMs - silenceStart,
        type: 'silence',
      });
    }
  }

  // Padding uygula (clip sınırlarına padding YOK)
  const totalDurationMs = (samples.length / sampleRate) * 1000;
  const padded = ranges.map(r => {
    const atClipStart = r.startMs === 0;
    const atClipEnd = Math.abs(r.endMs - totalDurationMs) < 50;
    return {
      ...r,
      startMs: atClipStart ? r.startMs : r.startMs + opts.paddingMs,
      endMs: atClipEnd ? r.endMs : r.endMs - opts.paddingMs,
    };
  }).filter(r => r.endMs - r.startMs > 300); // 300ms altı at

  // Clip ofseti ekle (timeline konumu)
  if (opts.clipStartMs) {
    return padded.map(r => ({
      ...r,
      startMs: r.startMs + opts.clipStartMs!,
      endMs: r.endMs + opts.clipStartMs!,
    }));
  }

  return padded;
}

/** Sessizlik aralıklarını tersine çevir → konuşma segmentleri (Whisper'a gönderilecek) */
export function invertToSpeech(silences: SilenceRange[], totalDurationMs: number): SilenceRange[] {
  const speech: SilenceRange[] = [];
  let cursor = 0;
  for (const s of silences) {
    if (s.startMs > cursor) {
      speech.push({ startMs: cursor, endMs: s.startMs, durationMs: s.startMs - cursor, type: 'silence' });
    }
    cursor = s.endMs;
  }
  if (cursor < totalDurationMs) {
    speech.push({ startMs: cursor, endMs: totalDurationMs, durationMs: totalDurationMs - cursor, type: 'silence' });
  }
  return speech;
}

// ---------- Filler Word Detection ----------

const FILLER_SINGLE = [
  'um', 'uh', 'uhh', 'umm', 'hmm', 'like', 'so',
  'basically', 'honestly', 'literally', 'actually', 'right',
  'yani', 'şey', 'eee', 'aaa', 'hani', 'aslında', 'yoksa', 'demek ki',
];

const FILLER_BIGRAM = [
  'you know', 'okay so', 'and uh', 'and um',
  'yani şöyle', 'işte öyle', 'eee şey',
];

function norm(w: string): string {
  return w.replace(/[^a-zçğıöşü\s]/gi, '').trim().toLowerCase();
}

export interface WhisperWord {
  word: string;
  start: number;   // saniye
  end: number;     // saniye
}

export interface FillerRange {
  startMs: number;
  endMs: number;
  durationMs: number;
  words: string[];
}

/** Whisper kelime zaman damgalarından filler word tespit et */
export function detectFillerWords(words: WhisperWord[], paddingMs = 150): FillerRange[] {
  // Tag each word index as filler
  const fillerTag = new Array(words.length).fill(false);

  for (let i = 0; i < words.length; i++) {
    const w1 = norm(words[i].word);
    if (FILLER_SINGLE.includes(w1)) {
      fillerTag[i] = true;
      continue;
    }
    if (i + 1 < words.length) {
      const bigram = w1 + ' ' + norm(words[i + 1].word);
      if (FILLER_BIGRAM.includes(bigram)) {
        fillerTag[i] = true;
        fillerTag[i + 1] = true;
      }
    }
  }

  // Group consecutive filler words; merge if gap < 300ms
  const groups: { startMs: number; endMs: number; words: string[] }[] = [];
  let gStart = -1, gEnd = -1, gWords: string[] = [];

  for (let i = 0; i < words.length; i++) {
    if (fillerTag[i]) {
      if (gStart === -1) {
        gStart = Math.round(words[i].start * 1000);
        gEnd = Math.round(words[i].end * 1000);
        gWords = [words[i].word];
      } else if (words[i].start * 1000 - gEnd < 300) {
        gEnd = Math.round(words[i].end * 1000);
        gWords.push(words[i].word);
      } else {
        groups.push({ startMs: gStart, endMs: gEnd, words: gWords });
        gStart = Math.round(words[i].start * 1000);
        gEnd = Math.round(words[i].end * 1000);
        gWords = [words[i].word];
      }
    } else if (gStart !== -1) {
      groups.push({ startMs: gStart, endMs: gEnd, words: gWords });
      gStart = -1; gEnd = -1; gWords = [];
    }
  }
  if (gStart !== -1) groups.push({ startMs: gStart, endMs: gEnd, words: gWords });

  // Apply padding to both sides
  return groups
    .map(g => ({
      startMs: g.startMs + paddingMs,
      endMs: g.endMs - paddingMs,
      durationMs: g.endMs - g.startMs - 2 * paddingMs,
      words: g.words,
    }))
    .filter(r => r.endMs > r.startMs && r.durationMs > 100);
}

// ---------- Yardımcı: AudioContext ile decode ----------

/** Dosya/Blob/File -> AudioBuffer */
export async function decodeAudio(input: ArrayBuffer | Blob | File): Promise<AudioBuffer> {
  const ctx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 48000 });
  // Use type assertions to bypass narrow type issues
  let arrayBuffer: ArrayBuffer;

  if (input instanceof ArrayBuffer) {
    arrayBuffer = input;
  } else if (input instanceof Blob) {
    arrayBuffer = await input.arrayBuffer();
  } else {
    // File -> ArrayBuffer
    arrayBuffer = await (input as File).arrayBuffer();
  }

  // Handle SharedArrayBuffer case - use ArrayBuffer directly
  const ab: ArrayBuffer = (arrayBuffer as any)?.slice ? (arrayBuffer as any).slice(0) : (arrayBuffer as ArrayBuffer);
  const audioBuffer = await ctx.decodeAudioData(ab);
  await ctx.close();
  return audioBuffer;
}

/** URL -> AudioBuffer (fetch + decode) */
export async function fetchAndDecodeAudio(url: string): Promise<AudioBuffer> {
  const resp = await fetch(url);
  const arrayBuffer = await resp.arrayBuffer();
  // arrayBuffer could be ArrayBuffer or SharedArrayBuffer
  // Use type assertion to bypass never type issue
  const ab: ArrayBuffer = (arrayBuffer as any)?.slice ? (arrayBuffer as any).slice(0) : (arrayBuffer as ArrayBuffer);
  return decodeAudio(ab);
}

/** Seçili clip'in audio asset'ini alıp sessizlik tespiti yap */
export async function analyzeClipSilences(
  getAssetAudioBuffer: (assetId: string) => Promise<AudioBuffer | null>,
  clip: { assetId: string; start: number; duration: number; inPoint: number }
): Promise<SilenceRange[]> {
  const audioBuffer = await getAssetAudioBuffer(clip.assetId);
  if (!audioBuffer) return [];

  // Clip'in timeline'daki başlangıç ofseti (ms)
  const clipStartMs = (clip.start - clip.inPoint) * 1000;

  return detectSilences(audioBuffer, {
    clipStartMs,
  });
}