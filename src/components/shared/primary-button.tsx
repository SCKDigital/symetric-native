import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';

/**
 * The one primary action on a screen: a pill in the brand colour, labelled
 * with a verb that says what happens.
 *
 * The design system's Button, primary kind. `large` is the 56px action at the
 * bottom of a check-in or sheet, full width, within thumb reach; the default
 * is 48px.
 *
 * Pressed, the fill steps to `brand-press` and the pill squares off: shape
 * carries the state as well as colour. Disabled keeps the button on screen in
 * the `raised` colour, so the screen can say why beside it. Saving keeps the
 * button and swaps in a spinner with a present-tense label.
 */
interface PrimaryButtonProps {
  label: string;
  onPress: () => void;
  large?: boolean;
  disabled?: boolean;
  /** Shows a spinner and `savingLabel`, and ignores presses. */
  saving?: boolean;
  savingLabel?: string;
  accessibilityHint?: string;
}

export default function PrimaryButton({ label, onPress, large, disabled, saving, savingLabel = 'Saving', accessibilityHint }: PrimaryButtonProps) {
  const styles = useStyles();
  const inert = disabled || saving;
  return (
    <Pressable
      onPress={inert ? undefined : onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!saving }}
      accessibilityLabel={saving ? savingLabel : label}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        large && styles.large,
        pressed && !inert && styles.pressed,
        inert && styles.inert,
      ]}>
      {saving ? (
        <View style={styles.savingRow}>
          <ActivityIndicator size="small" color={styles.labelInert.color} />
          <Text style={styles.labelInert}>{savingLabel}</Text>
        </View>
      ) : (
        <Text style={disabled ? styles.labelInert : styles.label}>{label}</Text>
      )}
    </Pressable>
  );
}

const useStyles = makeThemeStyles(th => ({
  button: {
    minHeight: SIZE.control,
    paddingHorizontal: 20,
    borderRadius: RADIUS.pill,
    backgroundColor: th.colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minHeight: SIZE.controlLg, alignSelf: 'stretch' },
  pressed: { backgroundColor: th.colors.brandPress, borderRadius: RADIUS.field },
  inert: { backgroundColor: th.colors.raised },
  label: { fontSize: th.fs(TYPE.button.fontSize), lineHeight: th.fs(TYPE.button.lineHeight), fontWeight: '700', color: th.colors.onBrand },
  labelInert: { fontSize: th.fs(TYPE.button.fontSize), lineHeight: th.fs(TYPE.button.lineHeight), fontWeight: '700', color: th.colors.inkMuted },
  savingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
