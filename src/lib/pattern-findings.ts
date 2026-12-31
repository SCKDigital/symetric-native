// Scoped port of the web app's src/lib/patternFindings.ts (441 lines) — the
// presentation/composition layer that normalises detector output into one
// shared PatternFinding shape, which "What stands out" is built from.
//
// Functions for every detector ported so far: clusterFindings,
// dayOfWeekFindings, lagRelationshipFindings, patternEvolutionFindings,
// rareEventFindings, interventionImpactFindings, plus (chunk 4 of the body
// detector sub-series) bodyMindConnectionFindings, bodyTimeOfDayFindings,
// bodyEventFrequencyFindings, bodyEventImpactFindings. NOT ported yet:
// sleepConnectionFindings — its source detector (sleepConnections.ts) isn't
// on native yet.
//
// Pure, synchronous, no DB/network access — callers fetch data, this module
// only shapes it. Do not add detection logic here.

import { DayOfWeekPattern } from '@/lib/detection/day-of-week-patterns';
import { InterventionImpact } from '@/lib/detection/intervention-impact';
import { LagRelationship } from '@/lib/detection/lag-relationships';
import { PatternEvolution } from '@/lib/detection/pattern-evolution';
import { RareEvent } from '@/lib/detection/rare-events';
import { BodyTimeOfDayPattern } from '@/lib/detection/body-time-of-day';
import { BodyEventFrequencyPattern } from '@/lib/detection/body-event-frequency';
import { BodyEventMindImpact } from '@/lib/detection/body-event-impact';
import { addDays, dateToString, parseDateString } from '@/lib/date-utils';
import { DOMAIN_COPY } from '@/lib/domains';
import { BODY_DOMAINS, BODY_EVENTS } from '@/lib/body/constants';
import { movesTogetherForReader } from '@/lib/domain-polarity';
import { BodyDomainType, DetectedCluster, PatternSource } from '@/lib/supabase';
import type { SleepSymptomConnection } from '@/lib/queries/sleep-connections';
import { fmtHours, type SleepHoursConnection } from '@/lib/detection/sleep-hours-connections';
import { CYCLE_WINDOW_DAYS, PRE_DAY_ONE_WINDOW_DAYS, type CycleProximityResult } from '@/lib/detection/cycle-proximity';

/** True for any of the body-tracking domains (fatigue, pain, joint_instability, orthostatic, gut, exhaustion, ...). */
export function isBodyDomain(d: string): d is BodyDomainType {
  return d in BODY_DOMAINS;
}

/** Resolves a display label for any tracked factor — mind domain, body domain, or 'sleep'. */
export function factorLabel(d: string): string {
  if (d === 'sleep') return 'Sleep';
  if (d in BODY_DOMAINS) return BODY_DOMAINS[d as BodyDomainType].label;
  return DOMAIN_COPY[d as keyof typeof DOMAIN_COPY]?.label ?? d;
}

/**
 * The same labels as factorLabel, as a lookup map, for APIs that take one
 * (domainHeadingLabel). Callers were building this from DOMAIN_COPY alone,
 * which is mind-only — so the heading on a body cluster's card read
 * "pain_mechanical" rather than "Joint & muscle pain".
 */
export const FACTOR_LABELS: Record<string, string> = {
  sleep: 'Sleep',
  ...Object.fromEntries(Object.entries(DOMAIN_COPY).map(([k, v]) => [k, v.label])),
  ...Object.fromEntries(Object.entries(BODY_DOMAINS).map(([k, v]) => [k, v.label])),
};

export type Grade = 'solid' | 'partial' | 'limited';
export type Area = 'mind' | 'body' | 'sleep' | 'medication';

export const GRADE_ORDER: Record<Grade, number> = { solid: 0, partial: 1, limited: 2 };

/** Reader-facing confidence copy — must match the PDF report's tier legend word for word.
 *  The three words are the design system's: Clear, Likely, Early (Findings guide). */
export const CONFIDENCE_COPY: Record<Grade, { short: string; full: string; barFraction: number }> = {
  solid: { short: 'Clear', full: 'Clear: enough data to stand on', barFraction: 1.0 },
  partial: { short: 'Likely', full: 'Likely: worth watching another few weeks', barFraction: 0.6 },
  limited: { short: 'Early', full: 'Early: limited coverage', barFraction: 0.3 },
};

