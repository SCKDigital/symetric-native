// Ported from the web app's src/lib/detection/dataQualityChecks.ts, unchanged
// (including checkCircadianQuality, which nothing calls yet on native —
// circadian detection itself is deferred to a later Insights porting pass,
// this just doesn't cost anything to bring over now since it has no
// dependencies beyond debug.ts).
//
// These functions gate pattern creation: if data is insufficient the cluster
// is skipped entirely. Quality classification ('solid'/'partial'/'limited')
// is INTERNAL ONLY — it influences sort weight and subtle UI notes but is
// never surfaced as a raw label or percentage to the user.

import { debug } from '@/lib/debug';
import { dateToString } from '@/lib/date-utils';

const MS_PER_DAY = 86_400_000;

function daysBetween(a: string | Date, b: string | Date): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / MS_PER_DAY);
}

export interface DataQualityCheck {
  isValid: boolean;
  dataQuality: 'solid' | 'partial' | 'limited';
  actualPoints: number;
  expectedPoints: number;
}

/** A window made mostly of one-tap check-ins can reach 'partial', never
 *  'solid'. Half is the line: below it the deliberate entries still carry the
 *  finding, above it they no longer do. */
const LOW_DEMAND_SOLID_CEILING = 0.5;

/**
 * Validates data quality for sustained deviation detection.
 * VALIDATION RULES:
 * - Completion rate (actualCheckIns / streakDays × checkInsPerDay) must be ≥40%
 * - Average check-ins per day must be ≥1.5 (body: ≥1, see `density`)
 * QUALITY CLASSIFICATION (internal only):
 * - solid  : ≥75% coverage AND ≥2 pts/day (body: ≥1)
 * - partial: ≥50% coverage
 * - limited: 40–49% coverage (minimum acceptable)
 *
 * `lowDemandInPeriod` counts rows submitted through comfort mode's one-tap
 * rather than by moving the sliders. Those rows are real data — the form rests
 * every slider at that domain's own baseline, so a one-tap records "typical for
 * me" — but they are weaker evidence than five deliberate movements, and a
 * stretch of them during a genuine flare would read as calm. They still count
 * toward coverage; they just cannot carry a finding to 'solid' on their own.
 * Shared by mind (check_ins.low_demand) and body (body_checkins.low_demand).
 *
 * `density` sets the per-day thresholds above (1.5 to pass, 2 for 'solid').
 * They are written for mind's several check-ins a day. Body is logged once a
 * day (body_checkins allows one row per date), so its average can never pass
 * 1.5 — body passes BODY_DENSITY. Body's days are calendar days (a body streak
 * is built from logged rows and can skip days), so its average per day is its
 * coverage, and these two numbers are the same 40% and 75% floors.
 */
export interface DensityThresholds { min: number; solid: number; }
export const MIND_DENSITY: DensityThresholds = { min: 1.5, solid: 2 };
export const BODY_DENSITY: DensityThresholds = { min: 0.4, solid: 0.75 };

export function checkSustainedDeviationQuality(
  checkInsInPeriod: number,
  streakDays: number,
  checkInsPerDay: number,
  lowDemandInPeriod = 0,
  density: DensityThresholds = MIND_DENSITY,
): DataQualityCheck {
  const expectedPoints = streakDays * Math.max(checkInsPerDay, 1);
  const actualPoints = checkInsInPeriod;
  const coveragePct = (actualPoints / expectedPoints) * 100;
  const avgPerDay = actualPoints / Math.max(streakDays, 1);

  if (coveragePct < 40 || avgPerDay < density.min) {
    debug.log('Data Quality', 'Sustained deviation rejected:', {
      actualPoints,
      expectedPoints,
      coveragePct: coveragePct.toFixed(1) + '%',
      avgPerDay: avgPerDay.toFixed(2),
      reason: 'insufficient coverage or density',
    });
    return { isValid: false, dataQuality: 'limited', actualPoints, expectedPoints };
  }

  let dataQuality: 'solid' | 'partial' | 'limited';
  if (coveragePct >= 75 && avgPerDay >= density.solid) {
    dataQuality = 'solid';
  } else if (coveragePct >= 50) {
    dataQuality = 'partial';
  } else {
    dataQuality = 'limited';
  }

  const lowDemandShare = actualPoints > 0 ? lowDemandInPeriod / actualPoints : 0;
  if (dataQuality === 'solid' && lowDemandShare > LOW_DEMAND_SOLID_CEILING) {
    debug.log('Data Quality', 'Sustained deviation capped at partial:', {
      lowDemandInPeriod, actualPoints, lowDemandShare: (lowDemandShare * 100).toFixed(0) + '%',
      reason: 'mostly one-tap check-ins',
    });
    dataQuality = 'partial';
  }

  debug.log('Data Quality', 'Sustained deviation accepted:', { quality: dataQuality, actualPoints, coveragePct: coveragePct.toFixed(1) + '%' });

  return { isValid: true, dataQuality, actualPoints, expectedPoints };
}

