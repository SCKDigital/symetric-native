import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';

import CheckInPreferencesStep from '@/components/onboarding/check-in-preferences-step';
import DomainSelectionStep, { STARTING_DOMAINS } from '@/components/onboarding/domain-selection-step';
import { BodySetupFlow } from '@/components/setup/body-setup-flow';
import { CycleDayOneScreen } from '@/components/setup/cycle-day-one-screen';
import { ConfirmDialog } from '@/components/setup/setup-kit';
import PrimaryButton from '@/components/shared/primary-button';
import NotificationTestCard from '@/components/today/notification-test-card';
import { useAuth } from '@/contexts/auth-context';
import type { SetupCardState } from '@/hooks/use-setup-cards';
import { makeThemeStyles } from '@/lib/accent-styles';
import { deviceTimeFormat } from '@/lib/device-clock';

import { recordFirstCheckinsScheduledMilestone } from '@/lib/milestones';
import { isOnline } from '@/lib/offline/connectivity';
import { saveCheckInSettings, saveProfile, seedBaselines } from '@/lib/offline/queued-writes';
import { subscribeToPushNotifications } from '@/lib/push-notifications';
import type { TimeRange } from '@/lib/quiet-hours';
import { ensureTodayCheckIns } from '@/lib/scheduler';
import { closeOffer, deferOffer, type OfferKind } from '@/lib/setup-offers';
import { type DomainType } from '@/lib/supabase';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * First-run setup, as cards on Today rather than a wizard in front of it.
 *
 * The gate stops after age and consent. Everything else is asked here, inside
 * the app, one card at a time, in the order the first-run guide sets
 * (docs/design-system/guides/06-first-run.md):
 *
 *   1. What to track.
 *   2. When to check in.
 *   3. The first check-in, straight away. Nothing else stands in front of it.
 *   4. Reminders. Asked only after she has seen a check-in, and followed by a
 *      test notification and "Did it arrive?" (notification-test-card.tsx).
 *   5. Body tracking, then cycle Day 1, each offered once with "Not now" and
 *      "I don't want to track this" (lib/setup-offers.ts).
 *
 * There is no step counter and no progress bar. The guide rules out anything
 * that counts steps left; only the next thing is shown.
 *
 * Today's check-ins are scheduled once both what and when exist (see
 * scheduleTodayIfReady), which does not depend on reminders being on.
 *
 * App lock, comfort mode and the theme are tips from the next day
 * (tip-card.tsx), not setup.
 *
 * No baseline questions. The app works its own baselines out from the first
 * fortnight of check-ins. Choosing domains seeds a neutral row per domain
 * instead, which rolling-baseline-recalc.ts supersedes once there is enough
 * history.
 */

interface Props {
  state: SetupCardState;
  /** Re-runs the card query and Today's own data after any card completes. */
  onChanged: () => void;
  /** Whether a check-in has ever been completed. Until one has, the first
   *  check-in is the next step after what and when. */
  hasCheckedIn: boolean;
  /** Opens the check-in sheet for the first check-in. */
  onCheckInNow: () => void;
  /** Whether the step on show holds Today's one primary action. */
  primary?: boolean;
  /** Tells Today whether there is a step on show that could hold it. */
  onWantsPrimary?: (wants: boolean) => void;
}

type Step = 'domains' | 'times' | 'first' | 'notifications' | 'body' | 'cycle' | 'bodyOffer' | 'cycleOffer';
type Sheet = null | 'domains' | 'times' | 'body' | 'cycle';
type OptOut = 'body' | 'cycle';

const OPT_OUT_COPY: Record<OptOut, { title: string; field: 'body_tracking_enabled' | 'cycle_tracking_enabled' }> = {
  body: { title: 'You won’t be asked about body tracking from now on.', field: 'body_tracking_enabled' },
  cycle: { title: 'You won’t be asked about cycle tracking from now on.', field: 'cycle_tracking_enabled' },
};

