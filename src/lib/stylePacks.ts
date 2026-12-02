/**
 * Chester Style Packs — 11 Kilnframe stili → Chester "Effect Pack" formatı
 * Her paket: transitions + effects + textAnimations + sfxPalette + colorGrade
 */

import type { TransitionKind, TextAnimation, FilterId } from '../types';
import { EFFECT_MAP } from './effects';
import { TRANSITIONS } from './transitions';

export interface StylePack {
  id: string;
  name: string;
  description: string;
  thumbnail?: string;
  /** Geçiş türleri (sıralı: intro → outro → arası) */
  transitions: {
    in: string[];
    out: string[];
    between: string[];
  };
  /** Efektler (clip'e uygulanacak) */
  effects: FilterId[];
  /** Yazı animasyonları */
  textAnimations: {
    title: string;
    subtitle: string;
    callout: string;
    lowerThird: string;
  };
  /** SFX palet adı (sfxPalette.ts) */
  sfxPalette: string;
  /** Renk grading (LUT adı veya CSS filter) */
  colorGrade: string;
  /** Önerilen kullanım alanı */
  tags: string[];
}

// ---------- 11 Kilnframe Stil Paketi ----------

export const STYLE_PACKS: Record<string, StylePack> = {
  'navy-clay': {
    id: 'navy-clay',
    name: 'Navy Clay',
    description: 'Mat kil nesneleri, lacivert stüdyo, ılık ışık ve hafif tanecik. Sinematik, dokulu geçişler.',
    transitions: {
      in: ['bokehLeak', 'filmBurnSimple', 'crossDissolve'],
      out: ['filmBurnHeavy', 'bokehDissolve', 'dipToBlack'],
      between: ['bokehBlur', 'panWarpShortLeft', 'directionalHitLeft'],
    },
    effects: ['bokehOverlay', 'bokehWarm', 'filmBurnEffect', 'dustOverlay', 'softFocus'],
    textAnimations: {
      title: 'cinematicTitle',
      subtitle: 'filmTitle',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'navy-clay',
    colorGrade: 'atomCinematic',
    tags: ['cinematic', 'moody', 'textured', 'brand', 'documentary'],
  },

  'flat-infographic': {
    id: 'flat-infographic',
    name: 'Flat Infographic',
    description: 'Düz renk alanları ve geometrik şekillerle net bilgi grafikleri. Temiz, kurumsal, açıklayıcı videolar.',
    transitions: {
      in: ['slideLeft', 'irisBox', 'revealLeft'],
      out: ['slideRight', 'irisBox', 'revealRight'],
      between: ['pushLeft', 'coverLeft', 'boxTurnLeft'],
    },
    effects: ['dreamBloom', 'softFocus', 'exposure', 'contrast', 'vibrance'],
    textAnimations: {
      title: 'typographyModern',
      subtitle: 'uiTooltip',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'flat-infographic',
    colorGrade: 'highKey',
    tags: ['corporate', 'explainer', 'data', 'clean', 'minimal'],
  },

  'kinetic-typography': {
    id: 'kinetic-typography',
    name: 'Kinetic Typography',
    description: 'Yazı resimdir: büyük, sık harfler kareden kaçar. Enerjik, ritmik, sosyal medya odaklı.',
    transitions: {
      in: ['whipLeft', 'whipRight', 'stomp'],
      out: ['flashWhite', 'glitchRGB', 'badTV'],
      between: ['jCut', 'lCut', 'morph'],
    },
    effects: ['glitchBands', 'neonFrame', 'strobe', 'vhsChroma', 'exposure'],
    textAnimations: {
      title: 'kineticStack',
      subtitle: 'socialPop',
      callout: 'socialLike',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'kinetic-typography',
    colorGrade: 'neon',
    tags: ['social', 'reels', 'tiktok', 'energetic', 'typography'],
  },

  'whiteboard': {
    id: 'whiteboard',
    name: 'Whiteboard',
    description: 'Siyah kalemle kağıda adım adım çizim, tek kırmızı vurgu. Eğitim, anlatım, süreç videoları.',
    transitions: {
      in: ['pageTurn', 'revealLeft', 'wipeLeft'],
      out: ['pageTurn', 'revealRight', 'wipeRight'],
      between: ['blindsVertical', 'barsHorizontal', 'slideLeft'],
    },
    effects: ['scratchesOverlay', 'dustOverlay', 'softFocus', 'exposure'],
    textAnimations: {
      title: 'typewriter',
      subtitle: 'uiTooltip',
      callout: 'calloutPop',
      lowerThird: 'typewriter',
    },
    sfxPalette: 'whiteboard',
    colorGrade: 'warm',
    tags: ['education', 'explainer', 'process', 'handdrawn', 'tutorial'],
  },

  'paper-cut': {
    id: 'paper-cut',
    name: 'Paper Cut',
    description: 'Katman katman kesilmiş kağıt, gerçek kağıt dokusu ve yumuşak gölgeler. Sanatsal, organik, hikaye anlatımı.',
    transitions: {
      in: ['pageTurn', 'revealLeft', 'coverLeft'],
      out: ['pageTurn', 'revealRight', 'coverRight'],
      between: ['boxTurnLeft', 'foldHorizontal', 'venetianVertical'],
    },
    effects: ['dustOverlay', 'scratchesOverlay', 'filmBurnEffect', 'vignette', 'softFocus'],
    textAnimations: {
      title: 'cinematicTitle',
      subtitle: 'filmTitle',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'paper-cut',
    colorGrade: 'vintage',
    tags: ['artistic', 'storytelling', 'organic', 'craft', 'layered'],
  },

  'halftone-collage': {
    id: 'halftone-collage',
    name: 'Halftone Collage',
    description: 'Yırtık kağıt kolaj, büyük halftone noktaları, teyp ve kesme harfler. Retro, grunge, dergi estetiği.',
    transitions: {
      in: ['glitchBlocks', 'mosaic4', 'shatter'],
      out: ['glitchDisplace', 'badTV', 'digitalGlitch'],
      between: ['kaleidoscope', 'mirrorHorizontal', 'splitHorizontal'],
    },
    effects: ['vhsStatic', 'glitchBands', 'filmGrain', 'colorize', 'posterize'],
    textAnimations: {
      title: 'glitchText',
      subtitle: 'stomp',
      callout: 'socialPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'halftone-collage',
    colorGrade: 'retro80s',
    tags: ['retro', 'grunge', 'magazine', 'collage', 'vintage'],
  },

  'retro-risograph': {
    id: 'retro-risograph',
    name: 'Retro Risograph',
    description: 'Üç mürekkep riso baskı, kaymış katmanlar ve kıvılcım taneleri. 80/90 underground, fanzin, sanat.',
    transitions: {
      in: ['filmBurnSimple', 'colorBurn', 'lumaBurn'],
      out: ['filmBurnHeavy', 'badTV', 'noiseDisplace'],
      between: ['venetianVertical', 'jailbars', 'barsVertical'],
    },
    effects: ['filmBurnEffect', 'dustOverlay', 'vhsChroma', 'colorize', 'halftone'],
    textAnimations: {
      title: 'stomp',
      subtitle: 'typewriter',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'retro-risograph',
    colorGrade: 'crossProcess',
    tags: ['retro', 'riso', 'underground', 'fanzine', 'analog'],
  },

  'glass-interface': {
    id: 'glass-interface',
    name: 'Glass Interface',
    description: 'Buzlu cam paneller, koyu arka plan, temiz arayüz dili. Teknoloji, UI/UX, app demo, SaaS videoları.',
    transitions: {
      in: ['revealLeft', 'slideUp', 'zoomBasicIn'],
      out: ['revealRight', 'slideDown', 'zoomBasicOut'],
      between: ['pushLeft', 'coverLeft', 'morph'],
    },
    effects: ['neonFrame', 'dreamBloom', 'softFocus', 'exposure', 'highlights'],
    textAnimations: {
      title: 'uiTooltip',
      subtitle: 'uiTooltip',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'glass-interface',
    colorGrade: 'atomTeal',
    tags: ['tech', 'ui', 'saas', 'clean', 'modern', 'glassmorphism'],
  },

  'technical-drawing': {
    id: 'technical-drawing',
    name: 'Technical Drawing',
    description: 'İnce teknik çizgiler, mavi kağıt, cota çizgileri ve kısır ámber sinyali. Mühendislik, mimari, CAD, spec videoları.',
    transitions: {
      in: ['wipeLeft', 'revealLeft', 'irisBox'],
      out: ['wipeRight', 'revealRight', 'irisBox'],
      between: ['blindsHorizontal', 'blindsVertical', 'gridFlip'],
    },
    effects: ['scratchesOverlay', 'softFocus', 'contrast', 'highlights', 'shadows'],
    textAnimations: {
      title: 'typewriter',
      subtitle: 'typewriter',
      callout: 'calloutPop',
      lowerThird: 'typewriter',
    },
    sfxPalette: 'technical-drawing',
    colorGrade: 'cyanotype',
    tags: ['engineering', 'architecture', 'technical', 'blueprint', 'precise'],
  },

  'editorial-newspaper': {
    id: 'editorial-newspaper',
    name: 'Editorial Newspaper',
    description: 'Gazete kağıdı, kolon çizgileri, serif başlıklar ve çizgili çizimler. Editöryel, haber, belge, gazetecilik.',
    transitions: {
      in: ['pageTurn', 'wipeLeft', 'revealLeft'],
      out: ['pageTurn', 'wipeRight', 'revealRight'],
      between: ['blindsVertical', 'barsVertical', 'venetianVertical'],
    },
    effects: ['dustOverlay', 'scratchesOverlay', 'filmGrain', 'sepia', 'contrast'],
    textAnimations: {
      title: 'editorialHeadline',
      subtitle: 'editorialBody',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'editorial-newspaper',
    colorGrade: 'tintype',
    tags: ['editorial', 'news', 'documentary', 'journalism', 'print'],
  },

  'isometric': {
    id: 'isometric',
    name: 'Isometric',
    description: 'İzometrik açıda minyatür bloklar, düz tonlu yüzeyler, ızgara yollar. Teknik, izometrik, 3D benzeri 2D.',
    transitions: {
      in: ['boxTurnLeft', 'coverLeft', 'zoomBasicIn'],
      out: ['boxTurnRight', 'coverRight', 'zoomBasicOut'],
      between: ['gridFlip', 'cubeRotate', 'morph'],
    },
    effects: ['dreamBloom', 'softFocus', 'exposure', 'vibrance', 'highlights'],
    textAnimations: {
      title: 'typographyModern',
      subtitle: 'uiTooltip',
      callout: 'calloutPop',
      lowerThird: 'lowerThirdSlide',
    },
    sfxPalette: 'isometric',
    colorGrade: 'highKey',
    tags: ['isometric', '3d-look', 'technical', 'diagram', 'game'],
  },
};

// ---------- Yardımcılar ----------

export function getStylePack(id: string): StylePack | undefined {
  return STYLE_PACKS[id];
}

export function getAllStylePacks(): StylePack[] {
  return Object.values(STYLE_PACKS);
}

export function getStylePackIds(): string[] {
  return Object.keys(STYLE_PACKS);
}

export function getStylePacksByTag(tag: string): StylePack[] {
  return Object.values(STYLE_PACKS).filter(p => p.tags.includes(tag));
}

/** StylePack'i Chester proje şablonuna (template) dönüştür */
export function stylePackToTemplate(packId: string): {
  name: string;
  transitions: string[];
  effects: FilterId[];
  textAnimations: string[];
  sfxPalette: string;
  colorGrade: string;
} | null {
  const pack = STYLE_PACKS[packId];
  if (!pack) return null;

  return {
    name: pack.name,
    transitions: [...pack.transitions.in, ...pack.transitions.out, ...pack.transitions.between],
    effects: pack.effects,
    textAnimations: Object.values(pack.textAnimations),
    sfxPalette: pack.sfxPalette,
    colorGrade: pack.colorGrade,
  };
}

// ---------- Kilnframe → Chester eşlemeleri ----------

const TRANSITION_KINDS = new Set<string>(TRANSITIONS.map((t) => t.kind));

/** Kilnframe geçiş adlarını Chester TransitionKind'a çevir */
const TRANSITION_ALIASES: Record<string, TransitionKind> = {
  crossDissolve: 'dissolve',
  dipToBlack: 'fade',
  irisBox: 'irisSquare',
  boxTurnLeft: 'boxIn',
  boxTurnRight: 'boxOut',
  stomp: 'zoomInFade',
  jCut: 'jumpCut',
  lCut: 'jumpCut',
  blindsVertical: 'blinds',
  barsHorizontal: 'barsLeft',
  barsVertical: 'barsUp',
  mosaic4: 'mosaicIn',
  glitchDisplace: 'glitchSlice',
  kaleidoscope: 'kaleido',
  mirrorHorizontal: 'mirrorSplit',
  colorBurn: 'burn',
  lumaBurn: 'lumaFade',
  jailbars: 'scanlines',
  cubeRotate: 'cubeLeft',
  foldHorizontal: 'foldLeft',
};

export function mapTransitionKind(name: string): TransitionKind {
  if (TRANSITION_KINDS.has(name)) return name as TransitionKind;
  return TRANSITION_ALIASES[name] ?? 'fade';
}

/** Kilnframe yazı animasyonlarını Chester TextAnimation'a çevir */
const TEXT_ANIMATION_ALIASES: Record<string, TextAnimation> = {
  cinematicTitle: 'filmTitle',
  filmTitle: 'filmTitle',
  typographyModern: 'titleReveal',
  editorialHeadline: 'titleReveal',
  editorialBody: 'fadeInUp',
  uiTooltip: 'calloutPop',
  socialLike: 'socialPop',
  socialPop: 'socialPop',
  kineticStack: 'kineticStack',
  glitchText: 'glitchText',
  stomp: 'stomp',
  typewriter: 'typewriter',
  lowerThirdSlide: 'lowerThirdSlide',
  calloutPop: 'calloutPop',
};

export function mapTextAnimation(name: string): TextAnimation {
  return TEXT_ANIMATION_ALIASES[name] ?? 'fade';
}

/** Kilnframe efekt adlarını Chester efekt id'lerine çevir (yoksa null) */
const EFFECT_ALIASES: Record<string, string | null> = {
  filmGrain: 'grain',
  sepia: null,
};

export function mapEffectId(name: string): string | null {
  if (name in EFFECT_ALIASES) return EFFECT_ALIASES[name];
  return EFFECT_MAP[name] ? name : null;
}