/**
 * Validates data quality for rapid cycling (weekly oscillation) detection.
 * VALIDATION RULES:
 * - Must have data on ≥5 of the 7 days in the window
 * - No gap of >2 consecutive missing days
 */
export function checkRapidCyclingQuality(windowDates: string[], windowDays: number): DataQualityCheck {
  const daysWithData = windowDates.length;
  const expectedPoints = windowDays;

  if (daysWithData < 5) {
    debug.log('Data Quality', 'Rapid cycling rejected:', { daysWithData, expectedPoints, reason: 'fewer than 5 days with data' });
    return { isValid: false, dataQuality: 'limited', actualPoints: daysWithData, expectedPoints };
  }

  const sorted = [...windowDates].sort();
  for (let i = 1; i < sorted.length; i++) {
    const gap = daysBetween(sorted[i - 1], sorted[i]);
    if (gap > 2) {
      debug.log('Data Quality', 'Rapid cycling rejected:', { daysWithData, gap, reason: 'gap > 2 consecutive days' });
      return { isValid: false, dataQuality: 'limited', actualPoints: daysWithData, expectedPoints };
    }
  }

  const coveragePct = (daysWithData / windowDays) * 100;
  const dataQuality = coveragePct >= 85 ? 'solid' : 'partial';

  debug.log('Data Quality', 'Rapid cycling accepted:', { quality: dataQuality, daysWithData });

  return { isValid: true, dataQuality, actualPoints: daysWithData, expectedPoints };
}

/**
 * Validates data quality for circadian pattern detection. Not called yet on
 * native (circadian detection itself is a later porting pass) — ported now
 * since it's free (no extra deps) and keeps this file a complete port of
 * the source rather than a partial one.
 */
export function checkCircadianQuality(domainCheckIns: unknown[], blockData: Record<string, number[]>): DataQualityCheck {
  const totalCheckIns = domainCheckIns.length;

  if (totalCheckIns < 30) {
    return { isValid: false, dataQuality: 'limited', actualPoints: totalCheckIns, expectedPoints: 30 };
  }

  const uniqueDates = new Set(
    domainCheckIns.map(c => {
      const row = c as { scheduled_date?: string; scheduled_at: string };
      return row.scheduled_date ?? dateToString(new Date(row.scheduled_at));
    }),
  );

  if (uniqueDates.size < 10) {
    debug.log('Data Quality', 'Circadian rejected: fewer than 10 distinct days', { uniqueDates: uniqueDates.size });
    return { isValid: false, dataQuality: 'limited', actualPoints: uniqueDates.size, expectedPoints: 10 };
  }

  const sortedDates = Array.from(uniqueDates).sort();
  const spanDays = daysBetween(sortedDates[0], sortedDates[sortedDates.length - 1]);
  const weekSpan = spanDays / 7;

  if (weekSpan < 3) {
    debug.log('Data Quality', 'Circadian rejected: data spans < 3 weeks', { spanDays, weekSpan: weekSpan.toFixed(1) });
    return { isValid: false, dataQuality: 'limited', actualPoints: Math.floor(weekSpan), expectedPoints: 3 };
  }

  for (const [blockName, scores] of Object.entries(blockData)) {
    if (scores.length > 0 && scores.length < 5) {
      debug.log('Data Quality', 'Circadian rejected: block has < 5 data points', { blockName, count: scores.length });
      return { isValid: false, dataQuality: 'limited', actualPoints: scores.length, expectedPoints: 5 };
    }
  }

  debug.log('Data Quality', 'Circadian accepted:', { totalCheckIns, uniqueDays: uniqueDates.size });
  return { isValid: true, dataQuality: 'solid', actualPoints: totalCheckIns, expectedPoints: 30 };
}
