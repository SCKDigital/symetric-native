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
import { BODY_DOMAINS, CHECKIN_BODY_DOMAIN_ORDER, DEFAULT_MORNING_DOMAINS } from '@/lib/body/constants';
import { loadBodyBaselines } from '@/lib/body/load-body-baselines';
import { rollingBodyBaseline } from '@/lib/detection/body-baseline';
import { trackBodyCheckInCompleted } from '@/lib/analytics';
import { todayDateString } from '@/lib/date-utils';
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
// BodyCheckInCard also carries comfort mode's one-tap, which the mind cards
// (check-in-cards.tsx) have always had and this one didn't. Comfort mode
// already muted the push reminder to log a body check-in (send-notifications'
// isComfortMuted) but did nothing to make actually logging one easier — which
// is backwards for who it's for, since body domains (pain, breathlessness,
// orthostatic, gut, exhaustion) are exactly what's hardest to rate in detail
// during a bad hour. The evening form already rests every untouched slider at
// its own rolling baseline (body-check-in.tsx), so submitting untouched
// already means "typical for me" — this just adds a button that submits that
// state directly, flagged low_demand, without opening the form.
//
// Scoped to the evening card only. The morning form (morning-body-check-in.tsx)
// doesn't rest its sliders at a baseline the same way — an untouched morning
// domain saves as null, not a value — so a morning one-tap needs that
// convention built first rather than reusing this one.

function parseTimeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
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

export function BodyCheckInCard({ timeFormat, primary = false, onWantsPrimary }: {
  timeFormat: TimeFormat;
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
  /** Tells Today whether a body check-in is due now. */
  onWantsPrimary?: (wants: boolean) => void;
}) {
  const { active, reducesDemand } = useComfort();
  const styles = useStyles(active);
  const { user, profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [loggedToday, setLoggedToday] = useState(false);
  const [loggingAsUsual, setLoggingAsUsual] = useState(false);

  const enabled = profile?.body_tracking_enabled ?? false;
  const availableFrom = profile?.body_available_from ?? '17:00';

  // profiles.body_domains_active's DB default/history can still carry the
  // legacy 'exertion' value — filtering through CHECKIN_BODY_DOMAIN_ORDER
  // drops it, same defensive pattern body-check-in.tsx and
  // body-cluster-detection.ts both already use.
  const activeDomains: BodyDomainType[] = profile?.body_domains_active?.length
    ? CHECKIN_BODY_DOMAIN_ORDER.filter(d => profile.body_domains_active.includes(d) || BODY_DOMAINS[d].required)
    : CHECKIN_BODY_DOMAIN_ORDER;

  const refreshLoggedState = useCallback(async () => {
    if (!user || !enabled) return;
    const today = todayDateString();
    const { data, error } = await supabase
      .from('body_checkins').select('id')
      .eq('user_id', user.id).eq('entry_date', today).maybeSingle();
    // An entry still waiting to sync counts as logged; offline, so does the
    // last answer the server gave for today.
    const pending = [...pendingPayloads('body.save'), ...pendingPayloads('body.upsert')]
      .some(p => p.entryDate === today);
    let logged = !!data || pending;
    if (error) {
      logged = logged || (await readCache<string>(user.id, 'bodyLoggedDate')) === today;
    } else if (data) {
      writeCache(user.id, 'bodyLoggedDate', today);
    }
    setLoggedToday(logged);
  }, [user, enabled]);

  useEffect(() => {
    // Async fetch-on-mount: refreshLoggedState only setStates after its await.
    // See use-today-check-ins.ts for why the linter can't see that.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refreshLoggedState();
  }, [refreshLoggedState]);

  const due = enabled && !loggedToday && nowMinutes() >= parseTimeToMinutes(availableFrom);
  useEffect(() => { onWantsPrimary?.(due); }, [onWantsPrimary, due]);
  useEffect(() => () => onWantsPrimary?.(false), [onWantsPrimary]);

  /**
   * The one-tap, offered only inside an armed comfort window (reducesDemand),
   * same restriction as the mind cards. Computes exactly what an untouched
   * form submission would have saved — each domain's own 90-day rolling
   * baseline, same window and function body-check-in.tsx's own baseline
   * effect uses — and inserts directly, flagged low_demand, skipping the
   * form entirely.
   */
  const logAsUsual = async () => {
    if (!user || loggingAsUsual) return;
    setLoggingAsUsual(true);
    try {
      const today = todayDateString();
      // Same loader as the form, so offline this uses the last baselines
      // computed rather than the flat midpoint.
      const baselines = await loadBodyBaselines(user.id, today);

      const fields: Record<string, unknown> = { low_demand: true };
      for (const d of activeDomains) {
        fields[d] = baselines[d] ?? Math.round(rollingBodyBaseline([]));
      }

      // insertOnly: like the plain insert it replaces, this never overwrites
      // a row the day already has.
      const result = await submit(user.id, 'body.upsert', { entryDate: today, fields, insertOnly: true });
      if (result.status === 'rejected') {
        console.error('[BodyCheckInCard] one-tap check-in rejected:', result.error);
        return;
      }
      trackBodyCheckInCompleted(activeDomains.length, 0, false);
      setLoggedToday(true);
    } finally {
      setLoggingAsUsual(false);
    }
  };

  if (!enabled) return null;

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
        {reducesDemand && !loggedToday ? (
          <Pressable
            onPress={logAsUsual}
            disabled={loggingAsUsual}
            accessibilityRole="button"
            style={({ pressed }) => [pressed && styles.pressed]}>
            <Text style={styles.asUsual}>{loggingAsUsual ? 'Logging…' : 'Nothing unusual today'}</Text>
          </Pressable>
        ) : null}
      </View>

      <BodyCheckIn visible={open} onClose={() => { setOpen(false); refreshLoggedState(); }} />
    </>
  );
}

export function MorningBodyCheckInCard({ primary = false, onWantsPrimary }: {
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
  const morningDomains = profile?.body_morning_domains?.length ? profile.body_morning_domains : DEFAULT_MORNING_DOMAINS;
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
    const { data } = await supabase
      .from('body_checkins').select('morning_fatigue')
      .eq('user_id', user.id).eq('entry_date', todayDateString()).maybeSingle();
    setLoggedToday(data?.morning_fatigue != null);
  }, [user, enabled]);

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
          <Pressable onPress={() => setDismissed(true)} accessibilityRole="button" style={styles.morningDismissBtn}>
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
