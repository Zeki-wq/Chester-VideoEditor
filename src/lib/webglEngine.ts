import type { ChromaKey, ClipEffect, ColorCurves, ColorGrade } from '../types'
import type { CubeLut3D } from './lutParser'
import { effectParam, hexToRgb } from './effects'

export type Lut3D = CubeLut3D

const IDENTITY_CURVE = [0, 0.25, 0.5, 0.75, 1]

function evalCatmullRomCurve(pts: number[], x: number): number {
  const p = pts.length === 5 ? pts : IDENTITY_CURVE
  const clampedX = Math.max(0, Math.min(1, x))
  const scaled = clampedX * 4
  const idx = Math.min(3, Math.floor(scaled))
  const t = scaled - idx
  const p0 = p[Math.max(0, idx - 1)]
  const p1 = p[idx]
  const p2 = p[Math.min(4, idx + 1)]
  const p3 = p[Math.min(4, idx + 2)]
  const t2 = t * t
  const t3 = t2 * t
  const v =
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  return Math.max(0, Math.min(1, v))
}

export function hasActiveCurves(curves?: ColorCurves): boolean {
  if (!curves) return false
  for (const ch of [curves.master, curves.r, curves.g, curves.b]) {
    if (!Array.isArray(ch) || ch.length !== 5) continue
    for (let i = 0; i < 5; i++) {
      if (Math.abs(ch[i] - IDENTITY_CURVE[i]) > 0.002) return true
    }
  }
  return false
}

export function buildCurveLutData(curves?: ColorCurves): Uint8Array {
  const out = new Uint8Array(256 * 4)
  const master = curves?.master ?? IDENTITY_CURVE
  const r = curves?.r ?? IDENTITY_CURVE
  const g = curves?.g ?? IDENTITY_CURVE
  const b = curves?.b ?? IDENTITY_CURVE
  for (let i = 0; i < 256; i++) {
    const x = i / 255
    out[i * 4] = Math.round(evalCatmullRomCurve(r, x) * 255)
    out[i * 4 + 1] = Math.round(evalCatmullRomCurve(g, x) * 255)
    out[i * 4 + 2] = Math.round(evalCatmullRomCurve(b, x) * 255)
    out[i * 4 + 3] = Math.round(evalCatmullRomCurve(master, x) * 255)
  }
  return out
}

const VERT_SRC = `#version 300 es
precision highp float;
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const COMMON_GLSL = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform float u_time;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 sampleClamp(sampler2D t, vec2 uv) {
  return texture(t, clamp(uv, vec2(0.001), vec2(0.999)));
}
`

/* ── PRO GPU EFFECT FRAGMENT SHADERS ── */

const EFFECT_SHADERS: Record<string, string> = {
  // Sinematik Bloom & 35mm Halation & Glow
  bloom: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_radius;
uniform float u_threshold;
uniform vec3 u_color;
uniform float u_halation;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 px = (u_radius / max(u_res, vec2(1.0))) * 0.65;
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  // 2-ring spiral / Poisson-style 16-tap optical gather
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.39269908;
    float r = (i < 8) ? 0.5 : 1.0;
    vec2 off = vec2(cos(a), sin(a)) * px * r;
    vec3 s = sampleClamp(u_tex, v_uv + off).rgb;
    float l = luma(s);
    float mask = smoothstep(u_threshold, min(0.99, u_threshold + 0.32), l);
    float w = (i < 8) ? 1.3 : 0.7;
    acc += s * mask * w;
    wsum += w;
  }
  acc /= max(wsum, 0.001);
  vec3 tint = mix(u_color, vec3(1.0, 0.36, 0.14), u_halation);
  vec3 glow = acc * tint * (u_amount * (1.35 + u_halation * 0.65));
  vec3 col = 1.0 - (1.0 - base.rgb) * (1.0 - clamp(glow, 0.0, 1.0));
  outColor = vec4(col, base.a);
}`,

  // Gerçek parlak kaynaklardan uzayan Anamorphic Lens Streak
  anamorphicFlare: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_width;
uniform vec2 u_pos;
uniform vec3 u_color;
void main() {
  vec4 base = texture(u_tex, v_uv);
  // Yatay anamorfik ışık toplama (sahnedeki gerçek parlak alanlardan uzar)
  vec3 streak = vec3(0.0);
  float wsum = 0.0;
  float span = 0.22 * u_width;
  for (int i = -10; i <= 10; i++) {
    float f = float(i) / 10.0;
    vec2 uv = vec2(v_uv.x + f * span, v_uv.y);
    vec3 s = sampleClamp(u_tex, uv).rgb;
    float hi = smoothstep(0.68, 0.98, luma(s));
    float w = exp(-abs(f) * 2.4);
    streak += s * hi * w;
    wsum += w;
  }
  streak /= max(wsum, 0.001);
  // İsteğe bağlı optik odak çizgisi
  vec2 d = v_uv - u_pos;
  float core = exp(-length(d * vec2(1.0, u_res.y / max(u_res.x, 1.0))) * 12.0);
  float line = exp(-abs(d.y) * (55.0 / max(u_width, 0.3))) * exp(-abs(d.x) * 2.2);
  vec3 flare = (streak * 2.2 + vec3(line * 0.55 + core * 0.7)) * u_color * u_amount;
  vec3 col = 1.0 - (1.0 - base.rgb) * (1.0 - clamp(flare, 0.0, 1.0));
  outColor = vec4(col, base.a);
}`,

  // Gerçek 15-tap Yönlü Hareket Bulanıklığı
  motionBlur: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_angle;
void main() {
  vec2 dir = vec2(cos(u_angle), sin(u_angle)) * (u_amount / max(u_res, vec2(1.0)));
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = -7; i <= 7; i++) {
    float f = float(i) / 7.0;
    float w = 1.0 - abs(f) * 0.45;
    acc += sampleClamp(u_tex, v_uv + dir * f) * w;
    wsum += w;
  }
  outColor = acc / wsum;
}`,

  // Gerçek 16-tap Radyal Zoom Blur
  radialBlur: `${COMMON_GLSL}
uniform float u_amount;
uniform vec2 u_center;
void main() {
  vec2 dir = v_uv - u_center;
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 16; i++) {
    float f = float(i) / 15.0;
    float scale = 1.0 - f * u_amount * 0.16;
    float w = 1.0 - f * 0.55;
    acc += sampleClamp(u_tex, u_center + dir * scale) * w;
    wsum += w;
  }
  outColor = acc / wsum;
}`,

  // Gerçek Tilt-Shift (Alan Derinliği)
  tiltShift: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_pos;
uniform float u_band;
void main() {
  float dist = abs(v_uv.y - u_pos);
  float blurMask = smoothstep(u_band * 0.5, u_band * 0.5 + 0.18, dist);
  if (blurMask < 0.005) {
    outColor = texture(u_tex, v_uv);
    return;
  }
  vec2 px = (u_amount * blurMask) / max(u_res, vec2(1.0));
  vec4 acc = vec4(0.0);
  float wsum = 0.0;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.52359877;
    vec2 off = vec2(cos(a), sin(a)) * px;
    acc += sampleClamp(u_tex, v_uv + off * 0.5) * 1.2 + sampleClamp(u_tex, v_uv + off) * 0.8;
    wsum += 2.0;
  }
  outColor = acc / wsum;
}`,

  // Gerçek Optik Kromatik Abarasyon (Köşelere doğru artan lens ayrışması)
  chromatic: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_offset;
uniform float u_angle;
void main() {
  vec2 centered = v_uv - 0.5;
  float edge = length(centered) * 1.414;
  vec2 dir = mix(normalize(centered + vec2(1e-5)), vec2(cos(u_angle), sin(u_angle)), 0.35);
  vec2 shift = dir * (u_offset * u_amount * (0.35 + edge * 0.95)) / max(u_res, vec2(1.0));
  float r = sampleClamp(u_tex, v_uv + shift).r;
  vec4 g = texture(u_tex, v_uv);
  float b = sampleClamp(u_tex, v_uv - shift).b;
  outColor = vec4(r, g.g, b, g.a);
}`,

  // Gerçek Fıçı / Yastık Lens Bükülmesi (Fisheye)
  fisheye: `${COMMON_GLSL}
uniform float u_amount;
void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float aspect = u_res.x / max(u_res.y, 1.0);
  p.x *= aspect;
  float r = length(p);
  float k = u_amount * 0.65;
  float nr = (k >= 0.0) ? r * (1.0 + k * r * r) : r / (1.0 - k * r * r);
  vec2 np = (r > 0.0001) ? (p * (nr / r)) : p;
  np.x /= aspect;
  vec2 uv = np * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
  } else {
    outColor = texture(u_tex, uv);
  }
}`,

  // Akışkan Su / Isı Dalgası
  ripple: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_freq;
uniform float u_speed;
void main() {
  float amp = u_amount * 0.028;
  float ph = u_time * u_speed * 6.28318;
  vec2 uv = v_uv;
  uv.x += sin(v_uv.y * u_freq * 3.14159 + ph) * amp;
  uv.y += cos(v_uv.x * u_freq * 3.14159 + ph * 0.8) * amp * 0.65;
  outColor = sampleClamp(u_tex, uv);
}`,

  // Çok Dilimli Kaleydoskop
  kaleidoscope: `${COMMON_GLSL}
uniform float u_segments;
uniform float u_angle;
void main() {
  vec2 p = v_uv - 0.5;
  float r = length(p);
  float a = atan(p.y, p.x) + u_angle;
  float seg = 6.2831853 / max(u_segments, 2.0);
  a = mod(a, seg);
  a = abs(a - seg * 0.5);
  vec2 uv = vec2(cos(a), sin(a)) * r + 0.5;
  outColor = sampleClamp(u_tex, uv);
}`,

  // Gerçek Analog VHS Kaset
  vhs: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_jitter;
