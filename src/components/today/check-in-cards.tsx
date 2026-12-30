import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import type { CheckIn } from '@/lib/supabase';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { formatTime, type TimeFormat } from '@/lib/time-format';
import type { Theme } from '@/theme/theme';
import { RADIUS, SIZE, SPACE } from '@/theme/tokens.generated';

// Ports of ActiveCheckInCard, LateCheckInCard and PendingCheckInCard from the
// web app's today/TodayCards.tsx.
//
// Native previously dropped the user straight into the check-in form the
// moment one came due, with no way past it — no snooze, and no sight of the
// rest of Today until it was answered or the app was closed. These are the
// three states the web puts in front of the form instead: due now, due earlier
// and still rescuable, and snoozed.
//
// Comfort mode touches all three:
//
//  - The expiry countdown is hidden and the urgent state suppressed. This is
//    PRESENTATION ONLY — expires_at is never rewritten. The 90-minute rescue
//    window (RESCUE_WINDOW_MS) still catches a late completion exactly as it
//    does normally, so hiding the number costs no data. It removes a live,
//    escalating deadline from the screen of someone already overwhelmed.
//  - Accents drop to their quiet variants and type scales up.
//  - An armed comfort window (not the standing preference) adds the one-tap.

function minutesLeft(checkIn: CheckIn, nowMs: number): number {
  return Math.floor(Math.max(0, new Date(checkIn.expires_at).getTime() - nowMs) / 60000);
}

/** When the window closes, as a clock time. A ticking "Expires in 24
 *  minutes" was a live deadline on the screen of someone already
 *  overwhelmed, and turned red at five minutes. The time it closes says the
 *  same thing without counting down at her; only the last few minutes are
 *  given as a count, so a window about to shut isn't a surprise. */
function closesLabel(checkIn: CheckIn, nowMs: number, timeFormat: TimeFormat): string {
  const minutes = minutesLeft(checkIn, nowMs);
  if (minutes === 0) return 'Closed';
  if (minutes <= 5) return `Open for ${minutes} more minute${minutes !== 1 ? 's' : ''}`;
  return `Open until ${formatTime(checkIn.expires_at, timeFormat)}`;
}

/** Both sheets are built once at module load rather than per render — the
 *  tokens are two module-level singletons, so there is nothing to recompute. */
const useStyles = makeComfortStyles(makeStyles);

/** The one-tap. Offered only inside an armed comfort window, never as part of
 *  the standing preference: it is a concession to a bad hour, not a permanent
 *  alternative to checking in. */
function AsUsualButton({ onPress, styles }: { onPress: () => void; styles: Styles }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      <Text style={styles.asUsual}>Nothing unusual today</Text>
    </Pressable>
  );
}

