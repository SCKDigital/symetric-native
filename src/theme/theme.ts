// The three themes, as objects a component can draw from.
//
// Tokens come from the design system snapshot via tokens.generated.ts. This
// file adds the two things a token file can't hold: the data colours for
// Comfort mode and Shoreline (derived from Tidepool's by the filters in
// colour-math.ts) and the rule for which theme is on.

import { BODY_DOMAINS } from '@/lib/body/constants';

import { comfortFilter, shorelineFilter } from './colour-math';
import {
  COLORS,
  COMFORT_TYPE_SCALE,
  PUBLISHED_DATA_COLORS,
  RADIUS,
  SHADOWS,
  SPACE,
  type DataKey,
  type ThemeColors,
  type ThemeName,
} from './tokens.generated';

export interface Theme {
  name: ThemeName;
  /** True for Shoreline. Drives the status bar, keyboard and system sheets,
   *  which the app sets itself because it never follows the phone's setting. */
  isLight: boolean;
  /** Interface colours: surfaces, text, controls. Never a measurement. */
  colors: ThemeColors;
  /** Measurement colours. Never a control, headline or decoration. */
  data: Record<DataKey, string>;
  /** CSS box-shadow strings. */
  shadows: (typeof SHADOWS)[ThemeName];
  /** The dimmed layer behind a sheet or menu. The dark themes take a
   *  near-black wash; Shoreline takes its own ink, lighter, so a light screen
   *  is not plunged into black behind a pale sheet. */
  scrim: string;
  /** Multiplies a font size: 1.15 in Comfort mode, 1 otherwise. */
  typeScale: number;
  /** `fs(15)` in place of a bare 15. Rounded to a half point so line boxes
   *  stay on predictable positions. */
  fs: (size: number) => number;
  /** The colour for a domain, by its database key or its display name. Every
   *  body domain shares one colour; an unrecognised one gets the neutral
   *  unknown-factor colour, never the brand colour. */
  dataColor: (domain: string) => string;
}

const TIDEPOOL_DATA = PUBLISHED_DATA_COLORS.tidepool;

const derive = (filter: (hex: string) => string): Record<DataKey, string> =>
  Object.fromEntries(Object.entries(TIDEPOOL_DATA).map(([key, hex]) => [key, filter(hex)])) as Record<DataKey, string>;

function withAlpha(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function buildTheme(name: ThemeName, data: Record<DataKey, string>): Theme {
  const colors = COLORS[name];
  const typeScale = name === 'comfort' ? COMFORT_TYPE_SCALE : 1;
  const isLight = name === 'shoreline';
  return {
    name,
    isLight,
    colors,
    data,
    shadows: SHADOWS[name],
    scrim: isLight ? withAlpha(colors.ink, 0.45) : 'rgba(10,12,18,0.85)',
    typeScale,
    fs: typeScale === 1 ? size => size : size => Math.round(size * typeScale * 2) / 2,
    dataColor: domain => {
      const key = domain.toLowerCase().replace(/ /g, '_');
      if (key in BODY_DOMAINS) return data.body;
      return (data as Record<string, string>)[key] ?? colors.unknownFactor;
    },
  };
}

/** One object per theme, built once. Identity is stable, so a theme is safe
 *  in a dependency array. */
export const THEMES: Record<ThemeName, Theme> = {
  tidepool: buildTheme('tidepool', TIDEPOOL_DATA),
  comfort: buildTheme('comfort', derive(comfortFilter)),
  shoreline: buildTheme('shoreline', derive(shorelineFilter)),
};

/**
 * The themes a person can choose between in Settings.
 *
 * Comfort mode is not in this list. It is a state, not a choice of look: it
 * can be a standing preference or a window armed for a rough day
 * (profiles.comfort_mode, profiles.comfort_until), and it carries behaviour
 * as well as colour. Whenever it is on, its theme wins.
 */
export const BASE_THEME_NAMES = ['tidepool', 'shoreline'] as const;
export type BaseThemeName = (typeof BASE_THEME_NAMES)[number];

export const DEFAULT_BASE_THEME: BaseThemeName = 'tidepool';

/** Narrows anything read back from the database. An unknown value (an older
 *  build meeting a newer column, a hand-edited row) falls back to the default. */
export function toBaseThemeName(value: unknown): BaseThemeName {
  return value === 'shoreline' || value === 'tidepool' ? value : DEFAULT_BASE_THEME;
}

/**
 * Which theme is on. The one place this rule lives.
 *
 * The app never reads the phone's light/dark setting: Tidepool is the default
 * and anything else is the person's own doing, so the screen never brightens
 * at night unasked.
 */
export function resolveThemeName(base: BaseThemeName, comfortActive: boolean): ThemeName {
  return comfortActive ? 'comfort' : base;
}

/**
 * Concentric corners (design system README, Controls and boxes): anything
 * inside a box takes the box's radius minus the box's padding, so corners
 * nest. Cards in the app are `radius-tile` with `space-4` padding; the
 * question card is `radius-card`. Derived, not new radii.
 */
export const INNER_RADIUS = {
  /** Inside a tile-radius card: 22 - 16 = 6. */
  tile: RADIUS.tile - SPACE['4'],
  /** Inside a card-radius card: 30 - 16 = 14. */
  card: RADIUS.card - SPACE['4'],
} as const;
