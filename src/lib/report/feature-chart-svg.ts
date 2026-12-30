// The featured chart: the one measure a section's headline is about, drawn
// large, with what happened written on it.
//
// The small charts further on number their events and send the reader to a
// key. That is right for twelve charts sharing an axis. Here there is one
// chart and room, so each event is labelled where it falls: the date and the
// person's own words for it. The stretch the headline describes is shaded and
// named, and the two medians behind "first 30 days against last 30" are drawn
// as lines, so the claim in the headline can be checked by eye on the chart
// beneath it.
//
// Readable without colour: the shaded stretch has a dashed outline, the
// medians are heavy ink lines with their figures, and events are text.

import type { ChartDomain, ChartMarker } from '@/lib/report/chart-coordinates';
import { esc } from '@/lib/report/esc';
import type { PeriodTrend } from '@/lib/report/period-trend';
import { fmtVal } from '@/lib/report/report-findings';
import { SPARKLINE_WIDTH } from '@/lib/report/sparkline-svg';
import { formatShortDate } from '@/lib/date-utils';
import { DOMAIN_LABELS, printDataColor, theme } from '@/lib/report/theme';

// CSS pixels, as the other charts: a bare <svg width> is read as pixels.
const W = SPARKLINE_WIDTH;
const H = 236;
const PAD_L = 30;
const PAD_R = 8;
const PAD_B = 34;
const LABEL_ROW = 17;
const FONT = 12; // 9pt
const CHAR_PX = 6.3; // average glyph advance at FONT, for placing labels

export const FEATURE_CHART_PT = H * 0.75;

