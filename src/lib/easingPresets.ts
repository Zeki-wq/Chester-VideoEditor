/**
 * Chester Easing Presets — OpenCurve preset portu + parametrik bounce/elastic üreteçleri
 * Lisans: Clean-room implementation (sayılar telif konusu değil)
 * Orijinal: fayewave/OpenCurve presets/OpenCurve-Preset-Pack.json
 */

export interface BezierPoint {
  x: number;
  y: number;
  ix?: number; // in handle x
  iy?: number; // in handle y
  ox?: number; // out handle x
  oy?: number; // out handle y
  smooth?: boolean;
}

export interface EasingPreset {
  name: string;
  /** Cubic bezier: [p1x, p1y, p2x, p2y] */
  bezier?: [number, number, number, number];
  /** Multi-point curve (bounce, elastic, custom) */
  points?: BezierPoint[];
  /** Kategori: 'basic' | 'bounce' | 'elastic' | 'custom' */
  category: 'basic' | 'bounce' | 'elastic' | 'custom';
  /** Açıklama */
  description?: string;
}

/** OpenCurve 9 hazır preset + standart CSS easing'ler */
export const EASING_PRESETS: EasingPreset[] = [
  // Basic / Standart
  { name: 'Linear', bezier: [0.25, 0.25, 0.75, 0.75], category: 'basic', description: 'Doğrusal, easing yok' },
  { name: 'Ease In', bezier: [0.42, 0, 1, 1], category: 'basic', description: 'Yavaş başla, hızlan' },
  { name: 'Ease Out', bezier: [0, 0, 0.58, 1], category: 'basic', description: 'Hızla başla, yavaşla' },
  { name: 'Ease In-Out', bezier: [0.42, 0, 0.58, 1], category: 'basic', description: 'Yumuşak başlangıç/bitiş' },

  // OpenCurve Presets
  { name: 'Snap', bezier: [0.87, 0, 0.13, 1], category: 'basic', description: 'Keskin snap, ani duruş' },
  { name: 'Slow Middle', bezier: [0.1, 0.7, 0.9, 0.3], category: 'basic', description: 'Orta kısım yavaş, kenarlar hızlı' },
  { name: 'Overshoot', bezier: [0.34, 1.56, 0.64, 1], category: 'basic', description: 'Hedefi geçip geri dön' },
  { name: 'Anticipate', bezier: [0.36, 0, 0.66, -0.56], category: 'basic', description: 'Geri çekilip atılma' },

  // Bounce (multi-point)
  {
    name: 'Bounce',
    points: [
      { x: 0.1212, y: 0, ox: 0.2424, oy: 0.3333 },
      { x: 0.3636, y: 1, ix: 0.2424, iy: 0.3333, ox: 0.4848, oy: 0.6667, smooth: false },
      { x: 0.7273, y: 1, ix: 0.6061, iy: 0.6667, ox: 0.7879, oy: 0.9167, smooth: false },
      { x: 0.9091, y: 1, ix: 0.8485, iy: 0.9167, ox: 0.9394, oy: 0.9792, smooth: false },
      { x: 0.9697, y: 0.9792, ix: 0.9394, iy: 0.9792 },
    ],
    category: 'bounce',
    description: '3 zıplama ile bounce'
  },
];

// ---------- Parametrik Üreteçler ----------

/**
 * Bounce eğrisi üret — OpenCurve Bounce mode algoritması
 * @param bounces — zıplama sayısı (1-5)
 * @param height — zıplama yüksekliği (0.1-1.0)
 * @param friction — sönümleme (0.1-1.0, düşük = daha çok zıplar)
 * @param hitTime — ilk vuruş zamanı (0-1)
 */
