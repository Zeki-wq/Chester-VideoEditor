/**
 * Chester Caption Engine — SRT parse/export + TextClip dönüşümü
 * Ambar caption-engine.js portu + Chester TextClip formatı
 */

export interface SrtCue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
}

export interface TextClip {
  id: string;
  type: 'text';
  content: string;
  start: number;      // saniye
  duration: number;   // saniye
  trackId: string;
  style: TextStyle;
}

export interface TextStyle {
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor?: string;
  backgroundOpacity?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  alignment: 'left' | 'center' | 'right';
  letterSpacing?: number;
  lineHeight?: number;
  // Animasyon
  animationIn?: string;
  animationOut?: string;
  animationDuration?: number;
  // Karaoke
  karaoke?: boolean;
  karaokeColor?: string;
}

// ---------- SRT Parse ----------

const TIME_REGEX = /(\d{2}):(\d{2}):(\d{2})[,\.](\d{3})/;

function parseTimecode(tc: string): number {
  const mc = tc.match(TIME_REGEX);
  if (!mc) return 0;
  const [, h, m, s, ms] = mc;
  return (parseInt(h) * 3600 + parseInt(m) * 60 + parseInt(s)) * 1000 + parseInt(ms);
}

function formatTimecode(ms: number): string {
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const msPart = ms % 1000;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')},${msPart.toString().padStart(3, '0')}`;
}

/** SRT metnini parse et → SrtCue[] */
export function parseSRT(srtText: string): SrtCue[] {
  const cues: SrtCue[] = [];
  const blocks = srtText.trim().split(/\n\s*\n/);

  for (const block of blocks) {
    const lines = block.trim().split('\n').filter(l => l.trim());
    if (lines.length < 2) continue;

    const index = parseInt(lines[0].trim()) || cues.length + 1;
    const timeLine = lines[1].trim();
    const [startStr, endStr] = timeLine.split('-->').map(s => s.trim());

    const startMs = parseTimecode(startStr);
    const endMs = parseTimecode(endStr);

    const text = lines.slice(2).join('\n').trim();

    if (text) {
      cues.push({ index, startMs, endMs, text });
    }
  }

  return cues;
}

/** SrtCue[] -> SRT metni */
export function toSRT(cues: SrtCue[]): string {
  return cues.map((cue, i) => {
    const idx = cue.index || i + 1;
    return `${idx}\n${formatTimecode(cue.startMs)} --> ${formatTimecode(cue.endMs)}\n${cue.text}\n`;
  }).join('\n');
}

// ---------- Whisper JSON -> SRT ----------

export interface WhisperSegment {
  start: number;
  end: number;
  text: string;
  words?: Array<{ word: string; start: number; end: number; probability?: number }>;
}

export interface WhisperResult {
  segments: WhisperSegment[];
  language?: string;
}

/** Whisper sonucunu SRT'ye çevir (kelime bazlı timing ile) */
export function whisperToSRT(result: WhisperResult, wordLevel = true): SrtCue[] {
  const cues: SrtCue[] = [];
  let index = 1;

  if (wordLevel && result.segments.some(s => s.words && s.words.length > 0)) {
    // Kelime bazlı: her kelime ayrı cue (karaoke için)
    for (const seg of result.segments) {
      if (!seg.words || seg.words.length === 0) continue;
      for (const w of seg.words) {
        const startMs = Math.round(w.start * 1000);
        const endMs = Math.round(w.end * 1000);
        cues.push({
          index: index++,
          startMs,
          endMs,
          text: w.word.trim(),
        });
      }
    }
  } else {
    // Segment bazlı
    for (const seg of result.segments) {
      const startMs = Math.round(seg.start * 1000);
      const endMs = Math.round(seg.end * 1000);
      cues.push({
        index: index++,
        startMs,
        endMs,
        text: seg.text.trim(),
      });
    }
  }

  return cues;
}

// ---------- SRT -> Chester TextClip ----------

let clipIdCounter = 0;
function genId(): string {
  return `txt_${Date.now()}_${++clipIdCounter}`;
}

export interface CaptionStylePreset {
  name: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  backgroundColor: string;
  backgroundOpacity: number;
  alignment: 'left' | 'center' | 'right';
  bold: boolean;
  animationIn: string;
  animationOut: string;
  karaoke: boolean;
  karaokeColor: string;
}

