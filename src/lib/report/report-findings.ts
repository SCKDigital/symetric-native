import {
  bodyEventFrequencyFindings, bodyEventImpactFindings, bodyTimeOfDayFindings,
  clusterFindings, interventionImpactFindings, patternEvolutionFindings, rareEventFindings,
  type Grade, type PatternFinding,
} from '@/lib/pattern-findings';
import { patternEvolutionHeadline, patternEvolutionStatLine } from '@/lib/report/chart-utils';
import type { DomainConnection } from '@/lib/report/chart-coordinates';
import { DOMAIN_LABELS, theme } from '@/lib/report/theme';
import type { BodyEventFrequencyPattern } from '@/lib/detection/body-event-frequency';
import type { BodyEventMindImpact } from '@/lib/detection/body-event-impact';
import type { BodyTimeOfDayPattern } from '@/lib/detection/body-time-of-day';
import type { DayOfWeekPattern } from '@/lib/detection/day-of-week-patterns';
import type { LagRelationship } from '@/lib/detection/lag-relationships';
import type { PatternEvolution } from '@/lib/detection/pattern-evolution';
import type { RareEvent } from '@/lib/detection/rare-events';
import type { InterventionImpact } from '@/lib/detection/intervention-impact';
import type { CircadianPattern } from '@/lib/circadian-detection';
import type { DetectedCluster } from '@/lib/supabase';
import { BODY_EVENTS } from '@/lib/body/constants';
import { movesTogetherForReader } from '@/lib/domain-polarity';
import { formatShortDate as fmtShortDay, todayDateString } from '@/lib/date-utils';

// Scoped port of the web app's lib/report/sections/reportFindings.tsx —
// buildUnifiedFindings' mind-domain sections (clusters, domain connections,
// lag relationships, day-of-week, circadian, rare events, pattern
// evolution, medication impact) plus the small color/label helpers Page 1
// needs. Domain connections were deferred through report chunk 3, ported
// alongside chart-coordinates.ts's computeDomainConnections in chunk 4.
// Section 10 (body patterns) ported in the Page-1-body-awareness pass,
// after insights.tsx's own mind+body day-score merge shipped — reuses
// clusterFindings/patternEvolutionFindings/rareEventFindings/
// bodyTimeOfDayFindings/bodyEventFrequencyFindings/bodyEventImpactFindings
// (all already ported for Insights) via the same toUnified() bridge
// section 9 (medication impact) already established, rather than a new
// mechanism. All six body inputs are optional and default to empty — Page
// 1 still works, body-free, exactly as before when no body content exists.
// NOT ported yet: DomainSummaryTable/BodySummaryTable/PatternCard/
// EpisodeTimeline/RareEventsSection/DomainSparklineSection as reusable
// components — each page's HTML template inlines the small pieces of this
// it needs directly, since there's no @react-pdf/renderer component tree
// here, just an HTML string for expo-print.

export type Tier = 'high' | 'moderate' | 'early';

export interface UnifiedFinding {
  id: string;
  tier: Tier;
  headline: string;
  statLine: string;
  sortKey: number;
  domains: string[];
  kind: string;
  /** True when a later section of the report sets this finding out in full
   *  (the event timeline, rare events & pattern evolution, what moves with
   *  what). Page 1 lists those only when they are firm, and points to the
   *  sections for the rest: printing them twice put three pages in front of
   *  the report's first chart. */
  shownElsewhere: boolean;
}

/** A rare event's note, with domain keys ("pain_mechanical reached…")
 *  replaced by the labels the rest of the report prints. */
export function rareEventNote(ev: RareEvent): string {
  let note = ev.clinical_note;
  for (const d of ev.affected_domains as string[]) {
    const label = DOMAIN_LABELS[d];
    if (label) note = note.split(d).join(label);
  }
  return note;
}

const TIER_ORDER: Record<Tier, number> = { high: 0, moderate: 1, early: 2 };

function dataQualityToTier(q: string | null | undefined): Tier {
  if (q === 'solid') return 'high';
  if (q === 'partial') return 'moderate';
  return 'early';
}

