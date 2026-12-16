import { brandTint } from '@/constants/brand';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import DomainSlider from '@/components/checkin/domain-slider';
import { useAuth } from '@/contexts/auth-context';
import { trackCheckInCompleted } from '@/lib/analytics';
import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import { DOMAIN_COPY } from '@/lib/domains';
import { submit } from '@/lib/offline/outbox';
import { CheckIn, DomainType } from '@/lib/supabase';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { formatTime, type TimeFormat } from '@/lib/time-format';
import type { Theme } from '@/theme/theme';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface CheckInFormProps {
  checkIn: CheckIn;
  activeDomains: DomainType[];
  baselines: Record<DomainType, number>;
  completedCount: number;
  totalCount: number;
  onComplete: () => void;
  /** Pre-fill sliders with existing values (edit mode). */
  initialValues?: Partial<Record<DomainType, number>>;
  /** Pre-fill notes field (edit mode). */
  initialNotes?: string;
  /** Override the submit button label. Defaults to "Done". */
  submitButtonText?: string;
  /** If provided, called with the just-saved CheckIn instead of showing the internal confirmation screen. */
  onCompleted?: (completedCheckIn: CheckIn) => void;
  /** When true, the title reads "Quick mind check-in" instead of "Mind check-in". */
  quickCheckInMode?: boolean;
  /** The user's clock preference, for the scheduled time under the title. */
  timeFormat?: TimeFormat;
}

/** "Wednesday 2 December · 9:10 am": which check-in this is, in plain words. */
function describeSlot(scheduledAt: string | undefined, timeFormat: TimeFormat): string {
  const at = scheduledAt ? new Date(scheduledAt) : new Date();
  if (Number.isNaN(at.getTime())) return '';
  const day = at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return scheduledAt ? `${day} · ${formatTime(scheduledAt, timeFormat)}` : day;
}

