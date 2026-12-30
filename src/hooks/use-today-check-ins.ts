import { useCallback, useEffect, useRef, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { resolveActiveDomains } from '@/lib/domains';
import { RESCUE_WINDOW_MS } from '@/lib/constants';
import { readCache, writeCache } from '@/lib/offline/cache';
import { isOnline, subscribeOnline } from '@/lib/offline/connectivity';
import { onSynced, pendingPayloads } from '@/lib/offline/outbox';
import { overlayBaselines, overlayCheckIns, overlayCheckInSettings } from '@/lib/offline/overlays';
import { ensureTodayCheckIns } from '@/lib/scheduler';
import { Baseline, CheckIn, CheckInSettings, DomainType, supabase } from '@/lib/supabase';
import type { TimeFormat } from '@/lib/time-format';

interface State {
  loading: boolean;
  activeDomains: DomainType[];
  baselines: Record<DomainType, number>;
  completedCount: number;
  totalCount: number;
  /** Due now and still inside its expiry window. */
  activeCheckIn: CheckIn | null;
  /** Past its expiry window but still completable — see the rescue rules below. */
  rescuableCheckIn: CheckIn | null;
  /** Nothing left pending, and at least one was answered. */
  allDone: boolean;
  nextScheduled: CheckIn | null;
  /** The one after nextScheduled — Today shows it as "then HH:MM". */
  afterNextScheduled: CheckIn | null;
  /** Most recently completed check-in today, for the edit-window affordance. */
  lastCompleted: CheckIn | null;
  /** Every check-in scheduled for today, in time order. */
  allCheckIns: CheckIn[];
  /** Whether this account has ever completed a check-in of any kind —
   *  scheduled or bonus, today or on any earlier day. completedCount cannot
   *  answer that: it counts today's scheduled rows only, and a bonus check-in
   *  is inserted with no scheduled_date (deliberately, so an extra log doesn't
   *  inflate the day's "2 of 4"), so three bonus check-ins still left it at 0. */
  hasEverCompletedCheckIn: boolean;
  /** When the most recent mind check-in was completed, scheduled or bonus.
   *  null if there has never been one, or if that could not be read. */
  lastCheckInAt: string | null;
  /** From check_in_settings, not the profile — every clock time on Today is
   *  rendered through lib/time-format.ts with this. */
  timeFormat: TimeFormat;
  /** The whole row: rescheduling validates against window_start/window_end. */
  checkInSettings: CheckInSettings | null;
  /** Why today has no check-ins, when the reason is a failure rather than an
   *  empty window. Shown on Today so a scheduling problem is visible instead of
   *  looking like the day simply hasn't started. */
  schedulingError: string | null;
  /** Today's check-ins couldn't be read and none were saved for today: the
   *  empty day on screen is "don't know", not "nothing scheduled". */
  checkInsUnavailable: boolean;
}

/** The last day's reads that all came back, kept for when the next ones can't. */
interface TodayCache {
  date: string;
  checkIns: CheckIn[];
  settings: CheckInSettings | null;
  baselines: Baseline[];
}

const EMPTY: State = {
  loading: true,
  activeDomains: [],
  baselines: {} as Record<DomainType, number>,
  completedCount: 0,
  totalCount: 0,
  activeCheckIn: null,
  rescuableCheckIn: null,
  allDone: false,
  nextScheduled: null,
  afterNextScheduled: null,
  lastCompleted: null,
  allCheckIns: [],
  hasEverCompletedCheckIn: false,
  lastCheckInAt: null,
  timeFormat: '12hr',
  checkInSettings: null,
  schedulingError: null,
  checkInsUnavailable: false,
};

/**
 * Scoped port of the data-fetching slice of the web app's TodayScreen.tsx —
 * NOT the full screen. Now also returns what the homescreen needs to render
 * the next-check-in block and the ten-minute edit affordance: the check-in
 * after next, the most recent completed one, and the full day's list.
 *
 * Still not ported: the 5-minute snooze, day summaries, and milestones.
 */
export function useTodayCheckIns() {
  const { user, profile } = useAuth();
  const [state, setState] = useState<State>(EMPTY);
  const scheduledForDay = useRef<string | null>(null);
  const lastLoadFoundNothing = useRef(false);
  /** Bumped per load(), so a slower earlier load can't overwrite a newer one. */
  const loadGen = useRef(0);

  const load = useCallback(async () => {
    if (!user) return;
    // No `loading: true` here. Only the very first load shows the loading
    // screen (EMPTY starts with it); a refresh keeps the current day on
    // screen. Setting it on every refresh made Today return its loading
    // screen ahead of the check-in form, so resuming the app, or the clock
    // passing the next check-in time, unmounted a half-answered check-in.
    const gen = ++loadGen.current;

    const timezone = profile?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

    // Scheduling is a once-a-day job, not something every refresh should
    // attempt. load() re-runs on a timer tick and on app resume, and each of
    // those calling the scheduler is what turned a latent race into a frequent
    // one. Guarded per local day; the scheduler is idempotent and serialised as
    // well, so this is belt and braces rather than the only defence.
    //
    // The exception is a day that came back genuinely empty. Whatever made the
    // scheduler return without inserting — a failed settings read, a dropped
    // connection, a timezone edge at the window boundary — the once-a-day guard
    // would then hold for the rest of the day and leave the user staring at
    // "your check-ins are coming" until midnight. That is the "still stuck at
    // 8:00am" report. Retrying is safe: ensureTodayCheckIns re-checks for
    // existing rows, shares one in-flight promise, and the check_ins_daily_limit
    // trigger caps the day regardless of how often it is called.
    const todayKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    let schedulingError: string | null = null;
    // Offline, scheduling can only fail, and the failure isn't worth showing:
    // the server's own hourly job schedules the day regardless. The day key
    // isn't claimed, so the first load back online schedules as usual.
    if (isOnline() && (scheduledForDay.current !== todayKey || lastLoadFoundNothing.current)) {
      scheduledForDay.current = todayKey;
      try {
        await ensureTodayCheckIns(user.id, timezone);
      } catch (e) {
        // Kept rather than rethrown: the rest of the day's data still loads and
        // is still worth showing. The message is rendered under the empty state.
        // A calm sentence, not the exception's text, which is written for
        // the log. The detail is logged below.
        schedulingError = 'Today’s check-ins didn’t set up. Nothing you’ve logged is affected.';
        console.error('[useTodayCheckIns] scheduling failed:', e);
      }
    }

    const todayLocal = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

    const [checkInsRes, settingsRes, baselinesRes, everRes] = await Promise.all([
      supabase.from('check_ins').select('*').eq('user_id', user.id).eq('scheduled_date', todayLocal).order('scheduled_at', { ascending: true }),
      supabase.from('check_in_settings').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('baselines').select('*').eq('user_id', user.id).eq('is_current', true).order('set_at', { ascending: false }),
      // Deliberately not scoped to today or to scheduled rows — see
      // hasEverCompletedCheckIn. The newest one, because its time also says
      // how long it has been (lastCheckInAt, for the return card).
      supabase.from('check_ins').select('id, completed_at').eq('user_id', user.id).eq('status', 'completed').order('completed_at', { ascending: false }).limit(1),
    ]);

    // Offline, or a read that failed: fall back to the last copy that came
    // back whole. Check-ins only from the same day — yesterday's would be
    // offered as due — but settings and baselines carry over, because without
    // them the form has no domains to ask about.
    const anyFailed = !!(checkInsRes.error || settingsRes.error || baselinesRes.error);
    const cached = anyFailed ? await readCache<TodayCache>(user.id, 'today') : null;
    const checkInRows: CheckIn[] = checkInsRes.error
      ? (cached?.date === todayLocal ? cached.checkIns : [])
      : ((checkInsRes.data as CheckIn[] | null) ?? []);
    const settingsRow: CheckInSettings | null = settingsRes.error
      ? (cached?.settings ?? null)
      : ((settingsRes.data as CheckInSettings | null) ?? null);
    const baselineRows: Baseline[] = baselinesRes.error
      ? (cached?.baselines ?? [])
      : ((baselinesRes.data as Baseline[] | null) ?? []);
    if (!anyFailed) {
      writeCache(user.id, 'today', { date: todayLocal, checkIns: checkInRows, settings: settingsRow, baselines: baselineRows } satisfies TodayCache);
    }

    // Settings and baselines changed offline apply straight away.
    const settingsNow = overlayCheckInSettings(settingsRow);
    const activeDomains = resolveActiveDomains(settingsNow);

    const baselines = {} as Record<DomainType, number>;
    overlayBaselines(baselineRows).forEach(b => {
      if (baselines[b.domain] === undefined) baselines[b.domain] = b.baseline_score;
    });

    // Answers still waiting in the outbox count as answered: a check-in done
    // offline must not come back as due, or be marked expired below.
    // Re-sorted because a reschedule waiting in the outbox can move a check-in
    // past another one, and "next" below is read off the order.
    const fetched = overlayCheckIns(checkInRows)
      .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
    // The clock is read here (data-fetch time), not during render, so these
    // stay off-limits to the "impure during render" lint rule — a snapshot per
    // load() call rather than a live-ticking clock.
    const now = Date.now();

    // ── Expiry and rescue, ported from the web app's TodayScreen.tsx ────────
    //
    // Nothing expired check-ins natively before this: a row stayed `pending`
    // in the database indefinitely, so a check-in missed at 09:00 was still
    // being presented as due at midnight, and every later one queued behind
    // it. Rows are marked expired here rather than by a job, exactly as on the
    // web, so the two apps agree about what a missed check-in is.
    //
    // One past-expiry check-in can still be rescued, but only when nothing
    // else is currently due and the next scheduled one is at least 90 minutes
    // off. Answering a stale check-in right before the next one would put two
    // near-simultaneous samples in the day, which the detectors would read as
    // two independent readings of the same moment.
    const nowPlus2Min = now + 2 * 60_000;
    const isActive = (c: CheckIn) =>
      c.status === 'pending'
      && new Date(c.scheduled_at).getTime() <= nowPlus2Min
      && new Date(c.expires_at).getTime() >= now;

    const pastExpiry = fetched.filter(c => c.status === 'pending' && new Date(c.expires_at).getTime() < now);
    const fullyExpiredIds = new Set<string>();
    let rescuable: CheckIn | null = null;

    if (pastExpiry.length > 0) {
      const nextPendingMs = fetched
        .filter(c => c.status === 'pending' && new Date(c.scheduled_at).getTime() > now)
        .map(c => new Date(c.scheduled_at).getTime())
        .sort((a, b) => a - b)[0];
      const gapToNext = nextPendingMs !== undefined ? nextPendingMs - now : Infinity;

      if (!fetched.some(isActive) && gapToNext >= RESCUE_WINDOW_MS) {
        // Only the most recent of them; anything older expires normally.
        const sorted = [...pastExpiry].sort(
          (a, b) => new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime());
        rescuable = sorted[0];
        sorted.slice(1).forEach(c => fullyExpiredIds.add(c.id));
      } else {
        pastExpiry.forEach(c => fullyExpiredIds.add(c.id));
      }
    }

    // Not queued: expiry is recomputed from the clock on every load, so a
    // write missed offline is simply made by the next load that's online.
    if (fullyExpiredIds.size > 0 && isOnline()) {
      await Promise.all([...fullyExpiredIds].map(id =>
        // Only while still pending: this list can be a moment old, and a
        // check-in answered in that moment must not be marked missed.
        supabase.from('check_ins').update({ status: 'expired' }).eq('id', id).eq('status', 'pending')));
    }

    const todaysCheckIns = fetched.map(c =>
      (fullyExpiredIds.has(c.id) ? { ...c, status: 'expired' as const } : c));

    const activeCheckIn = todaysCheckIns.find(isActive) ?? null;
    const upcoming = todaysCheckIns.filter(c => c.status === 'pending' && new Date(c.scheduled_at).getTime() > now);
    const nextScheduled = upcoming[0] ?? null;
    const afterNextScheduled = upcoming[1] ?? null;
    // Latest completion, not the last row in schedule order — a bonus check-in
    // is inserted with scheduled_at = now, so schedule order and completion
    // order can disagree, and the edit window belongs to whatever was actually
    // filled in most recently.
    const lastCompleted = todaysCheckIns
      .filter(c => c.status === 'completed' && c.completed_at)
      .sort((a, b) => new Date(b.completed_at!).getTime() - new Date(a.completed_at!).getTime())[0] ?? null;

    const completedCount = todaysCheckIns.filter(c => c.status === 'completed').length;
    const totalCount = todaysCheckIns.length;
    if (gen !== loadGen.current) return;
    lastLoadFoundNothing.current = totalCount === 0;

    setState({
      loading: false,
      activeDomains,
      baselines,
      completedCount,
      totalCount,
      activeCheckIn,
      rescuableCheckIn: activeCheckIn ? null : rescuable,
      // Not `completed === total`: once anything expires that can never be
      // true, and the day would read as still in progress at midnight.
      allDone: totalCount > 0 && completedCount > 0 && todaysCheckIns.every(c => c.status !== 'pending'),
      nextScheduled,
      afterNextScheduled,
      lastCompleted,
      allCheckIns: todaysCheckIns,
      // A failed query reads as "has checked in before", which at worst hides
      // a first-run prompt — the opposite default would put that prompt in
      // front of a long-standing user every time the network hiccuped.
      hasEverCompletedCheckIn: everRes.error
        || pendingPayloads('checkIn.complete').length > 0
        || pendingPayloads('checkIn.bonus').length > 0
        ? true
        : (everRes.data?.length ?? 0) > 0,
      // One waiting to sync is newer than anything the server holds.
      lastCheckInAt: pendingPayloads('checkIn.complete').length > 0 || pendingPayloads('checkIn.bonus').length > 0
        ? new Date().toISOString()
        : ((everRes.data?.[0] as { completed_at?: string | null } | undefined)?.completed_at ?? null),
      timeFormat: (settingsNow?.time_format as TimeFormat | undefined) ?? '12hr',
      checkInSettings: settingsNow,
      // Only worth showing when it actually left the day empty.
      schedulingError: totalCount === 0 ? schedulingError : null,
      checkInsUnavailable: !!checkInsRes.error && cached?.date !== todayLocal,
    });
  }, [user, profile?.timezone]);

  useEffect(() => {
    load();
  }, [load]);

  // Back online, and after the outbox has sent something: re-read, so the
  // day moves from the offline copy to what the server now holds.
  useEffect(() => {
    const offOnline = subscribeOnline(() => { if (isOnline()) load(); });
    const offSynced = onSynced(() => { load(); });
    return () => { offOnline(); offSynced(); };
  }, [load]);

  return { ...state, refresh: load };
}
