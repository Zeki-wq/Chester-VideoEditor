// Kurgu Pro — Premiere Pro Tarzı Keyframe & Easing Animasyon Motoru

export type EasingKind =
  | 'linear'
  | 'easeIn'
  | 'easeOut'
  | 'easeInOut'
  | 'spring'
  | 'hold'
  | 'snap'
  | 'slowMiddle'
  | 'overshoot'
  | 'anticipate'
  | 'bounce'
  | 'elastic'

/** Inspector'da gösterilecek easing seçenekleri (Türkçe etiketler) */
export const EASING_OPTIONS: Array<{ value: EasingKind; label: string }> = [
  { value: 'linear', label: 'Linear' },
  { value: 'easeIn', label: 'Ease In' },
  { value: 'easeOut', label: 'Ease Out' },
  { value: 'easeInOut', label: 'Ease In-Out' },
  { value: 'snap', label: 'Snap' },
  { value: 'slowMiddle', label: 'Yavaş Orta' },
  { value: 'overshoot', label: 'Overshoot' },
  { value: 'anticipate', label: 'Anticipate' },
  { value: 'bounce', label: 'Bounce' },
  { value: 'elastic', label: 'Elastic' },
  { value: 'spring', label: 'Spring' },
  { value: 'hold', label: 'Hold' },
]

export type KeyframeProperty =
  | 'x'
  | 'y'
  | 'scale'
  | 'rotation'
  | 'opacity'
  | 'volume'
  | 'blur'
  | 'brightness';

export interface Keyframe {
  id: string;
  time: number; // klip içi yerel zaman (saniye)
  value: number;
  easing: EasingKind;
}

export type ClipKeyframes = Partial<Record<KeyframeProperty, Keyframe[]>>;

export function applyEasing(t: number, easing: EasingKind): number {
  const x = Math.max(0, Math.min(1, t));
  switch (easing) {
    case 'hold':
      return 0;
    case 'linear':
      return x;
    case 'easeIn':
      return x * x * x;
    case 'easeOut':
      return 1 - Math.pow(1 - x, 3);
    case 'easeInOut':
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    case 'snap':
      return 1 - Math.pow(1 - x, 5);
    case 'slowMiddle':
      return 0.5 + (x - 0.5) * Math.pow(Math.abs(2 * x - 1), 1.2);
    case 'overshoot': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const p = x - 1;
      return 1 + c3 * p * p * p + c1 * p * p;
    }
    case 'anticipate': {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return c3 * x * x * x - c1 * x * x;
    }
    case 'bounce': {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) {
        const p = x - 1.5 / d1;
        return n1 * p * p + 0.75;
      }
      if (x < 2.5 / d1) {
        const p = x - 2.25 / d1;
        return n1 * p * p + 0.9375;
      }
      const p = x - 2.625 / d1;
      return n1 * p * p + 0.984375;
    }
    case 'elastic': {
      const c4 = (2 * Math.PI) / 3;
      return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
    }
    case 'spring': {
      const c4 = (2 * Math.PI) / 3;
      return x === 0 ? 0 : x === 1 ? 1 : Math.pow(2, -10 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
    }
  }
}

/**
 * Verilen yerel zamandaki keyframe değerini interpolasyonla hesaplar.
 */
export function evaluateKeyframes(
  frames: Keyframe[] | undefined,
  localTime: number,
  fallbackValue: number
): number {
  if (!frames || frames.length === 0) return fallbackValue;
  const sorted = [...frames].sort((a, b) => a.time - b.time);

  if (localTime <= sorted[0].time) return sorted[0].value;
  const last = sorted[sorted.length - 1];
  if (localTime >= last.time) return last.value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(1e-6, b.time - a.time);
      const t = (localTime - a.time) / span;
      const eased = applyEasing(t, a.easing);
      return a.value + (b.value - a.value) * eased;
    }
  }
  return fallbackValue;
}

export function upsertKeyframe(
  keyframes: ClipKeyframes | undefined,
  prop: KeyframeProperty,
  time: number,
  value: number,
  easing: EasingKind = 'easeInOut',
  toleranceSec = 0.04
): ClipKeyframes {
  const current = [...(keyframes?.[prop] ?? [])];
  const idx = current.findIndex((k) => Math.abs(k.time - time) <= toleranceSec);
  if (idx >= 0) {
    current[idx] = { ...current[idx], value, easing };
  } else {
    current.push({
      id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      time: Number(Math.max(0, time).toFixed(3)),
      value,
      easing,
    });
  }
  current.sort((a, b) => a.time - b.time);
  return { ...(keyframes ?? {}), [prop]: current };
}

export function removeKeyframe(
  keyframes: ClipKeyframes | undefined,
  prop: KeyframeProperty,
  keyframeId: string
): ClipKeyframes {
  const next = (keyframes?.[prop] ?? []).filter((k) => k.id !== keyframeId);
  return { ...(keyframes ?? {}), [prop]: next };
}