// Ported from the web app's CheckInForm.tsx — same props, same save shape
// (a plain `check_ins` update, no new columns), same confirmation screen.
export default function CheckInForm({
  checkIn,
  activeDomains,
  baselines,
  completedCount,
  totalCount,
  onComplete,
  initialValues,
  initialNotes,
  submitButtonText,
  onCompleted,
  quickCheckInMode = false,
  timeFormat = '12hr',
}: CheckInFormProps) {
  const th = useTheme();
  const { user } = useAuth();
  const { active: comfortActive } = useComfort();
  const styles = useStyles(comfortActive);
  const accent = useAccent();
  // Sliders live inside this ScrollView. A horizontal drag that starts with
  // any vertical component gets claimed by the scroll, which is what made the
  // sliders feel sticky — worst on the last domain, where there is the most
  // scroll travel left to compete for. Locked while a slider is being dragged.
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [values, setValues] = useState<Record<DomainType, number>>(
    // Resting position is the domain's own baseline, not a flat 5, so a
    // typical day can be submitted without touching anything and still record
    // "typical for me". initialValues wins when an existing check-in is being
    // reopened. Falls back to the scale midpoint before a baseline exists.
    activeDomains.reduce(
      (acc, domain) => ({ ...acc, [domain]: initialValues?.[domain] ?? Math.round(baselines[domain] ?? 5) }),
      {} as Record<DomainType, number>,
    ),
  );
  const [notes, setNotes] = useState(initialNotes ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [doneCount, setDoneCount] = useState(0);
  const [savedOffline, setSavedOffline] = useState(false);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updateData: Partial<CheckIn> = {
        status: 'completed',
        completed_at: new Date().toISOString(),
        notes: notes || undefined,
        ...values,
      };
      // Through the outbox: sent now if the server can be reached, kept on the
      // phone and sent later if not. Only "the server said no" is an error
      // here — PostgREST returns those rather than throwing, which is how a
      // rejected write once fell through to the "Logged" tick.
      const result = await submit(user.id, 'checkIn.complete', {
        checkInId: checkIn.id,
        completedAt: updateData.completed_at!,
        notes: updateData.notes,
        values,
      });
      if (result.status === 'rejected') {
        console.error('[CheckInForm] save rejected:', result.error);
        setSaveError("Couldn't save that. Try again.");
        setSaving(false);
        return;
      }
      trackCheckInCompleted(activeDomains.length);

      if (onCompleted) {
        onCompleted({ ...checkIn, ...updateData });
      } else {
        setDoneCount(completedCount + 1);
        setSavedOffline(result.status === 'queued');
        setShowConfirmation(true);
        setTimeout(() => onComplete(), result.status === 'queued' ? 2500 : 1500);
      }
    } catch (e) {
      console.error('[CheckInForm] save threw:', e);
      setSaveError("Couldn't save that. Try again.");
      setSaving(false);
    }
  };

  if (showConfirmation) {
    return (
      <View style={styles.confirmationRoot}>
        <View style={styles.confirmationIcon}>
          <Svg width={16} height={16} viewBox="0 0 16 16" fill="none">
            <Path d="M3 8l3.5 3.5L13 5" stroke={comfortActive ? accent.quiet.text : accent.text} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </View>
        <Text style={styles.confirmationLogged}>Logged</Text>
        <Text style={styles.confirmationCount}>
          {doneCount} of {totalCount} done today
        </Text>
        {savedOffline && (
          <Text style={styles.confirmationCount}>Saved on this phone. It will sync when you’re back online.</Text>
        )}
      </View>
    );
  }

  return (
    // 'padding' on Android too — see auth-screen.tsx.
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {/* A plain page: title, one row per domain split by hairlines, a note,
          one action. It used to be a navy card (a surface used nowhere else)
          under an uppercase eyebrow, with the note in a second, darker card. */}
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={scrollEnabled}>
        <View style={styles.header}>
          <Text style={styles.title}>{quickCheckInMode ? 'Quick mind check-in' : 'Mind check-in'}</Text>
          <Text style={styles.meta}>{describeSlot(quickCheckInMode ? undefined : checkIn.scheduled_at, timeFormat)}</Text>
        </View>

        <View style={styles.rows}>
          {activeDomains.map(domain => (
            <View key={domain} style={styles.row}>
              <DomainSlider
                onSlidingStart={() => setScrollEnabled(false)}
                onSlidingComplete={() => setScrollEnabled(true)}
                domain={domain}
                label={DOMAIN_COPY[domain].label}
                value={values[domain]}
                baseline={baselines[domain]}
                onChange={value => setValues({ ...values, [domain]: value })}
                color={th.dataColor(domain)}
              />
            </View>
          ))}
        </View>

        <View style={styles.notesBox}>
          <TextInput
            value={notes}
            onChangeText={text => setNotes(text.slice(0, 200))}
            placeholder="Note (optional)"
            placeholderTextColor={th.colors.inkMuted}
            accessibilityLabel="Note, optional"
            multiline
            maxLength={200}
            style={styles.notesInput}
          />
          {notes.length > 0 && (
            <Text style={[styles.notesCount, notes.length > 180 && styles.notesCountWarn]}>{notes.length} / 200</Text>
          )}
        </View>

        {saveError && <Text style={styles.saveError}>{saveError}</Text>}

        <Pressable onPress={handleSave} disabled={saving} style={({ pressed }) => pressed && !saving && styles.pressed}>
          <View style={[styles.submitButton, saving && styles.submitButtonDisabled]}>
            {saving ? <ActivityIndicator color={th.colors.inkMuted} /> : <Text style={styles.submitButtonText}>{saveError ? 'Try again' : (submitButtonText ?? 'Save')}</Text>}
          </View>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const useStyles = makeComfortStyles(makeStyles);

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: th.colors.ground },
  saveError: { fontSize: t.fs(13), color: th.colors.danger, marginBottom: 12, lineHeight: 19 },
  content: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 96 },
  header: { gap: 2, marginBottom: 12 },
  title: { fontSize: t.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  meta: { fontSize: t.fs(13), color: th.colors.inkMuted },
  rows: { marginBottom: 20 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: th.colors.lineStrong, paddingTop: 16, paddingBottom: 14 },
  notesBox: { borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  notesInput: { color: th.colors.ink, fontSize: t.fs(15), minHeight: 22, textAlignVertical: 'top', padding: 0 },
  notesCount: { fontSize: t.fs(12), color: th.colors.inkMuted, textAlign: 'right', marginTop: 8 },
  notesCountWarn: { color: th.colors.ink, fontWeight: '600' },
  submitButton: { padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: t.accent, alignItems: 'center' },
  submitButtonDisabled: { backgroundColor: th.colors.raised },
  submitButtonText: { color: t.accentOn, fontSize: t.fs(15), fontWeight: '600' },
  pressed: { opacity: 0.85 },
  confirmationRoot: { flex: 1, backgroundColor: th.colors.ground, alignItems: 'center', justifyContent: 'center' },
  confirmationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: brandTint(b.fillAlt, 0.15),
    borderWidth: 1,
    borderColor: brandTint(b.fillAlt, 0.3),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  confirmationLogged: { fontSize: t.fs(15), color: th.colors.inkMuted, marginBottom: 6 },
  confirmationCount: { fontSize: t.fs(13), color: th.colors.inkMuted },
  });
}
