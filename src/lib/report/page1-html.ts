import { parseDateString } from '@/lib/date-utils';
import { flowPages, PAGE_BODY_BUDGET_PT, textHeightPt, type FlowSection } from '@/lib/report/flow-pages';
import { numberLineAxisSvg, numberLineKeyHtml, numberLineRowSvg, NUMBER_LINE_AXIS_PT, NUMBER_LINE_ROW_PT } from '@/lib/report/number-lines-svg';
import { periodTrendMoved, windowLabel, type DomainTrends, type PeriodTrend } from '@/lib/report/period-trend';
import {
  buildUnifiedFindings,
  tierGlyphHtml, tierLabel, type UnifiedFinding, type UnifiedFindingsInput,
} from '@/lib/report/report-findings';
import { CONTENT_WIDTH, DOMAIN_LABELS, theme } from '@/lib/report/theme';
import type { PrepareQuestion } from '@/lib/supabase';
import { esc } from '@/lib/report/esc';
import { fitted } from './page-geometry';

/** Stands in for Page 1's "Methodology on page N" until the document is
 *  assembled and N is known — see generate-report.ts. */
export const METHODOLOGY_PAGE_TOKEN = '%%METHODOLOGY_PAGE%%';

export interface Page1Data extends UnifiedFindingsInput {
  userName?: string;
  dateFrom: string;
  dateTo: string;
  /** What the patient picked to report on — "Since appointment on 8 August
   *  2026", "Last 30 days". Printed at the top of the first page, because
   *  the dates alone don't say why the report starts where it does. */
  rangeLabel?: string;
  completedCheckIns: number;
  totalScheduled: number;
  trackedDomains: string[];
  baselineMap: Record<string, number>;
  trends: DomainTrends;
  questions: PrepareQuestion[];
  /** Page number of the Methodology page, or METHODOLOGY_PAGE_TOKEN. */
  methodologyPageNum?: number | string;
  /** Empty when body inclusion wasn't requested — the "Body domain summary"
   *  section renders nothing at all in that case, same as the report's
   *  other body-conditional content. */
  bodyTrackedDomains: string[];
  bodyBaselineMap: Record<string, number>;
  bodyTrends: DomainTrends;
}

