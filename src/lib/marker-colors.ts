// Ported from the web app's src/utils/markerColors.ts, unchanged.

export const markerColors = {
  medication: '#f59e0b', // Amber
  therapy: '#14b8a6', // Teal
  life_event: '#a78bfa', // Purple
  cycle_phase: '#ec4899', // Deep pink (default / Day 1)
} as const;

export type MarkerType = keyof typeof markerColors;

/** The marker types, in picker order. In the app a marker never takes a colour
 *  of its own: it marks time, not a measurement (docs/design-system, Marker).
 *  `markerColors` above is kept only for the scripts that still read it. */
export const MARKER_TYPES = Object.keys(markerColors) as MarkerType[];

export const markerTypeLabels: Record<MarkerType, string> = {
  medication: 'Medication',
  therapy: 'Appointment',
  life_event: 'Life event',
  cycle_phase: 'Cycle',
};