export interface FeatureSpan {
  /** Indexes into the report's dates. */
  from: number;
  to: number;
  label: string;
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

export function renderFeatureChartSvg(params: {
  chartDomain: ChartDomain;
  dates: string[];
  markers: ChartMarker[];
  trend: PeriodTrend | undefined;
  windowDays: number;
  span?: FeatureSpan;
}): string {
  const { chartDomain: cd, dates, markers, trend, windowDays, span } = params;
  const values = cd.points.map(p => p.value).filter((v): v is number => v != null);
  if (values.length === 0 || dates.length < 2) return '';

  // Events worth a label: the person's own markers. Cycle day 1s are frequent
  // and unlabelled by nature; they stay as small ticks on the axis.
  const events = markers.filter(m => m.markerType !== 'cycle_phase');
  const cycleStarts = markers.filter(m => m.markerType === 'cycle_phase');

  const pw = W - PAD_L - PAD_R;
  const x = (i: number) => PAD_L + (i / (dates.length - 1)) * pw;

  // Each label sits beside its line, to the right unless that runs off the
  // chart. Labels are stacked onto rows so no two overlap.
  const placed: { marker: ChartMarker; text: string; left: number; right: number; anchorEnd: boolean; row: number }[] = [];
  for (const marker of [...events].sort((a, b) => a.dateIndex - b.dateIndex)) {
    const text = `${formatShortDate(dates[marker.dateIndex] ?? '')}, ${clip(marker.label, 38)}`;
    const width = text.length * CHAR_PX + 8;
    const mx = x(marker.dateIndex);
    const anchorEnd = mx + width > W;
    const left = anchorEnd ? mx - width : mx;
    const right = anchorEnd ? mx : mx + width;
    let row = 0;
    while (placed.some(p => p.row === row && left < p.right + 6 && right > p.left - 6)) row++;
    placed.push({ marker, text, left, right, anchorEnd, row });
  }
  const labelRows = placed.reduce((n, p) => Math.max(n, p.row + 1), 0);
  const padT = 10 + labelRows * LABEL_ROW;
  const ph = H - padT - PAD_B;

  const lo = Math.max(0, Math.floor(Math.min(...values, cd.baseline) - 0.5));
  const hi = Math.min(10, Math.ceil(Math.max(...values, cd.baseline) + 0.5));
  const y = (v: number) => padT + ph - ((Math.max(lo, Math.min(hi, v)) - lo) / Math.max(1, hi - lo)) * ph;

  const { colors } = theme;
  const color = printDataColor(cd.domain);
  let out = '';

  // The stretch the headline is about, behind everything.
  if (span) {
    const sx = x(Math.max(0, span.from - 0.5)), ex = x(Math.min(dates.length - 1, span.to + 0.5));
    out += `<rect x="${sx.toFixed(1)}" y="${padT}" width="${(ex - sx).toFixed(1)}" height="${ph}" fill="${colors.lemon}" stroke="${colors.heading}" stroke-width="0.8" stroke-dasharray="3 3" />`;
  }

  for (let v = lo; v <= hi; v++) {
    out += `<line x1="${PAD_L}" y1="${y(v).toFixed(1)}" x2="${PAD_L + pw}" y2="${y(v).toFixed(1)}" stroke="${colors.border}" stroke-width="0.6" />`;
    out += `<text x="${PAD_L - 7}" y="${(y(v) + 4).toFixed(1)}" text-anchor="end" font-size="${FONT}" fill="${colors.muted}">${v}</text>`;
  }
  const bandTop = y(Math.min(cd.baseline + 0.5, hi)), bandBottom = y(Math.max(cd.baseline - 0.5, lo));
  out += `<rect x="${PAD_L}" y="${bandTop.toFixed(1)}" width="${pw}" height="${(bandBottom - bandTop).toFixed(1)}" fill="${colors.band}" fill-opacity="0.85" />`;

  for (const p of placed) {
    const mx = x(p.marker.dateIndex);
    const ty = 10 + p.row * LABEL_ROW + 4;
    out += `<line x1="${mx.toFixed(1)}" y1="${(ty + 4).toFixed(1)}" x2="${mx.toFixed(1)}" y2="${padT + ph}" stroke="${colors.marker}" stroke-width="0.9" />`;
    out += `<text x="${(p.anchorEnd ? mx - 5 : mx + 5).toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${p.anchorEnd ? 'end' : 'start'}" font-size="${FONT}" fill="${colors.heading}">${esc(p.text)}</text>`;
  }
  for (const c of cycleStarts) {
    const cx = x(c.dateIndex);
    out += `<path d="M${cx.toFixed(1)},${padT + ph + 2} l-4,7 h8 z" fill="none" stroke="${colors.heading}" stroke-width="1" />`;
  }

  // The line, broken where a day has nothing logged.
  let segment = '';
  const segments: string[] = [];
  cd.points.forEach((p, i) => {
    if (p.value == null) { if (segment) segments.push(segment); segment = ''; return; }
    segment += `${segment ? ' L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
  });
  if (segment) segments.push(segment);
  for (const d of segments) {
    // A lone logged day is a single "M x,y", which draws nothing: a dot.
    if (!d.includes('L')) {
      const [cx, cy] = d.slice(1).split(',');
      out += `<circle cx="${cx}" cy="${cy}" r="2" fill="${color}" />`;
    } else {
      out += `<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />`;
    }
  }

  // The two medians the direction is worked out from, drawn where they apply.
  if (trend && windowDays > 0 && dates.length >= windowDays) {
    const firstEnd = x(windowDays - 1), lastStart = x(dates.length - windowDays);
    out += `<line x1="${x(0).toFixed(1)}" y1="${y(trend.earlier).toFixed(1)}" x2="${firstEnd.toFixed(1)}" y2="${y(trend.earlier).toFixed(1)}" stroke="${colors.heading}" stroke-width="2.4" />`;
    out += `<line x1="${lastStart.toFixed(1)}" y1="${y(trend.recent).toFixed(1)}" x2="${x(dates.length - 1).toFixed(1)}" y2="${y(trend.recent).toFixed(1)}" stroke="${colors.heading}" stroke-width="2.4" />`;
    out += `<text x="${x(0).toFixed(1)}" y="${H - 6}" font-size="${FONT}" font-weight="bold" fill="${colors.heading}">First ${windowDays === 1 ? 'day' : `${windowDays} days`}: median ${fmtVal(trend.earlier)}</text>`;
    out += `<text x="${x(dates.length - 1).toFixed(1)}" y="${H - 6}" text-anchor="end" font-size="${FONT}" font-weight="bold" fill="${colors.heading}">Last ${windowDays === 1 ? 'day' : `${windowDays} days`}: median ${fmtVal(trend.recent)}</text>`;
  }
  out += `<text x="${(PAD_L + pw / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="${FONT - 1}" fill="${colors.muted}">Band: usual range (${fmtVal(cd.baseline)} ± 0.5)</text>`;

  if (span) {
    // Named beside the stretch, on whichever side has room.
    const ex = x(Math.min(dates.length - 1, span.to + 0.5)), sx = x(Math.max(0, span.from - 0.5));
    const width = span.label.length * CHAR_PX;
    const right = ex + 6 + width <= W;
    out += `<text x="${(right ? ex + 6 : sx - 6).toFixed(1)}" y="${padT + 14}" text-anchor="${right ? 'start' : 'end'}" font-size="${FONT}" font-weight="bold" fill="${colors.heading}">${esc(span.label)}</text>`;
  }

  const label = DOMAIN_LABELS[cd.domain] ?? cd.domain;
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" style="display:block;" role="img" aria-label="${esc(label)} across the period, with events marked">${out}</svg>`;
}
