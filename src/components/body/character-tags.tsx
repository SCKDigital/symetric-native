import { Pressable, Text, View } from 'react-native';
import { brandTint } from '@/constants/brand';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

interface Props {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

/**
 * Descriptive, non-scored multi-select chips — same tap-to-toggle pill
 * treatment as EventSitePicker's site chips. No limit on selections, nothing
 * required. Never render an interpretation of the selection here — this is
 * plain descriptive context, not a screening tool. Ported from the web
 * app's CharacterTags.tsx.
 */
export default function CharacterTags({ options, selected, onChange }: Props) {
  const styles = useStyles();
  const toggle = (tag: string) => {
    onChange(selected.includes(tag) ? selected.filter(t => t !== tag) : [...selected, tag]);
  };

  return (
    <View style={styles.root}>
      <Text style={styles.label}>What did it feel like? (optional)</Text>
      <View style={styles.row}>
        {options.map(tag => {
          const active = selected.includes(tag);
          return (
            <Pressable key={tag} onPress={() => toggle(tag)} style={[styles.chip, active && styles.chipActive]}>
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{tag}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { marginTop: 10, paddingLeft: 12, borderLeftWidth: 2, borderLeftColor: th.colors.lineStrong },
  label: { fontSize: 12, color: th.colors.inkMuted, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingVertical: 7, paddingHorizontal: 11, minHeight: 32, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: th.colors.lineStrong, backgroundColor: th.colors.ground, justifyContent: 'center' },
  chipActive: { borderWidth: 1.5, borderColor: b.textSoft, backgroundColor: brandTint(b.textSoft, 0.15) },
  chipText: { fontSize: 12.5, color: th.colors.inkMuted },
  chipTextActive: { color: b.textSoft, fontWeight: '600' },
}));
