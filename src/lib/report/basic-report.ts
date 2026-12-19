import { parseDateString } from '@/lib/date-utils';
import { isBodyDomain } from '@/lib/pattern-findings';
import type { ChartDomain, ChartMarker } from '@/lib/report/chart-coordinates';
import type { InterventionImpact } from '@/lib/detection/intervention-impact';
import type { RareEvent } from '@/lib/detection/rare-events';
import { flowPages, PAGE_BODY_BUDGET_PT, textHeightPt, type FlowRow, type FlowSection } from '@/lib/report/flow-pages';
import { buildBodyOverviewSections, type BodyOverviewData } from '@/lib/report/page-body-overview-html';
import { BODY_MAP_HEIGHT_PT, buildBodyMapHtml } from '@/lib/report/body-map-svg';
import { combineTimeOfDay, coverageHtml, findingRowHtml, patternCardHtml, SUMMARY_EXTRA_PT, type Page1Data } from '@/lib/report/page1-html';
import {
  buildDomainSparklineSectionHtml, buildEpisodeTimelineSection, buildRareEventsSection,
  MARKER_ROW_PT, markerKeyHeightPt, markerRowCount,
} from '@/lib/report/page2-findings-html';
import type { DomainTrends } from '@/lib/report/period-trend';
import { buildUnifiedFindings, tierGlyphHtml, type UnifiedFinding } from '@/lib/report/report-findings';
import { CONTENT_WIDTH, theme } from '@/lib/report/theme';
import type { DetectedCluster } from '@/lib/supabase';
import { esc } from '@/lib/report/esc';
import { CONTENT_HEIGHT_PT, fitted } from './page-geometry';

// The basic report: a summary sheet, at most two sheets of mind and at most
// two of body. The comprehensive report lists everything; this one is fitted
// to its sheets, and says so wherever it leaves something out.
//
// Fitting is by rank, not by fixed caps. Each page's sections are laid out in
// order of importance; while they run past the page limit the last row of the
// least important trimmable section is dropped, and a "+N more" line takes
// its place. A light record therefore prints in full, and a heavy one is cut
// at exactly the limit.

interface FitSection extends FlowSection {
  /** Rows this section keeps however full the page. Without it the section
   *  is never trimmed. */
  minRows?: number;
}

function moreRow(n: number): FlowRow {
  const text = `+${n} more in the comprehensive report`;
  return { html: `<p class="deferred-note">${esc(text)}</p>`, heightPt: textHeightPt(text) + 8 };
}

function trimmed(s: FitSection, cut: number): FlowSection {
  if (cut === 0) return s;
  const rows = s.rows.slice(0, s.rows.length - cut);
  if (rows.length > 0) return { ...s, rows, footer: moreRow(cut) };
  // Nothing of it left: one line in its place, no heading.
  const text = `${s.title ?? 'More'}: ${cut} in the comprehensive report`;
  return { rows: [], empty: { html: `<p class="deferred-note">${esc(text)}</p>`, heightPt: textHeightPt(text) + 8 } };
}

/** Lays the sections out on at most `maxPages` sheets, trimming from the
 *  back. Returns more only if every section is already at its minimum. */
export function fitPages(sections: FitSection[], lead: FlowRow | undefined, maxPages: number, budgetPt: number = PAGE_BODY_BUDGET_PT): string[] {
  const cut = sections.map(() => 0);
  for (;;) {
    const pages = flowPages(sections.map((s, i) => trimmed(s, cut[i])), lead, budgetPt);
    if (pages.length <= maxPages) return pages;
    let j = sections.length - 1;
    while (j >= 0) {
      const s = sections[j];
      if (s.minRows != null && s.rows.length - cut[j] > s.minRows) break;
      j--;
    }
    if (j < 0) return pages;
    cut[j] += 1;
  }
}

// ── Charts ───────────────────────────────────────────────────────────────────