void main() {
  vec2 uv = v_uv;
  // Kayar tracking bandı
  float bandY = fract(u_time * 0.16);
  float distBand = abs(uv.y - bandY);
  float trackMask = smoothstep(0.075, 0.0, distBand) * u_jitter * u_amount;
  float wave = sin(uv.y * 140.0 + u_time * 32.0) * 0.018 * trackMask;
  float lineNoise = (hash12(vec2(floor(uv.y * u_res.y * 0.5), floor(u_time * 24.0))) - 0.5) * 0.008 * u_jitter * u_amount;
  uv.x += wave + lineNoise;

  // Yatay chroma bleed (RGB kayması)
  float cShift = (0.0035 + 0.008 * trackMask) * u_amount;
  float r = sampleClamp(u_tex, vec2(uv.x + cShift, uv.y)).r;
  float g = sampleClamp(u_tex, uv).g;
  float b = sampleClamp(u_tex, vec2(uv.x - cShift, uv.y)).b;
  vec3 col = vec3(r, g, b);

  // CRT scanline
  float scan = 1.0 - (0.14 * u_amount) * (0.5 + 0.5 * sin(uv.y * u_res.y * 1.57));
  col *= scan;

  // Tape noise & karıncalanma
  float n = (hash12(uv * u_res + vec2(u_time * 97.0, u_time * 53.0)) - 0.5) * 0.16 * u_amount;
  col += n + trackMask * 0.18 * hash12(vec2(uv.x * 80.0, u_time * 40.0));

  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,

  // Dijital Glitch (RGB Split + Yatay Dilim + Blok Bozulması)
  glitch: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_bands;
void main() {
  float t = floor(u_time * 18.0);
  float bandId = floor(v_uv.y * u_bands);
  float r1 = hash12(vec2(bandId, t));
  float active = step(1.0 - u_amount * 0.55, r1);
  float dx = (hash12(vec2(bandId + 19.0, t)) - 0.5) * 0.14 * u_amount * active;
  vec2 uv = vec2(v_uv.x + dx, v_uv.y);

  float rgbShift = (0.008 + 0.022 * active) * u_amount;
  float r = sampleClamp(u_tex, vec2(uv.x + rgbShift, uv.y)).r;
  float g = sampleClamp(u_tex, uv).g;
  float b = sampleClamp(u_tex, vec2(uv.x - rgbShift, uv.y)).b;
  vec3 col = vec3(r, g, b);
  // Siber renk flaşı
  float tint = step(0.92, hash12(vec2(bandId + 7.0, t))) * u_amount * 0.3;
  col = mix(col, vec3(0.15, 0.9, 1.0), tint);
  outColor = vec4(col, 1.0);
}`,

  // Prosedürel 35mm Film Greni
  grain: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_size;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 cell = floor((v_uv * u_res) / max(u_size, 1.0));
  float n = hash12(cell + vec2(fract(u_time * 13.7) * 500.0, fract(u_time * 7.3) * 500.0)) - 0.5;
  // Orta tonlarda daha belirgin organik film greni
  float l = luma(base.rgb);
  float midMask = 1.0 - abs(l * 2.0 - 1.0) * 0.45;
  vec3 col = base.rgb + n * (0.28 * u_amount * midMask);
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,

  // Optik Vinyet
  vignette: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_size;
uniform float u_roundness;
uniform vec3 u_color;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 p = (v_uv - 0.5) * 2.0;
  float aspect = u_res.x / max(u_res.y, 1.0);
  p.x *= mix(1.0, aspect, u_roundness);
  float d = length(p);
  float inner = mix(0.25, 0.95, u_size);
  float vig = smoothstep(inner, inner + 0.75, d) * u_amount;
  vec3 col = mix(base.rgb, u_color, clamp(vig, 0.0, 1.0));
  outColor = vec4(col, base.a);
}`,

  // Neon Kenar Işıması (Sobel Edge Detection + Neon Parıltı)
  neon: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_threshold;
uniform vec3 u_color;
void main() {
  vec2 px = 1.0 / max(u_res, vec2(1.0));
  vec4 base = texture(u_tex, v_uv);
  float lL = luma(sampleClamp(u_tex, v_uv - vec2(px.x, 0.0)).rgb);
  float lR = luma(sampleClamp(u_tex, v_uv + vec2(px.x, 0.0)).rgb);
  float lU = luma(sampleClamp(u_tex, v_uv - vec2(0.0, px.y)).rgb);
  float lD = luma(sampleClamp(u_tex, v_uv + vec2(0.0, px.y)).rgb);
  float edge = length(vec2(lR - lL, lD - lU));
  float mask = smoothstep(u_threshold, u_threshold + 0.25, edge);
  vec3 dark = base.rgb * (1.0 - u_amount * 0.55);
  vec3 col = dark + u_color * mask * u_amount * 1.85;
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,

  // Gerçek Anti-Aliased Halftone Nokta Izgarası
  halftone: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_size;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float cell = max(u_size, 3.0);
  vec2 pos = v_uv * u_res;
  vec2 cellCenter = (floor(pos / cell) + 0.5) * cell;
  vec3 sampleCol = sampleClamp(u_tex, cellCenter / u_res).rgb;
  float l = luma(sampleCol);
  float dist = length(pos - cellCenter) / (cell * 0.55);
  float dotMask = 1.0 - smoothstep(sqrt(l) - 0.08, sqrt(l) + 0.08, dist);
  vec3 ht = mix(vec3(0.04, 0.05, 0.07), sampleCol * 1.15, dotMask);
  outColor = vec4(mix(base.rgb, ht, u_amount), base.a);
}`,

  // Orton / Dream Glow
  dream: `${COMMON_GLSL}
uniform float u_amount;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 px = (10.0 + u_amount * 16.0) / max(u_res, vec2(1.0));
  vec3 blur = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.52359877;
    blur += sampleClamp(u_tex, v_uv + vec2(cos(a), sin(a)) * px).rgb;
  }
  blur /= 12.0;
  vec3 bright = clamp(blur * 1.18, 0.0, 1.0);
  vec3 orton = 1.0 - (1.0 - base.rgb) * (1.0 - bright * u_amount * 0.62);
  outColor = vec4(orton, base.a);
}`,

  // GPU Unsharp Mask (Sharpen & Clarity)
  sharpen: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_radius;
void main() {
  vec2 px = u_radius / max(u_res, vec2(1.0));
  vec4 base = texture(u_tex, v_uv);
  vec3 blur = (
    sampleClamp(u_tex, v_uv + vec2(px.x, 0.0)).rgb +
    sampleClamp(u_tex, v_uv - vec2(px.x, 0.0)).rgb +
    sampleClamp(u_tex, v_uv + vec2(0.0, px.y)).rgb +
    sampleClamp(u_tex, v_uv - vec2(0.0, px.y)).rgb
  ) * 0.25;
  vec3 col = base.rgb + (base.rgb - blur) * u_amount;
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,

  // 1. Yıldız Parıltısı / Star Filter (45°/135° optik kırınım ışınları)
  astralGlow: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_threshold;
uniform float u_length;
uniform vec3 u_color;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 aspect = vec2(u_res.y / max(u_res.x, 1.0), 1.0);
  vec2 d1 = normalize(vec2(1.0, 1.0)) * aspect * (0.045 * u_length);
  vec2 d2 = normalize(vec2(-1.0, 1.0)) * aspect * (0.045 * u_length);
  vec3 rays = vec3(0.0);
  float wsum = 0.0;
  for (int i = -6; i <= 6; i++) {
    if (i == 0) continue;
    float f = float(i) / 6.0;
    float w = exp(-abs(f) * 2.1);
    vec3 s1 = sampleClamp(u_tex, v_uv + d1 * f).rgb;
    vec3 s2 = sampleClamp(u_tex, v_uv + d2 * f).rgb;
    float m1 = smoothstep(u_threshold, min(0.99, u_threshold + 0.28), luma(s1));
    float m2 = smoothstep(u_threshold, min(0.99, u_threshold + 0.28), luma(s2));
    rays += (s1 * m1 + s2 * m2) * w;
    wsum += w * 2.0;
  }
  rays /= max(wsum, 0.001);
  vec3 star = rays * u_color * (u_amount * 2.6);
  vec3 col = 1.0 - (1.0 - base.rgb) * (1.0 - clamp(star, 0.0, 1.0));
  outColor = vec4(col, base.a);
}`,

  // 2. Black Pro-Mist 1/4 / Altın Rüya (Sinematik difüzyon + yumuşak siyahlar)
  goldenDream: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_lift;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 px = (14.0 + u_amount * 22.0) / max(u_res, vec2(1.0));
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.52359877;
    vec2 off = vec2(cos(a), sin(a)) * px;
    vec3 s = sampleClamp(u_tex, v_uv + off).rgb;
    float hi = smoothstep(0.35, 0.95, luma(s));
    halo += s * hi;
  }
  halo /= 12.0;
  vec3 warmHalo = halo * vec3(1.08, 0.88, 0.68) * (u_amount * 0.95);
  vec3 lifted = mix(base.rgb, base.rgb + vec3(0.055, 0.042, 0.032) * (1.0 - base.rgb), u_lift * u_amount);
  vec3 col = 1.0 - (1.0 - lifted) * (1.0 - clamp(warmHalo, 0.0, 1.0));
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,

  // 3. Cam Prizma Kırılması (Çok katmanlı gökkuşağı prizması)
  prismSplit: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_spread;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 d = v_uv - 0.5;
  float edge = smoothstep(0.12, 0.72, length(d));
  float s = 0.018 * u_spread * u_amount * (0.4 + edge * 0.9);
  vec3 p1 = sampleClamp(u_tex, v_uv + d * s).rgb;
  vec3 p2 = sampleClamp(u_tex, v_uv - d * s).rgb;
  vec3 p3 = sampleClamp(u_tex, v_uv + vec2(d.y, -d.x) * s * 0.75).rgb;
  vec3 prism = vec3(
    mix(base.r, p1.r, 0.65),
    mix(base.g, p3.g, 0.55),
    mix(base.b, p2.b, 0.65)
  );
  vec3 ghost = (p1 + p2) * 0.5 * vec3(1.05, 0.95, 1.1);
  vec3 col = mix(base.rgb, mix(prism, ghost, 0.28), u_amount);
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,

  // 4. Ritim RGB Darbe (CapCut beat pulse + kromatik sıçrama)
  rgbPulse: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_speed;
