import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { makeThemeStyles } from '@/lib/accent-styles';
import type { ReportMeasure } from '@/lib/report/report-summary';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';

/**
 * One measure on its scale: a band for what is typical for the person, an
 * open dot for the start of the period and a solid dot for the end.
 *
 * The phone's version of the number lines in the PDF (number-lines-svg.ts),
 * and for the same reason: a value is read far more easily as a mark on a
 * line beside its usual range than as a pair of figures. Here the name and
 * figures sit on one row and the line beneath, because a phone is too narrow
 * to put all three side by side.
 *
 * It reads without colour: the dots differ in fill, the arrow gives the
 * direction, and the words say which way and whether that is better or worse.
 */
export function NumberLine({ measure }: { measure: ReportMeasure }) {
  const styles = useStyles();
  const th = useTheme();
  const [width, setWidth] = useState(0);

  const { trend, baseline, scale } = measure;
  const color = th.dataColor(measure.domain);
  const H = 28, cy = H / 2, inset = 8;
  const pos = (v: number) => inset + ((Math.min(scale[1], Math.max(scale[0], v)) - scale[0]) / (scale[1] - scale[0])) * Math.max(1, width - inset * 2);
  // Half a point either side on a 0 to 10 scale, and the same share of a
  // shorter one.
  const half = (0.5 * (scale[1] - scale[0])) / 10;
  const words = measure.direction.replace(/^[↑↓→] /, '');

  const a = trend ? pos(trend.earlier) : 0;
  const b = trend ? pos(trend.recent) : 0;
  const dir = b > a ? 1 : -1;

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityLabel={trend
        ? `${measure.label}: ${trend.earlier.toFixed(1)} at the start, ${trend.recent.toFixed(1)} at the end. ${words}.`
        : `${measure.label}: too few readings to compare.`}>
      <View style={styles.head}>
        <View style={styles.name}>
          <View style={[styles.dot, { backgroundColor: color }]} />
          <Text style={styles.label} numberOfLines={1}>{measure.label}</Text>
        </View>
        {trend ? (
          <Text style={styles.figures}>
            {trend.earlier.toFixed(1)} → {trend.recent.toFixed(1)}
            <Text style={styles.words}>  {words}</Text>
          </Text>
        ) : (
          <Text style={styles.words}>too few readings</Text>
        )}
      </View>

      <View onLayout={e => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 && (
          <Svg width={width} height={H}>
            {baseline != null && (
              <Rect x={pos(baseline - half)} y={cy - 9} width={pos(baseline + half) - pos(baseline - half)} height={18} fill={th.colors.raised} />
            )}
            <Line x1={inset} y1={cy} x2={width - inset} y2={cy} stroke={th.colors.lineStrong} strokeWidth={1} />
            {trend && Math.abs(b - a) > 16 && (
              <>
                <Line x1={a + dir * 6} y1={cy} x2={b - dir * 10} y2={cy} stroke={color} strokeWidth={2.4} />
                <Path d={`M${b - dir * 6},${cy} l${-dir * 6},-4 v8 z`} fill={color} />
              </>
            )}
            {trend && (
              <>
                <Circle cx={a} cy={cy} r={5} fill={th.colors.surface} stroke={color} strokeWidth={2} />
                <Circle cx={b} cy={cy} r={5.5} fill={color} />
              </>
            )}
          </Svg>
        )}
      </View>
    </View>
  );
}

/** What the marks mean, drawn with the same marks. */
export function NumberLineKey({ windowDays }: { windowDays: number }) {
  const styles = useStyles();
  const th = useTheme();
  const dayWord = windowDays === 1 ? 'day' : `${windowDays} days`;
  const first = windowDays > 0 ? `First ${dayWord}` : 'Start';
  const last = windowDays > 0 ? `Last ${dayWord}` : 'End';
  return (
    <View style={styles.key}>
      <View style={styles.keyItem}>
        <Svg width={12} height={12}><Circle cx={6} cy={6} r={4.2} fill={th.colors.surface} stroke={th.colors.ink} strokeWidth={1.8} /></Svg>
        <Text style={styles.keyText}>{first}</Text>
      </View>
      <View style={styles.keyItem}>
        <Svg width={12} height={12}><Circle cx={6} cy={6} r={5} fill={th.colors.ink} /></Svg>
        <Text style={styles.keyText}>{last}</Text>
      </View>
      <View style={styles.keyItem}>
        <View style={styles.keyBand} />
        <Text style={styles.keyText}>Typical for you</Text>
      </View>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  wrap: { gap: 4, paddingVertical: 8 },
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  dot: { width: 9, height: 9, borderRadius: RADIUS.pill },
  label: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, flexShrink: 1 },
  figures: { fontSize: th.fs(14), fontWeight: '700', color: th.colors.ink, fontVariant: ['tabular-nums'] },
  words: { fontSize: th.fs(13), fontWeight: '400', color: th.colors.inkMuted },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 6, marginTop: 6 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyText: { fontSize: th.fs(13), color: th.colors.inkMuted },
  keyBand: { width: 20, height: 12, backgroundColor: th.colors.raised },
}));
