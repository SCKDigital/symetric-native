import { SaveError } from '@/components/shared/save-error';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';

import BodyCheckIn from '@/components/body/body-check-in';
import MorningBodyCheckIn, { MORNING_LABELS } from '@/components/body/morning-body-check-in';
import { useAuth } from '@/contexts/auth-context';
import { supabase } from '@/lib/supabase';
import type { BodyDomainType } from '@/lib/supabase';
import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import { formatWindowTime, type TimeFormat } from '@/lib/time-format';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { BODY_DOMAINS, CHECKIN_BODY_DOMAIN_ORDER, resolveMorningDomains } from '@/lib/body/constants';
import { loadBodyBaselines } from '@/lib/body/load-body-baselines';
import { trackBodyCheckInCompleted } from '@/lib/analytics';
import { addDays, todayDateString } from '@/lib/date-utils';
import { readCache, writeCache } from '@/lib/offline/cache';
import { pendingPayloads, submit } from '@/lib/offline/outbox';
import type { Theme } from '@/theme/theme';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, SPACE } from '@/theme/tokens.generated';

// Ports of the web app's BodyCheckInCard.tsx and MorningBodyCheckInCard.tsx —
// the Today entry points into the body check-in forms. Native already had both
// forms, but reached them from two buttons buried in Settings; the Settings
// rebuild drops those, so without these cards there would be no way to log a
// body check-in at all.
//
// Both are gated purely on the profile's own body fields and its
// body_available_from / body_morning_time clock, never on check_in_settings'
// window — body tracking is deliberately independent of the mind scheduler.
//
// BodyCheckInCard also carries the one-tap, "Typical, save": body domains
// (pain, breathlessness, dizziness, gut, exhaustion) are exactly what is
// hardest to rate in detail during a bad hour. It saves each symptom's own
// rolling baseline, flagged low_demand, without opening the form, and is
// offered only once every symptom asked has a baseline (seven logged days).
// Until 2026-12-19 it was offered only inside an armed comfort window, and
// before a baseline existed it saved the midpoint.
//
// After midnight and until her day starts, the evening card offers the day
// that has just ended ("Yesterday's is still open") instead of "Opens at
// 5:00 pm".
//
// The one-tap is on the evening card only. The morning form now has its own
// baselines too, so a morning one-tap could be built the same way.

function parseTimeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
}

function minutesToTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function TickIcon() {
  const th = useTheme();
  return (
    <Svg width={18} height={18} viewBox="0 0 16 16" fill="none" stroke={th.colors.ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={8} cy={8} r={6.5} />
      <Polyline points="5.2 8 7.2 10 10.8 6" />
    </Svg>
  );
}

/**
 * Whether a day's row holds an evening entry. The morning check-in writes to
 * the same row, so "a row exists" called the evening logged after only the
 * morning: the card read "Logged", lost its button and "Typical, save", and
 * a morning-only yesterday hid "Yesterday's is still open". A row with no
 * morning stamp was made by the evening; one with it counts once an evening
 * rating, a note or the one-tap flag is there.
 */
function hasEveningEntry(row: Record<string, unknown> | null | undefined): boolean {
  if (!row) return false;
  if (row.morning_logged_at == null) return true;
  return row.low_demand === true
    || (typeof row.note === 'string' && row.note.trim() !== '')
    || CHECKIN_BODY_DOMAIN_ORDER.some(d => row[d] != null);
}

/** The same test for entries still waiting to sync. */
function hasPendingEvening(date: string): boolean {
  return pendingPayloads('body.save').some(p => p.entryDate === date)
    || pendingPayloads('body.upsert').some(p => p.entryDate === date && !('morning_logged_at' in p.fields));
}

/** When the day is taken to start if Today has no check-in hours to pass. */
const DEFAULT_DAY_START = '04:00';

export function BodyCheckInCard({ timeFormat, dayStartsAt, dayKey, primary = false, onWantsPrimary }: {
  timeFormat: TimeFormat;
  /** Today's date. Today stays mounted overnight, so the card re-reads what
   *  is logged when this changes; it used to keep yesterday's "Logged". */
  dayKey?: string;
  /** 'HH:MM', the start of her check-in hours. Until then, an evening that
   *  ran past midnight can still log the day it belongs to. */
  dayStartsAt?: string;
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
  /** Tells Today whether a body check-in is due now. */
  onWantsPrimary?: (wants: boolean) => void;
}) {
  const { active } = useComfort();
  const styles = useStyles(active);
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggedToday, setLoggedToday] = useState(false);
  // Unknown until checked, so the carry-over below never flashes up for a
  // day that was logged.
  const [loggedYesterday, setLoggedYesterday] = useState<boolean | null>(null);
  // Whether every symptom asked has a baseline of its own (seven logged
  // days). "Typical, save" is not offered before then: there is no typical
  // to save (Reminders guide).
  const [hasBaselines, setHasBaselines] = useState(false);
  const [loggingAsUsual, setLoggingAsUsual] = useState(false);
  const [asUsualFailed, setAsUsualFailed] = useState(false);

  const enabled = profile?.body_tracking_enabled ?? false;
  const availableFrom = profile?.body_available_from ?? '17:00';
  // After midnight and before her day starts, the evening still belongs to
  // yesterday. The card used to say "Opens at 5:00 pm" at 12:40 am, to
  // someone still up and not yet logged.
  const dayStart = dayStartsAt?.slice(0, 5) || DEFAULT_DAY_START;
  const carryUntil = Math.min(parseTimeToMinutes(dayStart), parseTimeToMinutes(availableFrom));
  const inCarryOver = nowMinutes() < carryUntil;
  // Not on the day body tracking was turned on: there is no yesterday to log.
  const consentDay = profile?.body_consent_recorded_at ? new Date(profile.body_consent_recorded_at) : null;
  const startedToday = consentDay !== null && consentDay.toDateString() === new Date().toDateString();
  const carryOver = enabled && inCarryOver && loggedYesterday === false && !startedToday;

  // profiles.body_domains_active's DB default/history can still carry the
  // legacy 'exertion' value — filtering through CHECKIN_BODY_DOMAIN_ORDER
  // drops it, same defensive pattern body-check-in.tsx and
  // body-cluster-detection.ts both already use.
  const activeDomains: BodyDomainType[] = profile?.body_domains_active?.length
    ? CHECKIN_BODY_DOMAIN_ORDER.filter(d => profile.body_domains_active.includes(d) || BODY_DOMAINS[d].required)
    : CHECKIN_BODY_DOMAIN_ORDER;
  const activeKey = activeDomains.join(',');

  const refreshLoggedState = useCallback(async () => {
    if (!user || !enabled) return;
    const today = todayDateString();
    const { data, error } = await supabase
      .from('body_checkins').select('*')
      .eq('user_id', user.id).eq('entry_date', today).maybeSingle();
    // An entry still waiting to sync counts as logged; offline, so does the
    // last answer the server gave for today.
    const pending = hasPendingEvening(today);
    const onServer = hasEveningEntry(data as Record<string, unknown> | null);
    let logged = onServer || pending;
    if (error) {
      logged = logged || (await readCache<string>(user.id, 'bodyLoggedDate')) === today;
    } else if (onServer) {
      writeCache(user.id, 'bodyLoggedDate', today);
    }
    setLoggedToday(logged);

    if (inCarryOver) {
      const yesterday = addDays(today, -1);
      const { data: before, error: beforeError } = await supabase
        .from('body_checkins').select('*')
        .eq('user_id', user.id).eq('entry_date', yesterday).maybeSingle();
      const pendingBefore = hasPendingEvening(yesterday);
      // Offline it stays unknown, and the carry-over is not offered.
      setLoggedYesterday(beforeError && !pendingBefore ? null : hasEveningEntry(before as Record<string, unknown> | null) || pendingBefore);
    }

    const baselines = await loadBodyBaselines(user.id, today);
    setHasBaselines(activeKey.split(',').every(d => baselines[d as BodyDomainType] != null));
  }, [user, enabled, inCarryOver, activeKey, dayKey]);

  useEffect(() => {
    // Async fetch-on-mount: refreshLoggedState only setStates after its await.
    // See use-today-check-ins.ts for why the linter can't see that.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshLoggedState();
  }, [refreshLoggedState]);

  const due = (enabled && !loggedToday && nowMinutes() >= parseTimeToMinutes(availableFrom)) || carryOver;
  useEffect(() => { onWantsPrimary?.(due); }, [onWantsPrimary, due]);
  useEffect(() => () => onWantsPrimary?.(false), [onWantsPrimary]);

  /**
   * The one-tap, "Typical, save". Offered once every symptom asked has a
   * baseline of its own, in or out of a comfort window: it exists for the
   * days when opening the form is too much, and those are not only the days
   * comfort mode was armed for. Saves each domain's own rolling baseline,
   * flagged low_demand, without opening the form.
   */
  const logAsUsual = async () => {
    if (!user || loggingAsUsual) return;
    setLoggingAsUsual(true);
    setAsUsualFailed(false);
    try {
      const today = todayDateString();
      // Same loader as the form, so offline this uses the last baselines
      // computed rather than the flat midpoint.
      const baselines = await loadBodyBaselines(user.id, today);

      const fields: Record<string, unknown> = { low_demand: true };
      for (const d of activeDomains) {
        // No baseline, no value: never the midpoint dressed up as typical.
        if (baselines[d] != null) fields[d] = baselines[d];
      }

      // insertOnly: like the plain insert it replaces, this never overwrites
      // a row the day already has.
      const result = await submit(user.id, 'body.upsert', { entryDate: today, fields, insertOnly: true });
      if (result.status === 'rejected') {
        console.error('[BodyCheckInCard] one-tap check-in rejected:', result.error);
        setAsUsualFailed(true);
        return;
      }
      trackBodyCheckInCompleted(activeDomains.length, 0, false);
      setLoggedToday(true);
    } finally {
      setLoggingAsUsual(false);
    }
  };

  if (!enabled) return null;

  if (carryOver) {
    return (
      <>
        <View style={styles.card}>
          <Text style={styles.eyebrow}>Body check-in</Text>
          <View style={styles.statusBlock}>
            <Text style={styles.status}>Yesterday’s is still open</Text>
            <Text style={styles.statusNote}>Until {formatWindowTime(minutesToTime(carryUntil), timeFormat)}.</Text>
          </View>
          <Pressable
            onPress={() => setOpen(true)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cta, !primary && styles.ctaSecondary, pressed && styles.pressed]}>
            <Text style={[styles.ctaText, !primary && styles.ctaTextSecondary]}>Log yesterday’s check-in</Text>
          </Pressable>
        </View>
        <BodyCheckIn key="yesterday" visible={open} initialDate={addDays(todayDateString(), -1)} onClose={() => { setOpen(false); refreshLoggedState(); }} />
      </>
    );
  }

  // Before the evening window opens, say so rather than rendering nothing.
  // An absent card is indistinguishable from a broken one, and "it opens at
  // 17:00" is the answer to the question someone is actually asking when they
  // look for it and it isn't there.
  if (nowMinutes() < parseTimeToMinutes(availableFrom)) {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Body check-in</Text>
        <Text style={styles.status}>Opens at {formatWindowTime(availableFrom, timeFormat)}</Text>
      </View>
    );
  }

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Body check-in</Text>
        <View style={styles.statusRow}>
          {loggedToday && <TickIcon />}
          <Text style={styles.status}>{loggedToday ? 'Logged' : 'Now open'}</Text>
        </View>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, (loggedToday || !primary) && styles.ctaSecondary, pressed && styles.pressed]}>
          <Text style={[styles.ctaText, (loggedToday || !primary) && styles.ctaTextSecondary]}>
            {loggedToday ? 'Edit' : 'Log body check-in'}
          </Text>
        </Pressable>
        {hasBaselines && !loggedToday ? (
          <Pressable
            onPress={logAsUsual}
            disabled={loggingAsUsual}
            accessibilityRole="button"
            style={({ pressed }) => [pressed && styles.pressed]}>
            <Text style={styles.asUsual}>{loggingAsUsual ? 'Saving…' : 'Typical, save'}</Text>
          </Pressable>
        ) : null}
        {asUsualFailed && <SaveError />}
      </View>

      <BodyCheckIn key="today" visible={open} onClose={() => { setOpen(false); refreshLoggedState(); }} />
    </>
  );
}