void main() {
  float beat = pow(max(0.0, sin(u_time * u_speed * 3.14159265)), 6.0);
  float pulse = beat * u_amount;
  vec2 d = v_uv - 0.5;
  vec2 zoomUv = 0.5 + d * (1.0 - pulse * 0.085);
  vec2 split = normalize(d + vec2(1e-5)) * (pulse * 0.022);
  float r = sampleClamp(u_tex, zoomUv + split).r;
  vec4 g = sampleClamp(u_tex, zoomUv);
  float b = sampleClamp(u_tex, zoomUv - split).b;
  vec3 col = vec3(r, g.g, b) * (1.0 + pulse * 0.18);
  outColor = vec4(clamp(col, 0.0, 1.0), g.a);
}`,

  // 5. Retro CRT Monitör (Bombeli ekran + RGB fosfor ızgarası + vinyet)
  crtMonitor: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_curve;
void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r2 = dot(p, p);
  vec2 warped = p * (1.0 + r2 * 0.14 * u_curve * u_amount);
  vec2 uv = warped * 0.5 + 0.5;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.02, 0.02, 0.03, 1.0);
    return;
  }
  float px = 0.0022 * u_amount;
  float r = sampleClamp(u_tex, uv + vec2(px, 0.0)).r;
  float g = sampleClamp(u_tex, uv).g;
  float b = sampleClamp(u_tex, uv - vec2(px, 0.0)).b;
  vec3 col = vec3(r, g, b);
  float scan = 1.0 - (0.22 * u_amount) * (0.5 + 0.5 * sin(uv.y * u_res.y * 1.65));
  float triad = 1.0 - (0.08 * u_amount) * (0.5 + 0.5 * sin(uv.x * u_res.x * 2.1));
  float vig = 1.0 - smoothstep(0.65, 1.35, length(p)) * 0.45 * u_amount;
  outColor = vec4(col * scan * triad * vig, 1.0);
}`,

  // 6. Odak Çerçevesi / Portrait Focus (Merkez net, kenarlar yumuşak bokeh)
  blurEdge: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_radius;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float dist = length((v_uv - 0.5) * vec2(1.0, u_res.y / max(u_res.x, 1.0)));
  float mask = smoothstep(u_radius * 0.45, u_radius * 0.45 + 0.34, dist);
  if (mask < 0.005) {
    outColor = base;
    return;
  }
  vec2 px = (12.0 * u_amount * mask) / max(u_res, vec2(1.0));
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 0.52359877;
    vec2 off = vec2(cos(a), sin(a)) * px;
    acc += sampleClamp(u_tex, v_uv + off * 0.55).rgb * 0.5 + sampleClamp(u_tex, v_uv + off).rgb * 0.5;
  }
  acc /= 12.0;
  outColor = vec4(mix(base.rgb, acc, mask), base.a);
}`,

  // 7. 2000'ler Handycam DV (Analog keskinlik halesi + sıcak renk kanaması)
  retroCamcorder: `${COMMON_GLSL}
uniform float u_amount;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec2 px = 2.4 / max(u_res, vec2(1.0));
  vec3 blur = (
    sampleClamp(u_tex, v_uv + vec2(px.x, 0.0)).rgb +
    sampleClamp(u_tex, v_uv - vec2(px.x, 0.0)).rgb
  ) * 0.5;
  // DV aşırı keskinlik (ringing) + hafif sıcak analog ton
  vec3 dvSharp = clamp(base.rgb + (base.rgb - blur) * (0.75 * u_amount), 0.0, 1.0);
  float cShift = 0.003 * u_amount;
  float r = sampleClamp(u_tex, v_uv + vec2(cShift, 0.0)).r;
  float b = sampleClamp(u_tex, v_uv - vec2(cShift, 0.0)).b;
  vec3 bleed = vec3(mix(dvSharp.r, r, 0.45), dvSharp.g, mix(dvSharp.b, b, 0.45));
  float n = (hash12(floor(v_uv * u_res * 0.5) + floor(u_time * 24.0)) - 0.5) * 0.06 * u_amount;
  vec3 warm = bleed * mix(vec3(1.0), vec3(1.04, 1.01, 0.94), u_amount);
  outColor = vec4(clamp(warm + n, 0.0, 1.0), base.a);
}`,

  // 8. Kamera Flaş Darbesi (Paparazzi / Beat Enstantane Flaşı)
  cameraFlash: `${COMMON_GLSL}
uniform float u_amount;
uniform float u_speed;
void main() {
  vec4 base = texture(u_tex, v_uv);
  float phase = fract(u_time * (u_speed * 0.5));
  float flash = exp(-phase * 11.0) * u_amount;
  vec2 d = v_uv - 0.5;
  float centerFalloff = 1.0 - smoothstep(0.1, 0.95, length(d)) * 0.35;
  vec3 col = base.rgb + vec3(1.0, 0.98, 0.94) * (flash * centerFalloff * 1.15);
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}`,
}

/* ── PRO GPU CHROMA KEY SHADER ── */

const CHROMA_KEY_SHADER = `${COMMON_GLSL}
uniform vec3 u_keyColor;
uniform float u_tolerance;
uniform float u_softness;
uniform float u_spill;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec3 col = base.rgb;
  float dist = length(col - u_keyColor) / 1.7320508;
  float edge = max(u_softness, 0.005);
  float alphaMask = smoothstep(u_tolerance, u_tolerance + edge, dist);
  if (u_spill > 0.001) {
    if (u_keyColor.b > u_keyColor.g && u_keyColor.b > u_keyColor.r) {
      float lim = max(col.r, col.g) * (1.0 + (1.0 - u_spill) * 0.6);
      if (col.b > lim) col.b = lim;
    } else if (col.g > col.r && col.g > col.b) {
      float lim = max(col.r, col.b) * (1.0 + (1.0 - u_spill) * 0.6);
      if (col.g > lim) col.g = lim;
    }
  }
  outColor = vec4(col, base.a * alphaMask);
}
`

/* ── PRO GPU COLOR GRADE (LIFT / GAMMA / GAIN) SHADER ── */

const COLOR_GRADE_SHADER = `${COMMON_GLSL}
uniform vec3 u_lift;
uniform float u_liftLuma;
uniform vec3 u_gamma;
uniform float u_gammaLuma;
uniform vec3 u_gain;
uniform float u_gainLuma;
uniform sampler2D u_curveTex;
uniform float u_hasCurves;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec3 col = base.rgb;
  col = col + (u_lift + vec3(u_liftLuma)) * (1.0 - col) * 0.45;
  col = col * max(vec3(0.05), 1.0 + (u_gain + vec3(u_gainLuma)) * 0.65);
  col = pow(max(col, vec3(0.0)), 1.0 / max(vec3(0.2), 1.0 + (u_gamma + vec3(u_gammaLuma)) * 0.55));
  col = clamp(col, 0.0, 1.0);
  if (u_hasCurves > 0.5) {
    col.r = texture(u_curveTex, vec2(col.r, 0.5)).r;
    col.g = texture(u_curveTex, vec2(col.g, 0.5)).g;
    col.b = texture(u_curveTex, vec2(col.b, 0.5)).b;
    col.r = texture(u_curveTex, vec2(col.r, 0.5)).a;
    col.g = texture(u_curveTex, vec2(col.g, 0.5)).a;
    col.b = texture(u_curveTex, vec2(col.b, 0.5)).a;
  }
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}
`

/* ── PRO GPU 3D LUT SHADER (WebGL2 Hardware Trilinear sampler3D) ── */

const LUT_3D_SHADER = `${COMMON_GLSL}
precision highp sampler3D;
uniform sampler3D u_lut;
uniform float u_lutSize;
uniform float u_lutAmount;
uniform vec3 u_domainMin;
uniform vec3 u_domainMax;
void main() {
  vec4 base = texture(u_tex, v_uv);
  vec3 span = max(u_domainMax - u_domainMin, vec3(1e-5));
  vec3 uvw = clamp((base.rgb - u_domainMin) / span, 0.0, 1.0);
  vec3 coord = (uvw * (u_lutSize - 1.0) + 0.5) / max(u_lutSize, 2.0);
  vec3 mapped = texture(u_lut, coord).rgb;
  vec3 col = mix(base.rgb, mapped, clamp(u_lutAmount, 0.0, 1.0));
  outColor = vec4(clamp(col, 0.0, 1.0), base.a);
}
`

/* ── PRO GPU A→B CROSS-CLIP TRANSITION SHADERS ── */

const TRANSITION_COMMON = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_texA;
uniform sampler2D u_texB;
uniform float u_progress;
uniform vec2 u_res;

float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec4 sampleA(vec2 uv) { return texture(u_texA, clamp(uv, vec2(0.001), vec2(0.999))); }
vec4 sampleB(vec2 uv) { return texture(u_texB, clamp(uv, vec2(0.001), vec2(0.999))); }
`

