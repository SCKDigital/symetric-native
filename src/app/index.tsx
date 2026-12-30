import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import CheckInForm from '@/components/checkin/check-in-form';
import EditCheckInModal from '@/components/checkin/edit-check-in-modal';
import MarkerModal from '@/components/marker-modal';
import { ScreenSkeleton } from '@/components/shared/states';
import AppLogoHeader from '@/components/shared/app-logo-header';
import SyncStatusBanner from '@/components/shared/sync-status-banner';
import TimezoneNotice from '@/components/today/timezone-notice';
import { SaveError } from '@/components/shared/save-error';
import { OfflineUnavailable } from '@/components/shared/offline-gate';
import { BodyCheckInCard, MorningBodyCheckInCard } from '@/components/today/body-check-in-cards';
import { ActiveCheckInCard, LateCheckInCard, PendingCheckInCard } from '@/components/today/check-in-cards';
import AppointmentReminderCard, { daysUntil } from '@/components/today/appointment-reminder-card';
import BonusCheckInCard from '@/components/today/bonus-check-in-card';
import { ComfortBanner, ComfortButton, ComfortSheet } from '@/components/today/comfort-controls';
import { OnBreakCard, TakeABreakLink } from '@/components/today/break-card';
import ReturnCard from '@/components/today/return-card';
import SetupCards from '@/components/today/setup-cards';
import TipCard from '@/components/today/tip-card';
import StopTrackingPrompt from '@/components/today/stop-tracking-prompt';
import { RescheduleListSheet, RescheduleTimePickerSheet } from '@/components/today/reschedule-sheets';
import SleepCard from '@/components/today/sleep-card';
import { useAuth } from '@/contexts/auth-context';
import { useComfort } from '@/hooks/use-comfort';
import { useSetupCards } from '@/hooks/use-setup-cards';
import { useTodayCheckIns } from '@/hooks/use-today-check-ins';
import { isOnBreak } from '@/lib/break';
import { getMinutesRemaining, isWithinEditWindow, wasRecentlyCompleted } from '@/lib/edit-window';
import { runPatternDetectionIfNeeded } from '@/lib/pattern-detection-scheduler';
import { fetchAllAppointments } from '@/lib/api/appointments';
import AppointmentFollowUpCard, { findFollowUpAppointment } from '@/components/today/appointment-follow-up-card';
import { dateToString } from '@/lib/date-utils';
import { trackCheckInCompleted } from '@/lib/analytics';
import { createMarker } from '@/lib/queries/markers';
import { submit } from '@/lib/offline/outbox';
import { CHECK_IN_EXPIRY_MINUTES } from '@/lib/constants';
import { timeOfDayInTZ } from '@/lib/scheduler';
import { formatTime, formatWindowTime } from '@/lib/time-format';
import { IS_DEMO, type Appointment, type CheckIn } from '@/lib/supabase';
import { type ComfortTokens } from '@/lib/comfort-theme';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import type { Theme } from '@/theme/theme';
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tokens.generated';

/**
 * Who gets Today's one brand-filled action, in order. A snoozed check-in that
 * is still open comes before all of these (and a due or late one takes the
 * whole screen). Each card says whether it has something due; Today picks the
 * first that does and every other card shows its action as secondary.
 */
const PRIMARY_ORDER = ['body', 'morningBody', 'sleep', 'setup'] as const;
type PrimaryKey = typeof PRIMARY_ORDER[number];