export function generateBounceCurve(
  bounces: number = 3,
  height: number = 0.5,
  friction: number = 0.5,
  hitTime: number = 0.5
): BezierPoint[] {
  const points: BezierPoint[] = [];
  const clampedBounces = Math.max(1, Math.min(5, Math.round(bounces)));
  const clampedHeight = Math.max(0.1, Math.min(1, height));
  const clampedFriction = Math.max(0.1, Math.min(1, friction));

  // Başlangıç noktası
  points.push({ x: 0, y: 0, ox: hitTime * 0.3, oy: 0 });

  // Vuruş noktası
  points.push({ x: hitTime, y: 1, ix: hitTime * 0.7, iy: 0.7, ox: hitTime + (1 - hitTime) * 0.2, oy: 1 });

  let currentX = hitTime;
  let currentY = 1;
  let currentHeight = clampedHeight;

  for (let i = 0; i < clampedBounces; i++) {
    const nextX = currentX + (1 - hitTime) / (clampedBounces + 1) * (i + 1);
    const nextY = 1 - currentHeight;

    // Zıplama tepe noktası (smooth: false = broken handle)
    points.push({
      x: currentX + (nextX - currentX) * 0.5,
      y: 1,
      ix: currentX + (nextX - currentX) * 0.25,
      iy: 1 - currentHeight * 0.3,
      ox: currentX + (nextX - currentX) * 0.75,
      oy: 1 - currentHeight * 0.3,
      smooth: false
    });

    // Vadi noktası
    points.push({
      x: nextX,
      y: nextY,
      ix: currentX + (nextX - currentX) * 0.75,
      iy: 1 - currentHeight * 0.3,
      ox: nextX + (1 - nextX) * 0.2,
      oy: nextY + currentHeight * 0.2,
      smooth: false
    });

    currentX = nextX;
    currentY = nextY;
    currentHeight *= clampedFriction;
  }

  // Son nokta
  points.push({ x: 1, y: 0, ix: currentX + (1 - currentX) * 0.5, iy: currentY * 0.5 });

  return points;
}

/**
 * Elastic eğrisi üret — OpenCurve Elastic mode algoritması
 * @param friction — sönümleme (0.1-1.0, düşük = daha esnek)
 * @param anticipate — geri çekilme miktarı (0-1)
 */
export function generateElasticCurve(
  friction: number = 0.5,
  anticipate: number = 0.3
): BezierPoint[] {
  const clampedFriction = Math.max(0.1, Math.min(1, friction));
  const clampedAnticipate = Math.max(0, Math.min(1, anticipate));

  return [
    { x: 0, y: 0, ox: clampedAnticipate * 0.3, oy: -clampedAnticipate * 0.5 },
    { x: clampedAnticipate, y: -clampedAnticipate * 0.5, ix: clampedAnticipate * 0.7, iy: -clampedAnticipate * 0.3, ox: 0.3, oy: 0.5 },
    { x: 0.5, y: 1.2, ix: 0.4, iy: 0.8, ox: 0.6, oy: 1.1 },
    { x: 0.7, y: 0.9, ix: 0.6, iy: 1.05, ox: 0.8, oy: 0.95 },
    { x: 0.85, y: 1.05, ix: 0.8, iy: 0.92, ox: 0.9, oy: 1.02 },
    { x: 1, y: 1, ix: 0.95, iy: 1.01 },
  ];
}

/**
 * A-Curve (Speed Graph) — hızı şekillendir, pozisyon değil
 * @param peakTime — en hızlı an (0-1)
 * @param peakSpeed — maksimum hız çarpanı
 */
export function generateACurve(peakTime: number = 0.5, peakSpeed: number = 2): BezierPoint[] {
  const t = Math.max(0.1, Math.min(0.9, peakTime));
  const s = Math.max(1, peakSpeed);

  return [
    { x: 0, y: 0, ox: t * 0.3, oy: 0 },
    { x: t, y: s * t, ix: t * 0.7, iy: s * t * 0.5, ox: t + (1 - t) * 0.3, oy: s * t },
    { x: 1, y: 1, ix: t + (1 - t) * 0.7, iy: 1 - (1 - s * t) * 0.3 },
  ];
}

/** Preset ismine göre bul */
export function findPreset(name: string): EasingPreset | undefined {
  return EASING_PRESETS.find(p => p.name.toLowerCase() === name.toLowerCase());
}

/** CSS cubic-bezier string'i üret */
export function toCssCubicBezier(preset: EasingPreset): string {
  if (preset.bezier) {
    return `cubic-bezier(${preset.bezier.join(', ')})`;
  }
  if (preset.points && preset.points.length >= 2) {
    // Multi-point -> ilk segmentin cubic-bezier yaklaşımı
    const p0 = preset.points[0];
    const p1 = preset.points[1];
    return `cubic-bezier(${p0.ox ?? 0.25}, ${p0.oy ?? 0.25}, ${p1.ix ?? 0.75}, ${p1.iy ?? 0.75})`;
  }
  return 'linear';
}

/** Keyframe interpolation string'i (Premiere/Chester formatı) */
export function toKeyframeInterpolation(preset: EasingPreset): string {
  if (preset.bezier) {
    return `bezier(${preset.bezier.join(',')})`;
  }
  if (preset.points) {
    return `custom(${JSON.stringify(preset.points)})`;
  }
  return 'linear';
}

/** Kategoriye göre filtrele */
export function getPresetsByCategory(category: EasingPreset['category']): EasingPreset[] {
  return EASING_PRESETS.filter(p => p.category === category);
}

/** Tüm kategoriler */
export const EASING_CATEGORIES = ['basic', 'bounce', 'elastic', 'custom'] as const;