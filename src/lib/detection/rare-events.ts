import { debug } from '@/lib/debug';
import { BodyDomainType, DomainType } from '@/lib/supabase';
import { mean } from '@/lib/baseline-stats';

/**
 * Rare-event detection — statistically infrequent day-shapes, not clinical
 * significance. A day (or short run of days) qualifies purely by how seldom
 * it occurs relative to the user's own tracked history (≤3 times in <60 days
 * of data, ≤6 times in ≥60 days — see isRare()), regardless of whether the
 * deviation is sustained, resolves quickly, or is otherwise clinically
 * notable. Surfaced on Insights as "Rare days".
 *
 * Contrast with cluster-detection.ts, which flags multi-day sustained or
 * cycling deviations from personal baseline for the "Worth Discussing With
 * Your Doctor" section — those qualify by duration/pattern shape, not
 * rarity, and can occur frequently and still be surfaced there.
 *
 * Ported from the web app's src/lib/detection/rareEvents.ts. Widened to
 * cover body domains too (body detector sub-series chunk 6) — domain-
 * agnostic already, a type-level change only.
 */
export type TrackedFactor = DomainType | BodyDomainType;

export interface RareEvent {
  event_type: 'consecutive_poor_sleep' | 'all_elevated' | 'all_suppressed' | 'extreme_spike' | 'multi_crash';
  occurrence_dates: string[];
  frequency: number;
  affected_domains: TrackedFactor[];
  consequence_pattern?: string;
  clinical_note: string;
}

interface DayScores {
  date: string;
  scores: Partial<Record<TrackedFactor | 'sleep', number>>;
}

const MIN_SPAN_DAYS = 30;
const MAX_RESULTS = 3;

function isRare(count: number, spanDays: number): boolean {
  return spanDays >= 60 ? count <= 6 : count <= 3;
}

/** Calendar days from one YYYY-MM-DD to a later one. */
function dayGap(from: string, to: string): number {
  return Math.round((new Date(to + 'T12:00:00Z').getTime() - new Date(from + 'T12:00:00Z').getTime()) / 86_400_000);
}

interface ScoredEvent {
  event: RareEvent;
  score: number;
}

/** `maxResults` defaults to the three Insights shows; the report passes
 *  Infinity, because it lists everything in its period. */