function formatDate(): string {
  return new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function TodayScreen() {
  // Onboarding stops after consent. There is no setup gate in front of this
  // screen any more — MindSetup and its baseline questions are gone, and what
  // they asked for is asked by cards on the screen itself, with the app
  // visible behind them. See components/today/setup-cards.tsx.
  return <TodayHome />;
}

// The homescreen the web app's TodayScreen.tsx renders when nothing is due:
// header, "+ Add an event", the sleep card, the next-check-in block, the
// ten-minute edit affordance and the bonus check-in row. This was previously a
// single centred "Nothing due right now" paragraph and nothing else, so there
// was no way to log sleep, add an event, correct a check-in, or add an
// unscheduled one from the app at all.
//
// Still not ported from the web screen, roughly in order of how much they
// matter: the info sheet, day summaries, milestones, gap recovery, and
// notification prompts.
function TodayHome() {
  const { user, profile } = useAuth();
  const {
    loading, activeCheckIn, rescuableCheckIn, allDone, activeDomains, baselines,
    completedCount, totalCount, nextScheduled, afterNextScheduled, lastCompleted,
    timeFormat, allCheckIns, checkInSettings, schedulingError, hasEverCompletedCheckIn, lastCheckInAt, refresh, checkInsUnavailable,
  } = useTodayCheckIns();
  const [editingCheckIn, setEditingCheckIn] = useState<CheckIn | null>(null);
  const [showMarkerModal, setShowMarkerModal] = useState(false);
  const [markerError, setMarkerError] = useState<string | null>(null);
  const comfort = useComfort();
  const setupCards = useSetupCards();
  const [openBonus, setOpenBonus] = useState(false);
  const styles = useStyles(comfort.active);
  const [showComfortSheet, setShowComfortSheet] = useState(false);
  const [showRescheduleList, setShowRescheduleList] = useState(false);
  const [reschedulingCheckIn, setReschedulingCheckIn] = useState<CheckIn | null>(null);
  // Moving a check-in or the one-tap save was refused by the server. Both
  // used to fail with nothing on screen. Shown under the header.
  const [saveFailed, setSaveFailed] = useState(false);
  const [startedCheckIn, setStartedCheckIn] = useState<CheckIn | null>(null);
  // Whether the open check-in has answers not saved yet; see onCheckInBack.
  const checkInDirtyRef = useRef(false);
  const onCheckInDirtyChange = useCallback((dirty: boolean) => { checkInDirtyRef.current = dirty; }, []);
  // The check-in last opened, kept after it closes so the form (or its
  // "Logged" screen) stays in the Modal while it slides away, as the body
  // check-in's does. Without it the sheet slid down empty. The Modal unmounts
  // its children once hidden, so the next open still starts a fresh form.
  const [shownCheckIn, setShownCheckIn] = useState<CheckIn | null>(null);
  if (startedCheckIn && startedCheckIn !== shownCheckIn) setShownCheckIn(startedCheckIn);
  // A snooze is per check-in id, not just a timer: if a snoozed check-in
  // crosses from active into the rescue window while still snoozed, it should
  // stay a dashboard card rather than suddenly seize the screen again.
  const [snoozedId, setSnoozedId] = useState<string | null>(null);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);
  const [upcomingAppointment, setUpcomingAppointment] = useState<Appointment | null>(null);
  const [followUpAppointment, setFollowUpAppointment] = useState<Appointment | null>(null);
  // Ticked rather than read during render: the expiry countdown on the hero
  // card has to move on its own, and reading the clock mid-render is impure.
  // Thirty seconds is enough for a minute-resolution countdown.
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [wantsPrimary, setWantsPrimary] = useState<Partial<Record<PrimaryKey, boolean>>>({});
  // One stable callback per card, so a card's effect runs only when its own
  // answer changes.
  const wantPrimary = useMemo(() => {
    const make = (key: PrimaryKey) => (on: boolean) =>
      setWantsPrimary(prev => (!!prev[key] === on ? prev : { ...prev, [key]: on }));
    return { body: make('body'), morningBody: make('morningBody'), sleep: make('sleep'), setup: make('setup') };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  // A check-in becoming due is a clock event, not a user action, and
  // activeCheckIn is decided inside the hook at fetch time. Without this the
  // screen sat on "NEXT MIND CHECK-IN 08:24" well past 08:24 — the check-in
  // came due and nothing re-evaluated, so it never opened. Re-fetching once
  // the tick passes the next scheduled time lets the hook's own active/expiry
  // logic run again. It can't loop: after the refetch, nextScheduled is the
  // one after it.
  const nextScheduledAtMs = nextScheduled ? new Date(nextScheduled.scheduled_at).getTime() : null;
  useEffect(() => {
    if (nextScheduledAtMs !== null && nowMs >= nextScheduledAtMs) refresh();
  }, [nowMs, nextScheduledAtMs, refresh]);
  // The other clock event: the open check-in closing. Without this the card
  // said "Closed" beside a working "Log now" until the app was next resumed.
  // It can't loop either: after the refetch that check-in is no longer active.
  const activeExpiresAtMs = activeCheckIn ? new Date(activeCheckIn.expires_at).getTime() : null;
  useEffect(() => {
    if (activeExpiresAtMs !== null && nowMs > activeExpiresAtMs) refresh();
  }, [nowMs, activeExpiresAtMs, refresh]);

  // Same problem across a backgrounded app: resuming hours later would show
  // whatever was true when it was last foregrounded.
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setNowMs(Date.now());
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  // Whether she had a check-in on record when this app session began. The
  // bonus row only shows when she did. On the very first session, "Check in
  // now" already offers the same thing, and the row appearing beside it, or
  // straight after as "Available in 60 min", read as a second, different task.
  // null until Today's first load, so the row doesn't flash in and out.
  const [checkedInBeforeThisOpen, setCheckedInBeforeThisOpen] = useState<boolean | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!loading && checkedInBeforeThisOpen === null) setCheckedInBeforeThisOpen(hasEverCompletedCheckIn);
  }, [loading, hasEverCompletedCheckIn, checkedInBeforeThisOpen]);

  // A new session is a return from the BACKGROUND. 'active' alone also fires
  // after iOS system dialogs, such as the notification permission prompt from
  // setup, which would bring the row back mid-way through the first session.
  useEffect(() => {
    let previous = AppState.currentState;
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && previous === 'background') setCheckedInBeforeThisOpen(null);
      previous = state;
    });
    return () => sub.remove();
  }, []);

  // The appointment reminder, shown when one is within the next seven days —
  // the same rule the web app's TodayScreen applies — and the day-after
  // follow-up card. Failures are swallowed on purpose: these are FYI cards,
  // and nothing else on the screen depends on them. Keyed on the local day
  // so an app left open past midnight re-decides both.
  const dayKey = dateToString(new Date(nowMs));
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchAllAppointments(user.id)
      .then(async all => {
        const followUp = await findFollowUpAppointment(user.id, all, dayKey);
        if (cancelled) return;
        setFollowUpAppointment(followUp);
        const upcoming = all
          .filter(a => !a.is_completed && daysUntil(a.appointment_date) >= 0)
          .sort((a, b) => a.appointment_date.localeCompare(b.appointment_date))[0];
        setUpcomingAppointment(upcoming && daysUntil(upcoming.appointment_date) <= 7 ? upcoming : null);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user, dayKey]);

  // Detection is throttled internally (daily for clusters, weekly for
  // connections and the baseline recalc), so this is a cheap call that mostly
  // no-ops. It belongs here rather than only on Insights — which is where
  // native had it, and Insights is a tab a daily user may never open, so their
  // clusters, connections and baselines would never have been computed at all.
  useEffect(() => {
    if (!user) return;
    runPatternDetectionIfNeeded(user.id).catch(e => console.error('[Today] pattern detection:', e));
  }, [user]);

  if (loading) return <ScreenSkeleton what="today’s check-ins" />;

  const snoozeActive = snoozedUntil !== null && snoozedUntil > nowMs;
  const activeIsSnoozed = snoozeActive && activeCheckIn?.id === snoozedId;
  const rescuableIsSnoozed = snoozeActive && rescuableCheckIn?.id === snoozedId;
  const snoozedCheckIn = activeIsSnoozed ? activeCheckIn : rescuableIsSnoozed ? rescuableCheckIn : null;
  const primaryOwner: PrimaryKey | 'checkIn' | null = snoozedCheckIn
    ? 'checkIn'
    : PRIMARY_ORDER.find(key => wantsPrimary[key]) ?? null;

  // The form itself only opens once the user chooses to start it. It opens
  // full screen, over the tab bar, as the body check-in does: one focused
  // task with Close as its way out. It sits beside each version of Today
  // below, in the same place, so Today changing underneath it (the check-in
  // moving from due to late, say) doesn't remount the form and lose answers.
  // Android's back button closes the Modal from any card, and the answers
  // live only in the form, so one stray press on the fourth question threw
  // the first three away. With anything unsaved, ask first. Close at the top
  // stays a plain close: pressing it is a choice, back is often a reflex.
  const closeCheckIn = () => {
    checkInDirtyRef.current = false;
    setStartedCheckIn(null);
  };
  const onCheckInBack = () => {
    if (!checkInDirtyRef.current) { closeCheckIn(); return; }
    Alert.alert('Leave this check-in?', 'Your answers so far won’t be saved.', [
      { text: 'Keep going', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: closeCheckIn },
    ]);
  };

  const checkInModal = (
    <Modal visible={startedCheckIn !== null} animationType="slide" onRequestClose={onCheckInBack}>
      {shownCheckIn && (
        <CheckInForm
          checkIn={shownCheckIn}
          activeDomains={activeDomains}
          baselines={baselines}
          completedCount={completedCount}
          totalCount={totalCount}
          timeFormat={timeFormat}
          onClose={closeCheckIn}
          onDirtyChange={onCheckInDirtyChange}
          onComplete={() => {
            closeCheckIn();
            // Detection re-runs once the answer reaches the server — see
            // use-outbox-runner.ts — not here, where it may still be queued.
            refresh();
          }}
        />
      )}
    </Modal>
  );

  const lastCompletedAt = lastCompleted?.completed_at ?? null;
  const timezone = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

  // "Your check-in window opens at 08:00" was shown for any empty day, so at
  // 08:15 with nothing scheduled it pointed the user at a time that had already
  // passed — the app reading as frozen at the start of the window. Compared in
  // the profile's timezone, not the device's, because that is where
  // window_start is configured.
  const windowNotYetOpen = (() => {
    if (!checkInSettings) return false;
    const { hours, minutes } = timeOfDayInTZ(new Date(nowMs), timezone);
    const [startH, startM] = checkInSettings.window_start.split(':').map(Number);
    return hours * 60 + minutes < startH * 60 + startM;
  })();

  // Moves one check-in. notified_at is cleared so the reminder fires again at
  // the new time rather than counting as already sent, and scheduled_date is
  // recomputed in the user's zone because a late-evening move can cross
  // midnight in UTC while still being the same local day.
  //
  // Through the outbox, so it works offline: the move shows at once (the
  // check-in overlay applies it) and the server, which sends the reminder,
  // learns of it on the next sync.
  const handleReschedule = async (target: CheckIn, newTimeIso: string) => {
    if (!user) return;
    setSaveFailed(false);
    const newScheduledAt = new Date(newTimeIso);
    const result = await submit(user.id, 'checkIn.reschedule', {
      checkInId: target.id,
      fields: {
        scheduled_at: newTimeIso,
        expires_at: new Date(newScheduledAt.getTime() + CHECK_IN_EXPIRY_MINUTES * 60_000).toISOString(),
        scheduled_date: new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(newScheduledAt),
        rescheduled_at: new Date().toISOString(),
        notified_at: null,
      },
    });
    if (result.status === 'rejected') {
      console.error('[Today] reschedule rejected:', result.error);
      setSaveFailed(true);
    }
    setReschedulingCheckIn(null);
    refresh();
  };

  // The sync line rides with the header so all three of Today's layouts —
  // due, late, and the dashboard — carry it.
  const header = (
    <>
      <AppLogoHeader
        trailing={
          <View style={styles.headerTrailing}>
            <Text style={styles.date}>{formatDate()}</Text>
            <ComfortButton active={comfort.active} onPress={() => setShowComfortSheet(true)} />
          </View>
        }
      />
      <SyncStatusBanner />
      <TimezoneNotice />
      {saveFailed && <SaveError style={{ marginBottom: 16 }} />}
    </>
  );

  /**
   * The one-tap check-in, offered only inside an armed comfort window.
   *
   * It submits exactly what the form would have submitted if the user had
   * opened it and touched nothing: every slider already rests at that domain's
   * own baseline rather than a flat 5, so this records "typical for me" — a
   * real answer, not a skip. That is why the copy is "Nothing unusual today"
   * and never "Skip": it is an affirmative claim about the day, which is the
   * only thing standing between this button and a masked flare.
   *
   * low_demand marks it so detection can cap its confidence at partial. The
   * row still counts toward coverage, because it genuinely is a data point.
   */
  const logAsUsual = async (target: CheckIn) => {
    if (!user) return;
    setSaveFailed(false);
    const values = activeDomains.reduce<Record<string, number>>(
      (acc, domain) => ({ ...acc, [domain]: Math.round(baselines[domain] ?? 5) }),
      {},
    );
    const result = await submit(user.id, 'checkIn.complete', {
      checkInId: target.id,
      completedAt: new Date().toISOString(),
      values,
      lowDemand: true,
    });
    if (result.status === 'rejected') {
      console.error('[Today] one-tap check-in rejected:', result.error);
      setSaveFailed(true);
      return;
    }
    trackCheckInCompleted(activeDomains.length);
    refresh();
  };

  // A check-in that is due, or one from earlier still inside its rescue
  // window, takes the whole screen — the same "one thing to do" treatment the
  // web app gives it, rather than being buried in the dashboard.
  if (activeCheckIn && !activeIsSnoozed) {
    return (
      <>
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.staticPage}>
          {header}
          <ComfortBanner comfort={comfort} timeFormat={timeFormat} onTurnOff={comfort.disarm} />
          <View style={styles.heroWrap}>
            <ActiveCheckInCard
              checkIn={activeCheckIn}
              nowMs={nowMs}
              timeFormat={timeFormat}
              onStart={() => setStartedCheckIn(activeCheckIn)}
              onSnooze={() => { setSnoozedId(activeCheckIn.id); setSnoozedUntil(Date.now() + 5 * 60_000); }}
              onLogAsUsual={() => logAsUsual(activeCheckIn)}
            />
          </View>
        </View>
        {showComfortSheet && <ComfortSheet comfort={comfort} onClose={() => setShowComfortSheet(false)} />}
      </SafeAreaView>
      {checkInModal}
      </>
    );
  }

  if (rescuableCheckIn && !rescuableIsSnoozed) {
    return (
      <>
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.staticPage}>
          {header}
          <ComfortBanner comfort={comfort} timeFormat={timeFormat} onTurnOff={comfort.disarm} />
          <View style={styles.heroWrap}>
            <LateCheckInCard
              onStart={() => setStartedCheckIn(rescuableCheckIn)}
              onLogAsUsual={() => logAsUsual(rescuableCheckIn)}
            />
          </View>
        </View>
        {showComfortSheet && <ComfortSheet comfort={comfort} onClose={() => setShowComfortSheet(false)} />}
      </SafeAreaView>
      {checkInModal}
      </>
    );
  }

  return (
    <>
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        {header}
        <ComfortBanner comfort={comfort} timeFormat={timeFormat} onTurnOff={comfort.disarm} />

        <ReturnCard lastCheckInAt={lastCheckInAt} />
        <OnBreakCard onChanged={refresh} />

        <SetupCards
          state={setupCards}
          onChanged={() => { setupCards.refresh(); refresh(); }}
          hasCheckedIn={hasEverCompletedCheckIn}
          onCheckInNow={() => setOpenBonus(true)}
          primary={primaryOwner === 'setup'}
          onWantsPrimary={wantPrimary.setup}
        />

        {/* One tip per app open, from the day after sign-up, once setup is
            done. Never above a snoozed check-in, or in comfort mode. */}
        <TipCard
          setup={setupCards}
          comfort={comfort}
          hidden={!!snoozedCheckIn}
          onAddEvent={() => { setMarkerError(null); setShowMarkerModal(true); }}
          onCheckInNow={() => setOpenBonus(true)}
        />

        {/* A measure that has been 0 at every check-in for 14 days: offer to
            stop asking. Never over a snoozed check-in, or in comfort mode. */}
        <StopTrackingPrompt
          hidden={!!snoozedCheckIn || comfort.active}
          onStopped={() => { setupCards.refresh(); refresh(); }}
        />

        {snoozedCheckIn && (
          <PendingCheckInCard
            checkIn={snoozedCheckIn}
            nowMs={nowMs}
            timeFormat={timeFormat}
            isLate={rescuableIsSnoozed}
            primary={primaryOwner === 'checkIn'}
            onResume={() => { setSnoozedId(null); setSnoozedUntil(null); setStartedCheckIn(snoozedCheckIn); }}
          />
        )}

        {/* Logging a past event, not a today-task — kept first and full width so
            it reads as a persistent utility rather than buried content. */}
        <Pressable
          onPress={() => { setMarkerError(null); setShowMarkerModal(true); }}
          style={({ pressed }) => [styles.addEvent, pressed && styles.pressed]}>
          <Text style={styles.addEventText}>+ Add an event</Text>
        </Pressable>
        {markerError && <Text style={styles.error}>{markerError}</Text>}

        {/* Sleep isn't a scheduled check-in, so it doesn't go through the
            check-in completion path — but it feeds sleep-connection and lag
            detection just the same. */}
        <SleepCard dayKey={dayKey} onLogged={refresh} primary={primaryOwner === 'sleep'} onWantsPrimary={wantPrimary.sleep} />

        {checkInsUnavailable && (
          <OfflineUnavailable detail="Today’s check-ins haven’t loaded on this phone yet. They will once you’re back online. Sleep, body and extra check-ins still work and sync later." />
        )}
        <View style={[styles.statusBlock, (checkInsUnavailable || isOnBreak(profile)) && { display: 'none' }]}>
          {allDone ? (
            <>
              <Text style={styles.statusHeading}>All done for today</Text>
              <Text style={styles.statusBody}>See you tomorrow</Text>
            </>
          ) : nextScheduled ? (
            <>
              <Text style={styles.nextLabel}>Next mind check-in</Text>
              <Text style={styles.nextTime}>{formatTime(nextScheduled.scheduled_at, timeFormat)}</Text>
              {afterNextScheduled && (
                <Text style={styles.nextThen}>then {formatTime(afterNextScheduled.scheduled_at, timeFormat)}</Text>
              )}
              {checkInSettings && (
                <Pressable onPress={() => setShowRescheduleList(true)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
                  <Text style={styles.reschedule}>Reschedule</Text>
                </Pressable>
              )}
            </>
          ) : totalCount === 0 ? (
            <>
              <Text style={styles.statusHeading}>
                {windowNotYetOpen && !schedulingError ? 'Your mind check-ins are coming' : 'Nothing scheduled yet'}
              </Text>
              {/* Before the active window opens there is genuinely nothing
                  scheduled yet, which used to read as "this should resolve
                  shortly" — indistinguishable from something being broken. Say
                  when they'll start instead. Once the window is open an empty
                  day is not normal, so say that rather than repeating an
                  opening time that has already passed. */}
              <Text style={styles.statusBody}>
                {schedulingError
                  ? schedulingError
                  : !checkInSettings
                    ? 'Nothing is scheduled for today yet.'
                    : windowNotYetOpen
                      ? `Check-ins start at ${formatWindowTime(checkInSettings.window_start, timeFormat)}.`
                      : "Today's check-ins haven't been set up yet."}
              </Text>
              {(schedulingError || (!windowNotYetOpen && checkInSettings)) && (
                <Pressable onPress={refresh} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
                  <Text style={styles.reschedule}>Try again</Text>
                </Pressable>
              )}
            </>
          ) : (
            <Text style={styles.statusBody}>Mind check-ins have finished for today</Text>
          )}
        </View>

        {lastCompletedAt && isWithinEditWindow(lastCompletedAt) && (
          <Pressable
            onPress={() => setEditingCheckIn(lastCompleted)}
            accessibilityRole="button"
            accessibilityLabel={`Edit last check-in, ${getMinutesRemaining(lastCompletedAt)} minutes remaining`}
            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
            <Text style={styles.editButtonText}>Edit last check-in</Text>
            <Text style={styles.editButtonMeta}>{getMinutesRemaining(lastCompletedAt)} min remaining</Text>
          </Pressable>
        )}

        {lastCompletedAt && wasRecentlyCompleted(lastCompletedAt) && (
          <Text style={styles.windowClosed}>Editing window closed</Text>
        )}

        {/* The first check-in is a setup step now, offered by SetupCards
            straight after what and when (first-run guide). */}

        {user && followUpAppointment && (
          <AppointmentFollowUpCard
            key={followUpAppointment.id}
            userId={user.id}
            appointment={followUpAppointment}
            onClose={() => setFollowUpAppointment(null)}
          />
        )}

        {upcomingAppointment && <AppointmentReminderCard appointment={upcomingAppointment} />}

        <BonusCheckInCard
          activeDomains={activeDomains}
          baselines={baselines}
          forceOpen={openBonus}
          onForceOpenHandled={() => setOpenBonus(false)}
          onLogged={refresh}
          first={!hasEverCompletedCheckIn}
          showTrigger={checkedInBeforeThisOpen === true}
        />

        {/* Body logging, in the web app's own order: the optional morning
            prompt, then the evening card. Both were only reachable from
            Settings here until the Settings rebuild moved them out. */}
        <MorningBodyCheckInCard dayKey={dayKey} primary={primaryOwner === 'morningBody'} onWantsPrimary={wantPrimary.morningBody} />
        <BodyCheckInCard dayKey={dayKey} timeFormat={timeFormat} dayStartsAt={checkInSettings?.window_start} primary={primaryOwner === 'body'} onWantsPrimary={wantPrimary.body} />

        {/* Stepping away is allowed, and is always in the same place. */}
        <TakeABreakLink onChanged={refresh} />
      </ScrollView>

      {showMarkerModal && (
        <MarkerModal
          onSave={async input => {
            try {
              await createMarker(input);
              refresh();
            } catch (e) {
              console.error('[Today] createMarker error:', e);
              setMarkerError('That event didn’t save. What you wrote is still here. Try again.');
            }
          }}
          onClose={() => setShowMarkerModal(false)}
          cycleTrackingEnabled={profile?.cycle_tracking_enabled ?? false}
        />
      )}

      {showRescheduleList && checkInSettings && (
        <RescheduleListSheet
          allCheckIns={allCheckIns}
          timeFormat={timeFormat}
          onSelect={ci => { setShowRescheduleList(false); setReschedulingCheckIn(ci); }}
          onClose={() => setShowRescheduleList(false)}
        />
      )}

      {reschedulingCheckIn && checkInSettings && (
        <RescheduleTimePickerSheet
          checkIn={reschedulingCheckIn}
          settings={checkInSettings}
          allCheckIns={allCheckIns}
          timeFormat={timeFormat}
          timezone={timezone}
          onConfirm={newTime => handleReschedule(reschedulingCheckIn, newTime)}
          onBack={() => { setReschedulingCheckIn(null); setShowRescheduleList(true); }}
          onClose={() => setReschedulingCheckIn(null)}
        />
      )}

      {editingCheckIn && (
        <EditCheckInModal
          checkIn={editingCheckIn}
          activeDomains={activeDomains}
          baselines={baselines}
          onClose={() => setEditingCheckIn(null)}
          onSaved={() => { setEditingCheckIn(null); refresh(); }}
        />
      )}
      {showComfortSheet && <ComfortSheet comfort={comfort} onClose={() => setShowComfortSheet(false)} />}
    </SafeAreaView>
    {checkInModal}
    </>
  );
}

