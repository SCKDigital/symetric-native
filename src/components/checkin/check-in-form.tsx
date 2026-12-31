import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrimaryButton from '@/components/shared/primary-button';
import Svg, { Path } from 'react-native-svg';

import DomainSlider from '@/components/checkin/domain-slider';
import { useAuth } from '@/contexts/auth-context';
import { trackCheckInCompleted } from '@/lib/analytics';
import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import { DOMAIN_COPY } from '@/lib/domains';
import type { DomainValues } from '@/lib/offline/commands';
import { submit } from '@/lib/offline/outbox';
import { CheckIn, DomainType } from '@/lib/supabase';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { formatTime, type TimeFormat } from '@/lib/time-format';
import type { Theme } from '@/theme/theme';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';
import NumbersCheckIn from '@/components/checkin/numbers-check-in';
import { useCheckInStyle } from '@/lib/check-in-style';
import { SupportNowLink } from '@/components/shared/support-now';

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
  /** Leave without saving: the Close at the top. */
  onClose?: () => void;
  /** Told whether anything has been answered or written that isn't saved
   *  yet, so the screen holding the form can ask before Android's back
   *  button throws it away. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** "Wednesday 2 December, 9:10 am": which check-in this is, in plain words. */
function describeSlot(scheduledAt: string | undefined, timeFormat: TimeFormat): string {
  const at = scheduledAt ? new Date(scheduledAt) : new Date();
  if (Number.isNaN(at.getTime())) return '';
  const day = at.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return scheduledAt ? `${day}, ${formatTime(scheduledAt, timeFormat)}` : day;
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
  onClose,
  onDirtyChange,
}: CheckInFormProps) {
  const th = useTheme();
  const { user } = useAuth();
  const { active: comfortActive } = useComfort();
  const styles = useStyles(comfortActive);
  const accent = useAccent();
  const checkInStyle = useCheckInStyle();
  // Today shows this form in a full-screen Modal (as the body check-in is),
  // so nothing of the app's frame is around it: the status bar and the home
  // indicator are what it has to clear, not the tab bar.
  const insets = useSafeAreaInsets();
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
  const [numbersAnswered, setNumbersAnswered] = useState(0);
  const [slidersTouched, setSlidersTouched] = useState(false);

  const dirty = !showConfirmation
    && (numbersAnswered > 0 || slidersTouched || notes !== (initialNotes ?? ''));
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);

  const handleSave = async (toSave: DomainValues = values) => {
    if (!user) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updateData: Partial<CheckIn> = {
        status: 'completed',
        completed_at: new Date().toISOString(),
        notes: notes || undefined,
        ...toSave,
      };
      // Through the outbox: sent now if the server can be reached, kept on the
      // phone and sent later if not. Only "the server said no" is an error
      // here — PostgREST returns those rather than throwing, which is how a
      // rejected write once fell through to the "Logged" tick.
      const result = await submit(user.id, 'checkIn.complete', {
        checkInId: checkIn.id,
        completedAt: updateData.completed_at!,
        notes: updateData.notes,
        values: toSave,
      });
      if (result.status === 'rejected') {
        console.error('[CheckInForm] save rejected:', result.error);
        setSaveError('That didn’t save. Your answers are still here. Try again.');
        setSaving(false);
        return;
      }
      trackCheckInCompleted(Object.keys(toSave).length);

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
      setSaveError('That didn’t save. Your answers are still here. Try again.');
      setSaving(false);
    }
  };

  if (showConfirmation) {
    return (
      <View style={[styles.confirmationRoot, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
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

  const title = quickCheckInMode ? 'Quick mind check-in' : 'Mind check-in';
  const meta = describeSlot(quickCheckInMode ? undefined : checkIn.scheduled_at, timeFormat);

  // One question at a time, when that is the style chosen in Settings. An
  // edit of a saved check-in stays on sliders: it opens with every value
  // already given, which is what one screen of sliders shows best.
  if (checkInStyle === 'numbers' && !initialValues) {
    return (
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.top}>
        {onClose && (
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
            <Text style={styles.closeText}>Close</Text>
          </Pressable>
        )}
      </View>
      <NumbersCheckIn
        title={title}
        meta={meta}
        domains={activeDomains}
        baselines={baselines}
        notes={notes}
        onNotesChange={setNotes}
        saving={saving}
        saveError={saveError}
        saveLabel={submitButtonText ?? 'Save'}
        onSave={handleSave}
        onAnsweredChange={setNumbersAnswered}
      />
      </View>
    );
  }

  return (
    // 'padding' on Android too — see auth-screen.tsx.
    <View style={[styles.root, { paddingTop: insets.top }]}>
    <View style={styles.top}>
      {onClose && (
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" hitSlop={8} style={styles.close}>
          <Text style={styles.closeText}>Close</Text>
        </Pressable>
      )}
    </View>
    <KeyboardAvoidingView style={styles.root} behavior="padding">
      {/* A plain page: title, one row per domain split by hairlines, a note,
          one action. It used to be a navy card (a surface used nowhere else)
          under an uppercase eyebrow, with the note in a second, darker card. */}
      <ScrollView contentContainerStyle={styles.content} scrollEnabled={scrollEnabled}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{meta}</Text>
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
                onChange={value => { setSlidersTouched(true); setValues({ ...values, [domain]: value }); }}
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

        <View style={styles.foot}>
          <SupportNowLink />
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: 8 + insets.bottom }]}>
        <PrimaryButton large label={saveError ? 'Try again' : (submitButtonText ?? 'Save')} onPress={() => handleSave()} saving={saving} />
      </View>
    </KeyboardAvoidingView>
    </View>
  );
}

const useStyles = makeComfortStyles(makeStyles);

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: th.colors.ground },
  saveError: { fontSize: t.fs(13), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12, lineHeight: 19 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  top: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 20, paddingTop: 4, minHeight: 44 },
  close: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: t.fs(15), fontWeight: '600', color: th.colors.link },
  // paddingBottom is set inline: 8 plus the home-indicator inset.
  footer: { borderTopWidth: 1, borderTopColor: th.colors.line, paddingHorizontal: 20, paddingTop: 12, backgroundColor: th.colors.ground },
  header: { gap: 2, marginBottom: 12 },
  title: { fontSize: t.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  meta: { fontSize: t.fs(13), color: th.colors.inkMuted },
  rows: { marginBottom: 20 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: th.colors.lineStrong, paddingTop: 16, paddingBottom: 14 },
  notesBox: { borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 14 },
  notesInput: { color: th.colors.ink, fontSize: t.fs(15), minHeight: 22, textAlignVertical: 'top', padding: 0 },
  notesCount: { fontSize: t.fs(13), color: th.colors.inkMuted, textAlign: 'right', marginTop: 8 },
  notesCountWarn: { color: th.colors.ink, fontWeight: '600' },
  foot: { marginTop: 20 },
  confirmationRoot: { flex: 1, backgroundColor: th.colors.ground, alignItems: 'center', justifyContent: 'center' },
  confirmationIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: th.colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  confirmationLogged: { fontSize: t.fs(15), color: th.colors.inkMuted, marginBottom: 6 },
  confirmationCount: { fontSize: t.fs(13), color: th.colors.inkMuted },
  });
}
