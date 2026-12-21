import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useState } from 'react';
import { PixelRatio, Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline, Rect, Text as SvgText } from 'react-native-svg';

import { makeThemeStyles } from '@/lib/accent-styles';
import { addDays } from '@/lib/date-utils';
import { DOMAIN_COPY } from '@/lib/domains';
import type { CheckIn, DomainType } from '@/lib/supabase';
import { DISPLAY_FONT, sansFor } from '@/theme/fonts';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * The record, as one chart that changes with the range (the design system's
 * Charts section, and its Sparklines, RibbonLanes and Ribbons components).
 *
 * - 14 days and under: Sparklines. One line per measurement on a fixed 1 to 10
 *   scale, because short ranges are where exact values matter.
 * - 30 days and over: RibbonLanes. One ribbon per measurement, thicker when
 *   higher, because long ranges are about shape. A Separate / Together switch
 *   offers the stacked Ribbons picture; Separate is the default and the choice
 *   is remembered on the phone. Tapping a band in Together picks that
 *   measurement out in the lanes.
 *
 * The rules all three keep:
 * - Every band and line is its measurement's data colour, and nothing else is.
 * - A day with no check-in is never bridged: the line or ribbon breaks, and a
 *   `raised` column runs through every row.
 * - Typical is a dashed line (or outline), never a colour. No value is painted
 *   as good or bad.
 * - The stacked picture carries no numbers.
 * - A written summary, made from the same numbers, is read by screen readers.
 *
 * Mind measurements only. Sleep (rated 1 to 5) and body (0 to 10) are on
 * other scales and are not drawn here yet.
 */

/** The order never changes between screens. */
const ORDER: DomainType[] = ['mood', 'energy', 'anxiety', 'concentration', 'irritability', 'social_battery', 'sensory_sensitivity', 'motivation'];

/** More than this far from typical counts as higher or lower in the summary.
 *  The same threshold the trend word on the tracked-symptom rows uses. */
const TYPICAL_BAND = 1.5;

const VIEW_KEY = 'symetric:recordChartView';
type LongView = 'lanes' | 'stack';

interface Props {
  /** Completed check-ins in the range. */
  checkIns: CheckIn[];
  /** The measurements she tracks. */
  domains: DomainType[];
  /** Typical for each measurement. A missing one draws no typical line. */
  baselines: Partial<Record<DomainType | 'sleep', number>>;
  /** First and last local day of the range, 'YYYY-MM-DD'. */
  fromDate: string;
  toDate: string;
}

type Day = { date: string; values: (number | null)[] | null };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const shortDate = (date: string) => {
  const [, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
};

/** The local day a check-in belongs to. */
function dayOf(checkIn: CheckIn): string | null {
  if (checkIn.scheduled_date) return checkIn.scheduled_date;
  const at = checkIn.completed_at ?? checkIn.scheduled_at;
  if (!at) return null;
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Daily averages per measurement; a day with no check-in is null. */
function buildDays(checkIns: CheckIn[], domains: DomainType[], fromDate: string, toDate: string): Day[] {
  const byDay = new Map<string, CheckIn[]>();
  for (const c of checkIns) {
    if (c.status !== 'completed') continue;
    const day = dayOf(c);
    if (!day) continue;
    const list = byDay.get(day);
    if (list) list.push(c);
    else byDay.set(day, [c]);
  }
  const days: Day[] = [];
  // Bounded, in case the two dates ever arrive the wrong way round.
  for (let date = fromDate, n = 0; date <= toDate && n < 400; date = addDays(date, 1), n++) {
    const rows = byDay.get(date);
    if (!rows) { days.push({ date, values: null }); continue; }
    const values = domains.map(domain => {
      const scores = rows.map(r => r[domain]).filter((v): v is number => typeof v === 'number');
      return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    });
    days.push({ date, values: values.some(v => v !== null) ? values : null });
  }
  return days;
}

/** Runs of consecutive day indexes where measurement `di` has a value. */
function runs(days: Day[], di: number): number[][] {
  const out: number[][] = [];
  let current: number[] = [];
  days.forEach((day, i) => {
    if (day.values?.[di] == null) { if (current.length) out.push(current); current = []; } else current.push(i);
  });
  if (current.length) out.push(current);
  return out;
}

/** A smooth curve through points (the design system previews' own smoothing). */
function smooth(p: [number, number][]): string {
  let d = '';
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i];
    const b = p[i];
    const c = p[i + 1];
    const e = p[i + 2] ?? c;
    d += ` C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)},${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)},${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)},${c[1].toFixed(1)}`;
  }
  return d;
}

