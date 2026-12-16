import { Text, View } from 'react-native';

import { ChoiceChip } from '@/components/shared/choice-chip';
import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface Props {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
}

/**
 * Descriptive, non-scored words for how something felt. Any number can be
 * picked and none is required. Never render an interpretation of the
 * selection here: this is plain descriptive context, not a screening tool.
 *
 * It belongs to the question above it, which it shows by sitting in a
 * `raised` box under that question. (It used to be marked with a bar down its
 * left edge; the design system does not use left-border blocks.)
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
        {options.map(tag => (
          <ChoiceChip key={tag} label={tag} selected={selected.includes(tag)} onPress={() => toggle(tag)} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { marginTop: 12, padding: 14, borderRadius: RADIUS.field, borderWidth: 1, borderColor: th.colors.line, gap: 10 },
  label: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap },
}));
