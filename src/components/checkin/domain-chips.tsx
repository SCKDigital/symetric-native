import { Text, View } from 'react-native';

import ScaleChips from '@/components/checkin/scale-chips';
import { makeThemeStyles } from '@/lib/accent-styles';

/**
 * One measurement answered by tapping a number: the tap-only counterpart of
 * DomainSlider, for a form that asks several things on one screen (now only
 * the bonus mind check-in sheet on Today). The scheduled mind check-in and
 * both body check-ins use one question per card instead (QuestionCards in
 * numbers-check-in.tsx); brand-decisions.md ("Check-in") turned down the
 * ten-chips-per-domain screen for those.
 *
 * Takes the same props as DomainSlider where they overlap, so a form can
 * render either from one set of values.
 */
interface DomainChipsProps {
  label: string;
  hint?: string;
  value: number;
  /** The person's typical value, marked under its chip. */
  baseline?: number;
  onChange: (value: number) => void;
  /** The measurement's data colour, shown as a dot beside its name. */
  color?: string;
  lowLabel?: string | null;
  highLabel?: string;
  note?: string;
}

export default function DomainChips({ label, hint, value, baseline, onChange, color, lowLabel, highLabel, note }: DomainChipsProps) {
  const styles = useStyles();
  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        {color && <View style={[styles.swatch, { backgroundColor: color }]} />}
        <View style={styles.headerLabels}>
          <Text style={styles.label}>{label}</Text>
          {hint && <Text style={styles.hint}>{hint}</Text>}
        </View>
      </View>
      <ScaleChips
        value={value}
        onChange={onChange}
        typical={baseline == null ? undefined : Math.round(baseline)}
        low={lowLabel}
        high={highLabel}
        label={label}
      />
      {note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  swatch: { width: 9, height: 9, borderRadius: 4.5, marginTop: 7 },
  headerLabels: { flex: 1 },
  label: { fontSize: th.fs(16), lineHeight: th.fs(22), color: th.colors.ink, fontWeight: '600' },
  hint: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 2, lineHeight: th.fs(18) },
  note: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
}));
