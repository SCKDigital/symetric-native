import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';

import { formatShortDate } from '@/lib/date-utils';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';

// The small pictures that sit inside a finding, so a drill-down reads the way
// the Insights index and History do: the shape first, the sentence second.
//
// Each one is a picture of something the card already says in words. None of
// them carries a number the words do not, and each has a text label for a
// screen reader, so they are a faster way in rather than a second source.

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Math.round(new Date(date + 'T12:00:00').getTime() / DAY_MS);

// ── A domain's period, with its flagged stretches shaded ────────────────────

export interface StripPoint { date: string; value: number; }
export interface StripRange { start: string; end: string; }

/**
 * One domain's daily line across the window, with each flagged stretch shaded
 * behind it. The rows underneath say when and by how much; this shows where
 * those stretches sit in the period and how they compare with the rest of it.
 */
export function PeriodStrip({ points, ranges, from, to, typical, color, yMin = 0 }: {
  /** Chronological, oldest first. Days with no reading are simply absent. */
  points: StripPoint[];
  ranges: StripRange[];
  /** The window the screen is showing, so every strip shares one x-axis. */
  from: string;
  to: string;
  typical?: number;
  color: string;
  yMin?: number;
}) {
  const th = useTheme();
  const styles = useStyles();
  const [W, setW] = useState(300);
  const H = 48;
  const padY = 5;
  const yMax = 10;

  const d0 = dayNumber(from);
  const span = Math.max(1, dayNumber(to) - d0);
  const x = (date: string) => (Math.min(span, Math.max(0, dayNumber(date) - d0)) / span) * W;
  const y = (v: number) => padY + (H - padY * 2) * (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin));

  // The line breaks where days are missing: a gap is not a flat stretch.
  let path = '';
  let prevDay: number | null = null;
  for (const p of points) {
    const day = dayNumber(p.date);
    path += `${prevDay !== null && day - prevDay === 1 ? 'L' : 'M'}${x(p.date).toFixed(1)},${y(p.value).toFixed(1)} `;
    prevDay = day;
  }
  // A lone day between two gaps has no segment, so give every point a short
  // dash of its own; on a run it is hidden under the line.
  const ticks = points.map(p => `M${(x(p.date) - 0.6).toFixed(1)},${y(p.value).toFixed(1)}h1.2`).join(' ');

  const label = `${ranges.length} flagged ${ranges.length === 1 ? 'stretch' : 'stretches'} between ${formatShortDate(from)} and ${formatShortDate(to)}`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      onLayout={e => {
        const next = Math.round(e.nativeEvent.layout.width);
        if (next > 0 && next !== W) setW(next);
      }}>
      <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        {ranges.map((r, i) => {
          const x1 = x(r.start);
          // Half a day either side, so a one-day stretch is still a visible band.
          const half = (W / span) / 2;
          const left = Math.max(0, x1 - half);
          const right = Math.min(W, x(r.end) + half);
          return <Rect key={i} x={left} y={0} width={Math.max(3, right - left)} height={H} rx={4} fill={color} opacity={0.2} />;
        })}
        {typical != null && (
          <Line x1={0} x2={W} y1={y(typical)} y2={y(typical)} stroke={th.colors.lineStrong} strokeWidth={1} strokeDasharray="2 3" />
        )}
        <Path d={ticks} stroke={color} strokeWidth={1.75} strokeLinecap="round" fill="none" />
        <Path d={path} stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </Svg>
      <View style={styles.stripAxis}>
        <Text style={styles.axisText}>{formatShortDate(from)}</Text>
        <Text style={styles.axisText}>{formatShortDate(to)}</Text>
      </View>
    </View>
  );
}

// ── One thing, then another ─────────────────────────────────────────────────

export interface FlowStep { name: string; state: string; color: string; }

/**
 * A lag relationship as two steps down a rail: this, then (a day later) that.
 * The order on screen is the order in time, which a sentence makes you parse.
 */
export function BeforeAfterFlow({ first, gap, then, label }: {
  first: FlowStep;
  /** "the next day" / "two days later". */
  gap: string;
  then: FlowStep;
  /** The whole finding as one sentence, for a screen reader. */
  label: string;
}) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={label}>
      <View style={styles.flowStep}>
        <View style={styles.flowRail}><View style={[styles.flowDot, { backgroundColor: first.color }]} /></View>
        <Text style={styles.flowText}><Text style={styles.flowName}>{first.name}</Text> {first.state}</Text>
      </View>
      <View style={styles.flowStep}>
        <View style={styles.flowRail}><View style={styles.flowLine} /></View>
        <Text style={styles.flowGap}>{gap}</Text>
      </View>
      <View style={styles.flowStep}>
        <View style={styles.flowRail}><View style={[styles.flowDot, { backgroundColor: then.color }]} /></View>
        <Text style={styles.flowText}><Text style={styles.flowName}>{then.name}</Text> {then.state}</Text>
      </View>
    </View>
  );
}

// ── Two averages, side by side ──────────────────────────────────────────────

export interface CompareRow { label: string; value: number; }

/**
 * The day that stands out against the rest, as two bars on the 0 to 10 scale.
 * The standout takes the domain's colour; the comparison stays neutral.
 */
export function CompareBars({ standout, comparison, color }: {
  standout: CompareRow;
  comparison: CompareRow;
  color: string;
}) {
  const th = useTheme();
  const styles = useStyles();
  const row = (r: CompareRow, fill: string, strong: boolean) => (
    <View style={styles.barRow}>
      <Text style={[styles.barLabel, strong && styles.barLabelStrong]} numberOfLines={1}>{r.label}</Text>
      <View style={styles.barTrack}>
        <View style={[styles.barFill, { width: `${Math.min(100, Math.max(2, r.value * 10))}%`, backgroundColor: fill }]} />
      </View>
      <Text style={[styles.barValue, strong && styles.barLabelStrong]}>{r.value.toFixed(1)}</Text>
    </View>
  );
  return (
    <View
      style={styles.bars}
      accessible
      accessibilityLabel={`${standout.label} average ${standout.value.toFixed(1)}, ${comparison.label.toLowerCase()} average ${comparison.value.toFixed(1)}`}>
      {row(standout, color, true)}
      {row(comparison, th.colors.lineStrong, false)}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  stripAxis: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  axisText: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },

  flowStep: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  flowRail: { width: 11, alignItems: 'center' },
  flowDot: { width: 11, height: 11, borderRadius: 5.5, marginTop: th.fs(6) },
  flowLine: { flex: 1, width: 1.5, backgroundColor: th.colors.lineStrong, marginVertical: 2 },
  flowText: { flex: 1, fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.ink },
  flowName: { fontWeight: '700' },
  flowGap: { flex: 1, fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, paddingVertical: 6 },

  bars: { gap: 8, marginTop: 4, marginBottom: 2 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  barLabel: { width: th.fs(92), fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.inkMuted },
  barLabelStrong: { color: th.colors.ink, fontWeight: '600' },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: th.colors.raised, overflow: 'hidden' },
  barFill: { height: 10, borderRadius: 5 },
  barValue: { width: th.fs(30), textAlign: 'right', fontSize: th.fs(15), lineHeight: th.fs(20), color: th.colors.inkMuted, fontVariant: ['tabular-nums'] },
}));
