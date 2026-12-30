// The report as data, for the on-device view.
//
// The PDF is laid out for a sheet of paper and a clinician. The same report on
// a phone is laid out for a thumb and the person it is about. Both are drawn
// from this: the findings, the questions, how complete the record is, and each
// measure's series and change. generateReport builds it on the way to the PDF,
// so the two can never disagree about a number.

import type { ChartDomain } from '@/lib/report/chart-coordinates';
import { periodTrendMoved, periodTrendText, type DomainTrends, type PeriodTrend } from '@/lib/report/period-trend';
import type { Tier, UnifiedFinding } from '@/lib/report/report-findings';
import { DOMAIN_LABELS } from '@/lib/report/theme';

export type MeasureGroup = 'mind' | 'sleep' | 'body';

export interface ReportMeasure {
  domain: string;
  label: string;
  group: MeasureGroup;
  /** The person's usual value: the rolling baseline. */
  baseline: number | undefined;
  /** Start of the period against its end, or undefined with too few readings. */
  trend: PeriodTrend | undefined;
  /** "↓ lower, better", "→ steady", or "–" when there is no trend. */
  direction: string;
  /** One value per day in `dates`; null for a day with nothing logged. */
  values: (number | null)[];
  scale: [min: number, max: number];
}

export interface ReportFindingSummary {
  id: string;
  tier: Tier;
  sentence: string;
  basis: string;
}

export interface ReportSummary {
  dateFrom: string;
  dateTo: string;
  rangeLabel?: string;
  dates: string[];
  completedCheckIns: number;
  totalScheduled: number;
  /** Whole percent of scheduled check-ins completed. */
  completionPct: number;
  /** Firmest first, the order the PDF lists them in. */
  findings: ReportFindingSummary[];
  questions: string[];
  measures: ReportMeasure[];
  /** Length of the "first N days" and "last N days" windows. */
  windowDays: number;
  /** The same for body measures, shorter when body tracking started later. */
  bodyWindowDays: number;
}

function measure(group: MeasureGroup, cd: ChartDomain, baseline: number | undefined, trends: DomainTrends): ReportMeasure {
  const trend = trends.byDomain[cd.domain];
  return {
    domain: cd.domain,
    label: DOMAIN_LABELS[cd.domain] ?? cd.domain,
    group,
    baseline,
    trend,
    direction: periodTrendText(cd.domain, trend),
    values: cd.points.map(p => p.value),
    scale: group === 'sleep' ? [1, 5] : [0, 10],
  };
}

export function buildReportSummary(parts: {
  dateFrom: string;
  dateTo: string;
  rangeLabel?: string;
  dates: string[];
  completedCheckIns: number;
  totalScheduled: number;
  findings: UnifiedFinding[];
  questions: { question_text: string }[];
  mindChartDomains: ChartDomain[];
  mindBaselines: Record<string, number>;
  mindTrends: DomainTrends;
  sleepQualityDomain: ChartDomain | null;
  bodyChartDomains: ChartDomain[];
  bodyBaselines: Record<string, number>;
  bodyTrends: DomainTrends;
}): ReportSummary {
  const { totalScheduled, completedCheckIns } = parts;
  return {
    dateFrom: parts.dateFrom,
    dateTo: parts.dateTo,
    rangeLabel: parts.rangeLabel,
    dates: parts.dates,
    completedCheckIns,
    totalScheduled,
    completionPct: totalScheduled > 0 ? Math.round((completedCheckIns / totalScheduled) * 100) : 0,
    findings: parts.findings.map(f => ({ id: f.id, tier: f.tier, sentence: f.headline, basis: f.statLine })),
    questions: parts.questions.map(q => q.question_text),
    measures: [
      ...parts.mindChartDomains.filter(cd => cd.domain !== 'sleep').map(cd => measure('mind', cd, parts.mindBaselines[cd.domain], parts.mindTrends)),
      ...(parts.sleepQualityDomain ? [measure('sleep', parts.sleepQualityDomain, parts.mindBaselines['sleep'], parts.mindTrends)] : []),
      ...parts.bodyChartDomains.map(cd => measure('body', cd, parts.bodyBaselines[cd.domain], parts.bodyTrends)),
    ],
    windowDays: parts.mindTrends.windowDays || parts.bodyTrends.windowDays,
    bodyWindowDays: parts.bodyTrends.windowDays,
  };
}

/** The window length to label a set of measures with: theirs when they all
 *  share one, else 0, which the key shows as "Start" and "End". */
export function sharedWindowDays(summary: ReportSummary, measures: ReportMeasure[]): number {
  const windows = new Set(measures.map(m => (m.group === 'body' ? summary.bodyWindowDays : summary.windowDays)));
  return windows.size === 1 ? [...windows][0] : 0;
}

/** How far a measure moved between the start and end of the period, on a
 *  common 0 to 10 footing so sleep's 1 to 5 scale ranks fairly. */
export function measureChange(m: ReportMeasure): number {
  if (!m.trend) return 0;
  return (Math.abs(m.trend.recent - m.trend.earlier) * 10) / (m.scale[1] - m.scale[0]);
}

/** The measures that moved, largest first. A steady one is not a change. */
export function biggestChanges(measures: ReportMeasure[], count: number): ReportMeasure[] {
  return measures.filter(m => periodTrendMoved(m.trend)).sort((a, b) => measureChange(b) - measureChange(a)).slice(0, count);
}