const TRANSITION_SHADERS: Record<string, string> = {
  crossDissolve: `${TRANSITION_COMMON}
void main() {
  float p = smoothstep(0.0, 1.0, u_progress);
  outColor = mix(sampleA(v_uv), sampleB(v_uv), p);
}`,

  dipBlack: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  vec4 col = (p < 0.5)
    ? mix(sampleA(v_uv), vec4(0.0, 0.0, 0.0, 1.0), smoothstep(0.0, 0.5, p))
    : mix(vec4(0.0, 0.0, 0.0, 1.0), sampleB(v_uv), smoothstep(0.5, 1.0, p));
  outColor = col;
}`,

  dipWhite: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  vec4 col = (p < 0.5)
    ? mix(sampleA(v_uv), vec4(1.0), smoothstep(0.0, 0.5, p))
    : mix(vec4(1.0), sampleB(v_uv), smoothstep(0.5, 1.0, p));
  outColor = col;
}`,

  // Parlaklık maskeli sinematik Luma Fade
  lumaFade: `${TRANSITION_COMMON}
void main() {
  vec4 a = sampleA(v_uv);
  vec4 b = sampleB(v_uv);
  float l = luma(b.rgb);
  float edge = u_progress * 1.25 - 0.125;
  float mask = smoothstep(edge - 0.18, edge + 0.18, l);
  outColor = mix(b, a, mask);
}`,

  // 35mm Film Burn (Sıcak pozlama yanığı ile sinematik geçiş)
  filmBurn: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float ease = p * p * (3.0 - 2.0 * p);
  float bell = pow(sin(p * 3.14159265), 1.15);
  vec4 a = sampleA(v_uv);
  vec4 b = sampleB(v_uv);
  float n = sin(v_uv.x * 8.0 + p * 6.0) * 0.5 + cos(v_uv.y * 6.0 - p * 5.0) * 0.5;
  vec3 burn = vec3(1.0, 0.45 + 0.28 * n, 0.1) * (bell * 1.85);
  vec3 base = mix(a.rgb, b.rgb, smoothstep(0.28, 0.72, ease));
  vec3 col = 1.0 - (1.0 - base) * (1.0 - clamp(burn * (0.5 + 0.5 * v_uv.x), 0.0, 1.0));
  outColor = vec4(col, 1.0);
}`,

  // Organik Işık Sızıntısı Geçişi
  lightLeak: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  vec4 a = sampleA(v_uv);
  vec4 b = sampleB(v_uv);
  float bell = sin(p * 3.14159265);
  vec2 c1 = vec2(mix(0.15, 0.85, p), 0.25);
  vec2 c2 = vec2(mix(0.85, 0.15, p), 0.78);
  float g1 = exp(-length(v_uv - c1) * 2.4);
  float g2 = exp(-length(v_uv - c2) * 2.8);
  vec3 leak = (vec3(1.0, 0.65, 0.28) * g1 + vec3(1.0, 0.28, 0.45) * g2) * bell * 1.35;
  vec3 base = mix(a.rgb, b.rgb, smoothstep(0.25, 0.75, p));
  outColor = vec4(1.0 - (1.0 - base) * (1.0 - clamp(leak, 0.0, 1.0)), 1.0);
}`,

  // Keskin Pozlama Flaşı
  flashCut: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  vec4 base = (p < 0.5) ? sampleA(v_uv) : sampleB(v_uv);
  float flash = pow(sin(p * 3.14159265), 1.6);
  outColor = vec4(clamp(base.rgb + vec3(flash * 1.25), 0.0, 1.0), 1.0);
}`,

  // Gerçek Whip Pan (Yönlü Motion Blur + RGB Split + Keskin S-Curve)
  whip: `${TRANSITION_COMMON}
uniform vec2 u_dir;
void main() {
  float p = u_progress;
  float ease = p < 0.5 ? 8.0 * p * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 4.0) * 0.5;
  float vel = pow(sin(p * 3.14159265), 1.35);
  vec2 offset = u_dir * ease;
  vec2 blurVec = u_dir * vel * 0.11;
  vec4 acc = vec4(0.0);
  for (int i = -6; i <= 6; i++) {
    float f = float(i) / 6.0;
    vec2 uvA = v_uv + offset + blurVec * f;
    vec2 uvB = v_uv + offset - u_dir + blurVec * f;
    bool inA = uvA.x >= 0.0 && uvA.x <= 1.0 && uvA.y >= 0.0 && uvA.y <= 1.0;
    vec4 s = inA ? sampleA(uvA) : sampleB(uvB);
    acc += s;
  }
  acc /= 13.0;
  vec2 rgbOff = u_dir * vel * 0.015;
  vec2 uvR = v_uv + offset + rgbOff;
  vec2 uvB2 = v_uv + offset - rgbOff;
  float r = (uvR.x >= 0.0 && uvR.x <= 1.0 && uvR.y >= 0.0 && uvR.y <= 1.0) ? sampleA(uvR).r : sampleB(uvR - u_dir).r;
  float b = (uvB2.x >= 0.0 && uvB2.x <= 1.0 && uvB2.y >= 0.0 && uvB2.y <= 1.0) ? sampleA(uvB2).b : sampleB(uvB2 - u_dir).b;
  outColor = vec4(mix(acc.r, r, 0.55 * vel), acc.g, mix(acc.b, b, 0.55 * vel), 1.0);
}`,

  // Optik Smooth Zoom In / Out (Lens Warp + Radial Blur)
  zoom: `${TRANSITION_COMMON}
uniform float u_zoomDir;
void main() {
  float p = u_progress;
  float ease = p < 0.5 ? 4.0 * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 3.0) * 0.5;
  float vel = pow(sin(p * 3.14159265), 1.25);
  vec2 d = v_uv - 0.5;
  float sA = (u_zoomDir > 0.0) ? mix(1.0, 0.36, ease) : mix(1.0, 1.95, ease);
  float sB = (u_zoomDir > 0.0) ? mix(1.95, 1.0, ease) : mix(0.36, 1.0, ease);
  vec4 accA = vec4(0.0);
  vec4 accB = vec4(0.0);
  for (int i = 0; i < 10; i++) {
    float f = float(i) / 9.0;
    float blur = 1.0 - f * vel * 0.16;
    accA += sampleA(0.5 + d * sA * blur);
    accB += sampleB(0.5 + d * sB * blur);
  }
  accA /= 10.0;
  accB /= 10.0;
  outColor = mix(accA, accB, smoothstep(0.25, 0.75, ease));
}`,

  // Sinematik Spin Blur Geçişi
  spin: `${TRANSITION_COMMON}
uniform float u_spinDir;
void main() {
  float p = u_progress;
  float vel = sin(p * 3.14159265);
  float angA = p * p * 1.570796 * u_spinDir;
  float angB = -(1.0 - p) * (1.0 - p) * 1.570796 * u_spinDir;
  vec2 d = v_uv - 0.5;
  vec4 accA = vec4(0.0);
  vec4 accB = vec4(0.0);
  for (int i = -3; i <= 3; i++) {
    float f = float(i) * 0.045 * vel * u_spinDir;
    float cA = cos(angA + f), sA = sin(angA + f);
    float cB = cos(angB + f), sB = sin(angB + f);
    vec2 uvA = vec2(d.x * cA - d.y * sA, d.x * sA + d.y * cA) + 0.5;
    vec2 uvB = vec2(d.x * cB - d.y * sB, d.x * sB + d.y * cB) + 0.5;
    accA += sampleA(uvA);
    accB += sampleB(uvB);
  }
  outColor = mix(accA / 7.0, accB / 7.0, smoothstep(0.3, 0.7, p));
}`,

  // Dijital Glitch Cut Geçişi
  glitchCut: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = sin(p * 3.14159265);
  float slice = floor(v_uv.y * 18.0);
  float rnd = hash12(vec2(slice, floor(p * 24.0)));
  float shift = (rnd - 0.5) * 0.22 * bell;
  vec2 uv = vec2(v_uv.x + shift, v_uv.y);
  float rgb = 0.025 * bell;
  bool useB = (p + (rnd - 0.5) * 0.35 * bell) > 0.5;
  vec4 col;
  if (!useB) {
    col = vec4(sampleA(uv + vec2(rgb, 0.0)).r, sampleA(uv).g, sampleA(uv - vec2(rgb, 0.0)).b, 1.0);
  } else {
    col = vec4(sampleB(uv + vec2(rgb, 0.0)).r, sampleB(uv).g, sampleB(uv - vec2(rgb, 0.0)).b, 1.0);
  }
  outColor = col;
}`,

  // RGB Split & Warp Geçişi
  rgbSplit: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = sin(p * 3.14159265);
  vec2 off = vec2(0.045 * bell, 0.01 * bell);
  vec4 a = vec4(sampleA(v_uv + off).r, sampleA(v_uv).g, sampleA(v_uv - off).b, 1.0);
  vec4 b = vec4(sampleB(v_uv - off).r, sampleB(v_uv).g, sampleB(v_uv + off).b, 1.0);
  outColor = mix(a, b, smoothstep(0.25, 0.75, p));
}`,

  // Lens Prism Geçişi
  prism: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = sin(p * 3.14159265);
  vec2 d = v_uv - 0.5;
  vec2 p1 = v_uv + d * 0.18 * bell;
  vec2 p2 = v_uv - d * 0.18 * bell;
  vec4 a = (sampleA(v_uv) + sampleA(p1) * 0.5 + sampleA(p2) * 0.5) * 0.5;
  vec4 b = (sampleB(v_uv) + sampleB(p1) * 0.5 + sampleB(p2) * 0.5) * 0.5;
  a.r = mix(a.r, sampleA(p1).r, bell * 0.6);
  b.b = mix(b.b, sampleB(p2).b, bell * 0.6);
  outColor = mix(a, b, smoothstep(0.2, 0.8, p));
}`,

  // Piksel Çözülme
  pixelDissolve: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = sin(p * 3.14159265);
  float blocks = mix(360.0, 18.0, bell);
  vec2 uv = floor(v_uv * blocks) / blocks;
  outColor = mix(sampleA(uv), sampleB(uv), smoothstep(0.3, 0.7, p));
}`,

  // Yumuşak Yönlü Silme (Soft Wipe)
  wipe: `${TRANSITION_COMMON}
