import { useEffect } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ModalKeyboardView } from '@/components/shared/modal-keyboard-view';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

// Ports of the web SettingsScreen.tsx's own layout primitives — the grouped
// card, its labelled sections, and the icon + label + subtitle + accessory row
// they contain. Native Settings had none of this: it was a marker FlatList
// with a few hand-rolled toggle rows bolted to its footer, which is why the
// two screens looked nothing alike even where they offered the same control.

export function SectionLabel({ children, danger }: { children: React.ReactNode; danger?: boolean }) {
  const styles = useStyles();
  return <Text style={[styles.sectionLabel, danger && styles.sectionLabelDanger]}>{String(children).toUpperCase()}</Text>;
}

export function SectionCard({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.sectionCard}>{children}</View>;
}

export function RowDivider() {
  const styles = useStyles();
  return <View style={styles.divider} />;
}

export function ChevronRight({ color: colorProp }: { color?: string }) {
  const th = useTheme();
  const color = colorProp ?? th.colors.inkMuted;
  return (
    <Svg width={14} height={14} viewBox="0 0 14 14" fill="none">
      <Path d="M5 2l5 5-5 5" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** The app's switch, in one place. Lifted out of settings.tsx once the Today
 *  setup sheets needed the same control — a second hand-styled Switch would
 *  have drifted from this one within a release. */
export function Toggle({ value, onValueChange, disabled }: {
  value: boolean; onValueChange: (v: boolean) => void; disabled?: boolean;
}) {
  const accent = useAccent();
  const th = useTheme();
  return (
    <Switch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      trackColor={{ true: accent.fillAlt, false: th.colors.lineStrong }}
      thumbColor={value ? th.colors.onBrand : th.colors.surface}
      // react-native-web ignores thumbColor while the switch is on and paints
      // its own default teal (#009688), which put a green "on = good" knob on
      // every toggle in the web demo. These props are web-only.
      {...(Platform.OS === 'web' ? ({ activeThumbColor: th.colors.onBrand, activeTrackColor: accent.fillAlt } as object) : {})}
    />
  );
}

export function InlineMessage({ type, children }: { type: 'error' | 'info'; children: React.ReactNode }) {
  const styles = useStyles();
  return <Text style={[styles.inlineMessage, type === 'error' && styles.inlineMessageError]}>{children}</Text>;
}

type IconColor = 'indigo' | 'danger' | 'slate';

/** The row's glyph, on its own. Until December 2026 each sat on a tinted
 *  32pt tile; with a clock tile on five rows in a row, the tiles were the
 *  loudest thing on the screen and said nothing the label didn't. `color` is
 *  kept so call sites still mark the danger rows. */
export function RowIcon({ children }: { color: IconColor; children: React.ReactNode }) {
  const styles = useStyles();
  return <View style={styles.rowIcon}>{children}</View>;
}

interface SettingsRowProps {
  icon: React.ReactNode;
  iconColor?: IconColor;
  label: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  danger?: boolean;
}

export function SettingsRow({ icon, iconColor = 'indigo', label, subtitle, right, onPress, danger }: SettingsRowProps) {
  const styles = useStyles();
  const inner = (
    <View style={styles.row}>
      <RowIcon color={danger ? 'danger' : iconColor}>{icon}</RowIcon>
      <View style={styles.rowText}>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.rowRight}>{right}</View> : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressed}>
        {inner}
      </Pressable>
    );
  }
  return inner;
}

/** The "Edit ›" accessory the web rows use on the right-hand side. */
export function RowValue({ children, danger }: { children: React.ReactNode; danger?: boolean }) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <>
      <Text style={styles.rowValue}>{children}</Text>
      <ChevronRight color={danger ? th.colors.danger : undefined} />
    </>
  );
}

/** Transient confirmation/failure message. The web version is fixed above the
 *  tab bar; here it sits in the same place via absolute positioning. */
export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  const styles = useStyles();
  useEffect(() => {
    const t = setTimeout(onDone, 2500);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <View style={styles.toast} pointerEvents="none">
      <Text style={styles.toastText}>{message}</Text>
    </View>
  );
}

