import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * A word you can pick: a description tag, a body site, a date shortcut, one
 * side of a two-way switch.
 *
 * Follows the design system's rules for anything tappable. It is never under
 * 44px tall. Selected, it fills with the brand colour AND rounds further, so
 * the state does not rest on colour alone. It is never tinted by a data
 * colour: that would make a choice look like a measurement.
 *
 * `role` says how a screen reader announces it: 'checkbox' where several can
 * be on at once, 'radio' where picking one clears the others.
 */
interface ChoiceChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  role?: 'checkbox' | 'radio';
  accessibilityLabel?: string;
  disabled?: boolean;
  /** Layout only (width, flex), never colour or radius. */
  style?: StyleProp<ViewStyle>;
}

export function ChoiceChip({ label, selected, onPress, role = 'checkbox', accessibilityLabel, disabled, style }: ChoiceChipProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole={role}
      accessibilityState={role === 'radio' ? { selected, disabled: !!disabled } : { checked: selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.chip, style, selected && styles.chipOn, pressed && !selected && styles.pressed, disabled && styles.disabled]}>
      <Text style={selected ? styles.textOn : styles.text}>{label}</Text>
    </Pressable>
  );
}

/**
 * Something already chosen, shown so it can be taken away again: "Left knee".
 * The whole chip is the button, so the target is the chip and not a small ✕.
 */
export function RemovableChip({ label, detail, onRemove, removeLabel }: {
  label: string;
  /** A quieter second word after the label: "front", "back". */
  detail?: string;
  onRemove: () => void;
  removeLabel: string;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onRemove}
      accessibilityRole="button"
      accessibilityLabel={removeLabel}
      style={({ pressed }) => [styles.removable, pressed && styles.pressed]}>
      <Text style={styles.removableText}>
        {label}
        {detail ? <Text style={styles.removableDetail}>  {detail}</Text> : null}
      </Text>
      <Text style={styles.removableX}>✕</Text>
    </Pressable>
  );
}

const useStyles = makeThemeStyles(th => ({
  chip: {
    minHeight: SIZE.target,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.chip,
    backgroundColor: th.colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: th.colors.brand, borderRadius: RADIUS.chipOn },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.5 },
  text: { fontSize: th.fs(14), lineHeight: th.fs(19), fontWeight: '500', color: th.colors.ink },
  textOn: { fontSize: th.fs(14), lineHeight: th.fs(19), fontWeight: '600', color: th.colors.onBrand },
  removable: {
    minHeight: SIZE.target,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 12,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: th.colors.lineStrong,
  },
  removableText: { fontSize: th.fs(14), lineHeight: th.fs(19), fontWeight: '600', color: th.colors.ink },
  removableDetail: { fontWeight: '400', color: th.colors.inkMuted },
  removableX: { fontSize: th.fs(13), color: th.colors.inkMuted },
}));
