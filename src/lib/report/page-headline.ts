// The headline that opens a section of the report: the finding the page is
// about, as a sentence, where a topic label ("Mind Overview") used to be.
//
// A clinician turning to the body pages wants to know what the body data
// showed, not that these are the body pages. Data-storytelling guidance is
// consistent on this: a heading should state the takeaway. The section's
// topic still sits in the running header, so nothing is lost.
//
// ── Which finding leads ────────────────────────────────────────────────────
//
// The section's firmest finding, and among equally firm ones the largest.
// buildUnifiedFindings already sorts that way, so the lead is the first
// finding in its order that belongs to the section. When the section has no
// finding, the headline says so plainly rather than inventing one: an absence
// of findings is not an absence of symptoms, and the page should not imply
// either.

import { esc } from '@/lib/report/esc';
import { textHeightPt, type FlowRow } from '@/lib/report/flow-pages';
import { tierGlyphHtml, tierLabel, type UnifiedFinding } from '@/lib/report/report-findings';
import { CONTENT_WIDTH, theme } from '@/lib/report/theme';
import { isBodyDomain } from '@/lib/pattern-findings';
import type { ChartDomain, ChartMarker } from '@/lib/report/chart-coordinates';
import { FEATURE_CHART_PT, renderFeatureChartSvg, type FeatureSpan } from '@/lib/report/feature-chart-svg';
import type { DomainTrends } from '@/lib/report/period-trend';
import type { DetectedCluster } from '@/lib/supabase';
import { formatShortDate } from '@/lib/date-utils';

export const HEADLINE_FONT_PT = 17;

/** The kinds of finding the Context & Connections pages set out. */
const TIMING_KINDS = new Set(['Day-of-week pattern', 'Time-of-day pattern', 'Predictive relationship', 'Domain connection']);

/** The ones those pages draw as charts, at the top. */
const CHARTED_TIMING_KINDS = new Set(['Day-of-week pattern', 'Time-of-day pattern']);

export type HeadlineSection = 'mind' | 'body' | 'timing';

const NONE: Record<HeadlineSection, string> = {
  mind: 'No mind pattern cleared the confidence threshold in this period',
  body: 'No body pattern cleared the confidence threshold in this period',
  timing: 'No timing pattern or connection cleared the confidence threshold in this period',
};

const isBody = (f: UnifiedFinding) => f.domains.length > 0 && f.domains.every(d => isBodyDomain(d));

/**
 * The finding that leads a section, or undefined when it has none.
 *
 * A headline has to be about what its page shows. The timing pages chart the
 * mind domains by weekday and time of day and list what moves with what, so
 * their headline is a mind timing finding or a connection. A body time-of-day
 * finding ("Dizziness is worse first thing") is set out on the body pages and
 * leads there instead.
 */
export function leadFinding(findings: UnifiedFinding[], section: HeadlineSection): UnifiedFinding | undefined {
  if (section === 'timing') {
    // The page opens on its weekday and time-of-day charts, so a finding of
    // that kind leads when there is one; a connection only when there is not.
    return findings.find(f => CHARTED_TIMING_KINDS.has(f.kind) && !isBody(f))
      ?? findings.find(f => TIMING_KINDS.has(f.kind) && !isBody(f));
  }
  if (section === 'body') return findings.find(f => isBody(f));
  return findings.find(f => !isBody(f) && !TIMING_KINDS.has(f.kind));
}

/** A sentence ends without a full stop when it is set as a headline. */
const asHeadline = (sentence: string) => sentence.replace(/\.\s*$/, '');

/** What the featured chart needs: the section's series and the period's
 *  events. Without it the headline stands alone. */
export interface HeadlineChartData {
  chartDomains: ChartDomain[];
  dates: string[];
  markers: ChartMarker[];
  trends: DomainTrends;
  /** The detected episodes, to shade the one a headline is about. */
  clusters: DetectedCluster[];
}

/**
 * The chart of the measure the headline is about, or '' when there is not one
 * to draw: the finding spans several measures, or its measure has too few
 * days. A headline about a detected episode shades that episode's days.
 */
function featureChartFor(lead: UnifiedFinding, data: HeadlineChartData): string {
  if (lead.domains.length !== 1) return '';
  const chartDomain = data.chartDomains.find(cd => cd.domain === lead.domains[0]);
  if (!chartDomain || chartDomain.points.filter(p => p.value != null).length < 7) return '';

  let span: FeatureSpan | undefined;
  const cluster = lead.id.startsWith('cluster:') ? data.clusters.find(c => `cluster:${c.id}` === lead.id) : undefined;
  if (cluster) {
    const from = data.dates.indexOf(cluster.start_date);
    const end = cluster.end_date ? data.dates.indexOf(cluster.end_date) : data.dates.length - 1;
    if (from >= 0 && end >= from) {
      const days = end - from + 1;
      span = { from, to: end, label: `${days} day${days !== 1 ? 's' : ''} from ${formatShortDate(cluster.start_date)}` };
    }
  }
  return renderFeatureChartSvg({
    chartDomain, dates: data.dates, markers: data.markers,
    trend: data.trends.byDomain[chartDomain.domain], windowDays: data.trends.windowDays, span,
  });
}

/** The headline as a row the flow engine can place: it opens the section's
 *  first page and its height is counted like any other row. */
export function buildPageHeadline(findings: UnifiedFinding[], section: HeadlineSection, chartData?: HeadlineChartData): FlowRow {
  const lead = leadFinding(findings, section);
  const chart = lead && chartData ? featureChartFor(lead, chartData) : '';
  const sentence = asHeadline(lead ? lead.headline : NONE[section]);
  const basis = lead
    ? `<p class="page-headline-basis"><span class="page-headline-tier">${tierGlyphHtml(lead.tier)}${tierLabel(lead.tier)}</span>${esc(lead.statLine)}</p>`
    : `<p class="page-headline-basis">A pattern is shown only once it has enough data behind it. An absence of findings is not an absence of symptoms.</p>`;
  const basisText = lead ? `${tierLabel(lead.tier)} ${lead.statLine}` : 'A pattern is shown only once it has enough data behind it. An absence of findings is not an absence of symptoms.';
  return {
    html: `<div class="page-headline-block"><p class="page-headline">${esc(sentence)}</p>${basis}${chart ? `<div class="feature-chart">${chart}</div>` : ''}</div>`,
    // The headline is set tighter than body text; textHeightPt assumes 1.4
    // leading, so this errs tall, which is the safe direction.
    heightPt: textHeightPt(sentence, HEADLINE_FONT_PT, CONTENT_WIDTH) + textHeightPt(basisText, theme.fontSize.small, CONTENT_WIDTH) + 16
      + (chart ? FEATURE_CHART_PT + 10 : 0),
  };
}
