import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { LANDING_SAMPLE_COUNTS, LANDING_SAMPLE_DAYS, LANDING_SAMPLE_DOMAINS } from '@/components/auth/landing-sample-data';
import { makeThemeStyles } from '@/lib/accent-styles';
import { DOMAIN_COPY } from '@/lib/domains';
import type { DomainType } from '@/lib/supabase';
import { useTheme } from '@/theme/theme-context';

/**
 * The brand's picture on the first screen: thirty days of the sample
 * dataset, each measurement a ribbon, stacked (the design system's Ribbons).
 *
 * It is a picture, not a chart to read values from, so it has no numbers and
 * no axis. It keeps the rules that make it honest all the same: every band is
 * its measurement's own data colour, a day with no check-in breaks the bands
 * and shows as a `raised` column instead of being bridged, the caption says
 * "Sample data" and gives the counts, and a key names every band.
 *
 * Drawn still. The design system lets ribbons draw in once; that can come
 * with the charts work.
 */

const HEIGHT = 150;
/** Height given to one point of score, so five bands at 10 would fill it. */
const UNIT = HEIGHT / (LANDING_SAMPLE_DOMAINS.length * 10);

type Day = (number | null)[];

/** Runs of consecutive days that have a check-in, as [start, end] indexes. */
function runs(): [number, number][] {
  const out: [number, number][] = [];
  let start = -1;
  LANDING_SAMPLE_DAYS.forEach((day, i) => {
    if (day && start < 0) start = i;
    if (!day && start >= 0) { out.push([start, i - 1]); start = -1; }
  });
  if (start >= 0) out.push([start, LANDING_SAMPLE_DAYS.length - 1]);
  return out;
}

/** A smooth line through points: each segment eases between its two ends, so
 *  the curve never overshoots a day's value. */
function curve(points: [number, number][], move: boolean): string {
  let d = `${move ? 'M' : 'L'}${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const mid = ((x0 + x1) / 2).toFixed(1);
    d += ` C${mid} ${y0.toFixed(1)} ${mid} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

export function SampleRibbons() {
  const th = useTheme();
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const n = LANDING_SAMPLE_DAYS.length;
  const step = width / n;
  const x = (i: number) => (i + 0.5) * step;

  const bands: { key: string; d: string; fill: string }[] = [];
  if (width > 0) {
    for (const [from, to] of runs()) {
      // The stack is centred on the middle of the picture, day by day.
      const tops: number[][] = [];
      for (let i = from; i <= to; i++) {
        const day = LANDING_SAMPLE_DAYS[i] as Day;
        const total = day.reduce<number>((sum, v) => sum + (v ?? 0), 0) * UNIT;
        let y = (HEIGHT - total) / 2;
        const edges = [y];
        for (const v of day) { y += (v ?? 0) * UNIT; edges.push(y); }
        tops.push(edges);
      }
      // A run of one day has no width to curve across: draw it a day wide.
      const xs = from === to ? [x(from) - step / 2, x(from) + step / 2] : tops.map((_, k) => x(from + k));
      const edgeAt = (k: number, band: number) => tops[from === to ? 0 : k][band];
      LANDING_SAMPLE_DOMAINS.forEach((domain, band) => {
        const upper = xs.map((px, k): [number, number] => [px, edgeAt(k, band)]);
        const lower = xs.map((px, k): [number, number] => [px, edgeAt(k, band + 1)]).reverse();
        bands.push({ key: `${domain}-${from}`, d: `${curve(upper, true)} ${curve(lower, false)} Z`, fill: th.dataColor(domain) });
      });
    }
  }

  const { days, checkIns, daysWithNone } = LANDING_SAMPLE_COUNTS;
  const summary = `Sample data. ${days} days of check-ins drawn as ribbons, one per measurement: ${LANDING_SAMPLE_DOMAINS.map(d => DOMAIN_COPY[d as DomainType].label).join(', ')}. ${daysWithNone} days have no check-in.`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      <Text style={styles.caption}>
        {`Last ${days} days · ${checkIns} check-ins · ${daysWithNone} days with none · Sample data`.toUpperCase()}
      </Text>
      <View style={styles.picture} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT}>
            {LANDING_SAMPLE_DAYS.map((day, i) => day ? null : (
              <Rect key={i} x={i * step} y={0} width={step} height={HEIGHT} fill={th.colors.raised} />
            ))}
            {bands.map(b => (
              <Path key={b.key} d={b.d} fill={b.fill} stroke={th.colors.ground} strokeWidth={0.9} />
            ))}
          </Svg>
        )}
      </View>
      <View style={styles.key}>
        {LANDING_SAMPLE_DOMAINS.map(domain => (
          <View key={domain} style={styles.keyItem}>
            <View style={[styles.dot, { backgroundColor: th.dataColor(domain) }]} />
            <Text style={styles.keyText}>{DOMAIN_COPY[domain as DomainType].label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  // The design system's `label` style: the one uppercase style, for chart
  // captions and the Sample data tag.
  caption: { fontSize: th.fs(11), lineHeight: th.fs(14), fontWeight: '600', letterSpacing: 0.66, color: th.colors.inkMuted, marginBottom: 8 },
  picture: { height: HEIGHT },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4, marginTop: 10 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  keyText: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
}));