/**
 * The bottom sheet every Settings sheet sits in. The web app builds these
 * from a fixed backdrop plus a drag handle (useDragToDismiss); RN gets the
 * same shape from a transparent Modal, with tap-outside to dismiss standing
 * in for the drag — the handle is kept as an affordance so the sheets still
 * read the same way.
 */
export function SheetShell({ title, description, onClose, children }: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <ModalKeyboardView style={styles.sheetRoot}>
        <Pressable style={styles.sheetBackdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={styles.sheetTitle}>{title}</Text>
            {description ? <Text style={styles.sheetDescription}>{description}</Text> : null}
            {children}
          </ScrollView>
        </View>
      </ModalKeyboardView>
    </Modal>
  );
}

/** The filled action button at the foot of a sheet. */
export function SheetButton({ label, onPress, disabled, danger }: {
  label: string; onPress: () => void; disabled?: boolean; danger?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.sheetButton,
        danger && styles.sheetButtonDanger,
        disabled && styles.sheetButtonDisabled,
        pressed && !disabled && styles.pressed,
      ]}>
      <Text style={[styles.sheetButtonText, disabled && styles.sheetButtonTextDisabled]}>{label}</Text>
    </Pressable>
  );
}

export function SheetCancel({ onPress, label = 'Cancel' }: { onPress: () => void; label?: string }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button">
      <Text style={styles.sheetCancel}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  pressed: { opacity: 0.7 },

  sectionLabel: {
    fontSize: 13, fontWeight: '600', color: th.colors.inkMuted,
    letterSpacing: 0.9, paddingTop: 20, paddingBottom: 8, paddingHorizontal: 4,
  },
  sectionLabelDanger: { color: th.colors.danger },

  sectionCard: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
    borderRadius: RADIUS.tile, overflow: 'hidden', marginBottom: 10,
  },
  divider: { height: 1, backgroundColor: th.colors.raised, marginHorizontal: 16 },

  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  rowIcon: { width: 22, alignItems: 'center', justifyContent: 'center', flexShrink: 0, opacity: 0.8 },
  rowText: { flex: 1, minWidth: 0 },
  rowLabel: { fontSize: 15, fontWeight: '500', color: th.colors.ink },
  rowLabelDanger: { color: th.colors.danger },
  rowSubtitle: { fontSize: 13, color: th.colors.inkMuted, marginTop: 2, lineHeight: 18 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  rowValue: { fontSize: 14, color: th.colors.inkMuted },

  inlineMessage: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 20, marginTop: 8 },
  inlineMessageError: { color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden' },

  toast: {
    position: 'absolute', bottom: 100, alignSelf: 'center',
    backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.lineStrong,
    borderRadius: RADIUS.pill, paddingVertical: 10, paddingHorizontal: 16,
  },
  toastText: { fontSize: 13, color: th.colors.ink },

  sheetRoot: { flex: 1, justifyContent: 'flex-end' },
  sheetBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.65)' },
  sheet: {
    backgroundColor: th.colors.surface, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card,
    paddingTop: 12, paddingHorizontal: 24, paddingBottom: 48, maxHeight: '85%',
  },
  sheetHandle: { width: 36, height: 4, borderRadius: 2, backgroundColor: th.colors.raised, alignSelf: 'center', marginBottom: 24 },
  sheetTitle: { fontSize: 16, fontWeight: '600', color: th.colors.ink, marginBottom: 6 },
  sheetDescription: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 20, marginBottom: 20 },

  sheetButton: { marginTop: 8, paddingVertical: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: b.fill, alignItems: 'center' },
  sheetButtonDanger: { backgroundColor: th.colors.danger },
  sheetButtonDisabled: { backgroundColor: th.colors.raised },
  sheetButtonText: { fontSize: 15, fontWeight: '600', color: b.onFill },
  sheetButtonTextDisabled: { color: th.colors.inkMuted },
  sheetCancel: { fontSize: 14, color: th.colors.inkMuted, textAlign: 'center', paddingTop: 14 },
}));
