// Colour maths for the theme system: CIELab conversion, contrast, colour
// difference, and the two data-colour filters.
//
// The design system (docs/design-system/README.md) says each derived theme's
// data colours are "a function in code, not ten hand-picked colours", so that
// a colour means the same measurement in every theme and a new domain gets its
// Comfort mode and Shoreline colours for free. These are those functions.
// scripts/check-theme.mjs asserts they reproduce the design system's published
// values exactly, and fails if they drift.
//
// Dependency-free and alias-free on purpose: the check script imports this
// file directly under Node, where '@/…' paths don't resolve.

export type Lab = [L: number, a: number, b: number];

const WHITE = [0.95047, 1, 1.08883] as const;

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const labFInverse = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);

/** '#RRGGBB' (an alpha pair, if present, is ignored) to linear-light RGB. */
function hexToLinearRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map(i => toLinear(parseInt(h.slice(i, i + 2), 16) / 255)) as [number, number, number];
}

function linearRgbToLab([r, g, b]: [number, number, number]): Lab {
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / WHITE[0];
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / WHITE[2];
  return [116 * labF(y) - 16, 500 * (labF(x) - labF(y)), 200 * (labF(y) - labF(z))];
}

export function hexToLab(hex: string): Lab {
  return linearRgbToLab(hexToLinearRgb(hex));
}

/** Lab to gamma-encoded sRGB, unclamped: a channel outside 0–1 means the
 *  colour is outside what a screen can show. */
function labToRgbUnclamped([L, a, b]: Lab): [number, number, number] {
  const fy = (L + 16) / 116;
  const x = labFInverse(fy + a / 500) * WHITE[0];
  const y = labFInverse(fy) * WHITE[1];
  const z = labFInverse(fy - b / 200) * WHITE[2];
  return [
    fromLinear(3.2406 * x - 1.5372 * y - 0.4986 * z),
    fromLinear(-0.9689 * x + 1.8758 * y + 0.0415 * z),
    fromLinear(0.0557 * x - 0.204 * y + 1.057 * z),
  ];
}

function rgbToHex(rgb: [number, number, number]): string {
  return '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** Lab to '#RRGGBB', clamping each channel. */
export function labToHex(lab: Lab): string {
  return rgbToHex(labToRgbUnclamped(lab));
}

/** WCAG 2 contrast ratio between two colours. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = hexToLinearRgb(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
}

/** Colour difference, CIE76: the measure every floor in the design system is
 *  stated in. */
export function deltaE(a: string, b: string): number {
  const [p, q] = [hexToLab(a), hexToLab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}

/**
 * Comfort mode's data filter, applied to a Tidepool data colour.
 *
 * Chroma ×0.70, then a warm shift of a+4, b+6, then lightness pulled 15% of
 * the way toward L68. The order matters: shifting before scaling gives
 * different colours.
 */
export function comfortFilter(tidepoolHex: string): string {
  const [L, a, b] = hexToLab(tidepoolHex);
  return labToHex([L + 0.15 * (68 - L), a * 0.7 + 4, b * 0.7 + 6]);
}

/**
 * Shoreline's data filter, applied to a Tidepool data colour.
 *
 * Hue kept, chroma ×0.80, and lightness mapped from L62–79 onto L24–46
 * (clamped at both ends). The colours come out darker and heavier than
 * Tidepool's because they have to reach 4.5:1 on a pale ground. The band is
 * wide on purpose: a narrower one passed every ordinary check and left
 * Concentration and Irritability indistinguishable under deuteranopia.
 *
 * Where the result is outside sRGB, chroma is walked down in 0.25 steps until
 * it fits, so hue and lightness survive and only saturation gives.
 */
export function shorelineFilter(tidepoolHex: string): string {
  const [L, a, b] = hexToLab(tidepoolHex);
  const hue = Math.atan2(b, a);
  const t = (Math.min(Math.max(L, 62), 79) - 62) / (79 - 62);
  const lightness = 24 + t * (46 - 24);
  let chroma = Math.hypot(a, b) * 0.8;
  const at = (c: number): Lab => [lightness, c * Math.cos(hue), c * Math.sin(hue)];
  const inGamut = (c: number) => labToRgbUnclamped(at(c)).every(ch => ch >= -0.0005 && ch <= 1.0005);
  while (chroma > 0 && !inGamut(chroma)) chroma -= 0.25;
  return labToHex(at(chroma));
}

// Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear RGB.
const CVD_MATRICES = {
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
} as const;

export type CvdType = keyof typeof CVD_MATRICES;

/** Colour difference between two colours as seen with a colour vision
 *  deficiency. Used by the check script; nothing in the app draws with it. */
export function deltaEUnderCvd(a: string, b: string, type: CvdType): number {
  const m = CVD_MATRICES[type];
  const simulate = (hex: string): Lab => {
    const c = hexToLinearRgb(hex);
    return linearRgbToLab(m.map(row => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2]))) as [number, number, number]);
  };
  const [p, q] = [simulate(a), simulate(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
}
