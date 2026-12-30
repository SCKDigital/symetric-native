import type { LagRelationship } from '@/lib/detection/lag-relationships';
import { fmtHours, type SleepHoursConnection } from '@/lib/detection/sleep-hours-connections';
import type { SleepSymptomConnection } from '@/lib/queries/sleep-connections';
import type { ChartDomain, ChartMarker, SleepConnection } from '@/lib/report/chart-coordinates';
import { renderHoursSleptSvg, summariseHoursSlept, type HoursSleptPoint } from '@/lib/report/hours-slept-svg';
import { flowPages, textHeightPt, type FlowSection } from '@/lib/report/flow-pages';
import { buildDomainSparklineSectionHtml, markerRowCount, MARKER_ROW_PT } from '@/lib/report/page2-findings-html';
import type { DomainTrends } from '@/lib/report/period-trend';
import { SPARKLINE_WIDTH } from '@/lib/report/sparkline-svg';
import { figureHeadline } from '@/lib/report/page-headline';
import { DOMAIN_LABELS, theme } from '@/lib/report/theme';
import { esc } from '@/lib/report/esc';
import { fitted } from './page-geometry';

// Sleep's own page.
//
// It used to be four text rows at the top of Mind Overview: an average score,
// a median hours figure, a one-line relationship summary. Two measurements on
// two scales, each reduced to a single number, on a page about something else.
// Neither could show a run of bad nights, and the median actively hid the
// thing a clinician asks about first — whether the nights are consistent.
// Sleep quality was never charted at all: buildChartCoordinates picks its
// series from the mind DOMAIN_ORDER, which has no `sleep` in it, so months of
// recorded quality had nowhere to appear.
//
// Both series are now drawn day by day, over the same date axis as every
// other chart in the report, with the relationships that depend on them on
// the same page rather than three pages away.

interface SleepPageData {
  /** Quality, 1-5, as a chartable series — null when nothing was rated. */
  qualityDomain: ChartDomain | null;
  dates: string[];
  baselineMap: Record<string, number>;
  /** Whole-period medians, for the "median rating" sentence. */
  currentRollingMedians: Record<string, number>;
  /** First-days vs last-days medians, for the chart's trend arrow — the same
   *  numbers every other chart's arrow uses. */
  trends: DomainTrends;
  chartMarkers: ChartMarker[];
  /** One entry per date in range, gaps included. */
  hoursPoints: HoursSleptPoint[];
  medianHours: number | null;
  /** The detector's own persisted good-vs-poor-sleep comparison, when a
   *  window overlapping this range has been computed. */
  persistedConnections: SleepSymptomConnection[];
  /** The in-report fallback: a plain mean split, no significance testing. */
  fallbackConnections: SleepConnection[];
  /** Duration's comparison: shortest vs longest third of nights. Already
   *  filtered to domains that differ, largest gap first. */
  hoursConnections: SleepHoursConnection[];
  lagRelationships: LagRelationship[];
}

function fmtVal(v: number | null | undefined): string {
  return v != null ? (Math.round(v * 10) / 10).toFixed(1) : '-';
}

function label(domain: string): string {
  return DOMAIN_LABELS[domain] ?? domain;
}

const TABLE_HEADER_PT = fitted(14);
// Measured in Chrome under Noto Sans (the wider font the layout check
// uses): a one-line table row renders 14.3pt.
const TABLE_ROW_PT = fitted(15);

/** One page body per sheet: both charts, then every domain in both tables,
 *  continuing onto a second page when there are more than one holds. The
 *  tables used to be capped at ten rows between them, the rest summarised as
 *  "N further domains with a smaller difference not listed". */