function tierFromGrade(g: Grade): Tier {
  if (g === 'solid') return 'high';
  if (g === 'partial') return 'moderate';
  return 'early';
}

/**
 * A sentence written for the person ("Your Dizziness tends to…"), reworded
 * for the clinician reading about them. The app's Insights screen and the
 * report share these sentences; only the report is read by someone else.
 */
export function forClinician(sentence: string): string {
  return sentence
    .replace(/^Your ([a-z])/i, (_, c: string) => c.toUpperCase())
    .replace(/\byour\b/g, 'their')
    .replace(/\bYour\b/g, 'Their')
    .replace(/\byou\b/g, 'they');
}

function toUnified(idPrefix: string, kind: string, f: PatternFinding, shownElsewhere: boolean): UnifiedFinding {
  return {
    shownElsewhere,
    id: `${idPrefix}:${f.id}`,
    tier: tierFromGrade(f.grade),
    headline: forClinician(f.sentence),
    statLine: f.evidenceLine,
    sortKey: f.effectSize,
    domains: f.sentenceHighlights.map(h => h.factor),
    kind,
  };
}

export function plainPatternHeadline(cluster: DetectedCluster): string {
  const domains = (cluster.domains_involved ?? []).map(d => DOMAIN_LABELS[d] ?? d).join(', ') || 'Multiple domains';
  switch (cluster.cluster_type) {
    case 'sustained_deviation':
      return cluster.direction === 'elevated'
        ? `${domains} - sustained above baseline`
        : cluster.direction === 'depressed'
        ? `${domains} - sustained below baseline`
        : `${domains} - sustained deviation`;
    case 'intraday_volatility': return `${domains} - high within-day variation`;
    case 'rapid_cycling': return `${domains} - rapid alternation above and below baseline`;
    case 'baseline_shift': return `${domains} - baseline shift`;
    default: return `${domains} - pattern detected`;
  }
}

export interface UnifiedFindingsInput {
  flaggedClusters: DetectedCluster[];
  domainConnections: DomainConnection[];
  lagRelationships: LagRelationship[];
  dayOfWeekPatterns: DayOfWeekPattern[];
  circadianPatterns: CircadianPattern[];
  rareEvents: RareEvent[];
  patternEvolution: PatternEvolution[];
  interventionImpacts: InterventionImpact[];
  /** Body inputs — all optional, default to empty. Omitted (or all-empty)
   *  whenever the caller has no body content, same as the rest of this
   *  report's body-conditional pieces. */
  bodyFlaggedClusters?: DetectedCluster[];
  bodyPatternEvolution?: PatternEvolution[];
  bodyRareEvents?: RareEvent[];
  bodyTimeOfDayPatterns?: BodyTimeOfDayPattern[];
  bodyEventFrequencyPatterns?: BodyEventFrequencyPattern[];
  bodyEventImpacts?: BodyEventMindImpact[];
}

function rareEventLabel(t: string): string {
  switch (t) {
    case 'consecutive_poor_sleep': return 'consecutive poor-sleep episodes';
    case 'all_elevated': return 'all domains simultaneously elevated';
    case 'all_suppressed': return 'all domains simultaneously suppressed';
    case 'extreme_spike': return 'extreme-value spike';
    case 'multi_crash': return 'multi-domain rapid drop';
    default: return 'rare event';
  }
}

/** A detected episode as a sentence: what happened, to which domains, for how
 *  long. plainPatternHeadline's "Domain - label" form is still what the
 *  timeline rows and the `kind` are built from. */
function episodeSentence(cluster: DetectedCluster, days: number): string {
  const list = (cluster.domains_involved ?? []).map(d => DOMAIN_LABELS[d] ?? d);
  const domains = list.length === 0 ? 'Several domains'
    : list.length <= 2 ? list.join(' and ')
    : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  const span = `for ${days} day${days !== 1 ? 's' : ''}`;
  switch (cluster.cluster_type) {
    case 'sustained_deviation':
      return cluster.direction === 'elevated' ? `${domains} stayed above baseline ${span}`
        : cluster.direction === 'depressed' ? `${domains} stayed below baseline ${span}`
        : `${domains} stayed away from baseline ${span}`;
    case 'intraday_volatility': return `${domains} varied widely within the day ${span}`;
    case 'rapid_cycling': return `${domains} swung above and below baseline ${span}`;
    case 'baseline_shift': return `${domains} settled at a new level`;
    default: return `${domains}: a pattern was detected over ${days} day${days !== 1 ? 's' : ''}`;
  }
}