const closed = (top: [number, number][], bottom: [number, number][]) => {
  const back = [...bottom].reverse();
  return `M${top[0][0].toFixed(1)},${top[0][1].toFixed(1)}${smooth(top)} L${back[0][0].toFixed(1)},${back[0][1].toFixed(1)}${smooth(back)}Z`;
};

export default function RecordChart({ checkIns, domains, baselines, fromDate, toDate }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<LongView>('lanes');
  const [picked, setPicked] = useState<number | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(VIEW_KEY).then(v => { if (v === 'stack' || v === 'lanes') setView(v); }).catch(() => {});
  }, []);
  const chooseView = (next: LongView) => {
    setView(next);
    if (next === 'stack') setPicked(null);
    AsyncStorage.setItem(VIEW_KEY, next).catch(() => {});
  };

  const tracked = useMemo(() => ORDER.filter(d => domains.includes(d)), [domains]);
  const days = useMemo(() => buildDays(checkIns, tracked, fromDate, toDate), [checkIns, tracked, fromDate, toDate]);

  if (!fromDate || !toDate || tracked.length === 0) return null;

  const n = days.length;
  const long = n >= 30;
  const withData = days.filter(d => d.values).length;
  const missed = n - withData;
  const names = tracked.map(d => DOMAIN_COPY[d].label);
  const colors = tracked.map(d => th.dataColor(d));
  const typical = tracked.map(d => baselines[d]);
  const latest = tracked.map((_, di) => {
    for (let i = n - 1; i >= 0; i--) { const v = days[i].values?.[di]; if (v != null) return Math.round(v); }
    return null;
  });

  // ── What a screen reader hears: the same numbers, in words ────────────────
  const summary = [
    `Your record, last ${n} days.`,
    ...tracked.map((_, di) => {
      const t = typical[di];
      if (t == null) return `${names[di]}: latest ${latest[di] ?? 'none'}.`;
      let higher = 0;
      let lower = 0;
      for (const day of days) {
        const v = day.values?.[di];
        if (v == null) continue;
        if (v > t + TYPICAL_BAND) higher++;
        else if (v < t - TYPICAL_BAND) lower++;
      }
      return `${names[di]}: higher than typical on ${higher} day${higher === 1 ? '' : 's'}, lower on ${lower}.`;
    }),
    `${missed} day${missed === 1 ? '' : 's'} with no check-in.`,
  ].join(' ');

  if (withData === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.empty}>No check-ins in these {n} days, so there is nothing to draw yet.</Text>
      </View>
    );
  }

  // ── Geometry, shared by the rows of Sparklines and RibbonLanes ────────────
  const scale = Math.min(PixelRatio.getFontScale() * th.typeScale, 1.4);
  const nameSize = 13 * scale;
  const PL = Math.round(142 * scale);
  const PR = Math.max(PL + 40, width - Math.round(30 * scale));
  const dw = (PR - PL) / n;
  const X = (i: number) => PL + (i + 0.5) * dw;
  const stack = long && view === 'stack';

  const shade = (height: number, x0 = PL, step = dw) => days.map((day, i) => day.values ? null : (
    <Rect key={`gap-${i}`} x={x0 + i * step} y={0} width={Math.max(step, 1.2)} height={height} fill={th.colors.raised} />
  ));
  const rowLabel = (di: number, y: number) => (
    <G key={`label-${di}`}>
      <Circle cx={5} cy={y} r={4.5} fill={colors[di]} />
      <SvgText x={16} y={y + nameSize * 0.35} fontSize={nameSize} fontFamily={sansFor('500')} fill={th.colors.ink}>{names[di]}</SvgText>
      {latest[di] != null && (
        <SvgText x={width} y={y + 5 * scale} fontSize={15 * scale} fontFamily={DISPLAY_FONT} fill={th.colors.ink} textAnchor="end">{latest[di]}</SvgText>
      )}
    </G>
  );
  const axis = (y: number, x0 = PL, x1 = PL + n * dw) => (
    <G>
      <SvgText x={x0} y={y} fontSize={11 * scale} fontFamily={sansFor('400')} fill={th.colors.inkMuted}>{shortDate(days[0].date)}</SvgText>
      <SvgText x={x1} y={y} fontSize={11 * scale} fontFamily={sansFor('400')} fill={th.colors.inkMuted} textAnchor="end">{shortDate(days[n - 1].date)}</SvgText>
    </G>
  );

  let chart: React.ReactNode = null;
  let height = 0;

  if (width > 0 && !long) {
    // ── Sparklines ──────────────────────────────────────────────────────────
    const RH = Math.round(44 * scale);
    const H = tracked.length * RH;
    height = H + 18 * scale;
    chart = (
      <>
        {shade(H)}
        {tracked.map((_, di) => {
          const y0 = di * RH + 6;
          const h = RH - 12;
          const Y = (v: number) => y0 + h * (1 - (v - 1) / 9);
          const t = typical[di];
          let last = -1;
          for (let i = n - 1; i >= 0; i--) if (days[i].values?.[di] != null) { last = i; break; }
          return (
            <G key={di}>
              {rowLabel(di, y0 + h / 2)}
              {t != null && <Line x1={PL} x2={PL + n * dw} y1={Y(t)} y2={Y(t)} stroke={th.colors.lineStrong} strokeWidth={1} strokeDasharray="2 3" />}
              {runs(days, di).map(seg => seg.length === 1 ? (
                <Circle key={seg[0]} cx={X(seg[0])} cy={Y(days[seg[0]].values![di]!)} r={2.6} fill={colors[di]} />
              ) : (
                <Polyline
                  key={seg[0]}
                  points={seg.map(i => `${X(i).toFixed(1)},${Y(days[i].values![di]!).toFixed(1)}`).join(' ')}
                  fill="none" stroke={colors[di]} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"
                />
              ))}
              {last >= 0 && <Circle cx={X(last)} cy={Y(days[last].values![di]!)} r={3.2} fill={colors[di]} stroke={th.colors.surface} strokeWidth={1.5} />}
            </G>
          );
        })}
        {axis(H + 14 * scale)}
      </>
    );
  } else if (width > 0 && !stack) {
    // ── RibbonLanes ─────────────────────────────────────────────────────────
    const RH = Math.round(40 * scale);
    const H = tracked.length * RH;
    height = H + 18 * scale;
    const half = (v: number) => 1.2 + (v / 10) * ((RH - 8) / 2);
    chart = (
      <>
        {shade(H)}
        {tracked.map((_, di) => {
          const cy = di * RH + RH / 2;
          const t = typical[di];
          return (
            <G key={di} opacity={picked != null && picked !== di ? 0.22 : 1}>
              {rowLabel(di, cy)}
              {runs(days, di).map(seg => {
                if (seg.length === 1) {
                  const hv = half(days[seg[0]].values![di]!);
                  return <Rect key={seg[0]} x={X(seg[0]) - 1.5} y={cy - hv} width={3} height={2 * hv} rx={1.5} fill={colors[di]} />;
                }
                const top = seg.map((i): [number, number] => [X(i), cy - half(days[i].values![di]!)]);
                const bottom = seg.map((i): [number, number] => [X(i), cy + half(days[i].values![di]!)]);
                return <Path key={seg[0]} d={closed(top, bottom)} fill={colors[di]} />;
              })}
              {t != null && [-1, 1].map(s => (
                <Line key={s} x1={PL} x2={PL + n * dw} y1={cy + s * half(t)} y2={cy + s * half(t)} stroke={th.colors.ink} strokeOpacity={0.55} strokeWidth={1} strokeDasharray="2 3" />
              ))}
            </G>
          );
        })}
        {axis(H + 14 * scale)}
      </>
    );
  } else if (width > 0) {
    // ── Ribbons, stacked: a picture, with no numbers ────────────────────────
    const H = 150;
    const P = 4;
    const step = (width - 2 * P) / n;
    height = H + 18 * scale;
    const total = (i: number) => days[i].values!.reduce<number>((s, v) => s + (v ?? 0), 0);
    let maxTotal = 0;
    days.forEach((day, i) => { if (day.values) maxTotal = Math.max(maxTotal, total(i)); });
    const sc = (H - 2 * P) / (maxTotal || 1);
    // Runs of days with any check-in; a measurement missing on a day inside a
    // run takes no height there.
    const dayRuns: number[][] = [];
    let current: number[] = [];
    days.forEach((day, i) => { if (!day.values) { if (current.length) dayRuns.push(current); current = []; } else current.push(i); });
    if (current.length) dayRuns.push(current);
    chart = (
      <>
        {shade(H, P, step)}
        {dayRuns.map(seg => {
          let base = seg.map(i => H / 2 - (total(i) * sc) / 2);
          return tracked.map((_, di) => {
            const top = seg.map((i, k): [number, number] => [P + (i + 0.5) * step, base[k]]);
            const bottom = seg.map((i, k): [number, number] => [P + (i + 0.5) * step, base[k] + (days[i].values![di] ?? 0) * sc]);
            base = bottom.map(p => p[1]);
            return seg.length === 1 ? (
              <Rect key={`${seg[0]}-${di}`} x={top[0][0] - 1.5} y={top[0][1]} width={3} height={Math.max(0, bottom[0][1] - top[0][1])} fill={colors[di]} onPress={() => { setPicked(di); chooseView('lanes'); }} />
            ) : (
              <Path key={`${seg[0]}-${di}`} d={closed(top, bottom)} fill={colors[di]} stroke={th.colors.surface} strokeWidth={0.8} onPress={() => { setPicked(di); chooseView('lanes'); }} />
            );
          });
        })}
        {axis(H + 14 * scale, P, width - P)}
      </>
    );
  }

  return (
    <View style={styles.card}>
      {long && (
        <View style={styles.seg} accessibilityRole="radiogroup">
          {([['lanes', 'Separate'], ['stack', 'Together']] as const).map(([value, label]) => (
            <Pressable
              key={value}
              onPress={() => chooseView(value)}
              accessibilityRole="radio"
              accessibilityState={{ selected: view === value }}
              style={[styles.segButton, view === value && styles.segButtonOn]}>
              <Text style={view === value ? styles.segTextOn : styles.segText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Together has no row labels, so it carries a key; a name picks that
          measurement out in the lanes. */}
      {stack && (
        <View style={styles.key}>
          {names.map((name, di) => (
            <Pressable
              key={name}
              onPress={() => { setPicked(di); chooseView('lanes'); }}
              accessibilityRole="button"
              accessibilityLabel={`Show ${name} on its own`}
              style={({ pressed }) => [styles.keyItem, pressed && styles.pressed]}>
              <View style={[styles.dot, { backgroundColor: colors[di] }]} />
              <Text style={styles.keyText}>{name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View onLayout={e => setWidth(Math.round(e.nativeEvent.layout.width))} accessible accessibilityRole="image" accessibilityLabel={summary}>
        {width > 0 && <Svg width={width} height={height}>{chart}</Svg>}
      </View>

      {long && !stack && picked != null && (
        <Pressable onPress={() => setPicked(null)} accessibilityRole="button" style={({ pressed }) => [styles.showAll, pressed && styles.pressed]}>
          <Text style={styles.showAllText}>Show all</Text>
        </Pressable>
      )}

      <Text style={styles.caption}>
        {(missed === 0
          ? `Last ${n} days, a check-in every day`
          : `Last ${n} days, ${missed} day${missed === 1 ? '' : 's'} with no check-in`).toUpperCase()}
      </Text>
      {!stack && typical.some(t => t != null) && (
        <Text style={styles.note}>{long ? 'The dashed outline is typical for you. A thicker ribbon is a higher score.' : 'The dashed line is typical for you.'}</Text>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, gap: 10, marginBottom: 24 },
  empty: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },

  // The design system's segmented toggle: two choices, the current one in a pill.
  seg: { alignSelf: 'flex-start', flexDirection: 'row', gap: 2, padding: 4, borderRadius: RADIUS.pill, backgroundColor: th.colors.raised },
  // Full SIZE.target: nothing tappable under 44px, the track's padding sits
  // outside it.
  segButton: { minHeight: SIZE.target, paddingHorizontal: 16, borderRadius: RADIUS.pill, justifyContent: 'center' },
  segButtonOn: { backgroundColor: th.colors.brand },
  segText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.inkMuted },
  segTextOn: { fontSize: th.fs(14), fontWeight: '700', color: th.colors.onBrand },

  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 0 },
  keyItem: { minHeight: SIZE.target, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 6 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  keyText: { fontSize: th.fs(13), color: th.colors.ink },

  showAll: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  showAllText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.link },
  // `label`: the one uppercase style, for chart captions.
  caption: { fontSize: th.fs(11), lineHeight: th.fs(14), fontWeight: '600', letterSpacing: 0.66, color: th.colors.inkMuted },
  note: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  pressed: { opacity: 0.7 },
}));