uniform vec2 u_dir;
void main() {
  float proj = dot(v_uv - 0.5, u_dir) + 0.5;
  float edge = u_progress * 1.24 - 0.12;
  float mask = smoothstep(edge - 0.12, edge + 0.12, proj);
  outColor = mix(sampleB(v_uv), sampleA(v_uv), mask);
}`,

  // Dairesel İris Geçişi
  irisCircle: `${TRANSITION_COMMON}
void main() {
  vec2 p = v_uv - 0.5;
  p.x *= u_res.x / max(u_res.y, 1.0);
  float d = length(p);
  float maxR = length(vec2(0.5 * u_res.x / max(u_res.y, 1.0), 0.5)) + 0.08;
  float mask = smoothstep(u_progress * maxR - 0.05, u_progress * maxR + 0.05, d);
  outColor = mix(sampleB(v_uv), sampleA(v_uv), mask);
}`,

  // 16-tap Optik Bokeh Kamera Bulanıklığı Geçişi
  cameraBlur: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = pow(sin(p * 3.14159265), 1.15);
  vec2 px = (bell * 26.0) / max(u_res, vec2(1.0));
  vec4 accA = vec4(0.0);
  vec4 accB = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    float a = float(i) * 0.39269908;
    float r = (i < 8) ? 0.5 : 1.0;
    vec2 off = vec2(cos(a), sin(a)) * px * r;
    accA += sampleA(v_uv + off);
    accB += sampleB(v_uv + off);
  }
  outColor = mix(accA / 16.0, accB / 16.0, smoothstep(0.2, 0.8, p));
}`,

  // Darbe Sarsıntısı + Zoom Punch + RGB Kesim
  shakeCut: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = pow(sin(p * 3.14159265), 1.4);
  float sx = sin(p * 42.0) * 0.032 * bell;
  float sy = cos(p * 37.0) * 0.025 * bell;
  float zoom = 1.0 - bell * 0.14;
  vec2 uv = 0.5 + (v_uv - 0.5) * zoom + vec2(sx, sy);
  vec2 rgb = vec2(0.014 * bell, 0.0);
  vec4 a = vec4(sampleA(uv + rgb).r, sampleA(uv).g, sampleA(uv - rgb).b, 1.0);
  vec4 b = vec4(sampleB(uv + rgb).r, sampleB(uv).g, sampleB(uv - rgb).b, 1.0);
  outColor = mix(a, b, smoothstep(0.42, 0.58, p));
}`,

  // Agresif Whip Zoom-Through
  whipZoom: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float ease = p < 0.5 ? 8.0 * p * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 4.0) * 0.5;
  float vel = pow(sin(p * 3.14159265), 1.4);
  vec2 d = v_uv - 0.5;
  float sA = mix(1.0, 0.22, ease);
  float sB = mix(2.4, 1.0, ease);
  vec4 accA = vec4(0.0);
  vec4 accB = vec4(0.0);
  for (int i = 0; i < 10; i++) {
    float f = float(i) / 9.0;
    float blur = 1.0 - f * vel * 0.24;
    accA += sampleA(0.5 + d * sA * blur);
    accB += sampleB(0.5 + d * sB * blur);
  }
  vec4 base = mix(accA / 10.0, accB / 10.0, smoothstep(0.32, 0.68, ease));
  vec2 split = normalize(d + vec2(1e-5)) * (vel * 0.018);
  vec4 col = vec4(
    mix(base.r, (ease < 0.5 ? sampleA(0.5 + d * sA + split) : sampleB(0.5 + d * sB + split)).r, 0.5 * vel),
    base.g,
    mix(base.b, (ease < 0.5 ? sampleA(0.5 + d * sA - split) : sampleB(0.5 + d * sB - split)).b, 0.5 * vel),
    1.0
  );
  outColor = col;
}`,

  // Sıcak Enstantane Flaş + Halation Yanığı
  burnFlash: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float flash = pow(sin(p * 3.14159265), 2.2);
  vec4 base = (p < 0.5) ? sampleA(v_uv) : sampleB(v_uv);
  vec3 warm = vec3(1.1, 0.72, 0.35) * (flash * 1.45);
  vec3 col = 1.0 - (1.0 - base.rgb) * (1.0 - clamp(warm, 0.0, 1.0));
  outColor = vec4(clamp(col + vec3(flash * 0.35), 0.0, 1.0), 1.0);
}`,

  // İki Yana Açılan Sinematik Perde + Merkez Işık Çizgisi
  splitCurtain: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float ease = p < 0.5 ? 4.0 * p * p * p : 1.0 - pow(-2.0 * p + 2.0, 3.0) * 0.5;
  float halfGap = ease * 0.52;
  float d = abs(v_uv.x - 0.5);
  float mask = smoothstep(halfGap - 0.015, halfGap + 0.015, d);
  vec2 shiftedA = vec2(v_uv.x + (v_uv.x < 0.5 ? halfGap : -halfGap), v_uv.y);
  vec4 a = sampleA(shiftedA);
  vec4 b = sampleB(v_uv);
  float seamGlow = exp(-abs(d - halfGap) * 45.0) * sin(p * 3.14159265);
  vec3 col = mix(b.rgb, a.rgb, mask) + vec3(1.0, 0.82, 0.48) * (seamGlow * 0.65);
  outColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,

  // Sıvı Lens Dalgası (Wave Warp) Geçişi
  waveWarp: `${TRANSITION_COMMON}
