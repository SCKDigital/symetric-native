import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { ChoiceChip } from '@/components/shared/choice-chip';
import { useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import PrimaryButton from '@/components/shared/primary-button';
import { useAuth } from '@/contexts/auth-context';
import { makeThemeStyles } from '@/lib/accent-styles';
import { BREAK_CHOICES, breakEndSentence, endBreak, isOnBreak, startBreak, type BreakLength } from '@/lib/break';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * Take a break, in three pieces (the design system's Break component):
 *
 * - `TakeABreakLink`, the quiet text action on Today and in Settings;
 * - `BreakSheet`, four lengths and "Pause reminders";
 * - `OnBreakCard`, what Today shows while a break is on, with a way to end it.
 *
 * Nothing here counts days, and ending a break says nothing about how long it
 * was. See lib/break.ts for what a break does.
 */

export function BreakSheet({ visible, onClose, onChanged }: { visible: boolean; onClose: () => void; onChanged?: () => void }) {
  const styles = useStyles();
  const paddingTop = useModalTopPadding(28);
  const { user, profile, refreshProfile } = useAuth();
  const [length, setLength] = useState<BreakLength>(7);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pause = async () => {
    if (!user || saving) return;
    setSaving(true);
    setError(null);
    const result = await startBreak(user.id, profile, length);
    if (result.error) {
      setError(result.error);
      setSaving(false);
      return;
    }
    await refreshProfile();
    setSaving(false);
    onChanged?.();
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Take a break</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.linkText}>Close</Text>
            </Pressable>
          </View>
          <Text style={styles.lead}>
            Pauses every reminder. No check-ins are scheduled while you’re away, so nothing is missed and nothing counts against you. You can still check in whenever you want to.
          </Text>

          <View style={styles.chips} accessibilityRole="radiogroup">
            {BREAK_CHOICES.map(choice => (
              <ChoiceChip key={choice.label} role="radio" label={choice.label} selected={length === choice.length} onPress={() => setLength(choice.length)} />
            ))}
          </View>

          {error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
          <PrimaryButton large label="Pause reminders" onPress={pause} saving={saving} savingLabel="Pausing" />
          <Text style={styles.foot}>
            {length === null ? 'Reminders stay off until you end the break.' : 'Reminders start again on their own.'} History shows these days as a break, not as missing.
          </Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The text action that opens the sheet. Renders nothing while a break is on. */
export function TakeABreakLink({ onChanged }: { onChanged?: () => void }) {
  const styles = useStyles();
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  if (isOnBreak(profile)) return null;
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        <Text style={styles.linkText}>Take a break</Text>
      </Pressable>
      {open && <BreakSheet visible onClose={() => setOpen(false)} onChanged={onChanged} />}
    </>
  );
}

/** Today, while a break is on. */
export function OnBreakCard({ onChanged }: { onChanged?: () => void }) {
  const styles = useStyles();
  const { user, profile, refreshProfile } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!isOnBreak(profile)) return null;

  const end = async () => {
    if (!user || busy) return;
    setBusy(true);
    setError(null);
    const result = await endBreak(user.id, profile);
    if (result.error) setError(result.error);
    else {
      await refreshProfile();
      onChanged?.();
    }
    setBusy(false);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle} accessibilityRole="header">You’re on a break</Text>
      <Text style={styles.cardBody}>{breakEndSentence(profile)} Nothing is being counted.</Text>
      {error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      <Pressable onPress={end} disabled={busy} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        <Text style={styles.linkText}>{busy ? 'Ending the break' : 'End the break now'}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: 20, paddingBottom: 48, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: th.fs(26), fontWeight: '700', color: th.colors.ink, letterSpacing: -0.2 },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  lead: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap },
  foot: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted },
  error: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.ink, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, padding: 12 },
  link: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  linkText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 4, marginBottom: 24 },
  cardTitle: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  cardBody: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },
  pressed: { opacity: 0.7 },
}));
