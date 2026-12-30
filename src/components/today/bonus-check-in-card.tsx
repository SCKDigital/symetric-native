import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DomainSlider from '@/components/checkin/domain-slider';
import EditCheckInModal from '@/components/checkin/edit-check-in-modal';
import { QUESTIONS, QuestionCards, type CardQuestion } from '@/components/checkin/numbers-check-in';
import { ModalKeyboardView, useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import { trackCheckInCompleted } from '@/lib/analytics';
import { RESCUE_WINDOW_MS } from '@/lib/constants';
import { useCheckInStyle } from '@/lib/check-in-style';
import { DOMAIN_COPY, SLIDER_LABELS } from '@/lib/domains';
import { getMinutesRemaining, isWithinEditWindow } from '@/lib/edit-window';
import * as Crypto from 'expo-crypto';
import { submit } from '@/lib/offline/outbox';
import { overlayCheckIns, pendingBonusCheckIns } from '@/lib/offline/overlays';
import { CheckIn, DomainType, supabase } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import PrimaryButton from '@/components/shared/primary-button';
import { SupportNowLink } from '@/components/shared/support-now';

// Port of the web app's QuickMoodCard.tsx — the "Log an extra mind check-in"
// row at the foot of Today, and the slider sheet behind it. Unlike a scheduled
// check-in this INSERTS a new completed check_ins row rather than updating one,
// which is why it can't just reuse CheckInForm (that updates an existing row).
//
// Mechanic swap: the one-hour cooldown is kept in AsyncStorage rather than
// localStorage, so reading it is async and the card renders nothing until the
// stored value has been read. Without the cooldown a bad evening could be
// logged a dozen times and swamp the day's real scheduled check-ins in every
// average the detectors compute.
//
// In the Numbers style the sheet is the same one-question cards as the
// scheduled check-in (QuestionCards). It once showed ten chips per domain on
// one screen; brand-decisions.md ("Check-in") turned that layout down.

const COOLDOWN_MS = 60 * 60 * 1000;

function cooldownKey(userId: string) {
  return `symetric:quickMoodCooldown:${userId}`;
}

// Whole minutes, rounded up, until the last minute. A ticking "59m 55s" was
// too wide for the row (it ran into the label) and a seconds counter is a
// lot of motion for something nobody is waiting on.
function formatTimeRemaining(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  if (totalSeconds >= 60) return `${Math.ceil(totalSeconds / 60)} min`;
  return `${totalSeconds}s`;
}

interface Props {
  activeDomains?: DomainType[];
  /** Opens the sheet from outside — the Today "Check in now" card uses this so
   *  a new user can log something immediately instead of waiting for their
   *  first scheduled slot. Mirrors the web app's forceOpen on QuickMoodCard. */
  forceOpen?: boolean;
  onForceOpenHandled?: () => void;
  /** Only forwarded to the edit modal, which shows each domain's baseline. */
  baselines?: Record<DomainType, number>;
  onLogged?: () => void;
  /** Whether to draw the "Log an extra mind check-in" row. Off for the app
   *  session in which someone makes their first check-in, where Today's
   *  "Check in now" card already does the same job. The sheet and the edit
   *  row still work, because "Check in now" opens this component's sheet. */
  showTrigger?: boolean;
  /** True until a check-in has ever been completed. The sheet is then her
   *  first check-in, opened from setup: it says so, carries the one privacy
   *  sentence, and marks no typical value, because no baseline exists yet. */
  first?: boolean;
}

export default function BonusCheckInCard({ activeDomains, baselines, forceOpen, onForceOpenHandled, onLogged, showTrigger = true, first = false }: Props) {
  const th = useTheme();
  const checkInStyle = useCheckInStyle();
  const styles = useStyles();
  const sheetPaddingTop = useModalTopPadding(60);
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  // Opening from outside is just another reason the sheet is visible, so it is
  // derived rather than copied into state by an effect. closeModal clears both
  // sources, so dismissing can't be undone by a stale flag on the next render.
  const sheetVisible = modalOpen || !!forceOpen;
  // Clears both reasons the sheet can be open. This called itself instead of
  // setModalOpen, so every Cancel, back gesture and successful save recursed
  // until the stack blew and Android killed the app mid-check-in.
  const closeModal = () => {
    setModalOpen(false);
    onForceOpenHandled?.();
    // The cards start again from the first question next time (the Modal
    // unmounts them), so answers from a closed sheet would show up as pills
    // she never gave on this go.
    setAnswers({});
    // The same for Sliders and the note: a cancelled attempt's positions used
    // to be waiting the next time, and saved as if untouched.
    setValues({});
    setNotes('');
  };
  const { bottom: bottomInset } = useSafeAreaInsets();
  const [values, setValues] = useState<Record<string, number>>({});
  // Numbers style only: what each card's Next confirmed. A skipped question
  // has no entry and saves nothing, as in the scheduled check-in.
  const [answers, setAnswers] = useState<Partial<Record<string, number>>>({});
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [timeRemaining, setTimeRemaining] = useState(0);
  // The last bonus check-in, so it can be corrected for ten minutes the way a
  // scheduled one can. Held here rather than coming from useTodayCheckIns
  // because Today's list is filtered on scheduled_date, and a bonus row is
  // inserted without one — deliberately, so an extra log doesn't inflate the
  // day's "2 of 4" progress. That does mean this is the only place it can be
  // reached from.
  const [lastBonus, setLastBonus] = useState<CheckIn | null>(null);
  const [editing, setEditing] = useState(false);
  // Drives the countdown and, at zero, retires the edit affordance.
  const [nowMs, setNowMs] = useState(() => Date.now());

  const domains: DomainType[] = activeDomains && activeDomains.length > 0 ? activeDomains : ['mood'];

  // Matches the scheduled check-in form: a slider rests at the domain's own
  // baseline, so an average moment is one tap.
  const restingValue = (d: DomainType) => Math.round(baselines?.[d] ?? 5);

  // The web version keeps `values` in sync with the domain list via an effect.
  // Not needed here: every read falls back to restingValue(), so a domain
  // added to tracking since this component mounted already renders at its
  // resting position, and syncing it in an effect would only add a render pass.

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    AsyncStorage.getItem(cooldownKey(user.id)).then(stored => {
      if (cancelled) return;
      const until = stored ? parseInt(stored, 10) : NaN;
      if (!isNaN(until) && until > Date.now()) {
        setCooldownUntil(until);
        setTimeRemaining(until - Date.now());
      }
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [user]);

  // A bonus logged just before the app was backgrounded should still be
  // correctable on return, so the row is fetched rather than only remembered
  // from this session's own insert. Identified by what makes it a bonus:
  // completed, with no scheduled_date.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase
      .from('check_ins')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'completed')
      .is('scheduled_date', null)
      .order('completed_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        // One saved offline and not yet sent is newer than anything the
        // server holds, and is just as correctable.
        const row = pendingBonusCheckIns()[0] ?? (data as CheckIn | null);
        if (!row) return;
        const [current] = overlayCheckIns([row]);
        if (current.completed_at && isWithinEditWindow(current.completed_at)) setLastBonus(current);
      });
    return () => { cancelled = true; };
  }, [user]);

  // Only ticks while there is something to count down.
  useEffect(() => {
    if (!lastBonus?.completed_at) return;
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, [lastBonus?.completed_at]);

  useEffect(() => {
    if (cooldownUntil === null) return;
    const interval = setInterval(() => {
      const remaining = cooldownUntil - Date.now();
      if (remaining <= 0) {
        setCooldownUntil(null);
        setTimeRemaining(0);
        clearInterval(interval);
      } else {
        setTimeRemaining(remaining);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [cooldownUntil]);

  // Derived from the ticking `timeRemaining` rather than a fresh Date.now():
  // reading the clock during render is impure, and both are set together
  // everywhere cooldownUntil is.
  const isOnCooldown = cooldownUntil !== null && timeRemaining > 0;

  const handleSubmit = async () => {
    if (!user || saving) return;
    if (isOnCooldown) {
      setError(`You can log again in ${formatTimeRemaining(timeRemaining)}.`);
      return;
    }
    setSaving(true);
    setError('');

    const now = new Date();
    const payload: Record<string, unknown> & { id: string } = {
      // Decided here, not by the database, so a resend after a dropped
      // connection is recognised as the same row instead of a second one.
      id: Crypto.randomUUID(),
      user_id: user.id,
      scheduled_at: now.toISOString(),
      expires_at: new Date(now.getTime() + RESCUE_WINDOW_MS).toISOString(),
      completed_at: now.toISOString(),
      status: 'completed',
      notes: notes || undefined,
    };
    if (checkInStyle === 'numbers') {
      for (const d of domains) if (answers[d] != null) payload[d] = answers[d];
    } else {
      for (const d of domains) payload[d] = values[d] ?? restingValue(d);
    }
    const answeredCount = domains.filter(d => payload[d] != null).length;

    const result = await submit(user.id, 'checkIn.bonus', { row: payload });
    setSaving(false);

    if (result.status === 'rejected') {
      console.error('[BonusCheckInCard] insert rejected:', result.error);
      setError('That didn’t save. Your answers are still here. Try again.');
      return;
    }

    // Built here rather than read back, so it can go straight to the edit
    // modal whether or not it has reached the server yet — a bonus check-in
    // is not in Today's list to be found again.
    setLastBonus(payload as unknown as CheckIn);
    setNowMs(Date.now());
    trackCheckInCompleted(answeredCount);

    const until = Date.now() + COOLDOWN_MS;
    await AsyncStorage.setItem(cooldownKey(user.id), String(until));
    setCooldownUntil(until);
    setTimeRemaining(COOLDOWN_MS);
    closeModal();
    setValues(Object.fromEntries(domains.map(d => [d, restingValue(d)])));
    setNotes('');
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
    onLogged?.();
  };

  if (loading) return null;

  const bonusCompletedAt = lastBonus?.completed_at ?? null;
  const bonusEditable = bonusCompletedAt !== null && isWithinEditWindow(bonusCompletedAt, nowMs);

  // Pieces both styles show.
  const sheetTitle = first ? 'Your first check-in' : 'Extra mind check-in';
  const privacyLine = first && (
    <Text style={[styles.privacy, checkInStyle === 'numbers' && styles.privacyAboveCard]}>
      Stored in your own encrypted account. Patterns are calculated on this phone, and no AI reads your record.
    </Text>
  );
  // The cooldown used to be invisible until Done was pressed, which read as a
  // dead button. Say so up front, and don't offer a control that cannot do
  // anything.
  const cooldownNotice = isOnCooldown && (
    <Text style={styles.cooldownNotice}>
      You have logged an extra check-in in the last hour. You can log another in {formatTimeRemaining(timeRemaining)}.
    </Text>
  );
  // The scheduled check-in's questions. The first check-in starts every card
  // on 5 with no typical mark: there is no baseline yet (06-first-run.md).
  const cardQuestions: CardQuestion[] = domains.map(d => ({
    key: d,
    label: DOMAIN_COPY[d]?.label ?? d,
    question: QUESTIONS[d],
    low: SLIDER_LABELS[d]?.low,
    high: SLIDER_LABELS[d]?.high,
    color: th.dataColor(d),
    typical: first ? undefined : baselines?.[d],
    zero: true,
  }));

  return (
    <>
      {showTrigger && (
        <Pressable
          onPress={() => {
            if (isOnCooldown) return;
            setNotes('');
            setError('');
            setModalOpen(true);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [styles.trigger, isOnCooldown && styles.triggerDisabled, pressed && !isOnCooldown && styles.pressed]}>
          <Text style={styles.triggerText}>Log an extra mind check-in</Text>
          {isOnCooldown ? (
            <Text style={styles.triggerMeta}>Available in {formatTimeRemaining(timeRemaining)}</Text>
          ) : saved ? (
            <Text style={styles.triggerSaved}>Saved</Text>
          ) : (
            <Text style={styles.triggerPlus}>+</Text>
          )}
        </Pressable>
      )}

      {bonusEditable && bonusCompletedAt && (
        <Pressable
          onPress={() => setEditing(true)}
          accessibilityRole="button"
          accessibilityLabel={`Edit last extra check-in, ${getMinutesRemaining(bonusCompletedAt, nowMs)} minutes remaining`}
          style={({ pressed }) => [styles.editRow, pressed && styles.pressed]}>
          <Text style={styles.editRowText}>Edit last extra check-in</Text>
          <Text style={styles.editRowMeta}>{getMinutesRemaining(bonusCompletedAt, nowMs)} min remaining</Text>
        </Pressable>
      )}

      {editing && lastBonus && (
        <EditCheckInModal
          checkIn={lastBonus}
          activeDomains={domains}
          baselines={baselines ?? ({} as Record<DomainType, number>)}
          onClose={() => setEditing(false)}
          onSaved={updated => {
            setLastBonus(updated);
            setEditing(false);
            onLogged?.();
          }}
        />
      )}

      <Modal visible={sheetVisible} animationType="slide" onRequestClose={closeModal}>
        {checkInStyle === 'numbers' ? (
          <ModalKeyboardView fullScreen style={styles.sheet}>
            <QuestionCards
              header={(
                <View style={styles.cardsHeader}>
                  <View style={styles.cardsTitleRow}>
                    <Text style={styles.cardsTitle} accessibilityRole="header">{sheetTitle}</Text>
                    <Pressable
                      onPress={closeModal}
                      disabled={saving}
                      accessibilityRole="button"
                      accessibilityLabel="Close"
                      style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
                      <Text style={styles.closeText}>Close</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.cardsMeta}>How are you right now?</Text>
                  {/* On every card, so it is known before the answers are
                      given, not discovered at a Save that will not go. */}
                  {cooldownNotice}
                </View>
              )}
              aboveFirstCard={privacyLine}
              questions={cardQuestions}
              answers={answers}
              onAnswer={(key, value) => setAnswers(prev => {
                const next = { ...prev };
                if (value == null) delete next[key];
                else next[key] = value;
                return next;
              })}
              notes={notes}
              onNotesChange={setNotes}
              notesPlaceholder="Anything worth noting? (optional)"
              // The cooldown blocks Save here as it does in the sliders sheet;
              // handleSubmit checks it again in case it is reached anyway.
              canSave={!isOnCooldown && domains.some(d => answers[d] != null)}
              cannotSaveHint={isOnCooldown ? `You can log another in ${formatTimeRemaining(timeRemaining)}` : undefined}
              saving={saving}
              saveError={error || null}
              saveLabel="Save"
              onSave={handleSubmit}
              contentStyle={{ paddingTop: sheetPaddingTop, paddingBottom: 48 + bottomInset }}
              avoidKeyboard={false}
            />
          </ModalKeyboardView>
        ) : (
        <ModalKeyboardView fullScreen style={styles.sheet}>
          <ScrollView contentContainerStyle={[styles.sheetContent, { paddingTop: sheetPaddingTop }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
            <Text style={styles.sheetLabel}>{sheetTitle}</Text>
            <Text style={styles.sheetHeading} accessibilityRole="header">How are you right now?</Text>
            {privacyLine}

            {domains.map(d => (
              <DomainSlider
                key={d}
                domain={d}
                label={DOMAIN_COPY[d]?.label ?? d}
                value={values[d] ?? restingValue(d)}
                color={th.dataColor(d)}
                onChange={v => setValues(prev => ({ ...prev, [d]: v }))}
              />
            ))}

            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder="Anything worth noting? (optional)"
              placeholderTextColor={th.colors.inkMuted}
              multiline
              style={styles.notes}
            />

            {error !== '' && <Text style={styles.error}>{error}</Text>}

            {cooldownNotice}

            <View style={styles.submitWrap}>
              <PrimaryButton large label="Save" onPress={handleSubmit} disabled={isOnCooldown} saving={saving} />
            </View>
            <Pressable onPress={closeModal} disabled={saving} accessibilityRole="button" style={styles.cancelBtn}>
              <Text style={styles.cancel}>Cancel</Text>
            </Pressable>
            <SupportNowLink />
          </ScrollView>
        </ModalKeyboardView>
        )}
      </Modal>
    </>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  pressed: { opacity: 0.7 },
  // gap + flexShrink on the label: without them the label and the right-hand
  // meta ran into each other ("check-inAvailable in") on narrower phones.
  trigger: {
    borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile,
    paddingVertical: 12, paddingHorizontal: 16, marginBottom: 12, gap: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  triggerDisabled: { opacity: 0.5 },
  triggerText: { fontSize: 14, color: th.colors.ink, flexShrink: 1 },
  triggerMeta: { fontSize: 13, color: th.colors.inkMuted, flexShrink: 0 },
  triggerSaved: { fontSize: 13, color: th.colors.inkMuted, flexShrink: 0 },
  triggerPlus: { fontSize: 18, color: th.colors.inkMuted, lineHeight: 20 },

  editRow: {
    borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile,
    paddingVertical: 12, paddingHorizontal: 16, marginTop: -4, marginBottom: 12, gap: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  editRowText: { fontSize: 14, color: b.text, flexShrink: 1 },
  editRowMeta: { fontSize: 13, color: th.colors.inkMuted, flexShrink: 0 },

  sheet: { flex: 1, backgroundColor: th.colors.ground },
  // paddingTop comes from useModalTopPadding.
  sheetContent: { paddingHorizontal: 20, paddingBottom: 60, gap: 16 },
  sheetLabel: { fontSize: th.fs(13), color: th.colors.inkMuted },
  sheetHeading: { fontSize: th.fs(24), lineHeight: th.fs(27), fontWeight: '800', color: th.colors.ink, marginTop: -8 },
  privacy: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  privacyAboveCard: { marginBottom: 16 },

  // Numbers: the header above every card, laid out as the body check-in's
  // (title with Close beside it) and the scheduled one's (a line under it).
  cardsHeader: { gap: 2, marginBottom: 16 },
  cardsTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cardsTitle: { flexShrink: 1, fontSize: th.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  cardsMeta: { fontSize: th.fs(13), color: th.colors.inkMuted },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  notes: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field,
    padding: 14, fontSize: 14, color: th.colors.ink, minHeight: 80, marginTop: 12,
    textAlignVertical: 'top',
  },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginTop: 10 },
  cooldownNotice: { fontSize: 13, color: th.colors.inkMuted, marginTop: 16, lineHeight: 19 },
  submitWrap: { marginTop: 4 },
  cancelBtn: { minHeight: 44, justifyContent: 'center' },
  cancel: { fontSize: th.fs(15), fontWeight: '600', color: b.text, textAlign: 'center' },
}));