function today(): string {
  return dateToString(new Date());
}

function fmtShort(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * Normalizes a cluster's data_quality into a Grade. Accepts a loose string
 * because some historical rows may carry the legacy 'full' literal that
 * predates the 'solid' rename.
 */
export function normalizeClusterGrade(dq: string | null | undefined): Grade {
  if (dq === 'full' || dq === 'solid') return 'solid';
  if (dq === 'partial') return 'partial';
  return 'limited';
}

export function clusterDurationDays(c: DetectedCluster, todayStr: string): number {
  const end = c.ongoing ? todayStr : (c.end_date ?? c.start_date);
  return Math.round((parseDateString(end).getTime() - parseDateString(c.start_date).getTime()) / 86_400_000) + 1;
}

export interface SentenceHighlight {
  text: string;
  factor: string;
}

export interface PatternFinding {
  id: string;
  patternSource: PatternSource | null;
  patternId: string | null;
  areas: Area[];
  grade: Grade;
  onsetDate: string;
  effectSize: number;
  sentence: string;
  sentenceHighlights: SentenceHighlight[];
  evidenceLine: string;
  /** What the count in evidenceLine rests on, a row per day or week, so it can
   *  be opened and checked on the card. Only the findings whose detector keeps
   *  its rows have this; the others show the count alone. */
  evidenceRows?: EvidenceRow[];
  /** "days" or "weeks", for "Show the 22 days". */
  evidenceUnit?: 'days' | 'weeks';
}

export interface EvidenceRow {
  /** "3 Nov", or "Week of 3 Nov". */
  when: string;
  /** "Morning 7, evening 3". */
  detail: string;
  /** Whether this row went the way the finding says. Shown in words. */
  holds: boolean;
}

const short = (d: string) => parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const score = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

// ── Mind/body: sustained/cycling clusters ─────────────────────────────────────

export function clusterFindings(clusters: DetectedCluster[], todayStr = today()): PatternFinding[] {
  return clusters
    .filter(c => c.cluster_type === 'sustained_deviation' || c.cluster_type === 'rapid_cycling')
    .map(c => {
      const grade = normalizeClusterGrade(c.data_quality);
      const domain = c.domains_involved?.[0];
      const label = domain ? factorLabel(domain) : 'Mood';
      const days = clusterDurationDays(c, todayStr);
      const primaryArea: Area = domain && isBodyDomain(domain) ? 'body' : 'mind';
      const areas: Area[] = c.high_despite_poor_sleep || c.improved_with_sleep ? [primaryArea, 'sleep'] : [primaryArea];
      const highlights: SentenceHighlight[] = [{ text: label, factor: domain ?? 'mood' }];

      // Every sentence says when. These read "has been lower for 4 days"
      // whether the run ended yesterday or four weeks ago, so a 30-day list of
      // them looked like one week described eight times. An ended run is in
      // the past tense with its dates; a running one says when it began.
      const plural = days !== 1 ? 's' : '';
      const endDate = c.end_date ?? c.start_date;
      const span = endDate === c.start_date ? short(c.start_date) : `${short(c.start_date)} to ${short(endDate)}`;
      let sentence: string;
      if (c.high_despite_poor_sleep) {
        sentence = c.ongoing
          ? `${label} has stayed higher than typical even after poor nights since ${short(c.start_date)}, ${days} day${plural} and counting.`
          : `${label} stayed higher than typical even after poor nights for ${days} day${plural}, ${span}.`;
        highlights.push({ text: 'sleep', factor: 'sleep' });
      } else if (c.cluster_type === 'rapid_cycling') {
        sentence = c.ongoing
          ? `${label} has alternated between higher and lower than typical since ${short(c.start_date)}, ${days} day${plural} and still going.`
          : `${label} alternated between higher and lower than typical over ${days} day${plural}, ${span}.`;
      } else {
        const qualifier = c.direction === 'elevated' ? 'higher' : 'lower';
        sentence = c.ongoing
          ? `${label} has been consistently ${qualifier} than typical since ${short(c.start_date)}, ${days} day${plural} and counting.`
          : `${label} was consistently ${qualifier} than typical for ${days} day${plural}, ${span}.`;
      }

      const checkIns = c.data_points_used;
      const evidenceLine = [checkIns != null ? `${checkIns} check-in${checkIns !== 1 ? 's' : ''}` : null, `${days} day${days !== 1 ? 's' : ''}${c.ongoing ? ' (ongoing)' : ''}`].filter(Boolean).join(', ');

      return {
        id: c.id,
        patternSource: 'cluster' as PatternSource,
        patternId: c.id,
        areas,
        grade,
        onsetDate: c.ongoing ? todayStr : (c.end_date ?? c.start_date),
        effectSize: (c.severity_score ?? 0) + (c.high_despite_poor_sleep ? 5 : 0),
        sentence,
        sentenceHighlights: highlights,
        evidenceLine,
      };
    });
}

// ── Mind/body: day-of-week patterns (Insights-only — no Prepare persistence) ─

export function dayOfWeekFindings(patterns: DayOfWeekPattern[]): PatternFinding[] {
  return patterns.map((pat, i) => {
    const label = factorLabel(pat.domain);
    const diff = pat.difference.toFixed(1);
    const hl = pat.direction === 'elevated' ? 'higher' : 'lower';
    // The direction is the weekend's against weekdays, so "lower" is lower on
    // weekends. It used to say "lower on weekdays", the opposite of the bars.
    const period = pat.type === 'weekday_weekend' ? 'weekends' : `${pat.dayName}s`;
    return {
      id: `dow-${pat.domain}-${pat.type}-${i}`,
      patternSource: null,
      patternId: null,
      areas: [isBodyDomain(pat.domain) ? 'body' : 'mind'] as Area[],
      grade: pat.dataQuality,
      onsetDate: today(),
      effectSize: pat.difference,
      sentence: `${label} runs ${diff} points ${hl} on ${period}, holding true in ${pat.consistentWeeks} of ${pat.weekCount} weeks.`,
      sentenceHighlights: [{ text: label, factor: pat.domain }],
      evidenceLine: `Observed in ${pat.consistentWeeks} of ${pat.weekCount} weeks`,
      evidenceUnit: 'weeks' as const,
      evidenceRows: (pat.weeks ?? []).map(w => ({
        when: `Week of ${short(w.date)}`,
        detail: w.otherAvg == null
          ? `${pat.type === 'weekday_weekend' ? 'Weekend' : pat.dayName} ${score(w.standoutAvg)}, nothing else recorded that week`
          : pat.type === 'weekday_weekend'
            ? `Weekend ${score(w.standoutAvg)}, weekdays ${score(w.otherAvg)}`
            : `${pat.dayName} ${score(w.standoutAvg)}, other days ${score(w.otherAvg)}`,
        holds: w.holds,
      })),
    };
  });
}

// ── Mind/body/sleep: lag (predictive) relationships (Insights-only) ──────────

export function lagRelationshipFindings(rels: LagRelationship[]): PatternFinding[] {
  return rels.map(rel => {
    const grade: Grade = rel.instanceRate >= 0.8 && rel.totalPairs >= 30 ? 'solid' : 'partial';
    const predLabel = rel.predictor === 'sleep' ? 'sleep quality' : factorLabel(rel.predictor);
    const outLabel = factorLabel(rel.outcome);
    const lagStr = rel.lagDays === 1 ? 'the next day' : 'two days later';
    const predictorArea: Area = rel.predictor === 'sleep' ? 'sleep' : isBodyDomain(rel.predictor) ? 'body' : 'mind';
    const outcomeArea: Area = isBodyDomain(rel.outcome) ? 'body' : 'mind';
    const areas: Area[] = [...new Set([predictorArea, outcomeArea])];
    const highlights: SentenceHighlight[] = [
      { text: predLabel, factor: rel.predictor },
      { text: outLabel, factor: rel.outcome },
    ];
    return {
      id: `lag-${rel.predictor}-${rel.outcome}-${rel.lagDays}`,
      patternSource: null,
      patternId: null,
      areas,
      grade,
      onsetDate: today(),
      effectSize: Math.abs(rel.correlation),
      sentence: `When ${predLabel} shifts, ${outLabel} tends to follow ${lagStr}, holding true in ${rel.instanceCount} of ${rel.totalPairs} instances.`,
      sentenceHighlights: highlights,
      evidenceLine: `Held in ${rel.instanceCount} of ${rel.totalPairs} instances checked`,
    };
  });
}

// ── Mind/body: first-month-vs-this-month evolution (What stands out only —
// no dedicated detail-view section; the summary already covers this) ────────

export function patternEvolutionFindings(evos: PatternEvolution[]): PatternFinding[] {
  return evos.map(evo => {
    const label = factorLabel(evo.domain);
    const totalCheckIns = evo.first_period_count + evo.recent_period_count;
    let sentence: string;
    // "Since you started tracking" overclaimed: this compares the first 30
    // days of the selected range against the most recent 30, not the account's
    // actual tracking history, which can run far longer than whatever period
    // is currently selected. Naming the real start date keeps the claim
    // scoped to what was actually compared.
    const since = fmtShort(evo.first_period_start);
    if (evo.evolution_type === 'baseline_shift') {
      sentence = `${label} has shifted from around ${evo.first_period_avg.toFixed(1)} to around ${evo.recent_period_avg.toFixed(1)} since ${since}.`;
    } else if (evo.evolution_type === 'volatility_change') {
      sentence = evo.direction === 'improving' ? `${label} has settled down day to day since ${since}.` : `${label} has been moving around more day to day since ${since}.`;
    } else {
      sentence = evo.direction === 'improving' ? `${label} has become more stable since ${since}.` : `${label} has become less stable since ${since}.`;
    }
    return {
      id: `evo-${evo.domain}-${evo.evolution_type}`,
      patternSource: null,
      patternId: null,
      areas: [isBodyDomain(evo.domain) ? 'body' : 'mind'] as Area[],
      grade: evo.data_quality,
      onsetDate: evo.recent_period_end,
      effectSize: evo.change_magnitude,
      sentence,
      sentenceHighlights: [{ text: label, factor: evo.domain }],
      evidenceLine: `${totalCheckIns} check-ins, ${fmtShort(evo.first_period_start)} to ${fmtShort(evo.first_period_end)} vs ${fmtShort(evo.recent_period_start)} to ${fmtShort(evo.recent_period_end)}`,
    };
  });
}

// ── Mind/body: rare days (Insights-only) ──────────────────────────────────────

const RARE_EVENT_SENTENCES: Record<RareEvent['event_type'], (n: number) => string> = {
  consecutive_poor_sleep: n => `Sleep dropped to its lowest level for three or more nights in a row, ${n === 1 ? 'once' : `${n} times`}.`,
  all_elevated: n => `Every tracked measure was higher than typical at the same time, ${n === 1 ? 'once' : `${n} times`}.`,
  all_suppressed: n => `Every tracked measure was low at the same time, ${n === 1 ? 'once' : `${n} times`}.`,
  extreme_spike: n => `One measure moved far from what is typical for you, ${n === 1 ? 'once' : `${n} times`}.`,
  multi_crash: n => `Several measures dropped sharply within two days, ${n === 1 ? 'once' : `${n} times`}.`,
};

// Rare events don't carry their own area — mind-domain and body-domain rare
// events are detected via two separate calls to detectRareEvents (they use
// different active-domain sets and thresholds), so the caller already knows
// which area context applies. Their sentence templates don't name a specific
// domain (they describe a shape across "every tracked domain"), so there's
// nothing to highlight.
export function rareEventFindings(events: RareEvent[], area: Area = 'mind'): PatternFinding[] {
  // Rare events carry no explicit confidence grade — grade heuristically by
  // how many times the event recurred; a single occurrence is too little to
  // lead with, so it's graded 'limited' and excluded from "What stands out".
  return events.map(e => {
    const grade: Grade = e.frequency >= 2 ? 'partial' : 'limited';
    return {
      id: `rare-${area}-${e.event_type}`,
      patternSource: null,
      patternId: null,
      areas: [area] as Area[],
      grade,
      onsetDate: e.occurrence_dates[e.occurrence_dates.length - 1] ?? today(),
      effectSize: e.frequency,
      sentence: RARE_EVENT_SENTENCES[e.event_type](e.frequency),
      sentenceHighlights: [],
      evidenceLine: `${e.occurrence_dates.length} occurrence${e.occurrence_dates.length !== 1 ? 's' : ''}`,
    };
  });
}

// ── Sustained deviation: how far from usual ──────────────────────────────────

/**
 * "Averaged N pts above baseline" for a sustained-deviation period.
 *
 * The detector flagged the period against the baseline of its time (every
 * day at least 2 points out). The card can only compare against today's
 * baseline, and when that has since moved the number goes wrong: anxiety
 * flagged low in October read "0.1 pts below" once the baseline itself had
 * dropped. So the number is printed only while today's comparison still
 * agrees with the detector; otherwise the period's own average is given,
 * with the direction the detector recorded.
 */
export function describeDeviationFromUsual(
  avg: number,
  baseline: number,
  direction: 'elevated' | 'depressed' | null | undefined,
): string {
  const dev = avg - baseline;
  const agrees = !direction || (direction === 'elevated') === (dev > 0);
  if (agrees && Math.abs(dev) >= 1) {
    return `Averaged ${Math.abs(dev).toFixed(1)} points ${dev > 0 ? 'above' : 'below'} typical`;
  }
  if (!direction) return `Averaged ${avg.toFixed(1)}, close to typical`;
  return `Averaged ${avg.toFixed(1)}, ${direction === 'elevated' ? 'above' : 'below'} what was typical at the time`;
}

// ── Medication/therapy: intervention impact (Insights-only) ──────────────────

export function interventionImpactFindings(impacts: InterventionImpact[], todayStr = today()): PatternFinding[] {
  const results: PatternFinding[] = [];
  for (const impact of impacts) {
    const top = impact.affected_domains[0];
    if (!top) continue;
    const label = factorLabel(top.domain);
    // The detector reads up to window_days after the event, but an event
    // logged 18 days ago has no 21 days after it yet. "In the 21 days after"
    // then claimed days that don't exist, so an open window says "since".
    const windowOpen = addDays(impact.marker_date, top.window_days) > todayStr;
    const span = windowOpen ? 'since' : `in the ${top.window_days} days after`;
    results.push({
      id: `impact-${impact.marker_id}`,
      patternSource: null,
      patternId: null,
      areas: ['medication'],
      grade: impact.data_quality,
      onsetDate: impact.marker_date,
      effectSize: Math.abs(top.change),
      sentence: `${label} ${top.direction} by ${Math.abs(top.change).toFixed(1)} points ${span} ${impact.marker_label}.`,
      sentenceHighlights: [{ text: label, factor: top.domain }],
      // Logged days, which can be fewer than the window when days were missed.
      evidenceLine: `${impact.before_day_count} logged days before, ${impact.after_day_count} after`,
    });
  }
  return results;
}

// ── Sleep × domain connections (persisted to sleep_symptom_connections) ─────

/**
 * One finding per domain the weekly sleep detector marked as affected. The
 * direction here is the raw score direction, deliberately — "higher after good
 * sleep" describes what the number did, and unlike a two-domain correlation
 * there's no second polarity to reconcile it against.
 */
export function sleepConnectionFindings(conns: SleepSymptomConnection[]): PatternFinding[] {
  return conns
    .filter(c => c.affected_by_sleep)
    .map(c => {
      const grade: Grade = c.sample_size >= 30 ? 'solid' : c.sample_size >= 14 ? 'partial' : 'limited';
      const label = factorLabel(c.domain);
      const direction = c.avg_after_good_sleep > c.avg_after_poor_sleep ? 'higher' : 'lower';
      return {
        id: c.id,
        patternSource: 'sleep_connection' as PatternSource,
        patternId: c.id,
        // sleep-connections.ts covers body domains as well as mind ones, so
        // the second area is whichever this row is about. Hardcoding 'mind'
        // filed every body row — fatigue after a bad night, pain after a bad
        // night — under the Mind drill-down.
        areas: ['sleep', c.domain in BODY_DOMAINS ? 'body' : 'mind'] as Area[],
        grade,
        onsetDate: c.window_end,
        effectSize: c.difference,
        sentence: `Your ${label} tends to be ${direction} after good sleep.`,
        sentenceHighlights: [{ text: label, factor: c.domain }, { text: 'sleep', factor: 'sleep' }],
        // Days, not check-ins: evaluateDomain keys its scores by date, so a
        // day with three check-ins counts once on both halves of the detector.
        // Named as the good and poor nights compared: middling nights take
        // no part, so "N days with sleep data" read as a contradiction of the
        // Sleep screen's own nights-rated count above it.
        evidenceLine: `${c.good_sleep_count} good and ${c.poor_sleep_count} poor nights compared`,
      };
    });
}

// ── Hours slept × domain (computed in Insights, not persisted) ───────────────

/**
 * One finding per domain that differs after the person's shorter nights.
 * The sentence names the cut-offs in hours: "short" is relative to this
 * person's own nights (see sleep-hours-connections.ts), so without the
 * numbers it would read as a population threshold it isn't.
 */
export function sleepHoursFindings(conns: SleepHoursConnection[], onsetDate = today()): PatternFinding[] {
  return conns.map(c => {
    const compared = c.shortDays + c.longDays;
    const grade: Grade = compared >= 30 ? 'solid' : compared >= 14 ? 'partial' : 'limited';
    const label = factorLabel(c.domain);
    const direction = c.difference > 0 ? 'higher' : 'lower';
    return {
      id: `sleephours-${c.domain}`,
      patternSource: null,
      patternId: null,
      areas: ['sleep', c.domain in BODY_DOMAINS ? 'body' : 'mind'] as Area[],
      grade,
      onsetDate,
      effectSize: Math.abs(c.difference),
      sentence: `Your ${label} tends to be ${direction} after nights of ${fmtHours(c.shortCutoff)} hours or less than after nights of ${fmtHours(c.longCutoff)} or more.`,
      sentenceHighlights: [{ text: label, factor: c.domain }],
      evidenceLine: `${c.shortDays} short and ${c.longDays} long nights compared`,
    };
  });
}

// ── Cycle Day 1 proximity (computed in Insights, not persisted) ──────────────

/**
 * One finding per domain that differs in the week centred on a recorded
 * Day 1. Filed under Events, where Day 1 is logged. Two cycles is the
 * detector's own floor, so the grade only asks for more of them.
 */
export function cycleProximityFindings(results: CycleProximityResult[], onsetDate = today()): PatternFinding[] {
  return results.map(r => {
    const label = factorLabel(r.domain);
    const direction = r.difference > 0 ? 'higher' : 'lower';
    const grade: Grade = r.cycles >= 3 && r.nearDays >= 14 ? 'solid' : 'partial';
    return {
      id: `cycle-${r.domain}`,
      patternSource: null,
      patternId: null,
      areas: ['medication'] as Area[],
      grade,
      onsetDate,
      effectSize: Math.abs(r.difference),
      sentence: `Your ${label} tends to be ${direction} in the days around cycle Day 1, across ${r.cycles} cycles.`,
      sentenceHighlights: [{ text: label, factor: r.domain }],
      evidenceLine: `${r.nearDays} days within ${CYCLE_WINDOW_DAYS} days of Day 1, ${r.otherDays} other days`,
    };
  });
}

/**
 * The week before Day 1, counted back from the Day 1 that ends each
 * completed cycle. Same shape as cycleProximityFindings; the sentence names
 * completed cycles, since the one in progress never takes part.
 */
export function preDayOneFindings(results: CycleProximityResult[], onsetDate = today()): PatternFinding[] {
  return results.map(r => {
    const label = factorLabel(r.domain);
    const direction = r.difference > 0 ? 'higher' : 'lower';
    const grade: Grade = r.cycles >= 3 && r.nearDays >= 14 ? 'solid' : 'partial';
    return {
      id: `cycle-pre-${r.domain}`,
      patternSource: null,
      patternId: null,
      areas: ['medication'] as Area[],
      grade,
      onsetDate,
      effectSize: Math.abs(r.difference),
      sentence: `Your ${label} tends to be ${direction} in the ${PRE_DAY_ONE_WINDOW_DAYS} days before Day 1, across ${r.cycles} completed cycles.`,
      sentenceHighlights: [{ text: label, factor: r.domain }],
      evidenceLine: `${r.nearDays} days in the week before, ${r.otherDays} other days of those cycles`,
    };
  });
}

// ── Body × mind: same-day correlations (persisted to domain_connections) ─────

export interface BodyMindConnectionRow {
  domain_a: string;
  domain_b: string;
  moves_together: boolean;
  strength: number;
  sample_size: number;
  window_end: string;
}

function areaFor(factor: string): Area {
  if (factor === 'sleep') return 'sleep';
  return isBodyDomain(factor) ? 'body' : 'mind';
}

export function bodyMindConnectionFindings(rows: BodyMindConnectionRow[]): PatternFinding[] {
  return rows.map(r => {
    const grade: Grade = r.strength >= 0.7 ? 'solid' : 'partial';
    const labelA = factorLabel(r.domain_a);
    const labelB = factorLabel(r.domain_b);
    const areas: Area[] = [...new Set([areaFor(r.domain_a), areaFor(r.domain_b)])];
    // Reader direction, not raw: see domain-polarity.ts. Energy and end of day
    // exhaustion score opposite ways round, so their raw negative correlation
    // is one bad day showing up twice — "move together" to the person living it.
    const verb = movesTogetherForReader(r.domain_a, r.domain_b, r.moves_together)
      ? 'tend to move together'
      : 'tend to move in opposite directions';
    return {
      id: `conn-${r.domain_a}-${r.domain_b}`,
      patternSource: null,
      patternId: null,
      areas,
      grade,
      onsetDate: r.window_end,
      effectSize: r.strength,
      sentence: `Your ${labelA} and ${labelB} ${verb}.`,
      sentenceHighlights: [{ text: labelA, factor: r.domain_a }, { text: labelB, factor: r.domain_b }],
      evidenceLine: `${r.sample_size} days compared`,
    };
  });
}

// ── Body: morning vs evening ──────────────────────────────────────────────────

export function bodyTimeOfDayFindings(patterns: BodyTimeOfDayPattern[]): PatternFinding[] {
  return patterns.map(p => {
    const label = factorLabel(p.domain);
    const verb = p.direction === 'worse_in_evening'
      ? 'tends to be higher in the evening than first thing'
      : 'tends to be higher first thing than by evening';
    return {
      id: `tod-${p.domain}`,
      patternSource: null,
      patternId: null,
      areas: ['body'],
      grade: p.dataQuality,
      onsetDate: today(),
      effectSize: p.difference,
      sentence: `Your ${label} ${verb}, holding true on ${p.consistentDays} of ${p.dayCount} days.`,
      sentenceHighlights: [{ text: label, factor: p.domain }],
      evidenceLine: `${p.consistentDays} of ${p.dayCount} days with both a morning and an evening reading`,
      evidenceUnit: 'days' as const,
      evidenceRows: (p.days ?? []).map(d => ({
        when: short(d.date),
        detail: `Morning ${score(d.morning)}, evening ${score(d.evening)}`,
        holds: d.holds,
      })),
    };
  });
}

// ── Body: event frequency spikes ──────────────────────────────────────────────
// eventType is an event label (e.g. "A joint went out"), not a domain name,
// so nothing here gets the domain-color treatment.

export function bodyEventFrequencyFindings(patterns: BodyEventFrequencyPattern[]): PatternFinding[] {
  return patterns.map(p => {
    const label = BODY_EVENTS[p.eventType]?.label ?? p.eventType;
    return {
      id: `freq-${p.eventType}`,
      patternSource: null,
      patternId: null,
      areas: ['body'],
      grade: p.dataQuality,
      onsetDate: today(),
      effectSize: p.recentCount,
      sentence: `${label} happened ${p.recentCount} times in the last two weeks, more often than is typical for you.`,
      sentenceHighlights: [],
      evidenceLine: `${p.recentCount} in the last ${p.recentWindowDays} days, about ${p.historicalRatePerWeek.toFixed(1)} a week before that`,
    };
  });
}

// ── Body events → mind domains (cross-area, Insights-only) ───────────────────

export function bodyEventImpactFindings(impacts: BodyEventMindImpact[]): PatternFinding[] {
  const results: PatternFinding[] = [];
  for (const impact of impacts) {
    const top = impact.affectedDomains[0];
    if (!top) continue;
    const eventLabel = (BODY_EVENTS[impact.eventType]?.label ?? impact.eventType).toLowerCase();
    const domainLabel = factorLabel(top.domain);
    results.push({
      id: `bodyimpact-${impact.eventType}`,
      patternSource: null,
      patternId: null,
      areas: ['body', 'mind'],
      grade: impact.dataQuality,
      onsetDate: today(),
      effectSize: Math.abs(top.change),
      sentence: `Your ${domainLabel} tends to ${top.direction === 'increased' ? 'rise' : 'drop'} in the days after "${eventLabel}".`,
      sentenceHighlights: [{ text: domainLabel, factor: top.domain }],
      evidenceLine: `${impact.occurrenceCount} occurrences, ${impact.beforeDayCount} days before, ${impact.afterDayCount} days after`,
    });
  }
  return results;
}
