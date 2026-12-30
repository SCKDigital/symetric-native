// Ported from the web app's src/lib/detection/streakClusterHelper.ts, unchanged.

import { debug } from '@/lib/debug';
import { calculateSortWeight } from '@/lib/priority-scoring';
import { supabase } from '@/lib/supabase';

import { checkSustainedDeviationQuality, DensityThresholds } from './data-quality-checks';

/**
 * Shared "sustained deviation streak → detected_clusters row" upsert. Both
 * quality-checks the streak's data coverage, scores it, finds any existing
 * overlapping cluster for the same domain+direction, then updates or inserts.
 */
export async function upsertStreakCluster(params: {
  userId: string;
  domain: string;
  direction: 'elevated' | 'depressed';
  streak: { date: string; deviation: number }[];
  allClusters: any[];
  today: string;
  checkInsInPeriod: number;
  checkInsPerDay: number;
  /** How many of checkInsInPeriod came from comfort mode's one-tap — either
   *  side, check_ins.low_demand or body_checkins.low_demand. Caps confidence
   *  at 'partial'. */
  lowDemandInPeriod?: number;
  /** Per-day density thresholds for the quality gate; mind's by default.
   *  Body passes BODY_DENSITY (one check-in a day). */
  density?: DensityThresholds;
  /** Calendar days from the streak's first day to its last, when the streak
   *  is built from logged rows and so can skip days (body). Coverage is then
   *  measured against the calendar. Defaults to the streak's own length. */
  spanDays?: number;
  /** Mind-only sleep-context fields (avg_sleep_during_pattern, improved_with_sleep,
   *  high_despite_poor_sleep); omitted entirely for body-domain clusters. */
  extraFields?: Record<string, unknown>;
  /** debug.log source tag — differs so log lines stay attributable to their detector. */
  logSource: string;
  onInsertError: (error: unknown) => void;
}): Promise<void> {
  const { userId, domain, direction, streak, allClusters, today, checkInsInPeriod, checkInsPerDay, lowDemandInPeriod = 0, density, spanDays, extraFields = {}, logSource, onInsertError } = params;

  const streakStart = streak[0].date;
  const streakEnd = streak[streak.length - 1].date;
  const isOngoing = streakEnd >= today;

  const meanDeviation = streak.reduce((sum, s) => sum + s.deviation, 0) / streak.length;
  const severity = Math.round(streak.length * meanDeviation * 10) / 10;

  const qualityCheck = checkSustainedDeviationQuality(checkInsInPeriod, spanDays ?? streak.length, checkInsPerDay, lowDemandInPeriod, density);
  if (!qualityCheck.isValid) {
    debug.log(logSource, `Skipping sustained_deviation ${domain} ${streakStart}→${streakEnd}:`, {
      actualPoints: qualityCheck.actualPoints,
      expectedPoints: qualityCheck.expectedPoints,
      reason: 'insufficient coverage',
    });
    return;
  }

  const dataPointsUsed = qualityCheck.actualPoints;
  const dataPointsExpected = qualityCheck.expectedPoints;
  const dataQuality = qualityCheck.dataQuality;

  const clusterForScoring = {
    cluster_type: 'sustained_deviation',
    direction,
    domains_involved: [domain],
    severity_score: severity,
    start_date: streakStart,
    // For scoring only, an ongoing streak ends on its latest day: with no end
    // date its length counted as one day and it lost the bonus for lasting.
    end_date: streakEnd,
    ongoing: isOngoing,
    data_quality: dataQuality,
    ...extraFields,
  };
  const sortWeight = calculateSortWeight(clusterForScoring);

  const existing = allClusters.find(c => {
    // Type matters: this only ever wants to extend another sustained streak.
    // It worked without the check only because every other cluster type stores
    // direction as null, so the direction test happened to exclude them — a
    // guarantee nothing states and a new cluster type with a direction would
    // quietly break, silently rewriting an unrelated row's dates and severity.
    if (c.cluster_type !== 'sustained_deviation') return false;
    if (!c.domains_involved?.includes(domain)) return false;
    if (c.direction !== direction) return false;
    const clusterStart: string = c.start_date;
    const clusterEnd: string | null = c.end_date;
    return clusterStart <= streakEnd && (clusterEnd === null || clusterEnd >= streakStart);
  });

  if (existing) {
    const newStart = existing.start_date < streakStart ? existing.start_date : streakStart;
    await supabase
      .from('detected_clusters')
      .update({
        start_date: newStart,
        end_date: isOngoing ? null : streakEnd,
        ongoing: isOngoing,
        direction,
        severity_score: severity,
        data_points_used: dataPointsUsed,
        data_points_expected: dataPointsExpected,
        data_quality: dataQuality,
        sort_weight: sortWeight,
        ...extraFields,
      })
      .eq('id', existing.id);
  } else {
    const { error: insertErr } = await supabase.from('detected_clusters').insert({
      user_id: userId,
      cluster_type: 'sustained_deviation',
      start_date: streakStart,
      end_date: isOngoing ? null : streakEnd,
      ongoing: isOngoing,
      domains_involved: [domain],
      direction,
      severity_score: severity,
      enrichment_completed: false,
      data_points_used: dataPointsUsed,
      data_points_expected: dataPointsExpected,
      data_quality: dataQuality,
      sort_weight: sortWeight,
      ...extraFields,
    });
    if (insertErr) onInsertError(insertErr);
  }
}