/** One step: what it is, one sentence, one action, and up to two text ways out. */
function SetupCard({ title, body, action, onPress, busy, links, primary = false }: {
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
  title: string;
  body: string;
  action: string;
  onPress: () => void;
  busy?: boolean;
  links?: { label: string; onPress: () => void }[];
}) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle} accessibilityRole="header">{title}</Text>
      <Text style={styles.cardBody}>{body}</Text>
      <View style={styles.cardActions}>
        <PrimaryButton label={action} onPress={onPress} saving={busy} savingLabel="Working" secondary={!primary} />
        {links?.map(link => (
          <Pressable key={link.label} onPress={link.onPress} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
            <Text style={styles.linkText}>{link.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function SetupCards({ state, onChanged, hasCheckedIn, onCheckInNow, primary = false, onWantsPrimary }: Props) {
  const styles = useStyles();
  const { user, profile, refreshProfile } = useAuth();
  const [sheet, setSheet] = useState<Sheet>(null);
  const [busy, setBusy] = useState(false);
  // Shown in the reminders step's place once reminders are on. Local, because
  // the step itself is already recorded as done by then.
  const [testingNotifications, setTestingNotifications] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<OptOut | null>(null);
  // iOS can't present a modal while another is still animating away, so the
  // confirmation waits for the sheet's onDismiss there.
  const pendingConfirm = useRef<OptOut | null>(null);
  // True for the rest of this visit once the first check-in is made here, so
  // the line that closes it ("Logged. That's all it takes.") can be shown.
  const [startedWithoutCheckIn] = useState(!hasCheckedIn);
  const justLogged = startedWithoutCheckIn && hasCheckedIn;

  // ── The steps, in order. Only the first outstanding one is shown. ─────────
  const order: { key: Step; outstanding: boolean }[] = [
    { key: 'domains', outstanding: state.needsMindDomains },
    { key: 'times', outstanding: state.needsTimes },
    { key: 'first', outstanding: !hasCheckedIn },
    { key: 'notifications', outstanding: state.needsNotifications },
    { key: 'body', outstanding: state.needsBodySetup },
    { key: 'cycle', outstanding: state.needsCycleDayOne },
    { key: 'bodyOffer', outstanding: state.offerBody },
    { key: 'cycleOffer', outstanding: state.offerCycle },
  ];
  const current = state.loading ? null : order.find(s => s.outstanding)?.key ?? null;

  const markAcked = async (patch: Record<string, unknown>) => {
    if (!user) return;
    const { error: e } = await saveCheckInSettings(user.id, patch);
    if (e) { setError('That didn’t save. Try again.'); return; }
    onChanged();
  };

  /**
   * Today's check-ins need both what to track and when. Whichever of the two
   * steps finishes second schedules them, so they're never laid out on the
   * database's default hours before she has set her own.
   */
  const scheduleTodayIfReady = async (otherStepDone: boolean) => {
    if (!user || !otherStepDone || !isOnline()) return;
    const timezone = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    try {
      await ensureTodayCheckIns(user.id, timezone);
      await recordFirstCheckinsScheduledMilestone(user.id);
    } catch (e) {
      // The step saved; only scheduling failed. Say so rather than implying
      // the whole thing went wrong. Today's next load schedules them.
      console.error('[SetupCards] scheduling after setup:', e);
      setError('Your choices saved. Today’s check-ins didn’t set up yet; they will the next time Today loads.');
    }
  };

  // ── Reminders ─────────────────────────────────────────────────────────────
  const handleNotifications = async (enable: boolean) => {
    if (!user || busy) return;
    // Turning reminders on registers this phone with Expo's push service, so
    // it genuinely needs a connection. "Not now" is just a setting, and queues.
    if (enable && !isOnline()) {
      setError('Turning reminders on needs a connection. Everything else still works offline.');
      return;
    }
    setBusy(true);
    setError(null);
    if (enable) {
      const result = await subscribeToPushNotifications(user.id);
      if (!result.success) {
        setError(result.message);
        // Only a decision gets recorded. 'denied' and 'blocked' are the user
        // answering; 'error' covers a missing project id, an expired session
        // or a failed write, and 'unsupported' just means a simulator. Acking
        // on those would let one bad moment permanently hide the card for the
        // feature the whole app runs on — and the user would never know why.
        if (result.reason === 'denied' || result.reason === 'blocked') {
          await markAcked({ setup_notifications_ack_at: new Date().toISOString() });
        }
        await refreshProfile();
        setBusy(false);
        return;
      }
      // Before the ack, so the test card is already in place when the step
      // drops out of the list — no frame of the next step in between.
      setTestingNotifications(true);
      await refreshProfile();
    }
    await markAcked({ setup_notifications_ack_at: new Date().toISOString() });
    setBusy(false);
  };

  // ── Mind domains ──────────────────────────────────────────────────────────
  const [pickedDomains, setPickedDomains] = useState<DomainType[]>([]);

  const saveDomains = async () => {
    if (!user || busy || pickedDomains.length < 2) return;
    setBusy(true);
    setError(null);

    // Baselines first, domains second. A non-empty active_domains is what marks
    // this card done (use-setup-cards.ts), so writing it first meant a failed
    // baseline seed still hid the card on the next refresh, with no baselines.
    //
    // Neutral seed rows rather than asked-for numbers. Every read of a baseline
    // falls back to the scale midpoint anyway, but a real row means nothing
    // downstream has to care whether one exists, and the weekly rolling recalc
    // (which is append-only, and expects a prior row) takes over from day 14.
    // baselines.source is the baseline_source enum in production — only
    // 'onboarding', 'rolling_median' and 'manual_reset' exist.
    const { error: baselineError } = await seedBaselines(user.id, pickedDomains, 5, 'onboarding');
    if (baselineError) { setError('That didn’t save. Your choices are still here. Try again.'); setBusy(false); return; }

    const { error: settingsError } = await saveCheckInSettings(user.id, { active_domains: pickedDomains });
    if (settingsError) { setError('That didn’t save. Your choices are still here. Try again.'); setBusy(false); return; }

    await scheduleTodayIfReady(!state.needsTimes);
    setBusy(false);
    setSheet(null);
    onChanged();
  };

  // ── Body and cycle: ways out ──────────────────────────────────────────────
  // "I don't want to track this" is the same switch as Settings › Body
  // tracking / Cycle tracking, and closes the offer for good. Anything already
  // logged is kept.
  const optOut = async (kind: OptOut) => {
    if (!user) return;
    const { error: e } = await saveProfile(user.id, { [OPT_OUT_COPY[kind].field]: false });
    if (e) { setError('That didn’t save. Try again.'); return; }
    await closeOffer(user.id, kind);
    if (sheet !== null && Platform.OS === 'ios') pendingConfirm.current = kind;
    else setConfirm(kind);
    setSheet(null);
    await refreshProfile();
    onChanged();
  };
  const onSheetDismissed = () => {
    if (pendingConfirm.current) {
      setConfirm(pendingConfirm.current);
      pendingConfirm.current = null;
    }
  };
  /** "Not now" on an offer: once more on a later day, then never. */
  const notNow = async (kind: OfferKind) => {
    if (!user) return;
    await deferOffer(user.id, kind);
    onChanged();
  };
  /** An offer taken up: it is answered, whatever happens to the feature later. */
  const accepted = async (kind: OfferKind) => {
    if (user) await closeOffer(user.id, kind);
    setSheet(null);
    await refreshProfile();
    onChanged();
  };

  const showTest = testingNotifications;
  const showing = showTest || current !== null;
  const wantsPrimary = !showTest && current !== null;
  useEffect(() => {
    onWantsPrimary?.(wantsPrimary);
  }, [onWantsPrimary, wantsPrimary]);
  useEffect(() => () => onWantsPrimary?.(false), [onWantsPrimary]);

  return (
    <View style={showing ? styles.stack : undefined}>
      {showing && justLogged && <Text style={styles.logged}>Logged. That’s all it takes.</Text>}
      {showing && error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}

      {showTest && <NotificationTestCard onDone={() => setTestingNotifications(false)} />}

      {!showTest && (
        <>
          {current === 'domains' && (
            <SetupCard
              primary={primary}
              title="What do you want to track?"
              body="Pick 2 to 8. Your check-ins only ever ask about these."
              action="Choose what to track"
              onPress={() => { setPickedDomains(STARTING_DOMAINS); setError(null); setSheet('domains'); }}
            />
          )}

          {current === 'times' && (
            <SetupCard
              primary={primary}
              title="When should check-ins happen?"
              body="Your waking hours, and how many check-ins a day. All changeable later."
              action="Set my hours"
              onPress={() => { setError(null); setSheet('times'); }}
            />
          )}

          {current === 'first' && (
            <SetupCard
              primary={primary}
              title="Your first check-in"
              body="Takes about 20 seconds. You don’t have to wait for a scheduled one."
              action="Check in now"
              onPress={() => { setError(null); onCheckInNow(); }}
            />
          )}

          {current === 'notifications' && (
            <SetupCard
              primary={primary}
              title="Turn on reminders?"
              body="Check-ins come at different times in your waking hours, so a reminder is how you know one is ready. Reminders only ever say “Check-in ready.”"
              action="Turn on"
              busy={busy}
              onPress={() => handleNotifications(true)}
              links={[{ label: 'Not now', onPress: () => handleNotifications(false) }]}
            />
          )}

          {current === 'body' && (
            <SetupCard
              primary={primary}
              title="Set up body tracking"
              body="Choose which physical symptoms to track, and when to be asked."
              action="Set up body tracking"
              onPress={() => { setError(null); setSheet('body'); }}
            />
          )}

          {current === 'cycle' && (
            <SetupCard
              primary={primary}
              title="Know when your last period started?"
              body="Recording it means day counts work straight away, instead of waiting for your next one."
              action="Add the date"
              onPress={() => { setError(null); setSheet('cycle'); }}
            />
          )}

          {current === 'bodyOffer' && (
            <SetupCard
              primary={primary}
              title="Track body symptoms too?"
              body="Fatigue, pain, dizziness and more, asked once each evening. Body check-ins can be left out of a report."
              action="Set up body tracking"
              onPress={() => { setError(null); setSheet('body'); }}
              links={[
                { label: 'Not now', onPress: () => notNow('body') },
                { label: 'I don’t want to track this', onPress: () => optOut('body') },
              ]}
            />
          )}

          {current === 'cycleOffer' && (
            <SetupCard
              primary={primary}
              title="Have a cycle you want on your record?"
              body="You add the first day of each period, when it starts. History and your report then show the day count."
              action="Add my last Day 1"
              onPress={() => { setError(null); setSheet('cycle'); }}
              links={[
                { label: 'Not now', onPress: () => notNow('cycle') },
                { label: 'I don’t want to track this', onPress: () => optOut('cycle') },
              ]}
            />
          )}
        </>
      )}

      {/* ── Sheets ───────────────────────────────────────────────────────── */}

      <Modal visible={sheet === 'domains'} animationType="slide" onRequestClose={() => setSheet(null)}>
        <DomainSelectionStep
          selectedDomains={pickedDomains}
          onUpdate={setPickedDomains}
          onNext={saveDomains}
          onClose={() => setSheet(null)}
          error={error}
          saving={busy}
        />
      </Modal>

      <Modal visible={sheet === 'times'} animationType="slide" onRequestClose={() => setSheet(null)}>
        <TimesSheet
          onClose={() => setSheet(null)}
          onSaved={async () => {
            await scheduleTodayIfReady(!state.needsMindDomains);
            setSheet(null);
            onChanged();
          }}
          onError={setError}
        />
      </Modal>

      <Modal visible={sheet === 'body'} animationType="slide" onRequestClose={() => setSheet(null)} onDismiss={onSheetDismissed}>
        {sheet === 'body' && (
          <BodySetupFlow
            // The offer: body tracking is off, and finishing setup turns it on.
            turningOn={profile?.body_tracking_enabled !== true}
            timeFormat={state.timeFormat}
            mindWindow={{ start: state.windowStart, end: state.windowEnd }}
            mindPerDay={state.checkInsPerDay}
            onClose={() => setSheet(null)}
            onDone={() => accepted('body')}
            onOptOut={() => optOut('body')}
          />
        )}
      </Modal>

      <Modal visible={sheet === 'cycle'} animationType="slide" onRequestClose={() => setSheet(null)} onDismiss={onSheetDismissed}>
        {sheet === 'cycle' && (
          <CycleDayOneScreen
            turningOn={profile?.cycle_tracking_enabled !== true}
            onClose={() => setSheet(null)}
            onSaved={async () => {
              // The offer: saving a Day 1 is what turns cycle tracking on.
              if (user && profile?.cycle_tracking_enabled !== true) {
                const { error: e } = await saveProfile(user.id, {
                  cycle_tracking_enabled: true,
                  cycle_consent_recorded_at: new Date().toISOString(),
                });
                if (e) setError('Your date saved, but cycle tracking couldn’t be turned on. Turn it on in Settings.');
              }
              await accepted('cycle');
            }}
            onOptOut={() => optOut('cycle')}
          />
        )}
      </Modal>

      <ConfirmDialog
        visible={confirm !== null}
        title={confirm ? OPT_OUT_COPY[confirm].title : ''}
        body="You can turn it on or off in Settings at any time."
        onDone={() => setConfirm(null)}
      />
    </View>
  );
}

/**
 * Saves the times step and stamps its card done.
 *
 * The clock format isn't asked any more: it's taken from the phone and saved,
 * so every time shown afterwards matches what she's used to. Settings can
 * still change it. Quiet hours write their times only when set, matching
 * settings.tsx's handleToggleDND — dnd_start_time and dnd_end_time are
 * nullable and the edge function reads them as a pair.
 */
function TimesSheet({ onClose, onSaved, onError }: {
  onClose: () => void; onSaved: () => void | Promise<void>; onError: (m: string) => void;
}) {
  const { user } = useAuth();
  // Seeded as a confirm, not a blank form: three a day between 09:00 and 21:00.
  const [perDay, setPerDay] = useState(3);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('21:00');
  const [quiet, setQuiet] = useState<TimeRange | null>(null);
  const [saving, setSaving] = useState(false);
  const [timeFormat] = useState(deviceTimeFormat);

  const save = async () => {
    if (!user || saving) return;
    setSaving(true);
    const { error } = await saveCheckInSettings(user.id, {
      check_ins_per_day: perDay,
      window_start: start,
      window_end: end,
      time_format: timeFormat,
      dnd_enabled: quiet !== null,
      dnd_start_time: quiet ? `${quiet.start}:00` : null,
      dnd_end_time: quiet ? `${quiet.end}:00` : null,
      setup_times_confirmed_at: new Date().toISOString(),
    });
    if (error) { onError('That didn’t save. Your hours are still here. Try again.'); setSaving(false); return; }
    await onSaved();
    setSaving(false);
  };

  return (
    <CheckInPreferencesStep
      checkInsPerDay={perDay}
      windowStart={start}
      windowEnd={end}
      timeFormat={timeFormat}
      quiet={quiet}
      onUpdate={u => {
        if (u.checkInsPerDay !== undefined) setPerDay(u.checkInsPerDay);
        if (u.windowStart !== undefined) setStart(u.windowStart);
        if (u.windowEnd !== undefined) setEnd(u.windowEnd);
        if (u.quiet !== undefined) setQuiet(u.quiet);
      }}
      onNext={save}
      onClose={onClose}
      saving={saving}
    />
  );
}

const useStyles = makeThemeStyles(th => ({
  stack: { gap: 12, marginBottom: 24 },
  logged: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  error: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19), backgroundColor: th.colors.raised, borderRadius: RADIUS.field, padding: 12 },

  // No coloured left edge: cards stand off the ground by their surface alone.
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, gap: 8 },
  cardTitle: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  cardBody: { fontSize: th.fs(15), color: th.colors.inkMuted, lineHeight: th.fs(22) },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 16, rowGap: SIZE.gap, marginTop: 4 },
  link: { minHeight: SIZE.target, justifyContent: 'center' },
  linkText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.7 },
}));
