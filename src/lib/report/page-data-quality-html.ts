import type { WeeklyCompletion } from '@/lib/report/weekly-completion';
import { TIME_BLOCK_LABELS, type MissedByTimeOfDay, type OneTapSummary } from '@/lib/report/how-collected';
import { esc } from '@/lib/report/esc';
import { figureHeadline } from '@/lib/report/page-headline';
import { SPARKLINE_WIDTH } from '@/lib/report/sparkline-svg';
import { theme } from '@/lib/report/theme';

const LOW_COMPLETION_THRESHOLD = 60; // % - weeks below this get a callout

function fmtWeekStart(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  const end = new Date(d);
  end.setDate(d.getDate() + 6);
  const fmtD = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const fmtE = end.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${fmtD} - ${fmtE}`;
}

function fmtWeekShort(dateStr: string): string {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/**
 * A bar per week: how much of what was scheduled got done.
 *
 * It was a table, set in two columns to fit a landscape page. On a portrait
 * page that ran too tall, and a column of percentages is slower to read than
 * the shape of the period. A week under the threshold is drawn hollow, so it
 * stands out by its fill and survives a black-and-white printer; the dashed
 * line is the threshold itself. Each bar carries its percentage, and its
 * count of check-ins done out of those scheduled sits under the date.
 */
function buildCompletionChartHtml(weeks: WeeklyCompletion[]): string {
  if (weeks.length === 0) return `<p class="empty-muted">No check-in data for this window.</p>`;

  const W = SPARKLINE_WIDTH, H = 176; // CSS pixels, as the other charts
  const padL = 40, padT = 22, padB = 36;
  const slot = (W - padL) / weeks.length;
  const y = (pct: number) => padT + (H - padT - padB) * (1 - Math.min(100, Math.max(0, pct)) / 100);
  // On a long report the dates under the bars would collide: label every
  // second or third week, and keep every bar's percentage.
  const labelEvery = Math.ceil(weeks.length / 15);
  const { colors } = theme;

  let out = '';
  for (const pct of [0, LOW_COMPLETION_THRESHOLD, 100]) {
    const isThreshold = pct === LOW_COMPLETION_THRESHOLD;
    out += `<line x1="${padL}" y1="${y(pct).toFixed(1)}" x2="${W}" y2="${y(pct).toFixed(1)}" stroke="${isThreshold ? colors.heading : colors.border}" stroke-width="${isThreshold ? 0.9 : 0.7}"${isThreshold ? ' stroke-dasharray="4 3"' : ''} />`;
    out += `<text x="${padL - 6}" y="${(y(pct) + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="${colors.muted}">${pct}%</text>`;
  }
  weeks.forEach((w, i) => {
    const low = w.pct < LOW_COMPLETION_THRESHOLD && w.scheduled > 0;
    const x = padL + i * slot + Math.min(6, slot * 0.15);
    const barW = slot - 2 * Math.min(6, slot * 0.15);
    const cx = padL + i * slot + slot / 2;
    out += `<rect x="${x.toFixed(1)}" y="${y(w.pct).toFixed(1)}" width="${barW.toFixed(1)}" height="${(y(0) - y(w.pct)).toFixed(1)}" fill="${low ? '#ffffff' : colors.brand}" stroke="${colors.brand}" stroke-width="1.4" />`;
    out += `<text x="${cx.toFixed(1)}" y="${(y(w.pct) - 5).toFixed(1)}" text-anchor="middle" font-size="12" font-weight="${low ? 'bold' : 'normal'}" fill="${colors.heading}">${w.pct}</text>`;
    if (i % labelEvery === 0) {
      out += `<text x="${cx.toFixed(1)}" y="${H - 19}" text-anchor="middle" font-size="11" fill="${colors.muted}">${esc(fmtWeekShort(w.weekStart))}</text>`;
      out += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" font-size="11" fill="${colors.muted}">${w.completed}/${w.scheduled}</text>`;
    }
  });

  const swatch = (hollow: boolean) => `<svg width="9pt" height="9pt" viewBox="0 0 12 12" xmlns="http://www.w3.org/2000/svg" style="vertical-align:-1pt; margin-right:3pt;"><rect x="1" y="1" width="10" height="10" fill="${hollow ? '#ffffff' : colors.brand}" stroke="${colors.brand}" stroke-width="1.6" /></svg>`;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;">${out}</svg>
    <div class="number-line-key"><span>${swatch(false)}${LOW_COMPLETION_THRESHOLD}% or more of the week's check-ins done</span><span>${swatch(true)}Under ${LOW_COMPLETION_THRESHOLD}%</span><span>Week starting; done / scheduled beneath</span></div>`;
}

