import { CONTENT_WIDTH, theme } from '@/lib/report/theme';
import type { DayOfWeekPattern } from '@/lib/detection/day-of-week-patterns';
import type { CircadianPattern } from '@/lib/circadian-detection';

// Scoped port of the web app's lib/report/charts/BarCharts.tsx — same
// geometry/thresholds, emitting inline <svg> markup instead of
// @react-pdf/renderer's Svg/Rect/Line/Text/G primitives (same
// HTML-instead-of-component-tree approach as sparkline-svg.ts; see that
// file's header comment for why no rasterization step is needed here).

// Full width: on a portrait page the two charts stack. The width is emitted as
// a bare <svg width>, which print reads as CSS pixels, hence the 0.75.
const BAR_CHART_W = Math.round(CONTENT_WIDTH / 0.75);
const BAR_CHART_H = 132;
const BAR_PAD_L = 60;
const BAR_PAD_R = 8;
// Room above the tallest bar for its value label, which sits 3pt above the
// bar's top; at 4 it was clipped by the top of the svg.
const BAR_PAD_T = 20;
const BAR_PAD_B = 28;
const BAR_PLOT_W = BAR_CHART_W - BAR_PAD_L - BAR_PAD_R;
const BAR_PLOT_H = BAR_CHART_H - BAR_PAD_T - BAR_PAD_B;

const DOW_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function svgWrap(inner: string): string {
  return `<svg width="${BAR_CHART_W}" height="${BAR_CHART_H}" viewBox="0 0 ${BAR_CHART_W} ${BAR_CHART_H}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
}

function axisLines(pl: number, pt: number, ph: number, pw: number): string {
  return `<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${pt + ph}" stroke="${theme.colors.border}" stroke-width="0.5" />
    <line x1="${pl}" y1="${pt + ph}" x2="${pl + pw}" y2="${pt + ph}" stroke="${theme.colors.border}" stroke-width="0.5" />`;
}

function yScaleLabels(pl: number, pt: number, ph: number, maxVal: number): string {
  return `<text x="${pl - 4}" y="${pt + 5}" fill="${theme.colors.muted}" text-anchor="end" font-size="12">${maxVal.toFixed(1)}</text>
    <text x="${pl - 4}" y="${pt + ph}" fill="${theme.colors.muted}" text-anchor="end" font-size="12">0</text>`;
}

export function buildDayOfWeekBarChartSvg(pattern: DayOfWeekPattern): string {
  const pl = BAR_PAD_L, ph = BAR_PLOT_H, pw = BAR_PLOT_W, pt = BAR_PAD_T, pb = BAR_PAD_B;
  const isWW = pattern.type === 'weekday_weekend';

  if (isWW) {
    const labels = ['Weekday', 'Weekend'];
    const values = [pattern.weekdayAvg ?? 0, pattern.weekendAvg ?? 0];
    const maxVal = Math.max(...values, 1);
    const barW = (pw / (labels.length * 2 - 1)) * 0.8;
    const gap = pw / (labels.length * 2 - 1);

    const bars = labels.map((lbl, i) => {
      const x = pl + i * gap * 2;
      const barH = values[i] > 0 ? (values[i] / maxVal) * ph : 1;
      const y = pt + ph - barH;
      const fill = Math.abs(values[i] - values[1 - i]) > 0.3 ? theme.colors.heading : theme.colors.gray;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${fill}" fill-opacity="0.7" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" fill="${theme.colors.heading}" text-anchor="middle" font-size="12">${values[i].toFixed(1)}</text>
        <line x1="${(x + barW / 2).toFixed(1)}" y1="${pt + ph + 1}" x2="${(x + barW / 2).toFixed(1)}" y2="${pt + ph + 2}" stroke="${theme.colors.border}" stroke-width="0.5" />
        <text x="${(x + barW / 2).toFixed(1)}" y="${pt + ph + pb - 9}" fill="${theme.colors.muted}" text-anchor="middle" font-size="12">${lbl}</text>`;
    }).join('');

    return svgWrap(axisLines(pl, pt, ph, pw) + yScaleLabels(pl, pt, ph, maxVal) + bars);
  }

  const standout = pattern.dayOfWeek ?? -1;
  const avgOther = pattern.comparisonAvg ?? 0;
  const avgHigh = pattern.standoutAvg ?? 0;
  const vals = Array(7).fill(avgOther);
  if (standout >= 0) vals[standout] = avgHigh;

  const maxVal = Math.max(...vals, 1);
  const barW = (pw / 7) * 0.65;
  const gap = pw / 7;

  const bars = vals.map((v, i) => {
    const x = pl + i * gap + (gap - barW) / 2;
    const barH = Math.max((v / maxVal) * ph, 1);
    const y = pt + ph - barH;
    const isStandout = i === standout;
    const fill = isStandout ? theme.colors.heading : theme.colors.gray;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${fill}" fill-opacity="${isStandout ? 0.8 : 0.35}" />
      <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="${theme.colors.heading}" font-size="12">${v.toFixed(1)}</text>
      <text x="${(x + barW / 2).toFixed(1)}" y="${pt + ph + pb - 9}" text-anchor="middle" fill="${isStandout ? theme.colors.heading : theme.colors.muted}" font-size="12">${DOW_LABELS[i]}</text>`;
  }).join('');

  return svgWrap(axisLines(pl, pt, ph, pw) + yScaleLabels(pl, pt, ph, maxVal) + bars);
}

export function buildCircadianBarChartSvg(pattern: CircadianPattern): string {
  // Matched to highest_block by key, not by the label's first letters: the
  // midday bar is labelled "Noon", so it was never the emphasised one.
  const blocks: { key: string; label: string; avg: number | null; count: number }[] = [
    { key: 'morning', label: 'Morn', avg: pattern.morning_avg, count: pattern.morning_count },
    { key: 'midday', label: 'Noon', avg: pattern.midday_avg, count: pattern.midday_count },
    { key: 'afternoon', label: 'Aft', avg: pattern.afternoon_avg, count: pattern.afternoon_count },
    { key: 'evening', label: 'Eve', avg: pattern.evening_avg, count: pattern.evening_count },
  ];

  const withData = blocks.filter(b => b.avg != null && b.count > 0);
  if (withData.length === 0) return '';

  const maxVal = Math.max(...withData.map(b => b.avg!), 1);
  const pl = BAR_PAD_L, ph = BAR_PLOT_H, pw = BAR_PLOT_W, pt = BAR_PAD_T, pb = BAR_PAD_B;
  const barW = (pw / (blocks.length * 2 - 1)) * 0.85;
  const gap = pw / blocks.length;

  const bars = blocks.map((b, i) => {
    if (b.avg == null || b.count === 0) return '';
    const x = pl + i * gap + (gap - barW) / 2;
    const barH = Math.max((b.avg / maxVal) * ph, 1);
    const y = pt + ph - barH;
    const isHigh = b.key === pattern.highest_block.toLowerCase();
    const fill = isHigh ? theme.colors.heading : theme.colors.gray;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${fill}" fill-opacity="${isHigh ? 0.8 : 0.35}" />
      <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 5).toFixed(1)}" text-anchor="middle" fill="${theme.colors.heading}" font-size="12">${b.avg.toFixed(1)}</text>
      <text x="${(x + barW / 2).toFixed(1)}" y="${pt + ph + pb - 9}" text-anchor="middle" fill="${isHigh ? theme.colors.heading : theme.colors.muted}" font-size="12">${b.label}</text>`;
  }).join('');

  return svgWrap(axisLines(pl, pt, ph, pw) + yScaleLabels(pl, pt, ph, maxVal) + bars);
}