/**
 * Every domain on one sheet, one column, as short as that needs. Each chart's
 * header already carries the domain table's figures (baseline, first and last
 * days, the trend arrow), so the basic report has no separate table.
 */
function chartPage(params: {
  label: string;
  chartDomains: ChartDomain[];
  baselineMap: Record<string, number>;
  trends: DomainTrends;
  chartHasEnoughData: boolean;
  chartMarkers: ChartMarker[];
  dates: string[];
  lineColor?: string;
  isLowerBetterFn?: (d: string) => boolean;
}): string {
  const { chartDomains, chartMarkers, dates } = params;
  const n = Math.max(1, chartDomains.length);
  // Same fit as layOutSparklines' (page2-findings-html.ts), for n charts.
  const extraPt = Math.max(0, markerRowCount(chartMarkers, dates.length) - 1) * MARKER_ROW_PT
    + markerKeyHeightPt(chartMarkers, dates);
  // A little under the chart pages' own budget: these hold more charts, each
  // with its own header.
  const heightPt = (CONTENT_HEIGHT_PT - 30 - (fitted(105.3) + 22) - extraPt) / n - fitted(18.7);
  const height = Math.max(22, Math.min(110, Math.floor(heightPt / 0.75)));
  return buildDomainSparklineSectionHtml({ ...params, height, showMarkerKey: true });
}

// ── Findings ─────────────────────────────────────────────────────────────────

function findingsSection(title: string, findings: UnifiedFinding[], minRows: number, emptyText: string): FitSection {
  const isMinorTimeOfDay = (f: UnifiedFinding) => f.kind === 'Time-of-day pattern' && f.tier !== 'high';
  const minor = findings.filter(isMinorTimeOfDay);
  const list = minor.length > 1 ? [...findings.filter(f => !isMinorTimeOfDay(f)), combineTimeOfDay(minor)] : findings;
  return {
    title,
    rows: list.map(f => ({
      html: findingRowHtml(f),
      heightPt: textHeightPt(`${f.headline} (${f.statLine})`, theme.fontSize.small, CONTENT_WIDTH - 70) + 4,
    })),
    empty: { html: `<p class="empty-muted">${esc(emptyText)}</p>`, heightPt: fitted(16) },
    minRows,
  };
}

/** Rows set one after another as a single lead; undefined when all are. */
function joinRows(...rows: (FlowRow | undefined)[]): FlowRow | undefined {
  const present = rows.filter((r): r is FlowRow => r != null);
  if (present.length === 0) return undefined;
  return { html: present.map(r => r.html).join(''), heightPt: present.reduce((sum, r) => sum + r.heightPt, 0) };
}

/**
 * The chart sheet, or, when there is nothing to chart, the one line saying
 * why. That line opens the next sheet instead of standing alone on one.
 */
function chartsOrNote(params: Parameters<typeof chartPage>[0], group: string): { page?: string; note?: FlowRow } {
  if (params.chartDomains.length === 0) {
    return { note: { html: `<p class="empty-muted">No ${group} measures tracked in this period.</p>`, heightPt: fitted(16) } };
  }
  if (!params.chartHasEnoughData) {
    return { note: { html: buildDomainSparklineSectionHtml(params), heightPt: fitted(30) } };
  }
  return { page: chartPage(params) };
}

const METHOD_NOTE = "Each domain is compared with this patient's own rolling baseline, never a population norm. Clear, likely and early say how much data stands behind a pattern. The comprehensive report sets out every entry, the method and data quality in full.";

/** Most-logged sites beside the map, where its notes leave room. */
const SITES_BESIDE_MAP = 6;

const isBodyFinding =(f: UnifiedFinding) => f.domains.length > 0 && f.domains.every(d => isBodyDomain(d));

// ── The report ───────────────────────────────────────────────────────────────