/** How a domain changed over the period, as the end of a sentence. */
export function evolutionPhrase(pe: PatternEvolution): string {
  const worsening = pe.direction === 'worsening';
  switch (pe.evolution_type) {
    case 'baseline_shift': return worsening ? 'worsened over the period' : pe.direction === 'improving' ? 'improved over the period' : 'changed over the period';
    case 'volatility_change': return worsening ? 'became more variable from day to day' : 'became steadier from day to day';
    default: return worsening ? 'became less predictable' : 'became more predictable';
  }
}

export function buildUnifiedFindings(data: UnifiedFindingsInput): UnifiedFinding[] {
  const findings: UnifiedFinding[] = [];

  for (const c of data.flaggedClusters) {
    const end = c.end_date ?? todayDateString();
    const days = Math.max(1, Math.round((new Date(end + 'T12:00:00Z').getTime() - new Date(c.start_date + 'T12:00:00Z').getTime()) / 86400000) + 1);
    const startFmt = fmtShortDay(c.start_date);
    const qLabel = c.data_quality === 'solid' ? 'full' : c.data_quality === 'partial' ? 'partial' : 'early';
    findings.push({
      id: `cluster:${c.id}`,
      tier: dataQualityToTier(c.data_quality),
      headline: episodeSentence(c, days),
      statLine: `from ${startFmt}, ${qLabel} data coverage`,
      sortKey: c.severity_score ?? 0,
      domains: c.domains_involved ?? [],
      kind: plainPatternHeadline(c).split(' - ')[1] ?? 'Pattern detected',
      shownElsewhere: true, // event timeline
    });
  }

  for (let i = 0; i < data.domainConnections.length; i++) {
    const c = data.domainConnections[i];
    const domA = DOMAIN_LABELS[c.domainA] ?? c.domainA;
    const domB = DOMAIN_LABELS[c.domainB] ?? c.domainB;
    findings.push({
      id: `connection:${i}`,
      tier: 'moderate',
      // Reader direction, not the raw coefficient sign — see domainPolarity.
      headline: `${domA} and ${domB} ${movesTogetherForReader(c.domainA, c.domainB, c.direction === 'positive') ? 'rise and fall together' : 'move in opposite directions'}`,
      statLine: `${c.n} overlapping check-ins, above correlation threshold`,
      sortKey: c.n,
      domains: [c.domainA, c.domainB],
      kind: 'Domain connection',
      shownElsewhere: true, // what moves with what
    });
  }

  for (let i = 0; i < data.lagRelationships.length; i++) {
    const r = data.lagRelationships[i];
    const pred = DOMAIN_LABELS[r.predictor as string] ?? r.predictor;
    const outc = DOMAIN_LABELS[r.outcome as string] ?? r.outcome;
    const rate = Math.round(r.instanceRate * 100);
    findings.push({
      id: `lag:${i}`,
      tier: r.instanceRate >= 0.75 ? 'moderate' : 'early',
      headline: `${outc} tends to follow ${pred} ${r.lagDays === 1 ? 'a day' : `${r.lagDays} days`} later`,
      statLine: `${rate}% of occasions, ${r.instanceCount} of ${r.totalPairs} day-pairs`,
      sortKey: r.instanceRate * 100,
      domains: [r.predictor as string, r.outcome as string],
      kind: 'Predictive relationship',
      shownElsewhere: false,
    });
  }

  for (let i = 0; i < data.dayOfWeekPatterns.length; i++) {
    const p = data.dayOfWeekPatterns[i];
    const domLbl = DOMAIN_LABELS[p.domain] ?? p.domain;
    const dir = p.direction === 'elevated' ? 'higher' : 'lower';
    const headline = p.type === 'weekday_weekend'
      ? `${domLbl} differs between weekdays and weekends`
      : `${domLbl} is ${dir} on ${p.dayName}s`;
    findings.push({
      id: `dow:${i}`,
      tier: dataQualityToTier(p.dataQuality),
      headline,
      statLine: `${p.difference.toFixed(1)} pt difference, ${p.weekCount} weeks, ${p.consistentWeeks} consistent`,
      sortKey: p.difference,
      domains: [p.domain],
      kind: 'Day-of-week pattern',
      shownElsewhere: false,
    });
  }

  for (let i = 0; i < data.circadianPatterns.length; i++) {
    const p = data.circadianPatterns[i];
    const domLbl = DOMAIN_LABELS[p.domain] ?? p.domain;
    findings.push({
      id: `circ:${i}`,
      tier: p.range >= 2.5 ? 'moderate' : 'early',
      headline: `${domLbl} varies by time of day (highest in the ${String(p.highest_block).toLowerCase()}, lowest in the ${String(p.lowest_block).toLowerCase()})`,
      statLine: `${p.range.toFixed(1)} pt range, ${p.total_checkins} check-ins`,
      sortKey: p.range,
      domains: [p.domain],
      kind: 'Time-of-day pattern',
      shownElsewhere: false, // the time-of-day charts show at most two
    });
  }

  for (let i = 0; i < data.rareEvents.length; i++) {
    const ev = data.rareEvents[i];
    const doms = ev.affected_domains.length > 0 ? ev.affected_domains.map(d => DOMAIN_LABELS[d] ?? d).join(', ') : 'Multiple domains';
    const highSeverity = ev.event_type === 'all_elevated' || ev.event_type === 'all_suppressed' || ev.event_type === 'consecutive_poor_sleep' || ev.event_type === 'multi_crash';
    findings.push({
      id: `rare:${i}`,
      tier: highSeverity ? 'moderate' : 'early',
      headline: `${doms}: ${rareEventLabel(ev.event_type)}`,
      statLine: rareEventNote(ev),
      sortKey: ev.frequency * 10,
      domains: ev.affected_domains as string[],
      kind: 'Rare event',
      shownElsewhere: true,
    });
  }

  for (let i = 0; i < data.patternEvolution.length; i++) {
    const pe = data.patternEvolution[i];
    const dom = DOMAIN_LABELS[pe.domain] ?? pe.domain;
    findings.push({
      id: `evo:${i}`,
      tier: dataQualityToTier(pe.data_quality),
      headline: `${dom} ${evolutionPhrase(pe)}`,
      statLine: patternEvolutionStatLine(pe),
      sortKey: pe.change_magnitude,
      domains: [pe.domain],
      kind: patternEvolutionHeadline(pe),
      shownElsewhere: true,
    });
  }

  // Named, with its date. "Event effect" alone, in the Domain Summary's
  // active-pattern column, left the reader to guess which of the period's
  // events it meant.
  const impactByFindingId = new Map(data.interventionImpacts.map(i => [`impact-${i.marker_id}`, i]));
  for (const f of interventionImpactFindings(data.interventionImpacts)) {
    const impact = impactByFindingId.get(f.id);
    const kind = impact ? `Event effect: ${impact.marker_label}, ${fmtShortDay(impact.marker_date)}` : 'Event effect';
    const finding = toUnified('med', kind, f, true); // under its timeline entry
    // The event's label is whatever the patient typed. In quotation marks it
    // reads as their words inside the sentence, not as the report's.
    if (impact?.marker_label) finding.headline = finding.headline.replace(impact.marker_label, `“${impact.marker_label}”`);
    findings.push(finding);
  }

  // 10 — Body patterns (deviations, evolution, rare events, time-of-day,
  // event frequency/impact). Ported from web's reportFindings.tsx section
  // 10, unchanged — clusterFindings() here (not the plainPatternHeadline()
  // path sections 1's mind clusters use) is web's own real, if
  // inconsistent, choice; faithfully preserved rather than unified.
  const bodyFlaggedClusters = data.bodyFlaggedClusters ?? [];
  const bodyClustersForCards = bodyFlaggedClusters.filter(c => c.cluster_type === 'sustained_deviation' || c.cluster_type === 'rapid_cycling');
  clusterFindings(bodyFlaggedClusters).forEach((f, i) => {
    const kind = bodyClustersForCards[i]?.cluster_type === 'rapid_cycling' ? 'Rapid cycling' : 'Sustained deviation';
    findings.push(toUnified('body', kind, f, true));
  });
  for (const f of patternEvolutionFindings(data.bodyPatternEvolution ?? [])) {
    findings.push(toUnified('body', 'Evolving trend', f, true));
  }
  for (const f of rareEventFindings(data.bodyRareEvents ?? [], 'body')) {
    findings.push(toUnified('body', 'Rare event', f, true));
  }
  for (const f of bodyTimeOfDayFindings(data.bodyTimeOfDayPatterns ?? [])) {
    findings.push(toUnified('body', 'Time-of-day pattern', f, false));
  }
  for (const f of bodyEventFrequencyFindings(data.bodyEventFrequencyPatterns ?? [])) {
    findings.push(toUnified('body', 'Event frequency', f, false));
  }
  for (const impact of data.bodyEventImpacts ?? []) {
    for (const f of bodyEventImpactFindings([impact])) {
      findings.push(toUnified('body', `Cross-domain impact: after ${BODY_EVENTS[impact.eventType]?.label ?? impact.eventType}`, f, false));
    }
  }

  // One convention: a finding is a sentence without its full stop, whichever
  // detector wrote it. Some arrived with one and some without.
  for (const f of findings) f.headline = f.headline.replace(/\.\s*$/, '');

  findings.sort((a, b) => {
    const ta = TIER_ORDER[a.tier], tb = TIER_ORDER[b.tier];
    if (ta !== tb) return ta - tb;
    return b.sortKey - a.sortKey;
  });

  return findings;
}