void main() {
  float p = u_progress;
  float bell = sin(p * 3.14159265);
  vec2 disp = vec2(
    sin(v_uv.y * 18.0 + p * 12.0),
    cos(v_uv.x * 14.0 - p * 10.0)
  ) * (0.045 * bell);
  vec4 a = sampleA(v_uv + disp);
  vec4 b = sampleB(v_uv - disp);
  outColor = mix(a, b, smoothstep(0.22, 0.78, p));
}`,
}

export const GPU_EFFECT_TYPES = new Set([
  'glow',
  'bloom',
  'halation',
  'anamorphicFlare',
  'motionBlur',
  'radialBlur',
  'tiltShift',
  'chromatic',
  'fisheye',
  'ripple',
  'kaleidoscope',
  'vhs',
  'glitch',
  'grain',
  'vignette',
  'neon',
  'halftone',
  'dream',
  'sharpen',
  'clarity',
  'astralGlow',
  'goldenDream',
  'prismSplit',
  'rgbPulse',
  'crtMonitor',
  'blurEdge',
  'retroCamcorder',
  'cameraFlash',
])

export class WebGLEngine {
  readonly canvas: HTMLCanvasElement
  private gl: WebGL2RenderingContext | null
  private quadVao: WebGLVertexArrayObject | null = null
  private programs = new Map<string, WebGLProgram>()
  private lutTextures = new Map<string, { tex: WebGLTexture; size: number }>()
  private texA: WebGLTexture | null = null
  private texB: WebGLTexture | null = null
  private fbA: WebGLFramebuffer | null = null
  private fbB: WebGLFramebuffer | null = null
  private texTransA: WebGLTexture | null = null
  private texTransB: WebGLTexture | null = null
  private curveTex: WebGLTexture | null = null
  private width = 0
  private height = 0

  constructor() {
    this.canvas = document.createElement('canvas')
    const gl = this.canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    })
    this.gl = gl
    if (gl) this.initQuad(gl)
  }

  get available(): boolean {
    return this.gl !== null
  }

  private initQuad(gl: WebGL2RenderingContext): void {
    const vao = gl.createVertexArray()
    const buf = gl.createBuffer()
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.quadVao = vao
  }

  private compile(key: string, fragSrc: string): WebGLProgram | null {
    const cached = this.programs.get(key)
    if (cached) return cached
    const gl = this.gl
    if (!gl) return null

    const vs = gl.createShader(gl.VERTEX_SHADER)!
    gl.shaderSource(vs, VERT_SRC)
    gl.compileShader(vs)
    if (!gl.getShaderParameter(vs, gl.COMPILE_STATUS)) {
      console.warn('WebGL VS error:', gl.getShaderInfoLog(vs))
      gl.deleteShader(vs)
      return null
    }

    const fs = gl.createShader(gl.FRAGMENT_SHADER)!
    gl.shaderSource(fs, fragSrc)
    gl.compileShader(fs)
    if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) {
      console.warn(`WebGL FS error (${key}):`, gl.getShaderInfoLog(fs))
      gl.deleteShader(vs)
      gl.deleteShader(fs)
      return null
    }

    const prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.bindAttribLocation(prog, 0, 'a_pos')
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)

    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn(`WebGL link error (${key}):`, gl.getProgramInfoLog(prog))
      gl.deleteProgram(prog)
      return null
    }

    this.programs.set(key, prog)
    return prog
  }

  private createTexture(gl: WebGL2RenderingContext, w: number, h: number): WebGLTexture {
    const tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    return tex
  }

  private ensureSize(w: number, h: number): void {
    const gl = this.gl
    if (!gl) return
    if (this.width === w && this.height === h && this.texA && this.texB) return
    this.width = w
    this.height = h
    this.canvas.width = w
    this.canvas.height = h

    if (this.texA) gl.deleteTexture(this.texA)
    if (this.texB) gl.deleteTexture(this.texB)
    if (this.fbA) gl.deleteFramebuffer(this.fbA)
    if (this.fbB) gl.deleteFramebuffer(this.fbB)
    if (this.texTransA) gl.deleteTexture(this.texTransA)
    if (this.texTransB) gl.deleteTexture(this.texTransB)

    this.texA = this.createTexture(gl, w, h)
    this.texB = this.createTexture(gl, w, h)
    this.fbA = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbA)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texA, 0)

    this.fbB = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbB)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texB, 0)

    this.texTransA = this.createTexture(gl, w, h)
    this.texTransB = this.createTexture(gl, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  private isNeutralGrade(grade: ColorGrade): boolean {
    if (hasActiveCurves(grade.curves)) return false
    return (
      Math.abs(grade.lift.r) < 0.001 &&
      Math.abs(grade.lift.g) < 0.001 &&
      Math.abs(grade.lift.b) < 0.001 &&
      Math.abs(grade.lift.luma) < 0.001 &&
      Math.abs(grade.gamma.r) < 0.001 &&
      Math.abs(grade.gamma.g) < 0.001 &&
      Math.abs(grade.gamma.b) < 0.001 &&
      Math.abs(grade.gamma.luma) < 0.001 &&
      Math.abs(grade.gain.r) < 0.001 &&
      Math.abs(grade.gain.g) < 0.001 &&
      Math.abs(grade.gain.b) < 0.001 &&
      Math.abs(grade.gain.luma) < 0.001
    )
  }

  private bindCurveUniform(gl: WebGL2RenderingContext, prog: WebGLProgram, curves?: ColorCurves): void {
    const active = hasActiveCurves(curves)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_hasCurves'), active ? 1.0 : 0.0)
    if (!this.curveTex) {
      const tex = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      this.curveTex = tex
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.curveTex)
    if (active) {
      const data = buildCurveLutData(curves)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data)
    } else {
      const neutral = new Uint8Array([0, 0, 0, 0])
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, neutral)
    }
    gl.uniform1i(gl.getUniformLocation(prog, 'u_curveTex'), 1)
  }

  private getOrCreateLutTexture(lut: Lut3D): WebGLTexture | null {
    const gl = this.gl
    if (!gl) return null
    const existing = this.lutTextures.get(lut.id)
    if (existing) {
      if (existing.size === lut.size) return existing.tex
      gl.deleteTexture(existing.tex)
      this.lutTextures.delete(lut.id)
    }

    const size = lut.size
    const total = size * size * size
    if (size < 2 || lut.data.length < total * 3) return null

    if (this.lutTextures.size >= 32) {
      const oldestKey = this.lutTextures.keys().next().value
      if (oldestKey !== undefined) {
        const oldest = this.lutTextures.get(oldestKey)
        if (oldest) gl.deleteTexture(oldest.tex)
        this.lutTextures.delete(oldestKey)
      }
    }

    const rgba = new Uint8Array(total * 4)
    const src = lut.data
    for (let i = 0, j = 0; i < total * 3; i += 3, j += 4) {
      const r = src[i]
      const g = src[i + 1]
      const b = src[i + 2]
      rgba[j] = r <= 0 ? 0 : r >= 1 ? 255 : Math.round(r * 255)
      rgba[j + 1] = g <= 0 ? 0 : g >= 1 ? 255 : Math.round(g * 255)
      rgba[j + 2] = b <= 0 ? 0 : b >= 1 ? 255 : Math.round(b * 255)
      rgba[j + 3] = 255
    }

    const tex = gl.createTexture()
    if (!tex) return null
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_3D, tex)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, size, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
    gl.bindTexture(gl.TEXTURE_3D, null)

    this.lutTextures.set(lut.id, { tex, size })
    return tex
  }

  /**
   * Birleşik tek-upload GPU klip işleme hattı:
   * sourceCanvas'ı GPU'ya TEK SEFERDE yükler, aktif aşamaları
   * (chroma -> GPU effects -> colorGrade -> 3D LUT) ping-pong ile işler
   * ve sonucu targetCtx'e TEK SEFERDE geri kopyalar.
   */
  processClipLayer(
    sourceCanvas: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    opts: {
      chroma?: ChromaKey
      effects?: ClipEffect[]
      colorGrade?: ColorGrade
      lut?: Lut3D
      lutAmount?: number
      time: number
    },
  ): {
    chromaDone: boolean
    gpuEffectsDone: boolean
    colorGradeDone: boolean
    lutDone: boolean
  } {
    const result = {
      chromaDone: false,
      gpuEffectsDone: false,
      colorGradeDone: false,
      lutDone: false,
    }
    const gl = this.gl
    if (!gl || !this.quadVao || w < 2 || h < 2) return result

    const passes: Array<{
      prog: WebGLProgram
      bind: () => void
    }> = []

    // 1. Chroma Key
    if (opts.chroma?.enabled) {
      const chroma = opts.chroma
      const prog = this.compile('chromaKey', CHROMA_KEY_SHADER)
      if (prog) {
        const [kr, kg, kb] = hexToRgb(chroma.color)
        const tol = Math.max(0.01, Math.min(1, chroma.similarity))
        const soft = Math.max(0.005, Math.min(0.6, chroma.smoothness))
        const spill = Math.max(0, Math.min(1, chroma.spill))
        passes.push({
          prog,
          bind: () => {
            gl.uniform3f(gl.getUniformLocation(prog, 'u_keyColor'), kr / 255, kg / 255, kb / 255)
            gl.uniform1f(gl.getUniformLocation(prog, 'u_tolerance'), tol)
            gl.uniform1f(gl.getUniformLocation(prog, 'u_softness'), soft)
            gl.uniform1f(gl.getUniformLocation(prog, 'u_spill'), spill)
          },
        })
        result.chromaDone = true
      }
    }

    // 2. GPU Effects
    const gpuEffects = (opts.effects ?? []).filter((e) => e.enabled && GPU_EFFECT_TYPES.has(e.type))
    if (gpuEffects.length > 0) {
      let allCompiled = true
      const effectPasses: Array<{ prog: WebGLProgram; bind: () => void }> = []
      for (const e of gpuEffects) {
        const shaderKey =
          e.type === 'glow' || e.type === 'halation'
            ? 'bloom'
            : e.type === 'clarity'
              ? 'sharpen'
              : e.type
        const src = EFFECT_SHADERS[shaderKey]
        if (!src) {
          allCompiled = false
          continue
        }
        const prog = this.compile(`fx_${shaderKey}`, src)
        if (!prog) {
          allCompiled = false
          continue
        }
        effectPasses.push({
          prog,
          bind: () => this.bindEffectUniforms(gl, prog, e),
        })
      }
      if (allCompiled && effectPasses.length === gpuEffects.length) {
        passes.push(...effectPasses)
        result.gpuEffectsDone = true
      }
    }

    // 3. Color Grade (Lift / Gamma / Gain)
    if (opts.colorGrade?.enabled) {
      const grade = opts.colorGrade
      if (this.isNeutralGrade(grade)) {
        result.colorGradeDone = true
      } else {
        const prog = this.compile('colorGrade', COLOR_GRADE_SHADER)
        if (prog) {
          passes.push({
            prog,
            bind: () => {
              gl.uniform3f(gl.getUniformLocation(prog, 'u_lift'), grade.lift.r, grade.lift.g, grade.lift.b)
              gl.uniform1f(gl.getUniformLocation(prog, 'u_liftLuma'), grade.lift.luma)
              gl.uniform3f(gl.getUniformLocation(prog, 'u_gamma'), grade.gamma.r, grade.gamma.g, grade.gamma.b)
              gl.uniform1f(gl.getUniformLocation(prog, 'u_gammaLuma'), grade.gamma.luma)
              gl.uniform3f(gl.getUniformLocation(prog, 'u_gain'), grade.gain.r, grade.gain.g, grade.gain.b)
              gl.uniform1f(gl.getUniformLocation(prog, 'u_gainLuma'), grade.gain.luma)
              this.bindCurveUniform(gl, prog, grade.curves)
            },
          })
          result.colorGradeDone = true
        }
      }
    }

    // 4. 3D LUT (WebGL2 sampler3D hardware trilinear)
    if (opts.lut) {
      const lut = opts.lut
      const amount = Math.max(0, Math.min(1, opts.lutAmount ?? 1))
      if (amount <= 0.001) {
        result.lutDone = true
      } else {
        const prog = this.compile('lut3d', LUT_3D_SHADER)
        const lutTex = prog ? this.getOrCreateLutTexture(lut) : null
        if (prog && lutTex) {
          passes.push({
            prog,
            bind: () => {
              gl.activeTexture(gl.TEXTURE1)
              gl.bindTexture(gl.TEXTURE_3D, lutTex)
              gl.uniform1i(gl.getUniformLocation(prog, 'u_lut'), 1)
              gl.uniform1f(gl.getUniformLocation(prog, 'u_lutSize'), lut.size)
              gl.uniform1f(gl.getUniformLocation(prog, 'u_lutAmount'), amount)
              gl.uniform3f(
                gl.getUniformLocation(prog, 'u_domainMin'),
                lut.domainMin[0],
                lut.domainMin[1],
                lut.domainMin[2],
              )
              gl.uniform3f(
                gl.getUniformLocation(prog, 'u_domainMax'),
                lut.domainMax[0],
                lut.domainMax[1],
                lut.domainMax[2],
              )
            },
          })
          result.lutDone = true
        }
      }
    }

    if (passes.length === 0) return result

    this.ensureSize(w, h)
    if (!this.texA || !this.texB || !this.fbA || !this.fbB) {
      return {
        chromaDone: false,
        gpuEffectsDone: false,
        colorGradeDone: Boolean(opts.colorGrade?.enabled && this.isNeutralGrade(opts.colorGrade)),
        lutDone: Boolean(opts.lut && Math.max(0, Math.min(1, opts.lutAmount ?? 1)) <= 0.001),
      }
    }

    gl.viewport(0, 0, w, h)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texA)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas)
    } catch {
      return {
        chromaDone: false,
        gpuEffectsDone: false,
        colorGradeDone: Boolean(opts.colorGrade?.enabled && this.isNeutralGrade(opts.colorGrade)),
        lutDone: Boolean(opts.lut && Math.max(0, Math.min(1, opts.lutAmount ?? 1)) <= 0.001),
      }
    }

    let readTex = this.texA
    let writeFb = this.fbB
    let writeTex = this.texB

    gl.bindVertexArray(this.quadVao)

    for (let idx = 0; idx < passes.length; idx++) {
      const pass = passes[idx]
      const isLast = idx === passes.length - 1

      gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : writeFb)
      gl.useProgram(pass.prog)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, readTex)
      gl.uniform1i(gl.getUniformLocation(pass.prog, 'u_tex'), 0)
      gl.uniform2f(gl.getUniformLocation(pass.prog, 'u_res'), w, h)
      gl.uniform1f(gl.getUniformLocation(pass.prog, 'u_time'), opts.time)

      pass.bind()
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (!isLast) {
        const tmpTex = readTex
        readTex = writeTex
        writeTex = tmpTex
        writeFb = writeTex === this.texA ? this.fbA : this.fbB
      }
    }

    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_3D, null)
    gl.activeTexture(gl.TEXTURE0)

    targetCtx.save()
    targetCtx.setTransform(1, 0, 0, 1, 0, 0)
    targetCtx.clearRect(0, 0, w, h)
    targetCtx.drawImage(this.canvas, 0, 0, w, h)
    targetCtx.restore()
    return result
  }

  dispose(): void {
    const gl = this.gl
    if (!gl) return
    for (const prog of this.programs.values()) gl.deleteProgram(prog)
    this.programs.clear()
    for (const entry of this.lutTextures.values()) gl.deleteTexture(entry.tex)
    this.lutTextures.clear()
    if (this.texA) gl.deleteTexture(this.texA)
    if (this.texB) gl.deleteTexture(this.texB)
    if (this.fbA) gl.deleteFramebuffer(this.fbA)
    if (this.fbB) gl.deleteFramebuffer(this.fbB)
    if (this.texTransA) gl.deleteTexture(this.texTransA)
    if (this.texTransB) gl.deleteTexture(this.texTransB)
    if (this.curveTex) gl.deleteTexture(this.curveTex)
    if (this.quadVao) gl.deleteVertexArray(this.quadVao)
    this.texA = null
    this.texB = null
    this.fbA = null
    this.fbB = null
    this.texTransA = null
    this.texTransB = null
    this.curveTex = null
    this.quadVao = null
  }

  /**
   * Klibin GPU destekli efekt zincirini tek seferde ping-pong framebuffer ile işler.
   * Başarılı olursa işlenen sonucu hedef 2D canvas'a geri yazar ve true döner.
   */
  applyEffects(
    sourceCanvas: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    effects: ClipEffect[],
    time: number,
  ): boolean {
    const gl = this.gl
    if (!gl || !this.quadVao || w < 2 || h < 2) return false
    const gpuEffects = effects.filter((e) => e.enabled && GPU_EFFECT_TYPES.has(e.type))
    if (!gpuEffects.length) return false

    this.ensureSize(w, h)
    if (!this.texA || !this.texB || !this.fbA || !this.fbB) return false

    gl.viewport(0, 0, w, h)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texA)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas)
    } catch {
      return false
    }

    let readTex = this.texA
    let writeFb = this.fbB
    let writeTex = this.texB

    gl.bindVertexArray(this.quadVao)

    for (let idx = 0; idx < gpuEffects.length; idx++) {
      const e = gpuEffects[idx]
      const isLast = idx === gpuEffects.length - 1
      const shaderKey =
        e.type === 'glow' || e.type === 'halation'
          ? 'bloom'
          : e.type === 'clarity'
            ? 'sharpen'
            : e.type
      const src = EFFECT_SHADERS[shaderKey]
      if (!src) continue
      const prog = this.compile(`fx_${shaderKey}`, src)
      if (!prog) continue

      gl.bindFramebuffer(gl.FRAMEBUFFER, isLast ? null : writeFb)
      gl.useProgram(prog)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, readTex)
      gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0)
      gl.uniform2f(gl.getUniformLocation(prog, 'u_res'), w, h)
      gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), time)

      this.bindEffectUniforms(gl, prog, e)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      if (!isLast) {
        const tmpTex = readTex
        readTex = writeTex
        writeTex = tmpTex
        writeFb = writeTex === this.texA ? this.fbA : this.fbB
      }
    }

    gl.bindVertexArray(null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)

    targetCtx.save()
    targetCtx.setTransform(1, 0, 0, 1, 0, 0)
    targetCtx.clearRect(0, 0, w, h)
    targetCtx.drawImage(this.canvas, 0, 0, w, h)
    targetCtx.restore()
    return true
  }

  /**
   * ASC CDL / Lumetri Lift-Gamma-Gain GPU renk derecelendirme.
   */
  applyColorGrade(
    sourceCanvas: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    w: number,
    h: number,
    grade: ColorGrade,
  ): boolean {
    const gl = this.gl
    if (!gl || !this.quadVao || w < 2 || h < 2 || !grade.enabled) return false

    if (this.isNeutralGrade(grade)) return true

    const prog = this.compile('colorGrade', COLOR_GRADE_SHADER)
    if (!prog) return false

    this.ensureSize(w, h)
    if (!this.texA) return false

    gl.viewport(0, 0, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texA)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas)
    } catch {
      return false
    }

    gl.useProgram(prog)
    gl.uniform1i(gl.getUniformLocation(prog, 'u_tex'), 0)
    gl.uniform2f(gl.getUniformLocation(prog, 'u_res'), w, h)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), 0)
    gl.uniform3f(gl.getUniformLocation(prog, 'u_lift'), grade.lift.r, grade.lift.g, grade.lift.b)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_liftLuma'), grade.lift.luma)
    gl.uniform3f(gl.getUniformLocation(prog, 'u_gamma'), grade.gamma.r, grade.gamma.g, grade.gamma.b)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_gammaLuma'), grade.gamma.luma)
    gl.uniform3f(gl.getUniformLocation(prog, 'u_gain'), grade.gain.r, grade.gain.g, grade.gain.b)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_gainLuma'), grade.gain.luma)
    this.bindCurveUniform(gl, prog, grade.curves)

    gl.bindVertexArray(this.quadVao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)

    targetCtx.save()
    targetCtx.setTransform(1, 0, 0, 1, 0, 0)
    targetCtx.clearRect(0, 0, w, h)
    targetCtx.drawImage(this.canvas, 0, 0, w, h)
    targetCtx.restore()
    return true
  }

  private bindEffectUniforms(gl: WebGL2RenderingContext, prog: WebGLProgram, e: ClipEffect): void {
    const amount = Number(effectParam(e, 'amount', 0.5))
    switch (e.type) {
      case 'glow': {
        const [r, g, b] = hexToRgb(String(effectParam(e, 'color', '#ffffff')))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), Number(effectParam(e, 'radius', 18)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), 0.48)
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), r / 255, g / 255, b / 255)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_halation'), 0.0)
        break
      }
      case 'bloom': {
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), Number(effectParam(e, 'radius', 26)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), Number(effectParam(e, 'threshold', 0.5)))
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), 1, 1, 1)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_halation'), 0.0)
        break
      }
      case 'halation': {
        const spread = Number(effectParam(e, 'spread', 1.8))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), 14 + spread * 12)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), Number(effectParam(e, 'threshold', 0.65)))
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), 1.0, 0.55, 0.25)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_halation'), 1.0)
        break
      }
      case 'anamorphicFlare': {
        const [r, g, b] = hexToRgb(String(effectParam(e, 'color', '#38bdf8')))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_width'), Number(effectParam(e, 'width', 1.2)))
        gl.uniform2f(
          gl.getUniformLocation(prog, 'u_pos'),
          Number(effectParam(e, 'x', 0.5)),
          1.0 - Number(effectParam(e, 'y', 0.35)),
        )
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), r / 255, g / 255, b / 255)
        break
      }
      case 'motionBlur':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180)
        break
      case 'radialBlur':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform2f(
          gl.getUniformLocation(prog, 'u_center'),
          Number(effectParam(e, 'x', 0.5)),
          1.0 - Number(effectParam(e, 'y', 0.5)),
        )
        break
      case 'tiltShift':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_pos'), 1.0 - Number(effectParam(e, 'position', 0.5)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_band'), Number(effectParam(e, 'band', 0.24)))
        break
      case 'chromatic':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_offset'), Number(effectParam(e, 'offset', 7)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180)
        break
      case 'fisheye':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        break
      case 'ripple':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_freq'), Number(effectParam(e, 'frequency', 10)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_speed'), Number(effectParam(e, 'speed', 1.5)))
        break
      case 'kaleidoscope':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_segments'), Number(effectParam(e, 'segments', 6)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_angle'), (Number(effectParam(e, 'angle', 0)) * Math.PI) / 180)
        break
      case 'vhs':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_jitter'), Number(effectParam(e, 'jitter', 0.5)))
        break
      case 'glitch':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_bands'), Number(effectParam(e, 'bands', 12)))
        break
      case 'grain':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), Number(effectParam(e, 'size', 2)))
        break
      case 'vignette': {
        const [r, g, b] = hexToRgb(String(effectParam(e, 'color', '#000000')))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), Number(effectParam(e, 'size', 0.55)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_roundness'), Number(effectParam(e, 'roundness', 0.5)))
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), r / 255, g / 255, b / 255)
        break
      }
      case 'neon': {
        const [r, g, b] = hexToRgb(String(effectParam(e, 'color', '#22d3ee')))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), Number(effectParam(e, 'threshold', 0.22)))
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), r / 255, g / 255, b / 255)
        break
      }
      case 'halftone':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_size'), Number(effectParam(e, 'size', 8)))
        break
      case 'dream':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        break
      case 'sharpen':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount * 1.6)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), 1.2)
        break
      case 'clarity':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount * 1.1)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), 5.5)
        break
      case 'astralGlow': {
        const [r, g, b] = hexToRgb(String(effectParam(e, 'color', '#fff3c4')))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_threshold'), Number(effectParam(e, 'threshold', 0.68)))
        gl.uniform1f(gl.getUniformLocation(prog, 'u_length'), Number(effectParam(e, 'length', 1.2)))
        gl.uniform3f(gl.getUniformLocation(prog, 'u_color'), r / 255, g / 255, b / 255)
        break
      }
      case 'goldenDream':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_lift'), Number(effectParam(e, 'lift', 0.55)))
        break
      case 'prismSplit':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_spread'), Number(effectParam(e, 'spread', 1.2)))
        break
      case 'rgbPulse':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_speed'), Number(effectParam(e, 'speed', 2.0)))
        break
      case 'crtMonitor':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_curve'), Number(effectParam(e, 'curve', 0.7)))
        break
      case 'blurEdge':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_radius'), Number(effectParam(e, 'radius', 0.55)))
        break
      case 'retroCamcorder':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        break
      case 'cameraFlash':
        gl.uniform1f(gl.getUniformLocation(prog, 'u_amount'), amount)
        gl.uniform1f(gl.getUniformLocation(prog, 'u_speed'), Number(effectParam(e, 'speed', 2.5)))
        break
    }
  }

  /**
   * Gerçek A→B Cross-Clip GPU Geçişi:
   * Çıkan klibi (canvasA) ve giren klibi (canvasB) aynı anda GPU shader'da harmanlar.
   */
  renderTransition(
    canvasA: HTMLCanvasElement,
    canvasB: HTMLCanvasElement,
    targetCtx: CanvasRenderingContext2D,
    kind: string,
    progress: number,
    w: number,
    h: number,
  ): boolean {
    const gl = this.gl
    if (!gl || !this.quadVao || w < 2 || h < 2) return false

    const resolved = this.resolveTransitionShader(kind)
    if (!resolved) return false

    const prog = this.compile(`tr_${resolved.shader}`, TRANSITION_SHADERS[resolved.shader])
    if (!prog) return false

    this.ensureSize(w, h)
    if (!this.texTransA || !this.texTransB) return false

    gl.viewport(0, 0, w, h)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)

    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.texTransA)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvasA)
    } catch {
      return false
    }

    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.texTransB)
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvasB)
    } catch {
      return false
    }

    gl.useProgram(prog)
    gl.uniform1i(gl.getUniformLocation(prog, 'u_texA'), 0)
    gl.uniform1i(gl.getUniformLocation(prog, 'u_texB'), 1)
    gl.uniform1f(gl.getUniformLocation(prog, 'u_progress'), Math.max(0, Math.min(1, progress)))
    gl.uniform2f(gl.getUniformLocation(prog, 'u_res'), w, h)

    if (resolved.dir) {
      gl.uniform2f(gl.getUniformLocation(prog, 'u_dir'), resolved.dir[0], resolved.dir[1])
    }
    if (resolved.zoomDir !== undefined) {
      gl.uniform1f(gl.getUniformLocation(prog, 'u_zoomDir'), resolved.zoomDir)
    }
    if (resolved.spinDir !== undefined) {
      gl.uniform1f(gl.getUniformLocation(prog, 'u_spinDir'), resolved.spinDir)
    }

    gl.bindVertexArray(this.quadVao)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    gl.bindVertexArray(null)

    targetCtx.save()
    targetCtx.setTransform(1, 0, 0, 1, 0, 0)
    targetCtx.drawImage(this.canvas, 0, 0, w, h)
    targetCtx.restore()
    return true
  }

  private resolveTransitionShader(kind: string): {
    shader: string
    dir?: [number, number]
    zoomDir?: number
    spinDir?: number
  } | null {
    switch (kind) {
      case 'fade':
      case 'dissolve':
      case 'crossDissolve':
        return { shader: 'crossDissolve' }
      case 'flashBlack':
      case 'dipBlack':
        return { shader: 'dipBlack' }
      case 'dipWhite':
        return { shader: 'dipWhite' }
      case 'lumaFade':
        return { shader: 'lumaFade' }
      case 'filmBurn':
      case 'filmBurnSimple':
      case 'filmBurnHeavy':
        return { shader: 'filmBurn' }
      case 'lightLeak':
      case 'lightLeakWarm':
      case 'lightLeakCool':
        return { shader: 'lightLeak' }
      case 'flashWhite':
      case 'flashCut':
        return { shader: 'flashCut' }
      case 'whipLeft':
      case 'slideLeft':
      case 'pushLeft':
        return { shader: 'whip', dir: [1, 0] }
      case 'whipRight':
      case 'slideRight':
      case 'pushRight':
        return { shader: 'whip', dir: [-1, 0] }
      case 'whipUp':
      case 'slideUp':
      case 'pushUp':
        return { shader: 'whip', dir: [0, -1] }
      case 'whipDown':
      case 'slideDown':
      case 'pushDown':
        return { shader: 'whip', dir: [0, 1] }
      case 'zoomIn':
      case 'crossZoom':
        return { shader: 'zoom', zoomDir: 1 }
      case 'zoomOut':
      case 'pullBack':
        return { shader: 'zoom', zoomDir: -1 }
      case 'spin':
      case 'spinCW':
        return { shader: 'spin', spinDir: 1 }
      case 'spinCCW':
        return { shader: 'spin', spinDir: -1 }
      case 'glitchCut':
      case 'glitchBlocks':
      case 'glitchSlice':
      case 'datamosh':
        return { shader: 'glitchCut' }
      case 'glitchRGB':
      case 'rgbShift':
      case 'chromaticAberration':
        return { shader: 'rgbSplit' }
      case 'prism':
        return { shader: 'prism' }
      case 'dissolvePixel':
      case 'pixelateIn':
        return { shader: 'pixelDissolve' }
      case 'wipeLeft':
        return { shader: 'wipe', dir: [1, 0] }
      case 'wipeRight':
        return { shader: 'wipe', dir: [-1, 0] }
      case 'wipeUp':
        return { shader: 'wipe', dir: [0, -1] }
      case 'wipeDown':
        return { shader: 'wipe', dir: [0, 1] }
      case 'circle':
      case 'circleOpen':
      case 'irisRound':
        return { shader: 'irisCircle' }
      case 'cameraBlur':
        return { shader: 'cameraBlur' }
      case 'shakeCut':
        return { shader: 'shakeCut' }
      case 'whipZoom':
        return { shader: 'whipZoom' }
      case 'burnFlash':
        return { shader: 'burnFlash' }
      case 'splitCurtain':
        return { shader: 'splitCurtain' }
      case 'waveWarp':
        return { shader: 'waveWarp' }
      default:
        return { shader: 'crossDissolve' }
    }
  }
}