export interface BasicReportInput {
  page1: Page1Data;
  dates: string[];
  chartMarkers: ChartMarker[];
  interventionImpacts: InterventionImpact[];
  sleepMedianHours: number | null;
  mind: {
    chartDomains: ChartDomain[];
    chartHasEnoughData: boolean;
    flaggedClusters: DetectedCluster[];
    rareEvents: RareEvent[];
  };
  body: null | (Omit<BodyOverviewData, 'sparklinesInline'> & {
    chartDomains: ChartDomain[];
    chartHasEnoughData: boolean;
    lineColor: string;
  });
}

export function buildBasicReportPages(input: BasicReportInput): { sectionTitle: string; bodyHtml: string }[] {
  const { page1, dates, chartMarkers, interventionImpacts, sleepMedianHours, mind, body } = input;
  const all = buildUnifiedFindings(page1);
  const top = all.slice(0, 3);
  const rest = all.slice(3);
  const pages: { sectionTitle: string; bodyHtml: string }[] = [];

  // ── Summary ──
  const fmtFull = (d: string) => parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const lead: FlowRow = {
    html: `
    <p class="kicker">Symptom record, prepared by the patient for their clinician</p>
    <div class="name-row"><span class="patient-name">${esc(page1.userName ?? 'Patient')}</span></div>
    <p class="subtitle">${esc(fmtFull(page1.dateFrom))} - ${esc(fmtFull(page1.dateTo))}</p>
    <p class="report-period">${page1.rangeLabel ? `${esc(page1.rangeLabel)}. ` : ''}Basic report: a summary. Every entry is in the comprehensive report.</p>
    ${coverageHtml(page1.completedCheckIns, page1.totalScheduled, '')}
    <p class="deferred-note" style="margin-bottom:6pt;">${esc(METHOD_NOTE)}</p>`,
    // The coverage row is about 16pt taller than the line it replaced.
    heightPt: fitted(96) + 16 + textHeightPt(METHOD_NOTE) + 6,
  };
  const confidenceKey: FlowRow = {
    html: `
    <div class="confidence-key">
      <span>${tierGlyphHtml('high')}Clear: enough data to stand on</span>
      <span>${tierGlyphHtml('moderate')}Likely: worth watching</span>
      <span>${tierGlyphHtml('early')}Early: limited coverage</span>
    </div>`,
    heightPt: fitted(16),
  };
  // Medication, therapy and life events, each with its measured effect, as
  // the comprehensive timeline prints them. Cycle day 1s are left to the
  // charts' C markers; filtering them out keeps the other numbers as charted.
  const changes = buildEpisodeTimelineSection({
    clusters: [],
    chartMarkers: chartMarkers.map(m => (m.markerType === 'cycle_phase' ? null : m)).filter(Boolean) as ChartMarker[],
    dates,
    interventionImpacts,
  });
  pages.push(...fitPages([
    {
      title: 'In brief',
      rows: top.map((f, i) => ({
        html: patternCardHtml(f, i),
        heightPt: fitted(10) + textHeightPt(f.headline, theme.fontSize.body + 1, CONTENT_WIDTH - 100) + textHeightPt(`(${f.statLine})`, theme.fontSize.small, CONTENT_WIDTH - 30),
      })),
      open: top.length > 0 ? confidenceKey : undefined,
      empty: { html: `<p class="empty-muted">No pattern cleared the confidence threshold in this period.</p>`, heightPt: fitted(16) },
    },
    {
      title: 'Patient wants to discuss',
      open: page1.questions.length > 0 ? { html: '<div class="discuss-box">', heightPt: 26 } : undefined,
      close: page1.questions.length > 0 ? '</div>' : undefined,
      rows: page1.questions.map((q, i) => ({
        html: `<div class="discuss-item"><span class="discuss-bullet">${i + 1}</span><span class="discuss-text">${esc(q.question_text)}</span></div>`,
        heightPt: Math.max(16, textHeightPt(q.question_text, theme.fontSize.body, CONTENT_WIDTH - 30)) + 3,
      })),
    },
    { ...changes, title: 'Changes this period', empty: undefined, minRows: 3 },
    // The same allowance the comprehensive summary has (page1-html.ts): these
    // rows are estimated cautiously, and at the usual budget Aisha's three
    // changes spilled onto a second Summary sheet with a sixth of a page used.
  ], lead, 1, PAGE_BODY_BUDGET_PT + SUMMARY_EXTRA_PT).map(bodyHtml => ({ sectionTitle: 'Summary', bodyHtml })));

  // A findings list past the summary's three says either that there are no
  // more, or that there were none at all.
  const noMore = (group: string, any: boolean) => any
    ? `No further ${group} patterns beyond those on the summary.`
    : `No ${group} pattern cleared the confidence threshold in this period.`;

  // ── Mind ──
  const mindCharts = chartsOrNote({
    label: 'Mind domains', chartDomains: mind.chartDomains, baselineMap: page1.baselineMap, trends: page1.trends,
    chartHasEnoughData: mind.chartHasEnoughData, chartMarkers, dates,
  }, 'mind');
  if (mindCharts.page) pages.push({ sectionTitle: 'Mind', bodyHtml: mindCharts.page });
  const sleepText = sleepMedianHours != null ? `Sleep: ${sleepMedianHours.toFixed(1)} hours a night (median of the nights logged).` : '';
  pages.push(...fitPages([
    findingsSection('Mind patterns', rest.filter(f => !isBodyFinding(f)), 3, noMore('mind', all.some(f => !isBodyFinding(f)))),
    { ...buildEpisodeTimelineSection({ clusters: mind.flaggedClusters, chartMarkers: [], dates, interventionImpacts: [] }), title: 'Episodes', empty: undefined, minRows: 0 },
    { ...buildRareEventsSection(mind.rareEvents, []), title: 'Rare events', minRows: 0 },
  ], joinRows(mindCharts.note, sleepText ? { html: `<p class="completion-line">${esc(sleepText)}</p>`, heightPt: fitted(24) } : undefined), 1)
    .map(bodyHtml => ({ sectionTitle: 'Mind', bodyHtml })));

  // ── Body ──
  if (body) {
    const bodyCharts = chartsOrNote({
      label: 'Body domains', chartDomains: body.chartDomains, baselineMap: page1.bodyBaselineMap, trends: page1.bodyTrends,
      chartHasEnoughData: body.chartHasEnoughData, chartMarkers, dates, lineColor: body.lineColor, isLowerBetterFn: () => true,
    }, 'body');
    if (bodyCharts.page) pages.push({ sectionTitle: 'Body', bodyHtml: bodyCharts.page });
    const s = buildBodyOverviewSections(body);
    // The sites list sits in the map's right-hand column rather than below it.
    const siteRows = s.sites.rows;
    const shownSites = siteRows.slice(0, SITES_BESIDE_MAP).map(r => r.html).join('');
    const hiddenSites = siteRows.length - SITES_BESIDE_MAP;
    const mapHtml = buildBodyMapHtml(body.bodySiteFrequency,
      `${shownSites}${hiddenSites > 0 ? moreRow(hiddenSites).html : ''}`);
    pages.push(...fitPages([
      findingsSection('Body patterns', rest.filter(isBodyFinding), 2, noMore('body', all.some(isBodyFinding))),
      { title: 'Where it shows up', rows: mapHtml ? [{ html: mapHtml, heightPt: BODY_MAP_HEIGHT_PT + 36 }] : [], empty: s.sites.empty },
      { ...s.episodes, minRows: 0 },
      { ...s.proximity, minRows: 0 },
      // Newest first, as built: those are the ones the appointment asks about.
      { ...s.events, minRows: 0 },
    ], bodyCharts.note, 1).map(bodyHtml => ({ sectionTitle: 'Body', bodyHtml })));
  }

  return pages;
}
