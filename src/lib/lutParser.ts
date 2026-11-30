// Kurgu Pro — Adobe/Premiere/DaVinci Uyumlu .cube 3D LUT Ayrıştırıcı ve Canvas Uygulayıcı

export interface CubeLut3D {
  id: string;
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  data: Float32Array; // uzunluk: size^3 * 3
}

/** Kitaplıktan yüklenen LUT'ları render motoruna tanıtan kayıt. */
const lutRegistry = new Map<string, CubeLut3D>();

export function registerLuts(luts: CubeLut3D[]): void {
  for (const lut of luts) lutRegistry.set(lut.id, lut);
}

export function registerLut(lut: CubeLut3D): void {
  lutRegistry.set(lut.id, lut);
}

export function unregisterLut(id: string): void {
  lutRegistry.delete(id);
}

export function getLut(id: string | undefined): CubeLut3D | undefined {
  return id ? lutRegistry.get(id) : undefined;
}

export function listLuts(): CubeLut3D[] {
  return Array.from(lutRegistry.values());
}

/**
 * Harici bir .cube 3D LUT dosyasını ayrıştırır.
 */
export function parseCubeLut(rawText: string, fallbackName = 'Özel LUT'): CubeLut3D {
  let title = fallbackName.replace(/\.cube$/i, '');
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  const lines = rawText.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('TITLE')) {
      const m = line.match(/TITLE\s+"?([^"]+)"?/i);
      if (m) title = m[1].trim();
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      size = parseInt(line.split(/\s+/)[1], 10);
      continue;
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length === 3) domainMin = [p[0], p[1], p[2]];
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length === 3) domainMax = [p[0], p[1], p[2]];
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = parseFloat(parts[0]);
      const g = parseFloat(parts[1]);
      const b = parseFloat(parts[2]);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        values.push(r, g, b);
      }
    }
  }

  if (!size || size < 2 || values.length < size * size * size * 3) {
    throw new Error(`Geçersiz .cube 3D LUT dosyası (LUT_3D_SIZE=${size}, veri=${values.length / 3})`);
  }

  return {
    id: `lut_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title,
    size,
    domainMin,
    domainMax,
    data: new Float32Array(values.slice(0, size * size * size * 3)),
  };
}

/**
 * 3D LUT tablosunu trilinear interpolasyonla Canvas ImageData üzerine uygular.
 */
export function applyLutToImageData(
  imageData: ImageData,
  lut: CubeLut3D,
  intensity = 1
): ImageData {
  const mix = Math.max(0, Math.min(1, intensity));
  if (mix <= 0) return imageData;

  const { data, size, domainMin, domainMax } = lut;
  const maxIdx = size - 1;
  const invSpanR = 1 / Math.max(1e-6, domainMax[0] - domainMin[0]);
  const invSpanG = 1 / Math.max(1e-6, domainMax[1] - domainMin[1]);
  const invSpanB = 1 / Math.max(1e-6, domainMax[2] - domainMin[2]);
  const pixels = imageData.data;

  const idx3 = (r: number, g: number, b: number) => ((b * size + g) * size + r) * 3;

  for (let i = 0; i < pixels.length; i += 4) {
    const rNorm = Math.max(0, Math.min(1, (pixels[i] / 255 - domainMin[0]) * invSpanR));
    const gNorm = Math.max(0, Math.min(1, (pixels[i + 1] / 255 - domainMin[1]) * invSpanG));
    const bNorm = Math.max(0, Math.min(1, (pixels[i + 2] / 255 - domainMin[2]) * invSpanB));

    const rf = rNorm * maxIdx;
    const gf = gNorm * maxIdx;
    const bf = bNorm * maxIdx;

    const r0 = Math.floor(rf);
    const g0 = Math.floor(gf);
    const b0 = Math.floor(bf);
    const r1 = Math.min(maxIdx, r0 + 1);
    const g1 = Math.min(maxIdx, g0 + 1);
    const b1 = Math.min(maxIdx, b0 + 1);

    const dr = rf - r0;
    const dg = gf - g0;
    const db = bf - b0;

    const c000 = idx3(r0, g0, b0);
    const c100 = idx3(r1, g0, b0);
    const c010 = idx3(r0, g1, b0);
    const c110 = idx3(r1, g1, b0);
    const c001 = idx3(r0, g0, b1);
    const c101 = idx3(r1, g0, b1);
    const c011 = idx3(r0, g1, b1);
    const c111 = idx3(r1, g1, b1);

    for (let ch = 0; ch < 3; ch++) {
      const c00 = data[c000 + ch] * (1 - dr) + data[c100 + ch] * dr;
      const c10 = data[c010 + ch] * (1 - dr) + data[c110 + ch] * dr;
      const c01 = data[c001 + ch] * (1 - dr) + data[c101 + ch] * dr;
      const c11 = data[c011 + ch] * (1 - dr) + data[c111 + ch] * dr;
      const c0 = c00 * (1 - dg) + c10 * dg;
      const c1 = c01 * (1 - dg) + c11 * dg;
      const mapped = (c0 * (1 - db) + c1 * db) * 255;

      const orig = pixels[i + ch];
      pixels[i + ch] = Math.max(0, Math.min(255, Math.round(orig + (mapped - orig) * mix)));
    }
  }

  return imageData;
}
