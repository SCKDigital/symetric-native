// Ported from the web app's src/lib/report/theme.ts. The web version's
// values are @react-pdf/renderer style-object numbers (points); this port
// keeps the exact same numbers because CSS accepts a `pt` unit directly —
// the HTML this report renders (via expo-print) reuses these values
// verbatim with `pt` appended, so page layout stays pixel-for-pixel
// equivalent to the web report without re-deriving any of the spacing.

import { BODY_DOMAINS } from '@/lib/body/constants';

import { THEMES } from '@/theme/theme';
import { COLORS } from '@/theme/tokens.generated';

import { CONTENT_WIDTH_PT, PAGE_MARGIN_PT } from './page-geometry';

const PRINT = COLORS.shoreline;
const INK = PRINT.ink;
const MUTED = PRINT.inkMuted;

/** A domain's colour on paper: Shoreline's, which reads on white. Every body
 *  domain shares one colour; an unrecognised one gets the neutral. */
export function printDataColor(domain: string): string {
  return THEMES.shoreline.dataColor(domain);
}

/** The one colour every body domain shares, on paper. */
export const PRINT_BODY_COLOR = THEMES.shoreline.data.body;

export const theme = {
  fonts: {
    body: 'Helvetica',
    bold: 'Helvetica-Bold',
    italic: 'Helvetica-Oblique',
    boldItalic: 'Helvetica-BoldOblique',
  },
  // Ink on white paper. The values are Shoreline's, the light theme, because
  // it was built for a pale ground: its text and data colours all clear 4.5:1
  // on paper. The page itself is always white, never tinted, so it prints
  // cleanly and cheaply.
  //
  // There is no red, green or amber here. The report used to paint a domain
  // green when it was "better" and red when "worse", which a black-and-white
  // printer erased and the design system forbids (no traffic lights; never a
  // verdict by colour). Direction is written in words instead, and confidence
  // is a filled, half or empty dot beside its word.
  colors: {
    text: INK,
    heading: INK,
    body: INK,
    muted: MUTED,
    /** Nothing a person reads is fainter than muted. */
    faint: MUTED,
    border: PRINT.line,
    borderStrong: INK,
    subtle: PRINT.ground,
    /** The band behind a chart that marks the person's usual range. */
    band: '#DDE7E3',
    /** The dashed "typical" line on a chart. */
    typical: PRINT.lineStrong,
    /** Pale lemon: the one brand colour on the page, behind the patient's own
     *  questions. Prints as a very light tint; the text on it is ink. */
    lemon: PRINT.onBrand,
    /** The wordmark and rules. */
    brand: PRINT.brand,
    gray: MUTED,
    /** Markers mark time, not a measurement: ink, never a hue. */
    marker: INK,
  },
  spacing: {
    // A4 portrait; see page-geometry.ts.
    page: PAGE_MARGIN_PT,
    sectionGap: 14,
    rowGap: 5,
  },
  // Body text is 11pt and nothing a clinician reads is under 9pt. Health print
  // guidance converges on about 12pt for body text; the report was 8pt, which
  // was the single biggest thing wrong with it.
  fontSize: {
    patientName: 30,
    pageTitle: 11,
    sectionHeading: 10,
    body: 11,
    label: 10.5,
    small: 10,
    /** Axis labels, table headers, captions under charts. The floor. */
    tiny: 9,
    footer: 8.5,
  },
} as const;

export const CONTENT_WIDTH = CONTENT_WIDTH_PT;

// Deviates from the web app here: web's own DOMAIN_LABELS stays mind-only
// and Page3BodyOverview.tsx passes a separate BODY_DOMAIN_LABELS map, but
// only to DomainSparklineSection — EpisodeTimeline/RareEventsSection (also
// used on that page) import DOMAIN_LABELS directly with no override, so a
// body domain name in a cluster/rare-event/pattern-evolution row on the web
// report's own Body Overview page falls through to its raw un-prettified
// key. Merging body labels in permanently here fixes that for every section
// at once, with no per-call override plumbing needed, and can't regress any
// mind-domain label since it's a pure addition of previously-absent keys.
export const DOMAIN_LABELS: Record<string, string> = {
  mood: 'Mood',
  energy: 'Energy',
  anxiety: 'Anxiety',
  concentration: 'Concentration',
  irritability: 'Irritability',
  social_battery: 'Social depletion',
  sensory_sensitivity: 'Sensory overwhelm',
  motivation: 'Motivation',
  sleep: 'Sleep quality',
  ...Object.fromEntries(Object.entries(BODY_DOMAINS).map(([key, cfg]) => [key, cfg.label])),
};

export const MARKER_TYPE_LABELS: Record<string, string> = {
  medication: 'Medication',
  therapy: 'Therapy',
  life_event: 'Life event',
  cycle_phase: 'Cycle day 1',
};

// Which way is worse for a domain lives in lib/domain-polarity.ts
// (higherIsWorse). This file used to keep its own mind-only set, which fell
// out of step with it.
