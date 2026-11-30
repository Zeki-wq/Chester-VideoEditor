// Kurgu Pro — CapCut Tarzı Hız Eğrisi (Speed Ramp) Motoru

export interface SpeedPoint {
  t: number;     // 0..1 arası normalize klip konumu
  speed: number; // 0.1x .. 8.0x arası hız çarpanı
}

export interface SpeedRampPreset {
  id: string;
  name: string;
  description: string;
  points: SpeedPoint[];
}

export const SPEED_RAMP_PRESETS: SpeedRampPreset[] = [
  {
    id: 'linear',
    name: 'Sabit (1x)',
    description: 'Standart sabit hız',
    points: [
      { t: 0, speed: 1 },
      { t: 1, speed: 1 },
    ],
  },
  {
    id: 'montage',
    name: 'Montage',
    description: 'Hızlı giriş, ortada yavaşlama, hızlı çıkış',
    points: [
      { t: 0, speed: 3.0 },
      { t: 0.25, speed: 0.5 },
      { t: 0.75, speed: 0.5 },
      { t: 1, speed: 3.0 },
    ],
  },
  {
    id: 'hero',
    name: 'Hero',
    description: 'Normal hızdan dramatik ağır çekime iniş',
    points: [
      { t: 0, speed: 1.5 },
      { t: 0.35, speed: 0.35 },
      { t: 0.65, speed: 0.35 },
      { t: 1, speed: 1.8 },
    ],
  },
  {
    id: 'bullet',
    name: 'Bullet',
    description: 'Başlangıçta vurucu yavaşlama sonra hızlı akış',
    points: [
      { t: 0, speed: 0.4 },
      { t: 0.3, speed: 2.8 },
      { t: 0.7, speed: 2.8 },
      { t: 1, speed: 0.6 },
    ],
  },
  {
    id: 'flashIn',
    name: 'Flash In',
    description: 'Klibe 4x hızla dalıp normal hıza oturma',
    points: [
      { t: 0, speed: 4.0 },
      { t: 0.22, speed: 1.0 },
      { t: 1, speed: 1.0 },
    ],
  },
  {
    id: 'flashOut',
    name: 'Flash Out',
    description: 'Normal akıştan çıkışta 4x hızlanma',
    points: [
      { t: 0, speed: 1.0 },
      { t: 0.78, speed: 1.0 },
      { t: 1, speed: 4.0 },
    ],
  },
];

export function evaluateSpeedAt(points: SpeedPoint[], normalizedT: number): number {
  if (!points.length) return 1;
  const sorted = [...points].sort((a, b) => a.t - b.t);
  const t = Math.max(0, Math.min(1, normalizedT));

  if (t <= sorted[0].t) return sorted[0].speed;
  if (t >= sorted[sorted.length - 1].t) return sorted[sorted.length - 1].speed;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (t >= a.t && t <= b.t) {
      const ratio = (t - a.t) / Math.max(1e-6, b.t - a.t);
      const smooth = ratio * ratio * (3 - 2 * ratio);
      return a.speed + (b.speed - a.speed) * smooth;
    }
  }
  return 1;
}

/**
 * Zaman çizelgesindeki yerel süreyi hız eğrisine göre kaynak video zamanına dönüştürür.
 */
export function mapTimelineToSourceTime(
  points: SpeedPoint[],
  localTime: number,
  clipDuration: number,
  steps = 48
): number {
  if (clipDuration <= 0 || localTime <= 0) return 0;
  const clamped = Math.min(localTime, clipDuration);
  const dt = clamped / steps;
  let sourceTime = 0;
  for (let i = 0; i < steps; i++) {
    const mid = (i + 0.5) * dt;
    const speed = evaluateSpeedAt(points, mid / clipDuration);
    sourceTime += speed * dt;
  }
  return Number(sourceTime.toFixed(4));
}
