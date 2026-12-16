// The two typefaces, and the rule for which face a piece of text gets.
//
// Figtree is for everything people read or press. Bricolage Grotesque is the
// brand's voice at full volume and is for screen titles and big figures only
// (docs/design-system/README.md, Typography).
//
// ── Why one family name per weight ─────────────────────────────────────────
//
// Each file is registered under its own name ('Figtree-SemiBold'), and text
// asks for that name instead of 'Figtree' plus a fontWeight. Expo SDK 57
// cannot load a multi-weight family at runtime (that arrives in SDK 58), and a
// fontWeight on top of a single-weight face makes Android and the browser
// synthesise a bold by smearing the regular. So the weight is turned into a
// family name here and the fontWeight is dropped.
//
// The names are the fonts' own PostScript names, which is what iOS matches on,
// so the same strings work if the files are later embedded at build time with
// the expo-font config plugin.

import type { ImageStyle, TextStyle, ViewStyle } from 'react-native';

/** For useFonts() in the root layout. */
export const FONT_FILES = {
  'Figtree-Regular': require('../../assets/fonts/Figtree-Regular.ttf'),
  'Figtree-Medium': require('../../assets/fonts/Figtree-Medium.ttf'),
  'Figtree-SemiBold': require('../../assets/fonts/Figtree-SemiBold.ttf'),
  'Figtree-Bold': require('../../assets/fonts/Figtree-Bold.ttf'),
  'BricolageGrotesque-ExtraBold': require('../../assets/fonts/BricolageGrotesque-ExtraBold.ttf'),
} as const;

export const DISPLAY_FONT = 'BricolageGrotesque-ExtraBold';

/** Text at or above this size, set semibold or heavier, is a title or a big
 *  figure and takes the display face. The design system's smallest display
 *  style is the check-in question, at 24. */
const DISPLAY_FROM = 24;

function numericWeight(weight: TextStyle['fontWeight']): number {
  if (weight === undefined || weight === 'normal') return 400;
  if (weight === 'bold') return 700;
  const n = Number(weight);
  return Number.isFinite(n) ? n : 400;
}

/** The family name for a weight, in Figtree. */
export function sansFor(weight: TextStyle['fontWeight']): string {
  const n = numericWeight(weight);
  if (n >= 650) return 'Figtree-Bold';
  if (n >= 550) return 'Figtree-SemiBold';
  if (n >= 450) return 'Figtree-Medium';
  return 'Figtree-Regular';
}

type AnyStyle = ViewStyle | TextStyle | ImageStyle;

/**
 * Gives a text style its typeface.
 *
 * Any style that sets a font size or weight is text. It gets a family chosen
 * from its weight, and from its size for the display face, and loses its
 * fontWeight (see the note at the top). A style that names its own fontFamily
 * is left alone, and so is anything that is not text.
 *
 * `typeScale` is the theme's type multiplier, so a title that Comfort mode has
 * enlarged past the display threshold is judged at its designed size.
 */
export function withTypeface<T extends AnyStyle>(style: T, typeScale = 1): T {
  const text = style as TextStyle;
  if (text.fontFamily !== undefined) return style;
  if (text.fontSize === undefined && text.fontWeight === undefined) return style;

  const { fontWeight, ...rest } = text;
  const designedSize = text.fontSize === undefined ? 0 : text.fontSize / typeScale;
  const isDisplay = designedSize >= DISPLAY_FROM - 0.01 && numericWeight(fontWeight) >= 600;
  return { ...rest, fontFamily: isDisplay ? DISPLAY_FONT : sansFor(fontWeight) } as T;
}
