// Number lines: each measure on its own 0–10 scale, with the person's usual
// range as a band, an open dot for the start of the period and a solid dot
// for the end.
//
// These replace the domain summary tables. Studies of how people read test
// results find a value is understood far better as a mark on a line with its
// reference range than as a figure in a table (Zikmund-Fisher et al. 2018;
// a 2024 review recommends horizontal bars with a reference or personal
// range). A table of four numbers per domain asked the reader to do that
// subtraction sixteen times; a line shows it.
//
// Readable without colour: the open and solid dots differ in fill, the arrow
// gives direction, and the words on the right say which way and whether that
// is better or worse. The domain colour is a bonus.

import { esc } from '@/lib/report/esc';
import { fmtVal } from '@/lib/report/report-findings';
import { periodTrendText, type PeriodTrend } from '@/lib/report/period-trend';
import { SPARKLINE_WIDTH } from '@/lib/report/sparkline-svg';
import { DOMAIN_LABELS, printDataColor, theme } from '@/lib/report/theme';

// All in CSS pixels: the <svg width> attribute is read as pixels in print,
// and the sparklines are sized the same way so the two line up.
const W = SPARKLINE_WIDTH;
const LABEL_W = 178;
const TEXT_W = 208;
const X0 = LABEL_W + 8;
const X1 = W - TEXT_W;
const ROW_H = 28;
const AXIS_H = 18;
const FONT = 13; // 9.75pt

const PX_TO_PT = 0.75;
export const NUMBER_LINE_ROW_PT = ROW_H * PX_TO_PT;
export const NUMBER_LINE_AXIS_PT = AXIS_H * PX_TO_PT;

const SCALE_MIN = 0;
const SCALE_MAX = 10;
const pos = (v: number) => X0 + ((Math.min(SCALE_MAX, Math.max(SCALE_MIN, v)) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN)) * (X1 - X0);

const svg = (height: number, inner: string) =>
  `<svg width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" xmlns="http://www.w3.org/2000/svg" style="display:block;">${inner}</svg>`;

function gridLines(height: number): string {
  let out = '';
  for (let v = SCALE_MIN; v <= SCALE_MAX; v++) {
    out += `<line x1="${pos(v).toFixed(1)}" y1="0" x2="${pos(v).toFixed(1)}" y2="${height}" stroke="${theme.colors.border}" stroke-width="0.6" />`;
  }
  return out;
}

/** The scale's numbers, once, above the first line. */
export function numberLineAxisSvg(): string {
  let out = '';
  for (let v = SCALE_MIN; v <= SCALE_MAX; v++) {
    out += `<text x="${pos(v).toFixed(1)}" y="${AXIS_H - 6}" text-anchor="middle" font-size="${FONT - 1}" fill="${theme.colors.muted}">${v}</text>`;
  }
  return svg(AXIS_H, out);
}

/** One measure. `trend` is undefined when there were too few readings to
 *  compare the start of the period with the end. */
export function numberLineRowSvg(domain: string, baseline: number | undefined, trend: PeriodTrend | undefined): string {
  const cy = ROW_H / 2;
  const color = printDataColor(domain);
  const label = DOMAIN_LABELS[domain] ?? domain;
  let out = gridLines(ROW_H);

  if (baseline != null) {
    const left = pos(baseline - 0.5), right = pos(baseline + 0.5);
    out += `<rect x="${left.toFixed(1)}" y="${cy - 9}" width="${(right - left).toFixed(1)}" height="18" fill="${theme.colors.band}" />`;
  }
  out += `<line x1="${X0}" y1="${cy}" x2="${X1}" y2="${cy}" stroke="${theme.colors.typical}" stroke-width="0.6" />`;
  out += `<text x="0" y="${cy + 4.5}" font-size="${FONT}" fill="${theme.colors.heading}">${esc(label)}</text>`;

  if (trend) {
    const a = pos(trend.earlier), b = pos(trend.recent);
    if (Math.abs(b - a) > 14) {
      const dir = b > a ? 1 : -1;
      out += `<line x1="${(a + dir * 6).toFixed(1)}" y1="${cy}" x2="${(b - dir * 10).toFixed(1)}" y2="${cy}" stroke="${color}" stroke-width="2.2" />`;
      out += `<path d="M${(b - dir * 6).toFixed(1)},${cy} l${-dir * 6},-4 v8 z" fill="${color}" />`;
    }
    out += `<circle cx="${a.toFixed(1)}" cy="${cy}" r="5" fill="#ffffff" stroke="${color}" stroke-width="2" />`;
    out += `<circle cx="${b.toFixed(1)}" cy="${cy}" r="5.5" fill="${color}" />`;
    out += `<text x="${X1 + 14}" y="${cy + 4.5}" font-size="${FONT}" fill="${theme.colors.heading}"><tspan>${fmtVal(trend.earlier)} → ${fmtVal(trend.recent)}</tspan><tspan fill="${theme.colors.muted}" dx="6">${esc(periodTrendText(domain, trend).replace(/^[↑↓→] /, ''))}</tspan></text>`;
  } else {
    out += `<text x="${X1 + 14}" y="${cy + 4.5}" font-size="${FONT}" fill="${theme.colors.muted}">too few readings</text>`;
  }
  return svg(ROW_H, out);
}

/** What the marks mean. Drawn, so the open and solid dots in the key are the
 *  same marks as on the lines. */
export function numberLineKeyHtml(firstLabel: string, lastLabel: string, name?: string): string {
  // The name the person chose for the report, never "their" or "her".
  const usual = name ? `${name}’s usual range` : 'Usual range';
  const ink = theme.colors.heading;
  const dot = (filled: boolean) =>
    `<svg width="9pt" height="9pt" viewBox="0 0 12 12" xmlns="http://www.w3.org/2000/svg" style="vertical-align:-1pt; margin-right:3pt;"><circle cx="6" cy="6" r="${filled ? 5 : 4.2}" fill="${filled ? ink : '#ffffff'}" stroke="${ink}" stroke-width="${filled ? 0 : 1.8}" /></svg>`;
  const band = `<svg width="16pt" height="9pt" viewBox="0 0 20 12" xmlns="http://www.w3.org/2000/svg" style="vertical-align:-1pt; margin-right:3pt;"><rect width="20" height="12" fill="${theme.colors.band}" /></svg>`;
  return `<div class="number-line-key"><span>${dot(false)}${esc(firstLabel)} (median)</span><span>${dot(true)}${esc(lastLabel)}</span><span>${band}${esc(usual)}</span></div>`;
}
