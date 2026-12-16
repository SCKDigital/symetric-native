import { parseDateString } from '@/lib/date-utils';
import { flowPages, PAGE_BODY_BUDGET_PT, textHeightPt, type FlowSection } from '@/lib/report/flow-pages';
import { numberLineAxisSvg, numberLineKeyHtml, numberLineRowSvg, NUMBER_LINE_AXIS_PT, NUMBER_LINE_ROW_PT } from '@/lib/report/number-lines-svg';
import { periodTrendText, windowLabel, type DomainTrends, type PeriodTrend } from '@/lib/report/period-trend';
import {
  buildUnifiedFindings,
  tierGlyphHtml, tierLabel, type UnifiedFinding, type UnifiedFindingsInput,
} from '@/lib/report/report-findings';
import { CONTENT_WIDTH, theme } from '@/lib/report/theme';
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
function buildNumberLineSection(title: string, domains: string[], baselineMap: Record<string, number>, trends: DomainTrends, aside?: string): FlowSection {
  const rows = domains.filter(d => d !== 'sleep').map(domain => ({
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
    footer: { html: numberLineKeyHtml(cap(first), cap(last)), heightPt: fitted(16) },
    empty: { html: `<p class="empty-muted">No tracked domains in this window.</p>`, heightPt: fitted(16) },
  };
}

/** How far a measure moved between the start and end of the period, or 0. */
function moved(trend: PeriodTrend | undefined): number {
  return trend ? Math.abs(trend.recent - trend.earlier) : 0;
}

/** How far past the usual page budget the summary may fill. See buildPage1Pages. */
const SUMMARY_EXTRA_PT = 18;

const TOP_FINDINGS = 3;
/** How many measures the first page shows under "Biggest changes". */
const BIGGEST_CHANGES = 6;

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

/** Several time-of-day findings as one: "Time of day: Energy (1.0 pt range
 *  · 70 check-ins); Mood (…)". Takes the strongest one's tier. */
export function combineTimeOfDay(findings: UnifiedFinding[]): UnifiedFinding {
  const best = findings.reduce((a, b) => (TIER_RANK[b.tier] < TIER_RANK[a.tier] ? b : a));
  return {
    ...best,
    id: 'time-of-day-combined',
    headline: `Time-of-day differences in ${findings.length} domains`,
    statLine: findings.map(f => `${f.headline.replace(' - time-of-day variation', '')}: ${f.statLine}`).join('; '),
    domains: findings.flatMap(f => f.domains),
  };
}

const TIER_RANK: Record<UnifiedFinding['tier'], number> = { high: 0, moderate: 1, early: 2 };

/** One line per finding, for the ones past the top three. */
export function findingRowHtml(f: UnifiedFinding): string {
  return `
      <div class="finding-row">
        <span class="finding-text"><strong>${esc(f.headline)}</strong> <span class="finding-stat">(${esc(f.statLine)})</span></span>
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

  const pct = totalScheduled > 0 ? Math.round((completedCheckIns / totalScheduled) * 100) : 0;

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
  // Below-firm time-of-day differences, mind and body, share one line: there
  // can be one per domain, mostly fractions of a point, and a line each made
  // them the longest run on the page.
  const isMinorTimeOfDay = (f: UnifiedFinding) => f.kind === 'Time-of-day pattern' && f.tier !== 'high';
  const minorTimeOfDay = kept.filter(isMinorTimeOfDay);
  const otherFindings = minorTimeOfDay.length > 1
    ? [...kept.filter(f => !isMinorTimeOfDay(f)), combineTimeOfDay(minorTimeOfDay)]
    : kept;

  const lead = {
    html: `
    <p class="kicker">Symptom record · prepared by the patient for their clinician</p>
    <div class="name-row"><span class="patient-name">${esc(userName ?? 'Patient')}</span></div>
    <p class="subtitle">${esc(fmtFull(dateFrom))} - ${esc(fmtFull(dateTo))} · ${daySpan(dateFrom, dateTo)} days</p>
    ${rangeLabel ? `<p class="report-period">${esc(rangeLabel)}</p>` : ''}
    <div class="coverage-row">
      <span class="coverage-pct">${pct}%</span>
      <div class="coverage-main">
        <div class="coverage-bar"><div class="coverage-fill" style="width:${Math.max(0, Math.min(100, pct))}%;"></div></div>
        <p class="coverage-text">${completedCheckIns} of ${totalScheduled} check-ins completed${methodologyPageNum != null ? ` &middot; week by week under Data Quality &middot; method on page ${methodologyPageNum}` : ''}</p>
      </div>
    </div>`,
    // How complete the record is sits in the header, so it is on the first
    // page whatever else is: a clinician weighing these findings needs to know
    // how much data stands behind them before reading on.
    heightPt: fitted(64) + (rangeLabel ? 18 : 0) + 36,
  };

  // The measures that moved most, as number lines. Every measure is set out
  // the same way after the findings.
  const everyTrend = [
    ...data.trackedDomains.map(d => ({ domain: d, baseline: data.baselineMap[d], trend: data.trends.byDomain[d] })),
    ...data.bodyTrackedDomains.map(d => ({ domain: d, baseline: data.bodyBaselineMap[d], trend: data.bodyTrends.byDomain[d] })),
  ].filter(x => x.domain !== 'sleep' && periodTrendText(x.domain, x.trend).includes('·'));
  const biggest = everyTrend.sort((a, b) => moved(b.trend) - moved(a.trend)).slice(0, BIGGEST_CHANGES);
  const windowDays = data.trends.windowDays || data.bodyTrends.windowDays;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  const biggestSection: FlowSection = {
    title: 'Biggest changes',
    titleAside: windowDays > 0 ? `${windowLabel('first', windowDays)} against ${windowLabel('last', windowDays)}` : undefined,
    // One row, so the scale, the lines and their key never part company at a
    // page break: the block moves to the next page whole or not at all.
    rows: biggest.length === 0 ? [] : [{
      html: numberLineAxisSvg()
        + biggest.map(x => numberLineRowSvg(x.domain, x.baseline, x.trend)).join('')
        + numberLineKeyHtml(windowDays > 0 ? cap(windowLabel('first', windowDays)) : 'Earlier', windowDays > 0 ? cap(windowLabel('last', windowDays)) : 'Recent'),
      heightPt: NUMBER_LINE_AXIS_PT + biggest.length * NUMBER_LINE_ROW_PT + 16,
    }],
  };

  const confidenceKey = {
    html: `
    <div class="confidence-key">
      <span>${tierGlyphHtml('high')}Firm: enough data to stand on</span>
      <span>${tierGlyphHtml('moderate')}Partial: worth watching</span>
      <span>${tierGlyphHtml('early')}Early signal: limited coverage</span>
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
    empty: { html: `<p class="empty-muted">No patterns above confidence threshold this period.</p>`, heightPt: fitted(16) },
  };

  const questionsSection: FlowSection = {
    title: 'Patient wants to discuss',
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
    const text = `${deferredCount} more partial or early-signal pattern${deferredCount !== 1 ? 's are' : ' is'} set out in full later in the report: in the event timeline, rare events & pattern evolution, and what moves with what.`;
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
  return flowPages([topSection, questionsSection, biggestSection, othersSection, ...buildDomainSummarySections(data)], lead, PAGE_BODY_BUDGET_PT + SUMMARY_EXTRA_PT);
}

/**
 * Every tracked domain against its own baseline. These follow the findings
 * on the executive summary, flowing onto the next sheet if they need to; on a
 * page of their own they left most of a sheet blank.
 */
function buildDomainSummarySections(data: Page1Data): FlowSection[] {
  const {
    trackedDomains, baselineMap, trends,
    bodyTrackedDomains, bodyBaselineMap, bodyTrends,
  } = data;

  const explainer = "Each line is the 1 to 10 scale. The open dot is the median of the period's first days and the solid dot the median of its last, the figures printed beside them. The grey band is this patient's own rolling baseline, never a population norm: a measure sitting in its band is typical for them, which is not the same as being unremarkable in absolute terms. The words say which way the score moved and whether that is better or worse for this measure.";

  const sections: FlowSection[] = [
    buildNumberLineSection('Every mind measure', trackedDomains, baselineMap, trends),
  ];
  if (bodyTrackedDomains.length > 0) {
    sections.push(buildNumberLineSection('Every body measure', bodyTrackedDomains, bodyBaselineMap, bodyTrends));
  }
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