function buildLowCompletionCalloutHtml(weeks: WeeklyCompletion[]): string {
  const lowWeeks = weeks.filter(w => w.pct < LOW_COMPLETION_THRESHOLD && w.scheduled > 0);
  if (lowWeeks.length === 0) return '';
  const text = lowWeeks.length === 1
    ? `Week of ${fmtWeekStart(lowWeeks[0].weekStart)} had unusually low completion (${lowWeeks[0].pct}%). Findings spanning this week should be interpreted with lower confidence.`
    : `${lowWeeks.length} weeks had completion below ${LOW_COMPLETION_THRESHOLD}%: ${lowWeeks.map(w => fmtWeekStart(w.weekStart)).join('; ')}. Findings spanning these periods may be less reliable.`;
  return `<div class="callout-box"><p class="callout-text">${esc(text)}</p></div>`;
}

interface DataQualityData {
  weeklyCompletion: WeeklyCompletion[];
  completedCheckIns: number;
  totalScheduled: number;
  oneTap: OneTapSummary;
  missed: MissedByTimeOfDay;
  /** What the patient asked the report to include but has nothing for in
   *  this period ("sleep", "body check-ins"). Each would otherwise be a page
   *  of empty charts; here they are one line. */
  notRecorded?: string[];
}

function notRecordedHtml(items: string[]): string {
  if (items.length === 0) return '';
  const list = items.length === 1 ? items[0] : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
  const text = `Nothing was recorded in this period for ${list}, so the report has no ${items.length === 1 ? 'page' : 'pages'} for ${items.length === 1 ? 'it' : 'them'}.`;
  return `<div class="section-gap">
    <p class="section-label">Not recorded</p>
    <p class="meth-text">${esc(text)}</p>
  </div>`;
}

/**
 * How much of the record was entered with comfort mode's one-tap answer.
 *
 * Stated because it changes what the scores mean. A one-tap entry sets every
 * slider to that domain's own baseline and records "typical for me" — a real
 * answer, and the app counts it as one, but not a considered one. It is used
 * most on the worst days, so a stretch logged this way can render as the
 * flattest part of the period when it was the hardest.
 */
function buildOneTapHtml(oneTap: OneTapSummary): string {
  if (oneTap.oneTap === 0) return '';
  const pct = Math.round(oneTap.share * 100);
  return `<div class="section-gap">
    <p class="section-label">One-tap entries</p>
    <p class="meth-text">${oneTap.oneTap} of ${oneTap.completed} completed check-ins (${pct}%) were logged with comfort mode's one-tap answer, which records every domain at that person's own baseline rather than a considered rating. They count toward coverage and cap the confidence of any pattern detected across them. A flat stretch containing many of these should be read as "not rated in detail", not as "nothing happening".</p>
  </div>`;
}

/**
 * Where in the day the unanswered check-ins fall — a finding, not a footnote,
 * when they all fall in the same place.
 */
function buildMissedHtml(missed: MissedByTimeOfDay): string {
  if (missed.missed === 0 || missed.scheduled === 0) return '';

  const blocks = (Object.keys(TIME_BLOCK_LABELS) as (keyof typeof TIME_BLOCK_LABELS)[])
    .filter(b => missed.byBlock[b].scheduled > 0)
    .map(b => {
      const { missed: m, scheduled: sch } = missed.byBlock[b];
      return `<tr>
        <td>${esc(TIME_BLOCK_LABELS[b])}</td>
        <td class="center">${sch}</td>
        <td class="center">${m}</td>
        <td class="center">${Math.round((m / sch) * 100)}%</td>
      </tr>`;
    }).join('');
  // No block with a scheduled slot means no table, not a header over nothing.
  if (!blocks) return '';

  const standout = missed.standout
    ? `<p class="meth-text">${missed.standout.missed} of the missed check-ins fall in the ${TIME_BLOCK_LABELS[missed.standout.block].toLowerCase()} (${Math.round(missed.standout.missRate * 100)}% of that block's slots, against a lower rate across the rest of the day). Consistently missing one part of the day may be a finding in itself rather than a gap in the data.</p>`
    : '';

  return `<div class="section-gap">
    <p class="section-label">When the missed check-ins fall</p>
    <table class="domain-table">
      <thead><tr><th>Time of day</th><th class="center">Scheduled</th><th class="center">Missed</th><th class="center">Miss rate</th></tr></thead>
      <tbody>${blocks}</tbody>
    </table>
    ${standout}
  </div>`;
}

