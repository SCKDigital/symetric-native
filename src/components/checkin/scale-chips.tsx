import { Pressable, Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';

/**
 * The 1–10 answer to a check-in question: ten chips in two rows of five.
 *
 * The design system's ScaleChips. The selected chip changes shape as well as
 * colour, so the state never rests on colour alone. The person's typical
 * value carries a small dot underneath, which stays when another number is
 * picked. Chips are never tinted by the domain's colour and never brighten
 * with the value: a higher number is not a verdict.
 */
interface ScaleChipsProps {
  value: number;
  onChange: (value: number) => void;
  /** The person's baseline for this domain, rounded. Omitted before one exists. */
  typical?: number;
  low?: string | null;
  high?: string;
  /** Read out with each chip: "Anxiety, 4 of 10". */
  label: string;
}

const ROWS = [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]];

export default function ScaleChips({ value, onChange, typical, low, high, label }: ScaleChipsProps) {
  const styles = useStyles();
  return (
    <View>
      <View style={styles.rows}>
        {ROWS.map(row => (
          <View key={row[0]} style={styles.row}>
            {row.map(n => {
              const selected = n === value;
              const isTypical = n === typical;
              return (
                <View key={n} style={styles.cell}>
                  <Pressable
                    onPress={() => onChange(n)}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${label}, ${n} of 10${isTypical ? ', typical for you' : ''}`}
                    style={({ pressed }) => [styles.chip, selected && styles.chipOn, pressed && !selected && styles.chipPressed]}>
                    <Text style={selected ? styles.figureOn : styles.figure} maxFontSizeMultiplier={1.4}>{n}</Text>
                  </Pressable>
                  <View style={[styles.typicalDot, !isTypical && styles.typicalDotHidden]} />
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {(low || high) && (
        <View style={styles.anchors}>
          <Text style={styles.anchor}>{low ?? ''}</Text>
          <Text style={[styles.anchor, styles.anchorHigh]}>{high ?? ''}</Text>
        </View>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => {
  // Comfort mode's chips are taller as well as larger in type (52px).
  const height = th.typeScale > 1 ? 52 : SIZE.control;
  return {
    rows: { gap: 4 },
    row: { flexDirection: 'row', gap: SIZE.gap },
    cell: { flex: 1, alignItems: 'center' },
    chip: {
      alignSelf: 'stretch',
      height,
      borderRadius: RADIUS.chip,
      backgroundColor: th.colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: th.colors.brand, borderRadius: RADIUS.chipOn },
    chipPressed: { opacity: 0.75 },
    figure: {
      fontSize: th.fs(TYPE.chip.fontSize), lineHeight: th.fs(TYPE.chip.lineHeight), fontWeight: '600',
      color: th.colors.ink, fontVariant: ['tabular-nums'],
    },
    figureOn: {
      fontSize: th.fs(TYPE.chip.fontSize), lineHeight: th.fs(TYPE.chip.lineHeight), fontWeight: '600',
      color: th.colors.onBrand, fontVariant: ['tabular-nums'],
    },
    // Always laid out, so a row does not change height when the dot is on it.
    typicalDot: { width: 4, height: 4, borderRadius: 2, marginTop: 3, backgroundColor: th.colors.inkMuted },
    typicalDotHidden: { opacity: 0 },
    anchors: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 6 },
    anchor: { flex: 1, fontSize: th.fs(12.5), lineHeight: th.fs(16), color: th.colors.inkMuted },
    anchorHigh: { textAlign: 'right' },
  };
});
