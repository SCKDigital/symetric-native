import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

import type { AccentTokens } from '@/constants/accents';
import type { ComfortTokens } from '@/lib/comfort-theme';
import { withTypeface } from '@/theme/fonts';
import { THEMES, type Theme } from '@/theme/theme';
import { useTheme } from '@/theme/theme-context';
import { COLORS, THEME_NAMES, type ThemeName } from '@/theme/tokens.generated';

/**
 * Style sheets that follow the theme.
 *
 * ── The problem this solves ────────────────────────────────────────────────
 *
 * `StyleSheet.create({ color: '#e2e8f0' })` reads its values once, when the
 * module is first imported, and keeps them forever. A screen built that way
 * cannot change theme until the process restarts.
 *
 * ── The approach ───────────────────────────────────────────────────────────
 *
 * Build every sheet up front, one per theme, and pick between them at render.
 * Three sheets per file rather than one, created once at import.
 *
 * Eager rather than lazily cached on first use. A cache keyed by theme would
 * save two thirds of the allocations for someone who never changes theme, at
 * the cost of writing to a module-level Map during render, which is a side
 * effect in a render body and the thing the React Compiler exists to object
 * to. StyleSheet.create is close to identity in modern React Native, so what
 * is being saved is a few thousand small object literals, once, at startup.
 *
 *     const useStyles = makeThemeStyles(th => ({
 *       title: { color: th.colors.ink, fontSize: th.fs(17) },
 *     }));
 *
 *     function Thing() {
 *       const styles = useStyles();
 *       ...
 *     }
 *
 * The local has to be named `useSomething` for the rules-of-hooks lint to see
 * the call site as a hook call, which it is.
 *
 * ── Why three functions ────────────────────────────────────────────────────
 *
 * `makeThemeStyles` is the one to use. The other two are what the app's
 * screens were written against when the chrome was a choice of four accents
 * and comfort mode was a separate switch. They still take the old token shapes
 * as their first arguments so those screens kept working unchanged, with the
 * theme added as a last argument; the old shapes are now filled from the
 * theme (see accentFor and comfortTokensFor). New code should not reach for
 * them, and a screen that is being reworked should move to `makeThemeStyles`.
 */

type Styles = Record<string, ViewStyle | TextStyle | ImageStyle>;

/**
 * The soft shadow a card takes in a theme where cards do not stand off the
 * ground by being lighter (Shoreline: surface on ground is 1.09:1).
 *
 * The design system's `card-lift` is a hairline ring plus two shadows. Every
 * card in the app already draws its hairline as a border in the `line` colour,
 * so the ring layer is dropped here and only the shadows are added. Undefined
 * in the dark themes, where the token is `none`.
 */
function cardShadowFor(theme: Theme): string | undefined {
  const lift = theme.shadows.cardLift;
  if (lift === 'none') return undefined;
  return lift.split(', ').filter(layer => !layer.startsWith('0 0 0 ')).join(', ') || undefined;
}

/**
 * Whether a style is a card: a bordered, rounded box on the `surface` colour.
 * Recognised by rule so that all ninety-odd cards take the lift in one place,
 * and a new card gets it without anyone remembering to ask.
 */
function isCard(style: ViewStyle, theme: Theme): boolean {
  return style.backgroundColor === theme.colors.surface
    && typeof style.borderWidth === 'number' && style.borderWidth > 0
    && typeof style.borderRadius === 'number' && style.borderRadius >= 12
    && style.borderColor === theme.colors.line
    && style.boxShadow === undefined;
}

/**
 * Whether a style is link text in a theme where links must be underlined.
 *
 * Shoreline's `link` is only ΔE 21.4 from its `ink`, so the design system
 * says the underline carries it there: "Links are always underlined." Every
 * text style in the `link` colour is a link or a text action (the colour is
 * for nothing else), so they all take the underline here, by rule, the same
 * way cards take Shoreline's lift. A style that sets its own
 * textDecorationLine (a link inside a bordered pill, say) keeps it.
 */
function needsLinkUnderline(style: TextStyle, theme: Theme): boolean {
  return theme.isLight && style.color === theme.colors.link && style.textDecorationLine === undefined;
}

function perTheme<T extends Styles>(build: (theme: Theme) => T): () => T {
  const byTheme = {} as Record<ThemeName, T>;
  for (const name of THEME_NAMES) {
    const theme = THEMES[name];
    const sheet = build(theme) as Styles;
    // Every text style gets its typeface here, once, instead of at each use.
    // See withTypeface in theme/fonts.ts.
    const cardShadow = cardShadowFor(theme);
    for (const key of Object.keys(sheet)) {
      sheet[key] = withTypeface(sheet[key], theme.typeScale);
      if (cardShadow && isCard(sheet[key] as ViewStyle, theme)) sheet[key] = { ...sheet[key], boxShadow: cardShadow } as ViewStyle;
      if (needsLinkUnderline(sheet[key] as TextStyle, theme)) sheet[key] = { ...sheet[key], textDecorationLine: 'underline' } as TextStyle;
    }
    byTheme[name] = StyleSheet.create(sheet as T);
  }
  return function useThemeStyles(): T {
    return byTheme[useTheme().name];
  };
}

export function makeThemeStyles<T extends Styles>(factory: (theme: Theme) => T): () => T {
  return perTheme(factory);
}

/**
 * The old accent roles, filled from a theme.
 *
 * The accent used to be a family of shades in one hue. The themes have one
 * control colour, `brand`, and one colour for text you can press, `link`, so
 * several old roles now land on the same token.
 */
const ACCENT_BY_THEME = Object.fromEntries(
  THEME_NAMES.map(name => {
    const c = COLORS[name];
    const tokens: AccentTokens = {
      fill: c.brand,
      onFill: c.onBrand,
      fillAlt: c.brand,
      text: c.link,
      textSoft: c.link,
      textFlat: c.link,
      border: c.line,
      surface: c.surface,
      signIn: c.brand,
      // The logo tile is Tidepool's ground in every theme: the mark carries
      // its own ground (docs/design-system/README.md, Logo).
      tile: COLORS.tidepool.ground,
      quiet: { fill: c.brand, onFill: c.onBrand, text: c.link, border: c.line },
    };
    return [name, tokens];
  }),
) as Record<ThemeName, AccentTokens>;

export function accentFor(theme: Theme): AccentTokens {
  return ACCENT_BY_THEME[theme.name];
}

/** The old comfort tokens, filled from a theme. Comfort mode is a theme now,
 *  so there is no separate "comfort" set: the theme that is on already is it. */
export function comfortTokensFor(theme: Theme): ComfortTokens {
  const c = theme.colors;
  return { accent: c.brand, accentOn: c.onBrand, accentText: c.link, accentBorder: c.line, scale: theme.typeScale, fs: theme.fs };
}

/** @deprecated Use makeThemeStyles. */
export function makeAccentStyles<T extends Styles>(factory: (accent: AccentTokens, theme: Theme) => T): () => T {
  return perTheme(theme => factory(accentFor(theme), theme));
}

/**
 * @deprecated Use makeThemeStyles.
 *
 * The hook still accepts the `comfortActive` argument its callers pass, and
 * ignores it: whether comfort mode is on is already part of which theme is on.
 */
export function makeComfortStyles<T extends Styles>(
  factory: (tokens: ComfortTokens, accent: AccentTokens, theme: Theme) => T,
): (comfortActive?: boolean) => T {
  return perTheme(theme => factory(comfortTokensFor(theme), accentFor(theme), theme));
}