const morningDismissKey = (userId: string) => `symetric:morningBodyDismissed:${userId}`;

export function MorningBodyCheckInCard({ dayKey, primary = false, onWantsPrimary }: {
  /** Today's date: re-read on a new day (see BodyCheckInCard). */
  dayKey?: string;
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
  /** Tells Today whether the morning check-in is on show. */
  onWantsPrimary?: (wants: boolean) => void;
} = {}) {
  const styles = useStyles(useComfort().active);
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggedToday, setLoggedToday] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const enabled = profile?.body_morning_enabled ?? false;
  const morningTime = profile?.body_morning_time ?? '08:00';
  // What the form will actually ask (see resolveMorningDomains), so the card
  // never names a symptom the form then leaves out.
  const morningDomains = resolveMorningDomains(profile?.body_morning_domains, profile?.body_domains_active);
  // The form's own morning wording ("Fatigue on waking", not the evening
  // "Fatigue across the day"), read as one sentence: "Fatigue on waking, joint
  // & muscle pain and dizziness".
  const morningLabels = morningDomains
    .map(d => MORNING_LABELS[d] ?? BODY_DOMAINS[d]?.label)
    .filter((l): l is string => Boolean(l))
    .map((l, i) => (i === 0 ? l : l.toLowerCase()));
  const morningNames = morningLabels.length > 1
    ? `${morningLabels.slice(0, -1).join(', ')} and ${morningLabels[morningLabels.length - 1]}`
    : morningLabels.join('');

  const refreshLoggedState = useCallback(async () => {
    if (!user || !enabled) return;
    const today = todayDateString();
    // morning_logged_at, not one symptom's column: she chooses which symptoms
    // the morning asks, and the card stayed up for anyone who had not chosen
    // fatigue. A morning entry still waiting to sync counts too.
    const { data } = await supabase
      .from('body_checkins').select('morning_logged_at')
      .eq('user_id', user.id).eq('entry_date', today).maybeSingle();
    const pending = pendingPayloads('body.upsert').some(p => p.entryDate === today && 'morning_logged_at' in p.fields);
    setLoggedToday(data?.morning_logged_at != null || pending);
    // "Not today" holds for the day, not just until the app is next opened.
    const dismissedOn = await AsyncStorage.getItem(morningDismissKey(user.id)).catch(() => null);
    setDismissed(dismissedOn === today);
  }, [user, enabled, dayKey]);

  useEffect(() => {
    // Async fetch-on-mount: refreshLoggedState only setStates after its await.
    // See use-today-check-ins.ts for why the linter can't see that.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshLoggedState();
  }, [refreshLoggedState]);

  const showing = enabled && nowMinutes() >= parseTimeToMinutes(morningTime) && !loggedToday && !dismissed;
  useEffect(() => { onWantsPrimary?.(showing); }, [onWantsPrimary, showing]);
  useEffect(() => () => onWantsPrimary?.(false), [onWantsPrimary]);

  // Unlike the evening card this disappears once answered or dismissed — it's
  // an optional prompt, not a standing entry point.
  if (!enabled || nowMinutes() < parseTimeToMinutes(morningTime) || loggedToday || dismissed) return null;

  return (
    <>
      <View style={styles.morningCard}>
        <View style={styles.morningText}>
          <Text style={styles.morningLabel}>Morning check-in</Text>
          <Text style={styles.morningSub}>{morningNames}, before the day starts</Text>
        </View>
        <View style={styles.morningActions}>
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [styles.morningButton, primary && styles.morningButtonPrimary, pressed && styles.pressed]}>
            <Text style={[styles.morningButtonText, primary && styles.morningButtonTextPrimary]}>Log</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setDismissed(true);
              if (user) AsyncStorage.setItem(morningDismissKey(user.id), todayDateString()).catch(() => {});
            }}
            accessibilityRole="button"
            style={styles.morningDismissBtn}>
            <Text style={styles.morningDismiss}>Not today</Text>
          </Pressable>
        </View>
      </View>

      <MorningBodyCheckIn visible={open} onClose={() => { setOpen(false); refreshLoggedState(); }} />
    </>
  );
}