/** Ambar 6 stil + Chester varsayılanları */
export const CAPTION_PRESETS: Record<string, CaptionStylePreset> = {
  'kil-navy': {
    name: 'Kil Lacivert',
    fontFamily: 'Inter, system-ui',
    fontSize: 56,
    color: '#FFFFFF',
    backgroundColor: '#0A0F1A',
    backgroundOpacity: 0.85,
    alignment: 'center',
    bold: true,
    animationIn: 'fadeIn',
    animationOut: 'fadeOut',
    karaoke: false,
    karaokeColor: '#FFD700',
  },
  'loud': {
    name: 'Loud',
    fontFamily: 'Anton, Impact, sans-serif',
    fontSize: 72,
    color: '#FFFFFF',
    backgroundColor: '#FF0000',
    backgroundOpacity: 0.9,
    alignment: 'center',
    bold: true,
    animationIn: 'popIn',
    animationOut: 'popOut',
    karaoke: false,
    karaokeColor: '#FFFF00',
  },
  'dynamic': {
    name: 'Dinamik',
    fontFamily: 'Montserrat, sans-serif',
    fontSize: 48,
    color: '#FFFFFF',
    backgroundColor: '#000000',
    backgroundOpacity: 0.7,
    alignment: 'center',
    bold: false,
    animationIn: 'slideUp',
    animationOut: 'slideDown',
    karaoke: true,
    karaokeColor: '#00FF00',
  },
  'pill': {
    name: 'Hap',
    fontFamily: 'Nunito, sans-serif',
    fontSize: 40,
    color: '#1A1A1A',
    backgroundColor: '#FFFFFF',
    backgroundOpacity: 0.95,
    alignment: 'center',
    bold: true,
    animationIn: 'scaleIn',
    animationOut: 'scaleOut',
    karaoke: false,
    karaokeColor: '#FF0000',
  },
  'karaoke': {
    name: 'Karaoke',
    fontFamily: 'Poppins, sans-serif',
    fontSize: 52,
    color: '#FFFFFF',
    backgroundColor: '#000000',
    backgroundOpacity: 0.6,
    alignment: 'center',
    bold: false,
    animationIn: 'none',
    animationOut: 'none',
    karaoke: true,
    karaokeColor: '#FFD700',
  },
  'typewriter': {
    name: 'Daktilo',
    fontFamily: '"Courier New", monospace',
    fontSize: 42,
    color: '#E0E0E0',
    backgroundColor: '#1A1A1A',
    backgroundOpacity: 0.8,
    alignment: 'left',
    bold: false,
    animationIn: 'typewriter',
    animationOut: 'fadeOut',
    karaoke: false,
    karaokeColor: '#00FFFF',
  },
  'chester-default': {
    name: 'Chester Varsayılan',
    fontFamily: 'Inter, system-ui',
    fontSize: 48,
    color: '#FFFFFF',
    backgroundColor: '#000000',
    backgroundOpacity: 0.7,
    alignment: 'center',
    bold: false,
    animationIn: 'fadeIn',
    animationOut: 'fadeOut',
    karaoke: false,
    karaokeColor: '#FFD700',
  },
};

/** SRT cue'larını Chester TextClip dizisine çevir */
export function srtToTextClips(
  cues: SrtCue[],
  presetName: string = 'chester-default',
  trackId: string = 'txt_1',
  defaults: Partial<TextStyle> = {}
): TextClip[] {
  const preset = CAPTION_PRESETS[presetName] || CAPTION_PRESETS['chester-default'];

  return cues.map(cue => ({
    id: genId(),
    type: 'text' as const,
    content: cue.text,
    start: cue.startMs / 1000,
    duration: (cue.endMs - cue.startMs) / 1000,
    trackId,
    style: {
      fontFamily: preset.fontFamily,
      fontSize: preset.fontSize,
      color: preset.color,
      backgroundColor: preset.backgroundColor,
      backgroundOpacity: preset.backgroundOpacity,
      bold: preset.bold,
      italic: false,
      underline: false,
      alignment: preset.alignment,
      letterSpacing: 0,
      lineHeight: 1.2,
      animationIn: preset.animationIn,
      animationOut: preset.animationOut,
      animationDuration: 0.3,
      karaoke: preset.karaoke,
      karaokeColor: preset.karaokeColor,
      ...defaults,
    },
  }));
}

/** TextClip[] -> SRT (export) */
export function textClipsToSRT(clips: TextClip[]): string {
  const cues: SrtCue[] = clips.map((clip, i) => ({
    index: i + 1,
    startMs: Math.round(clip.start * 1000),
    endMs: Math.round((clip.start + clip.duration) * 1000),
    text: clip.content,
  }));
  return toSRT(cues);
}

// ---------- Yardımcılar ----------

/** SRT dosyası indir */
export function downloadSRT(cues: SrtCue[], filename = 'captions.srt'): void {
  const content = toSRT(cues);
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Whisper JSON dosyası indir */
export function downloadWhisperJSON(result: WhisperResult, filename = 'whisper.json'): void {
  const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}