export function buildSleepPages(data: SleepPageData): string[] {
  const {
    qualityDomain, dates, baselineMap, currentRollingMedians, trends, chartMarkers,
    hoursPoints, medianHours, persistedConnections, fallbackConnections, hoursConnections, lagRelationships,
  } = data;

  const hoursSummary = summariseHoursSlept(hoursPoints);
  // Nothing rated and nothing timed: no page. The Data Quality page lists
  // sleep among what was not recorded, which is one line rather than a sheet
  // of empty charts and an explainer for them.
  if (!qualityDomain && !hoursSummary) return [];

  const sleepBaseline = baselineMap['sleep'] ?? 3;
  const sleepCurrent = qualityDomain ? currentRollingMedians['sleep'] : undefined;
  const deviating = sleepCurrent != null && Math.abs(sleepCurrent - sleepBaseline) >= 0.5;
  const deviation = deviating ? (sleepCurrent! < sleepBaseline ? ', below it' : ', above it') : ', in line with it';

  // ── Headline ──────────────────────────────────────────────────────────────
  // The page's two figures, as its hero: how long, and how it was rated.
  const hoursFigure = hoursSummary && medianHours != null ? `${fmtVal(medianHours)} hours a night` : '';
  const ratingFigure = sleepCurrent != null ? `rated ${fmtVal(sleepCurrent)} out of 5` : '';
  const sentence = hoursFigure && ratingFigure
    ? `Median ${hoursFigure}, ${ratingFigure}`
    : hoursFigure ? `Median ${hoursFigure}` : ratingFigure ? `Sleep ${ratingFigure} (median)` : 'Sleep in this period';
  // Said only with a week of rated nights behind it: fewer is too few to
  // call anything usual.
  const ratedNights = qualityDomain ? qualityDomain.points.filter(p => p.value != null).length : 0;
  const basisParts = [
    sleepCurrent != null && ratedNights >= 7
      ? `Recent ratings against the median for this period, ${fmtVal(sleepBaseline)}${deviation}.` : '',
    hoursSummary ? `Duration recorded on ${hoursSummary.nights} of ${hoursPoints.length} nights.` : '',
  ].filter(Boolean);
  const headline = figureHeadline(sentence, basisParts.join(' '));

  // ── Quality ───────────────────────────────────────────────────────────────
  // Half-width (SPARKLINE_WIDTH), sitting beside the duration chart
  // below — both are a single series over the same date range, and the
  // landscape page has the width to show them side by side instead of
  // stacked, as they were in portrait.
  const qualityChart = qualityDomain
    ? buildDomainSparklineSectionHtml({
      chartDomains: [qualityDomain],
      baselineMap,
      trends,
      chartHasEnoughData: true,
      chartMarkers,
      dates,
      label: 'Sleep quality, rated 1-5 each morning',
      width: SPARKLINE_WIDTH,
    })
    : `<p class="empty-muted">No sleep quality ratings in this period.</p>`;

  // ── Duration ──────────────────────────────────────────────────────────────
  const hoursSvg = medianHours != null ? renderHoursSleptSvg(hoursPoints, medianHours, SPARKLINE_WIDTH) : '';
  const hoursSection = hoursSvg && hoursSummary
    ? `<div class="section-gap">
        <p class="section-label">Hours slept per night</p>
        <div class="sleep-chart">
          ${hoursSvg}
          <p class="sleep-chart-caption">${hoursSummary.nights} of ${hoursPoints.length} nights have a duration recorded. Shortest ${fmtVal(hoursSummary.min)} h, longest ${fmtVal(hoursSummary.max)} h. Gaps are nights not logged.</p>
        </div>
      </div>`
    : `<p class="empty-muted">No hours slept recorded in this period.</p>`;

  // ── Relationships ─────────────────────────────────────────────────────────
  // The persisted detector is preferred: it compares each domain's mean after
  // good nights against poor ones on a stated sample, which a clinician can
  // weigh. The in-report fallback is a bare mean split with no sample size,
  // worth showing only when the detector has not run over this range. Rows
  // arrive largest difference first.
  const poorNightCaption = persistedConnections.length > 0
    ? 'Nights column is good/poor nights compared. A difference is a mean gap, not a test of cause.'
    : 'A mean split between nights rated 2 or below and those above 3, computed for this report. No sample-size test.';
  const connectionsSection: FlowSection = persistedConnections.length > 0
    ? {
      title: 'What follows a poor night',
      open: {
        html: `<table class="domain-table">
          <thead><tr>
            <th>Domain</th>
            <th class="center">After good sleep</th>
            <th class="center">After poor sleep</th>
            <th class="center">Difference</th>
            <th class="center">Nights</th>
          </tr></thead>
          <tbody>`,
        heightPt: TABLE_HEADER_PT,
      },
      rows: persistedConnections.map(c => ({
        html: `<tr>
              <td>${esc(label(c.domain))}</td>
              <td class="center">${fmtVal(c.avg_after_good_sleep)}</td>
              <td class="center">${fmtVal(c.avg_after_poor_sleep)}</td>
              <td class="center">${c.difference > 0 ? '+' : ''}${fmtVal(c.difference)}</td>
              <td class="center">${c.good_sleep_count}/${c.poor_sleep_count}</td>
            </tr>`,
        heightPt: TABLE_ROW_PT,
      })),
      close: '</tbody></table>',
      footer: { html: `<p class="sleep-chart-caption">${esc(poorNightCaption)}</p>`, heightPt: textHeightPt(poorNightCaption, theme.fontSize.tiny) + 2 },
    }
    : {
      title: 'What follows a poor night',
      rows: fallbackConnections.map(c => ({
        html: `<div class="sleep-row"><span class="sleep-label">${esc(label(c.domain))}</span><span class="sleep-value">${esc(c.observation)}</span></div>`,
        heightPt: TABLE_ROW_PT,
      })),
      footer: { html: `<p class="sleep-chart-caption">${esc(poorNightCaption)}</p>`, heightPt: textHeightPt(poorNightCaption, theme.fontSize.tiny) + 2 },
    };

  // ── Duration relationships ────────────────────────────────────────────────
  // The same question asked of hours slept rather than the rating. "Short"
  // and "long" are this patient's own lower and upper third of nights, so
  // the cut-offs are printed in the column headers — without them a reader
  // would assume a population threshold.
  const first = hoursConnections[0];
  const shortNightCaption = first
    ? `Short and long are this patient's own shortest and longest third of ${first.nights} nights. Nights: short/long compared.`
    : '';
  const hoursConnectionsSection: FlowSection = {
    title: 'What follows a short night',
    open: first ? {
      html: `<table class="domain-table">
          <thead><tr>
            <th>Domain</th>
            <th class="center">After &le;${fmtHours(first.shortCutoff)} h</th>
            <th class="center">After &ge;${fmtHours(first.longCutoff)} h</th>
            <th class="center">Difference</th>
            <th class="center">Nights</th>
          </tr></thead>
          <tbody>`,
      heightPt: TABLE_HEADER_PT,
    } : undefined,
    rows: hoursConnections.map(c => ({
      html: `<tr>
              <td>${esc(label(c.domain))}</td>
              <td class="center">${fmtVal(c.shortMean)}</td>
              <td class="center">${fmtVal(c.longMean)}</td>
              <td class="center">${c.difference > 0 ? '+' : ''}${fmtVal(c.difference)}</td>
              <td class="center">${c.shortDays}/${c.longDays}</td>
            </tr>`,
      heightPt: TABLE_ROW_PT,
    })),
    close: '</tbody></table>',
    footer: first ? { html: `<p class="sleep-chart-caption">${esc(shortNightCaption)}</p>`, heightPt: textHeightPt(shortNightCaption, theme.fontSize.tiny) + 2 } : undefined,
  };

  const sleepLag = lagRelationships.find(r => r.predictor === 'sleep');
  const lagText = sleepLag
    // Says which way, as the app's own card does (LagRelationshipCard).
    ? `After a night rated ${sleepLag.direction === 'positive' ? 'higher' : 'lower'} than typical, ${label(sleepLag.outcome as string)} tended to be higher ${sleepLag.lagDays} day${sleepLag.lagDays !== 1 ? 's' : ''} later, on ${Math.round(sleepLag.instanceRate * 100)}% of occasions.`
    : '';
  const tail: FlowSection = {
    rows: lagText ? [{ html: `<p class="sleep-note">${esc(lagText)}</p>`, heightPt: textHeightPt(lagText) + 6 }] : [],
  };

  // Why there are two charts, as a caption directly under them rather than a
  // boxed explainer at the foot of the tables: in a heavy report the box was
  // what tipped Sleep onto a third sheet. About the two moving apart, so only
  // when both are drawn.
  const bothCharts = !!(qualityDomain && hoursSvg && hoursSummary);
  const apartText = 'Quality and hours are charted apart: a long night can still be rated poorly.';
  const apartHtml = bothCharts ? `<p class="sleep-chart-caption">${esc(apartText)}</p>` : '';
  const apartPt = bothCharts ? textHeightPt(apartText, theme.fontSize.tiny) + 4 : 0;

  // The two charts open the first page, one above the other at full width so
  // their date axes line up. Their height is fixed but for the rows of marker
  // numbers under the quality chart.
  const chartsHtml = `
    <div class="chart-block">
      ${qualityChart}
    </div>
    <div class="chart-block">
      ${hoursSection}
    </div>
    ${apartHtml}`;
  // Each chart is about 150pt with its label and caption; a missing one is a
  // line. The quality chart's marker numbers add rows beneath it.
  const chartsPt = (qualityDomain ? 150 + MARKER_ROW_PT * markerRowCount(chartMarkers, dates.length, SPARKLINE_WIDTH) : 24)
    + (hoursSvg && hoursSummary ? 150 : 24)
    + apartPt;

  return flowPages([connectionsSection, hoursConnectionsSection, tail], { html: headline.html + chartsHtml, heightPt: headline.heightPt + chartsPt });
}