export function detectRareEvents(days: DayScores[], activeDomains: TrackedFactor[], baselines: Partial<Record<TrackedFactor | 'sleep', number>>, maxResults: number = MAX_RESULTS): RareEvent[] {
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  if (sorted.length === 0) return [];

  const spanDays = Math.round((new Date(sorted[sorted.length - 1].date + 'T12:00:00Z').getTime() - new Date(sorted[0].date + 'T12:00:00Z').getTime()) / 86_400_000);
  // The gate counts calendar days inclusively (first and last both count), the
  // way Insights builds its ranges: "Last 30 days" is today-29..today, whose
  // end-minus-start difference is 29. isRare() keeps the plain difference.
  if (spanDays + 1 < MIN_SPAN_DAYS) return [];

  const candidates: ScoredEvent[] = [];

  // ── 1. Consecutive poor sleep (≤2/5 for 3+ days) ──────────────────────────
  const sleepDays = sorted.filter(d => d.scores['sleep'] !== undefined);
  if (sleepDays.length >= 10) {
    const sequences: string[][] = [];
    let run: string[] = [];

    for (const day of sleepDays) {
      // "In a row" means consecutive nights: a night not logged ends the run.
      // Poor nights on the 1st, 5th and 9th used to count as three in a row.
      if (run.length > 0 && dayGap(run[run.length - 1], day.date) > 1) {
        if (run.length >= 3) sequences.push([...run]);
        run = [];
      }
      if (day.scores['sleep']! <= 2) {
        run.push(day.date);
      } else {
        if (run.length >= 3) sequences.push([...run]);
        run = [];
      }
    }
    if (run.length >= 3) sequences.push(run);

    if (sequences.length > 0 && isRare(sequences.length, spanDays)) {
      const spikeCount = sequences.filter(seq => {
        const seqEnd = seq[seq.length - 1];
        const afterIdx = sorted.findIndex(d => d.date > seqEnd);
        if (afterIdx < 0) return false;
        const afterDays = sorted.slice(afterIdx, afterIdx + 3);
        return activeDomains.some(domain => {
          const durScores = sorted
            .filter(d => d.date >= seq[0] && d.date <= seqEnd)
            .map(d => d.scores[domain])
            .filter((s): s is number => s !== undefined);
          const aftScores = afterDays.map(d => d.scores[domain]).filter((s): s is number => s !== undefined);
          if (!durScores.length || !aftScores.length) return false;
          return mean(aftScores) > mean(durScores) + 1.0;
        });
      }).length;

      const consequence = spikeCount > 0 ? `symptoms shifted in ${spikeCount} of ${sequences.length} instance${sequences.length !== 1 ? 's' : ''} afterward` : undefined;

      candidates.push({
        score: 4,
        event: {
          event_type: 'consecutive_poor_sleep',
          occurrence_dates: sequences.map(s => s[0]),
          frequency: sequences.length,
          affected_domains: [],
          consequence_pattern: consequence,
          clinical_note: `Sleep at or below 2/5 for 3+ consecutive days. Occurred ${sequences.length} time${sequences.length !== 1 ? 's' : ''}`,
        },
      });
    }
  }

  // ── 2. All domains elevated simultaneously (all ≥7) ───────────────────────
  if (activeDomains.length >= 2) {
    const elevatedDays = sorted.filter(d =>
      activeDomains.every(domain => {
        const s = d.scores[domain];
        return s !== undefined && s >= 7;
      }),
    );
    if (elevatedDays.length > 0 && isRare(elevatedDays.length, spanDays)) {
      candidates.push({
        score: 5,
        event: {
          event_type: 'all_elevated',
          occurrence_dates: elevatedDays.map(d => d.date),
          frequency: elevatedDays.length,
          affected_domains: activeDomains,
          clinical_note: `All tracked domains elevated simultaneously. Occurred ${elevatedDays.length === 1 ? 'once' : `${elevatedDays.length} times`}`,
        },
      });
    }
  }

  // ── 3. All domains suppressed simultaneously (all ≤3) ─────────────────────
  if (activeDomains.length >= 2) {
    const suppressedDays = sorted.filter(d =>
      activeDomains.every(domain => {
        const s = d.scores[domain];
        return s !== undefined && s <= 3;
      }),
    );
    if (suppressedDays.length > 0 && isRare(suppressedDays.length, spanDays)) {
      candidates.push({
        score: 5,
        event: {
          event_type: 'all_suppressed',
          occurrence_dates: suppressedDays.map(d => d.date),
          frequency: suppressedDays.length,
          affected_domains: activeDomains,
          clinical_note: `All tracked domains suppressed simultaneously. Occurred ${suppressedDays.length === 1 ? 'once' : `${suppressedDays.length} times`}`,
        },
      });
    }
  }

  // ── 4. Extreme single-domain spikes (≥3 pts from baseline) ───────────────
  for (const domain of activeDomains) {
    const baseline = baselines[domain] ?? 5;
    const spikeDays = sorted.filter(d => {
      const s = d.scores[domain];
      return s !== undefined && Math.abs(s - baseline) >= 3;
    });
    if (spikeDays.length > 0 && isRare(spikeDays.length, spanDays)) {
      candidates.push({
        score: 3,
        event: {
          event_type: 'extreme_spike',
          occurrence_dates: spikeDays.map(d => d.date),
          frequency: spikeDays.length,
          affected_domains: [domain],
          clinical_note: `${domain} reached >=3 points from personal baseline. Occurred ${spikeDays.length} time${spikeDays.length !== 1 ? 's' : ''}`,
        },
      });
    }
  }

  // ── 5. Multi-domain crash (≥3 domains drop ≥2 pts vs 48h earlier) ─────────
  const crashDates: string[] = [];
  // Against the day two calendar days earlier, if it was logged. Comparing
  // with the second-previous logged day called readings six days apart
  // "within 48 hours" for someone logging every third day.
  for (let i = 1; i < sorted.length; i++) {
    const now = sorted[i];
    const then = sorted.slice(0, i).reverse().find(d => dayGap(d.date, now.date) === 2);
    if (!then) continue;
    const crashing = activeDomains.filter(domain => {
      const nScore = now.scores[domain];
      const tScore = then.scores[domain];
      return nScore !== undefined && tScore !== undefined && tScore - nScore >= 2;
    });
    if (crashing.length >= 3) crashDates.push(now.date);
  }
  const uniqueCrashDates = [...new Set(crashDates)];
  if (uniqueCrashDates.length > 0 && isRare(uniqueCrashDates.length, spanDays)) {
    candidates.push({
      score: 4,
      event: {
        event_type: 'multi_crash',
        occurrence_dates: uniqueCrashDates,
        frequency: uniqueCrashDates.length,
        affected_domains: activeDomains,
        clinical_note: `3+ tracked domains dropped 2+ points within 48 hours. Occurred ${uniqueCrashDates.length} time${uniqueCrashDates.length !== 1 ? 's' : ''}`,
      },
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const results = candidates.map(c => c.event).slice(0, maxResults);
  debug.log('RareEvents', `Detected ${results.length} rare events`);
  return results;
}