const useStyles = makeComfortStyles(makeStyles);

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  pressed: { opacity: 0.85 },

  card: {
    marginTop: 16, marginBottom: 16, backgroundColor: b.surface,
    borderWidth: 1, borderColor: b.border, borderRadius: RADIUS.card,
    paddingVertical: 24, paddingHorizontal: SPACE['4'], gap: 24,
  },
  eyebrow: { fontSize: t.fs(13), color: th.colors.inkMuted },
  statusBlock: { gap: 4 },
  statusNote: { fontSize: t.fs(13), lineHeight: t.fs(18), color: th.colors.inkMuted },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { fontSize: t.fs(22), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.4 },
  cta: { paddingVertical: 18, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: b.fill, alignItems: 'center' },
  ctaSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: th.colors.lineStrong },
  ctaText: { fontSize: t.fs(17), fontWeight: '700', color: t.accentOn },
  ctaTextSecondary: { color: th.colors.ink },
  // Comfort mode's one-tap — same shape as check-in-cards.tsx's AsUsualButton.
  asUsual: {
    fontSize: t.fs(15), fontWeight: '600', color: th.colors.ink, textAlign: 'center',
    paddingVertical: 14, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: th.colors.lineStrong,
  },

  morningCard: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.card,
    padding: SPACE['4'], marginBottom: 12, gap: 12,
  },
  morningText: { gap: 3 },
  morningLabel: { fontSize: t.fs(15), fontWeight: '600', color: th.colors.ink },
  morningSub: { fontSize: t.fs(13), color: th.colors.inkMuted, lineHeight: t.fs(18) },
  morningActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  morningButton: {
    paddingVertical: 9, paddingHorizontal: 18, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center',
    // Secondary unless Today hands this card its one primary.
    backgroundColor: 'transparent', borderWidth: 1.5, borderColor: th.colors.lineStrong,
  },
  morningButtonPrimary: { backgroundColor: b.fill, borderColor: b.fill },
  morningButtonText: { fontSize: t.fs(15), fontWeight: '700', color: th.colors.ink },
  morningButtonTextPrimary: { color: b.onFill },
  morningDismissBtn: { minHeight: SIZE.target, justifyContent: 'center' },
  morningDismiss: { fontSize: t.fs(14), fontWeight: '600', color: b.text },
  });
}