const useStyles = makeComfortStyles(makeStyles);

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  root: { flex: 1, backgroundColor: th.colors.ground },
  page: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 60 },
  staticPage: { flex: 1, paddingHorizontal: 20, paddingTop: 20 },
  // The due card sits at the foot of the screen, within thumb reach, rather
  // than under the header with the rest of the screen empty. The scene already
  // ends above the tab bar, so this padding is breathing room, not clearance.
  // In the website demo the tour's first card sits in that same spot and
  // would cover the Log now it asks the visitor to tap, so there it stays up top.
  heroWrap: { flex: 1, paddingTop: 24, paddingBottom: SPACE['4'], justifyContent: IS_DEMO ? 'flex-start' : 'flex-end' },
  pressed: { opacity: 0.7 },
  date: { fontSize: t.fs(TYPE.caption.fontSize), lineHeight: t.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
  headerTrailing: { flexDirection: 'row', alignItems: 'center', gap: 10 },

  addEvent: {
    borderWidth: 1.5, borderColor: th.colors.lineStrong, borderRadius: RADIUS.pill, minHeight: SIZE.control,
    justifyContent: 'center', paddingHorizontal: 14, alignItems: 'center', marginBottom: 20,
  },
  addEventText: { fontSize: t.fs(15), fontWeight: '700', color: th.colors.ink },
  error: { fontSize: t.fs(13), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },

  statusBlock: { paddingTop: 12, marginBottom: 24 },
  // Caption, not the uppercase `label` style: that is for chart captions only.
  nextLabel: { fontSize: t.fs(TYPE.caption.fontSize), lineHeight: t.fs(TYPE.caption.lineHeight), fontWeight: '600', color: th.colors.inkMuted, marginBottom: 8 },
  // The one figure on Today's dashboard, in the `stat` style.
  nextTime: { fontSize: t.fs(TYPE.stat.fontSize), lineHeight: t.fs(TYPE.stat.lineHeight + 4), fontWeight: '800', color: th.colors.ink, letterSpacing: TYPE.stat.letterSpacing },
  nextThen: { fontSize: t.fs(14), color: th.colors.inkMuted, marginTop: 4 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 2 },
  reschedule: { fontSize: t.fs(14), fontWeight: '600', color: th.colors.link },
  statusHeading: { fontSize: t.fs(20), fontWeight: '600', color: th.colors.ink, marginBottom: 6 },
  statusBody: { fontSize: t.fs(15), color: th.colors.ink, lineHeight: 22 },

  editButton: {
    backgroundColor: th.colors.raised,
    borderRadius: RADIUS.pill, minHeight: SIZE.target, paddingVertical: 12, paddingHorizontal: 16, marginBottom: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  editButtonText: { fontSize: t.fs(13), color: b.text },
  editButtonMeta: { fontSize: t.fs(13), color: th.colors.inkMuted },
  windowClosed: { fontSize: t.fs(13), color: th.colors.inkMuted, marginBottom: 16 },

  });
}