/**
 * Confidence as a mark: filled for firm, half for partial, empty for an early
 * signal. It reads the same in black and white, and beside the word it never
 * depends on colour. Inline SVG so it prints identically everywhere.
 */
export function tierGlyphHtml(tier: Tier): string {
  const ink = theme.colors.heading;
  const inner = tier === 'high'
    ? `<circle cx="5" cy="5" r="4" fill="${ink}"/>`
    : tier === 'moderate'
      ? `<circle cx="5" cy="5" r="3.4" fill="none" stroke="${ink}" stroke-width="1.2"/><path d="M5 1a4 4 0 0 1 0 8z" fill="${ink}"/>`
      : `<circle cx="5" cy="5" r="3.4" fill="none" stroke="${ink}" stroke-width="1.2"/>`;
  return `<svg class="tier-glyph" width="8pt" height="8pt" viewBox="0 0 10 10" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

export function tierLabel(tier: Tier): string {
  if (tier === 'high') return 'Clear';
  if (tier === 'moderate') return 'Likely';
  return 'Early';
}

export function fmtVal(v: number): string {
  return (Math.round(v * 10) / 10).toFixed(1);
}

// Polarity from domain-polarity.ts. This used theme.ts's LOWER_IS_BETTER,
// which held three mind domains: it had no social_battery (a depletion
// scale at the time; a battery again since 2026-12-19), and no body domains at all, so every body row on the Domain
// Summary was coloured as if a higher severity were an improvement.
export function domainDeviationColor(domain: string, currentMedian: number | undefined, baseline: number | undefined): string {
  // Kept for its callers; it no longer says better or worse. A domain away
  // from its baseline is ink, one at its baseline is muted, and which way it
  // moved is written out beside it (periodTrendText).
  if (currentMedian == null || baseline == null) return theme.colors.gray;
  return Math.abs(currentMedian - baseline) < 0.5 ? theme.colors.gray : theme.colors.heading;
}

// Trend arrows live in period-trend.ts, worked out from the period's own
// first and last days rather than from a baseline.
