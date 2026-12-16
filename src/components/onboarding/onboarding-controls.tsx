import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { brandTint } from '@/constants/brand';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

// Shared across all three consent steps — the web app defines an identical
// Checkbox component three times (one per step file); consolidated here
// since there's no behavioral reason to keep it duplicated.

export function OnboardingCheckbox({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      style={[styles.checkboxRow, checked ? styles.checkboxRowChecked : styles.checkboxRowUnchecked]}>
      <View style={[styles.checkboxBox, checked && styles.checkboxBoxChecked]}>
        {checked && (
          <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
            <Path d="M2 6l2.5 2.5L10 3.5" stroke={th.colors.onBrand} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
      </View>
      {typeof children === 'string' ? <Text style={styles.checkboxLabel}>{children}</Text> : <View style={styles.checkboxContent}>{children}</View>}
    </Pressable>
  );
}

export function YesNoToggle({ value, onChange }: { value: boolean; onChange: (yes: boolean) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.yesNoRow}>
      {([
        { label: 'Yes', val: true },
        { label: 'No', val: false },
      ] as const).map(({ label, val }) => (
        <Pressable
          key={label}
          onPress={() => onChange(val)}
          style={[styles.yesNoButton, value === val ? styles.yesNoButtonActive : styles.yesNoButtonInactive]}>
          <Text style={[styles.yesNoLabel, value === val && styles.yesNoLabelActive]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function OnboardingPrimaryButton({
  label,
  loadingLabel,
  onPress,
  disabled,
  loading,
}: {
  label: string;
  loadingLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
}) {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const inactive = disabled || loading;
  return (
    <Pressable onPress={onPress} disabled={inactive} style={styles.primaryButtonWrap}>
      {inactive ? (
        <View style={[styles.primaryButton, styles.primaryButtonDisabled]}>
          {loading ? <ActivityIndicator color={th.colors.inkMuted} /> : <Text style={styles.primaryButtonTextDisabled}>{label}</Text>}
        </View>
      ) : (
        <View style={[styles.primaryButton, { backgroundColor: accent.fill }]}>
          <Text style={styles.primaryButtonText}>{loading ? (loadingLabel ?? label) : label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function OnboardingBackButton({ onPress, disabled }: { onPress: () => void; disabled?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} disabled={disabled} style={styles.backButton}>
      <Text style={styles.backButtonText}>Back</Text>
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  checkboxRow: {
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkboxRowChecked: { borderColor: brandTint(b.fillAlt, 0.5), backgroundColor: brandTint(b.fillAlt, 0.1) },
  checkboxRowUnchecked: { borderColor: th.colors.line, backgroundColor: th.colors.surface },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: th.colors.lineStrong,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxBoxChecked: { borderColor: b.text, backgroundColor: b.fill },
  checkboxLabel: { flex: 1, fontSize: 14, color: th.colors.ink, lineHeight: 21 },
  checkboxContent: { flex: 1 },

  yesNoRow: { flexDirection: 'row', gap: 10 },
  yesNoButton: { flex: 1, padding: 12, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', borderWidth: 1, alignItems: 'center' },
  yesNoButtonActive: { borderColor: brandTint(b.fillAlt, 0.5), backgroundColor: brandTint(b.fillAlt, 0.1) },
  yesNoButtonInactive: { borderColor: th.colors.line, backgroundColor: th.colors.surface },
  yesNoLabel: { fontSize: 14, fontWeight: '500', color: th.colors.inkMuted },
  yesNoLabelActive: { color: th.colors.ink },

  primaryButtonWrap: {},
  primaryButton: { padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center' },
  primaryButtonDisabled: { backgroundColor: th.colors.raised },
  primaryButtonText: { color: b.onFill, fontSize: 15, fontWeight: '600' },
  primaryButtonTextDisabled: { color: th.colors.inkMuted, fontSize: 15, fontWeight: '600' },

  backButton: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', borderWidth: 1, borderColor: th.colors.line },
  backButtonText: { color: th.colors.inkMuted, fontSize: 14 },
}));