function fmtFull(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

function daySpan(from: string, to: string): number {
  return Math.round((parseDateString(to).getTime() - parseDateString(from).getTime()) / 86400000) + 1;
}

// Shared by both the mind and body domain-summary tables — same
// active/stable split and row shape, just fed a different domain list/
// baseline map each time. `domainToFindingKind` is built once from the
// combined mind+body findings list, so a body domain's "active pattern"
// column resolves the same way a mind domain's already does.
//
// The trend column is worked out from the two columns beside it — the
// median of the period's first days against the median of its last — which
// are also the figures pattern evolution's "improving/worsening trend" is
// worded from. It used to compare a whole-period median labelled "current"
// against the all-time baseline, and could point down beside a caption
// reading "improving trend".
/**
 * One group of measures as number lines: the scale's numbers once, then a
 * line per measure, then the key. Each line is its own row, so a long list
 * can break across pages and the scale and key come with it.
 */
function buildNumberLineSection(title: string, domains: string[], baselineMap: Record<string, number>, trends: DomainTrends, aside?: string, name?: string): FlowSection {
  const measures = domains.filter(d => d !== 'sleep');
  const group = title.replace(/^Every /, '').replace(/ measure$/, '');
  if (measures.length === 0) {
    const text = `No ${group} measures tracked in this period.`;
    return { title, rows: [], empty: { html: `<p class="empty-muted">${esc(text)}</p>`, heightPt: fitted(16) } };
  }
  // Too few readings across the board: one sentence naming them, not a scale
  // and a stack of lines each saying "too few readings".
  if (measures.every(d => !trends.byDomain[d])) {
    const names = measures.map(d => DOMAIN_LABELS[d] ?? d).join(', ');
    const text = `${names}: too few readings in this period to compare its start with its end.`;
    return { title, rows: [], empty: { html: `<p class="empty-muted">${esc(text)}</p>`, heightPt: textHeightPt(text) + 8 } };
  }
  const rows = measures.map(domain => ({
    html: numberLineRowSvg(domain, baselineMap[domain], trends.byDomain[domain]),
    heightPt: NUMBER_LINE_ROW_PT,
  }));
  const first = trends.windowDays > 0 ? windowLabel('first', trends.windowDays) : 'Earlier';
  const last = trends.windowDays > 0 ? windowLabel('last', trends.windowDays) : 'Recent';
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  return {
    title,
    titleAside: aside,
    open: { html: numberLineAxisSvg(), heightPt: NUMBER_LINE_AXIS_PT },
    rows,
    footer: { html: numberLineKeyHtml(cap(first), cap(last), name), heightPt: fitted(16) },
  };
}

/**
 * How complete the record is: the percentage as the figure, a bar, and the
 * count beneath. With nothing scheduled there is no percentage to give, and a
 * "0%" over "0 of 0" would read as a patient who did nothing, so it says so
 * in words instead. Shared with the basic report's summary.
 */
export function coverageHtml(completed: number, scheduled: number, note: string): string {
  if (scheduled === 0) {
    // The note points to a week-by-week chart, which has no weeks to show.
    return `<p class="no-data">No check-ins were scheduled in this period, so there is no completion rate to give.</p>`;
  }
  const pct = Math.round((completed / scheduled) * 100);
  return `<div class="coverage-row">
      <span class="coverage-pct">${pct}%</span>
      <div class="coverage-main">
        <div class="coverage-bar"><div class="coverage-fill" style="width:${Math.max(0, Math.min(100, pct))}%;"></div></div>
        <p class="coverage-text">${completed} of ${scheduled} check-ins completed${note ? `. ${esc(note)}` : ''}</p>
      </div>
    </div>`;
}

/** How far a measure moved between the start and end of the period, or 0. */
function moved(trend: PeriodTrend | undefined): number {
  return trend ? Math.abs(trend.recent - trend.earlier) : 0;
}

/** How far past the usual page budget the summary may fill. See buildPage1Pages. */
export const SUMMARY_EXTRA_PT = 18;

const TOP_FINDINGS = 3;
/** How many measures the first page shows under "Biggest changes". */
const BIGGEST_CHANGES = 6;
/** Fewer measures than this with enough readings for a trend, mind and body
 *  together, and the report counts as short. See buildDomainSummarySections. */
const SHORT_REPORT_TRENDS = 4;

export function patternCardHtml(f: UnifiedFinding, index?: number): string {
  return `
      <div class="pattern-card">
        ${index != null ? `<span class="pattern-card-num">${index + 1}</span>` : ''}
        <div class="pattern-card-body">
          <div class="pattern-card-title-row">
            <span class="pattern-card-title">${esc(f.headline)}</span>
            <span class="pattern-card-tier">${tierGlyphHtml(f.tier)}${tierLabel(f.tier)}</span>
          </div>
          <div class="pattern-card-stat">(${esc(f.statLine)})</div>
        </div>
      </div>`;
}

/** Several time-of-day findings as one: "Time of day: Energy (1.0 pt range,
 *  70 check-ins); Mood (…)". Takes the strongest one's tier. */
export function combineTimeOfDay(findings: UnifiedFinding[]): UnifiedFinding {
  const best = findings.reduce((a, b) => (TIER_RANK[b.tier] < TIER_RANK[a.tier] ? b : a));
  return {
    ...best,
    id: 'time-of-day-combined',
    headline: `Time-of-day differences in ${findings.length} other domains`,
    statLine: findings.map(f => `${f.headline.replace(' varies by time of day', '')}: ${f.statLine}`).join('; '),
    domains: findings.flatMap(f => f.domains),
  };
}

const TIER_RANK: Record<UnifiedFinding['tier'], number> = { high: 0, moderate: 1, early: 2 };

/** Below-firm time-of-day differences, mind and body. There can be one per
 *  domain, mostly fractions of a point, and a line each made them the longest
 *  run on the page, so the small ones share a line.
 *
 *  The strongest keeps its own line, in its own words, where it already sits.
 *  What changes within a day is the thing several check-ins a day can show and
 *  one a day cannot, and folding every one of them into "Time-of-day
 *  differences in 3 domains" hid the clearest. Mind time-of-day findings never
 *  reach the firm tier, so before this they were always folded. */
export function foldMinorTimeOfDay(findings: UnifiedFinding[]): UnifiedFinding[] {
  const isMinor = (f: UnifiedFinding) => f.kind === 'Time-of-day pattern' && f.tier !== 'high';
  const minor = findings.filter(isMinor);
  if (minor.length < 3) return findings; // one or two read fine as they are
  const strongest = minor.reduce((a, b) =>
    (TIER_RANK[b.tier] < TIER_RANK[a.tier] || (TIER_RANK[b.tier] === TIER_RANK[a.tier] && b.sortKey > a.sortKey) ? b : a));
  const rest = minor.filter(f => f !== strongest);
  return [...findings.filter(f => !isMinor(f) || f === strongest), combineTimeOfDay(rest)];
}

/** One line per finding, for the ones past the top three. */
export function findingRowHtml(f: UnifiedFinding): string {
  return `
      <div class="finding-row">
        <span class="finding-text">${esc(f.headline)} <span class="finding-stat">(${esc(f.statLine)})</span></span>
        <span class="finding-tier">${tierGlyphHtml(f.tier)}${tierLabel(f.tier)}</span>
      </div>`;
}

// Builds Page 1's (Executive Summary) content — the RN port's replacement
// for Page1Summary.tsx. Returns one body per sheet: the three strongest
// patterns get cards, the patient's questions follow, then every other
// pattern detected, one line each — all of them, onto a continuation page
// if they need one. This used to stop at three and say "18 additional
// lower-confidence patterns not shown here".
export function buildPage1Pages(data: Page1Data): string[] {
  const {
    userName, dateFrom, dateTo, rangeLabel, completedCheckIns, totalScheduled,
    questions, methodologyPageNum,
  } = data;


  // buildUnifiedFindings has no mind/body distinction of its own — it just
  // labels whatever domain key each input carries via DOMAIN_LABELS (which
  // covers body domains too, see theme.ts).
  const allFindings = buildUnifiedFindings(data);
  const topFindings = allFindings.slice(0, TOP_FINDINGS);
  // Past the top three: every firm finding, and every finding no later
  // section prints. A partial or early finding that the timeline, the rare
  // events or the connections section sets out in full is counted here and
  // left to that section — listing all of them ran this page to three sheets.
  const rest = allFindings.slice(TOP_FINDINGS);
  const kept = rest.filter(f => f.tier === 'high' || !f.shownElsewhere);
  const deferredCount = rest.length - kept.length;
  const otherFindings = foldMinorTimeOfDay(kept);

  const lead = {
    html: `
    <p class="kicker">Symptom record, prepared by the patient for their clinician</p>
    <div class="name-row"><span class="patient-name">${esc(userName ?? 'Patient')}</span></div>
    <p class="subtitle">${esc(fmtFull(dateFrom))} - ${esc(fmtFull(dateTo))}, ${daySpan(dateFrom, dateTo) === 1 ? '1 day' : `${daySpan(dateFrom, dateTo)} days`}</p>
    ${rangeLabel ? `<p class="report-period">${esc(rangeLabel)}</p>` : ''}
    ${coverageHtml(completedCheckIns, totalScheduled, methodologyPageNum != null ? `Week by week under Data Quality, method on page ${methodologyPageNum}` : '')}`,
    // How complete the record is sits in the header, so it is on the first
    // page whatever else is: a clinician weighing these findings needs to know
    // how much data stands behind them before reading on.
    heightPt: fitted(64) + (rangeLabel ? 18 : 0) + 36,
  };

  // The measures that moved most, as number lines. Every measure is set out
  // the same way after the findings.
  const everyTrend = [
    ...data.trackedDomains.map(d => ({ domain: d, baseline: data.baselineMap[d], trend: data.trends.byDomain[d], window: data.trends.windowDays })),
    ...data.bodyTrackedDomains.map(d => ({ domain: d, baseline: data.bodyBaselineMap[d], trend: data.bodyTrends.byDomain[d], window: data.bodyTrends.windowDays })),
  ].filter(x => x.domain !== 'sleep' && periodTrendMoved(x.trend));
  const biggest = everyTrend.sort((a, b) => moved(b.trend) - moved(a.trend)).slice(0, BIGGEST_CHANGES);
  // Body tracking can start later than mind, and then its first and last
  // windows are shorter. The label names a length only when every row shown
  // was measured over that length; mixed rows get "Earlier" and "Recent".
  const windows = new Set(biggest.map(x => x.window));
  const windowDays = windows.size === 1 ? biggest[0].window : 0;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const biggestSection: FlowSection = {
    title: 'Biggest changes',
    titleAside: windowDays > 0 ? `${windowLabel('first', windowDays)} against ${windowLabel('last', windowDays)}` : undefined,
    // One row, so the scale, the lines and their key never part company at a
    // page break: the block moves to the next page whole or not at all.
    rows: biggest.length === 0 ? [] : [{
      html: numberLineAxisSvg()
        + biggest.map(x => numberLineRowSvg(x.domain, x.baseline, x.trend)).join('')
        + numberLineKeyHtml(windowDays > 0 ? cap(windowLabel('first', windowDays)) : 'Earlier', windowDays > 0 ? cap(windowLabel('last', windowDays)) : 'Recent', userName),
      heightPt: NUMBER_LINE_AXIS_PT + biggest.length * NUMBER_LINE_ROW_PT + 16,
    }],
  };

  const confidenceKey = {
    html: `
    <div class="confidence-key">
      <span>${tierGlyphHtml('high')}Clear: enough data to stand on</span>
      <span>${tierGlyphHtml('moderate')}Likely: worth watching</span>
      <span>${tierGlyphHtml('early')}Early: limited coverage</span>
    </div>`,
    heightPt: fitted(16),
  };

  const topSection: FlowSection = {
    title: 'In brief',
    rows: topFindings.map((f, i) => ({
      html: patternCardHtml(f, i),
      heightPt: fitted(10) + textHeightPt(f.headline, theme.fontSize.body + 1, CONTENT_WIDTH - 100) + textHeightPt(`(${f.statLine})`, theme.fontSize.small, CONTENT_WIDTH - 30),
    })),
    open: topFindings.length > 0 ? confidenceKey : undefined,
    empty: { html: `<p class="empty-muted">No pattern cleared the confidence threshold in this period.</p>`, heightPt: fitted(16) },
  };

  const questionsSection: FlowSection = {
    title: 'Things to discuss',
    open: questions.length > 0 ? { html: '<div class="discuss-box">', heightPt: 26 } : undefined,
    close: questions.length > 0 ? '</div>' : undefined,
    rows: questions.map((q, i) => ({
      html: `
        <div class="discuss-item">
          <span class="discuss-bullet">${i + 1}</span>
          <span class="discuss-text">${esc(q.question_text)}</span>
        </div>`,
      heightPt: Math.max(16, textHeightPt(q.question_text, theme.fontSize.body, CONTENT_WIDTH - 30)) + 3,
    })),
  };

  const othersSection: FlowSection = {
    title: 'Other patterns detected this period',
    rows: otherFindings.map(f => ({
      html: findingRowHtml(f),
      heightPt: textHeightPt(`${f.headline} (${f.statLine})`, theme.fontSize.small, CONTENT_WIDTH - 70) + 4,
    })),
    open: otherFindings.length > 0 && topFindings.length === 0 ? confidenceKey : undefined,
  };
  if (deferredCount > 0) {
    const text = `${deferredCount} more likely or early pattern${deferredCount !== 1 ? 's are' : ' is'} set out in full later in the report: in the event timeline, rare events & pattern evolution, and what moves with what.`;
    const note = {
      html: `<p class="deferred-note">${esc(text)}</p>`,
      heightPt: textHeightPt(text, theme.fontSize.small) + 8,
    };
    // Below the list; or, when every remaining finding was deferred, in its
    // place, under the same heading.
    if (otherFindings.length > 0) othersSection.footer = note;
    else othersSection.empty = note;
  }

  // A little over the usual budget. The row heights on this page are estimated
  // cautiously, and at the usual budget the first page stopped at 70% of a
  // sheet with "Biggest changes" pushed overleaf. Measured on the sample
  // report and on the maximal fixture under all three fonts
  // (scripts/report-layout).
  const measuresWithTrend = [
    ...data.trackedDomains.filter(d => d !== 'sleep' && data.trends.byDomain[d]),
    ...data.bodyTrackedDomains.filter(d => data.bodyTrends.byDomain[d]),
  ].length;
  return flowPages(
    [topSection, questionsSection, biggestSection, othersSection, ...buildDomainSummarySections(data, new Set(biggest.map(x => x.domain)), measuresWithTrend)],
    lead,
    PAGE_BODY_BUDGET_PT + SUMMARY_EXTRA_PT,
  );
}

/**
 * Every tracked domain against its own baseline. These follow the findings
 * on the executive summary, flowing onto the next sheet if they need to; on a
 * page of their own they left most of a sheet blank.
 */
function buildDomainSummarySections(data: Page1Data, inBiggest: Set<string>, measuresWithTrend: number): FlowSection[] {
  const {
    userName, trackedDomains, baselineMap, trends,
    bodyTrackedDomains, bodyBaselineMap, bodyTrends,
  } = data;

  const explainer = "Each line is the 0 to 10 scale. The open dot is the median of the period's first days and the solid dot the median of its last, the figures printed beside them. The grey band is this patient's own rolling baseline, never a population norm: a measure sitting in its band is typical for them, which is not the same as being unremarkable in absolute terms. The words say which way the score moved and whether that is better or worse for this measure.";

  // In a short report "Every mind measure" can be "Biggest changes" again,
  // line for line: two or three measures with a trend, all of them moved, all
  // of them already drawn above. Then it is left out. A normal report keeps
  // it even when every measure moved, because there it is the complete list a
  // clinician looks a measure up in, and a measure without enough readings
  // still gets its sentence there.
  const mindMeasures = trackedDomains.filter(d => d !== 'sleep');
  const repeatsBiggest = measuresWithTrend < SHORT_REPORT_TRENDS
    && mindMeasures.length > 0
    && mindMeasures.every(d => inBiggest.has(d));

  const sections: FlowSection[] = repeatsBiggest
    ? []
    : [buildNumberLineSection('Every mind measure', trackedDomains, baselineMap, trends, undefined, userName)];
  if (bodyTrackedDomains.length > 0) {
    sections.push(buildNumberLineSection('Every body measure', bodyTrackedDomains, bodyBaselineMap, bodyTrends, undefined, userName));
  }
  // The key to the lines only when there are lines to read: here, or in
  // "Biggest changes" when this list was left out as a repeat of it.
  if (!repeatsBiggest && sections.every(s => s.rows.length === 0)) return sections;
  sections.push({
    rows: [{
      html: `<div class="explainer-box">
      <p class="explainer-title">Reading these lines</p>
      <p class="explainer-text">${esc(explainer)}</p>
    </div>`,
      heightPt: fitted(30) + textHeightPt(explainer, theme.fontSize.small, CONTENT_WIDTH - 24),
    }],
  });
  return sections;
}