export function ActiveCheckInCard({ checkIn, nowMs, onStart, onSnooze, onLogAsUsual, timeFormat = '12hr' }: {
  checkIn: CheckIn; nowMs: number; onStart: () => void; onSnooze: () => void;
  timeFormat?: TimeFormat;
  /** Present only when an armed comfort window is offering the one-tap. */
  onLogAsUsual?: () => void;
}) {
  // The one-tap comes with any armed window, reminders paused or not: it is
  // there for the day opening the form is too much, which is what turning
  // Comfort mode on says. The sheet promises it either way.
  const { active, endsAt } = useComfort();
  const reducesDemand = endsAt !== null;
  const styles = useStyles(active);
  return (
    <View style={styles.hero}>
      <View>
        <Text style={styles.heroTitle}>Mind check-in</Text>
        <Text style={styles.heroMeta}>
          {active ? 'Open whenever you are ready' : closesLabel(checkIn, nowMs, timeFormat)}
        </Text>
      </View>
      <View style={styles.heroActions}>
        <Pressable onPress={onStart} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
          <Text style={styles.ctaText}>Log now</Text>
        </Pressable>
        {reducesDemand && onLogAsUsual ? <AsUsualButton onPress={onLogAsUsual} styles={styles} /> : null}
        <Pressable onPress={onSnooze} accessibilityRole="button" style={({ pressed }) => [styles.snoozeButton, pressed && styles.pressed]}>
          <Text style={styles.snooze}>Snooze 5 min</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function LateCheckInCard({ onStart, onLogAsUsual }: {
  onStart: () => void;
  onLogAsUsual?: () => void;
}) {
  // The one-tap comes with any armed window, reminders paused or not: it is
  // there for the day opening the form is too much, which is what turning
  // Comfort mode on says. The sheet promises it either way.
  const { active, endsAt } = useComfort();
  const reducesDemand = endsAt !== null;
  const styles = useStyles(active);

  return (
    <View style={styles.hero}>
      <View>
        <Text style={styles.heroTitle}>Mind check-in from earlier today</Text>
        <Text style={styles.heroMeta}>Still available to complete</Text>
      </View>
      <View style={styles.heroActions}>
        <Pressable onPress={onStart} style={({ pressed }) => [styles.cta, pressed && styles.pressed]}>
          <Text style={styles.ctaText}>Complete</Text>
        </Pressable>
        {reducesDemand && onLogAsUsual ? <AsUsualButton onPress={onLogAsUsual} styles={styles} /> : null}
      </View>
    </View>
  );
}

/** A check-in the user snoozed rather than dismissed — same visual weight as
 *  the hero cards, because it's still actionable and still time-limited. */
export function PendingCheckInCard({ checkIn, nowMs, isLate, onResume, timeFormat = '12hr', primary = false }: {
  checkIn: CheckIn; nowMs: number; isLate: boolean; onResume: () => void; timeFormat?: TimeFormat;
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
}) {
  const { active } = useComfort();
  const styles = useStyles(active);

  return (
    <View style={styles.pendingCard}>
      <View style={styles.pendingText}>
        <Text style={styles.pendingTitle}>Mind check-in snoozed</Text>
        <Text style={styles.pendingMeta}>
          {active || isLate ? 'Still available to complete' : closesLabel(checkIn, nowMs, timeFormat)}
        </Text>
      </View>
      <Pressable onPress={onResume} accessibilityRole="button" style={({ pressed }) => [styles.resume, primary && styles.resumePrimary, pressed && styles.pressed]}>
        <Text style={[styles.resumeText, primary && styles.resumeTextPrimary]}>Resume</Text>
      </Pressable>
    </View>
  );
}

type Styles = ReturnType<typeof makeStyles>;

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
    pressed: { opacity: 0.85 },

    hero: {
      backgroundColor: b.surface, borderWidth: 1, borderColor: t.accentBorder, borderRadius: RADIUS.card,
      paddingVertical: 24, paddingHorizontal: SPACE['4'], gap: 24,
    },
    heroTitle: { fontSize: t.fs(22), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.4, marginBottom: 6 },
    heroMeta: { fontSize: t.fs(15), color: th.colors.inkMuted },
    heroActions: { gap: 10 },
    cta: { paddingVertical: 18, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: t.accent, alignItems: 'center' },
    ctaText: { fontSize: t.fs(17), fontWeight: '700', color: t.accentOn, letterSpacing: -0.2 },
    snoozeButton: { minHeight: SIZE.target, justifyContent: 'center' },
    snooze: { fontSize: t.fs(14), fontWeight: '500', color: th.colors.inkMuted, textAlign: 'center' },
    asUsual: {
      fontSize: t.fs(15), fontWeight: '600', color: th.colors.ink, textAlign: 'center',
      paddingVertical: 14, borderRadius: RADIUS.pill, borderWidth: 1, borderColor: t.accentBorder,
    },

    pendingCard: {
      backgroundColor: b.surface, borderWidth: 1, borderColor: t.accentBorder, borderRadius: RADIUS.card,
      paddingVertical: 24, paddingHorizontal: SPACE['4'], marginBottom: 16,
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16,
    },
    pendingText: { flex: 1 },
    pendingTitle: { fontSize: t.fs(17), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
    pendingMeta: { fontSize: t.fs(13), color: th.colors.inkMuted, marginTop: 2 },
    // Secondary unless Today hands this card its one primary (a snoozed
    // check-in is the first thing due, so it usually is).
    resume: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: 'transparent', borderWidth: 1.5, borderColor: th.colors.lineStrong, flexShrink: 0 },
    resumePrimary: { backgroundColor: t.accent, borderColor: t.accent },
    resumeText: { fontSize: t.fs(15), fontWeight: '700', color: th.colors.ink },
    resumeTextPrimary: { color: t.accentOn },
  });
}