// Ported from the web app's Page5DataQuality.tsx (named for its fixed
// position on the web, always the report's last page regardless of how
// many pages precede it). Named by role here instead of position — this
// file was originally page3-html.ts, on the assumption this page would
// always be third; report chunk 4 then needed to insert Context &
// Connections before it, which would have made that name stale. Renamed
// once, rather than leaving a wrong number in the filename or renaming
// again on the next reorder — page1-html.ts/page2-html.ts keep their
// numeric names since Executive Summary and Mind Overview are always the
// report's first two pages, position-stable in a way this one isn't.
// Closes the loop on Page 1's "Methodology on page N" footer line, which
// chunk 1 dropped since no methodology page existed yet — generate-report.ts
// passes the real page number back into Page 1 for this.
export function buildDataQualityHtml(data: DataQualityData): string {
  const { weeklyCompletion, completedCheckIns, totalScheduled, oneTap, missed, notRecorded = [] } = data;

  // The completion figure is the page's hero; the weeks beneath show where it
  // came from. With nothing scheduled there is no figure and no weeks, and the
  // page says that in one line.
  if (totalScheduled === 0) {
    return `
    <p class="page-headline-none">No mind check-ins were scheduled in this period. <span>There is no completion rate to give, and no week-by-week record to chart.</span></p>
    ${notRecordedHtml(notRecorded)}`;
  }

  const overallPct = Math.round((completedCheckIns / totalScheduled) * 100);
  const weeks = weeklyCompletion.length;
  return `
    ${figureHeadline(
      `${overallPct}% of scheduled mind check-ins completed`,
      `${completedCheckIns} of ${totalScheduled} over ${weeks} week${weeks !== 1 ? 's' : ''}. Findings rest on the check-ins that were done; the weeks below show where the gaps fall.`,
    ).html}
    <div class="section-gap">
      <p class="section-label">Week by week</p>
      ${buildCompletionChartHtml(weeklyCompletion)}
    </div>

    ${buildLowCompletionCalloutHtml(weeklyCompletion)}

    ${buildOneTapHtml(oneTap)}

    ${buildMissedHtml(missed)}

    ${notRecordedHtml(notRecorded)}
  `;
}

/**
 * The methodology boilerplate, as its own page.
 *
 * It used to sit under the completion table, and the measured layout check
 * put that combined page at 104% of a sheet — it was silently printing onto
 * an unnumbered second one. These three paragraphs are read once, if ever,
 * while the coverage figures above them are read at every appointment, so
 * the prose is what moves rather than the data being capped.
 */
export function buildMethodologyHtml(dateFrom: string, dateTo: string): string {
  return `
    <div class="section-gap">
      <p class="section-label">Methodology</p>
      <p class="meth-text">All data in this report is self-reported by the patient via brief, in-the-moment check-ins (ecological momentary assessment) rather than retrospective recall: several times a day for mind domains, once daily for body and sleep. All pattern detection and computation runs entirely on the patient's device: no data is processed on a server, and no machine learning or population-level model is used anywhere in this pipeline.</p>
      <p class="meth-text">Every deviation, baseline and pattern here is a comparison against that patient's own recent history, a personal baseline computed as the rolling median of their last 30 days of data, never against a population norm. Patterns are only surfaced once they clear a minimum data-coverage threshold; an under-logged pattern is withheld entirely rather than shown with lower confidence, so an absence of findings should not be read as an absence of symptoms. Domain correlations are reported only as a qualitative direction and confidence tier; the underlying correlation coefficient and significance value are deliberately withheld, so a threshold-gated pattern in one person's self-reported history isn't read with more authority than it warrants.</p>
      <p class="meth-text">This report is a structured symptom diary, not a diagnostic tool or a clinical measurement, and correlation shown here never implies causation. Findings are limited to the stated reporting window (${esc(dateFrom)} to ${esc(dateTo)}). For the full methodology, including exact statistical thresholds, data-quality gating rules and the evidence base behind these design decisions, visit symetric.app/for-clinicians.</p>
    </div>
  `;
}
