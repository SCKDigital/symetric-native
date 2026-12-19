import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { ChevronRightIcon } from '@/components/shared/chevrons';
import { useAuth } from '@/contexts/auth-context';
import { useEditWindowCountdown } from '@/hooks/use-edit-window-countdown';
import { trackSleepLogged } from '@/lib/analytics';
import { SLEEP_COPY as copy, SLEEP_OPTIONS, sleepScoreToMeta } from '@/lib/sleep';
import { SleepLog, supabase } from '@/lib/supabase';
import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { dateToString } from '@/lib/date-utils';
import { readCache, writeCache } from '@/lib/offline/cache';
import { pendingPayloads, submit } from '@/lib/offline/outbox';
import type { Theme } from '@/theme/theme';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, SPACE } from '@/theme/tokens.generated';

// Port of the web app's SleepCard.tsx — the Today-screen sleep row, in its
// three states: a CTA when nothing is logged, the expanded question when
// tapped, and a summary once answered. Native had no sleep UI at all,
// so a night's sleep could only be recorded on the web app.
//
// Includes the ten-minute edit affordance the web card grew at the same time:
// the window runs from created_at, so re-saving inside it doesn't extend it.

interface Props {
  onLogged?: () => void;
  /** Whether this card holds Today's one primary action (Today decides). */
  primary?: boolean;
  /** Tells Today whether last night's sleep is still to log. */
  onWantsPrimary?: (wants: boolean) => void;
}

/** The fields a night has before the server has given it an id. Nothing reads
 *  the id; the card only needs the score and created_at. */
function pendingRow(userId: string, logDate: string) {
  return { id: 'pending', user_id: userId, log_date: logDate };
}

export default function SleepCard({ onLogged, primary = false, onWantsPrimary }: Props) {
  const th = useTheme();
  const styles = useStyles(useComfort().active);

  const accent = useAccent();
  const { user } = useAuth();
  const [sleepLog, setSleepLog] = useState<SleepLog | null | undefined>(undefined);
  const [expanded, setExpanded] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hoursInput, setHoursInput] = useState('');

  const minutesRemaining = useEditWindowCountdown(sleepLog?.created_at ?? null);
  const isWithinEditWindow = minutesRemaining > 0;

  useEffect(() => {
    if (!user) return;
    const today = dateToString(new Date());
    supabase
      .from('sleep_logs')
      .select('*')
      .eq('user_id', user.id)
      .eq('log_date', today)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(async ({ data, error }) => {
        let row: SleepLog | null;
        if (error) {
          // Offline: the last answer the server gave for today, if it was today.
          console.error('[SleepCard] query error:', error);
          const cached = await readCache<{ date: string; row: SleepLog | null }>(user.id, 'sleepToday');
          row = cached?.date === today ? cached.row : null;
        } else {
          row = (data?.[0] as SleepLog) ?? null;
          writeCache(user.id, 'sleepToday', { date: today, row });
        }
        // A score still waiting to sync is newer than either.
        const pending = pendingPayloads('sleep.save').filter(p => p.logDate === today).at(-1);
        if (pending) row = { ...(row ?? pendingRow(user.id, today)), ...pending.fields } as SleepLog;
        setSleepLog(row);
      });
  }, [user]);

  const due = sleepLog !== undefined && !(sleepLog !== null && (sleepLog.skipped || sleepLog.score != null));
  useEffect(() => { onWantsPrimary?.(due); }, [onWantsPrimary, due]);
  useEffect(() => () => onWantsPrimary?.(false), [onWantsPrimary]);

  if (sleepLog === undefined) return null;

  // Returns the saved row, not a boolean: the edit window counts from
  // created_at, so the card has to hold the real row after a write.
  const saveSleepLog = async (score: number | null, skipped = false, hoursSlept: number | null = null): Promise<SleepLog | null> => {
    if (!user) return null;
    const today = dateToString(new Date());
    const now = new Date().toISOString();
    // One row per night (sleep_logs_user_date_unique), so the outbox upserts
    // on the date. An existing row gets edited_at; a new one carries the
    // moment it was logged as created_at, because the edit window counts
    // from created_at and a night logged offline must not get a fresh ten
    // minutes when the phone reconnects.
    const fields: Record<string, unknown> = sleepLog
      ? { score, skipped, hours_slept: hoursSlept, edited_at: now }
      : { score, skipped, hours_slept: hoursSlept, created_at: now };
    const result = await submit(user.id, 'sleep.save', { logDate: today, fields });
    if (result.status === 'rejected') { console.error('[SleepCard] save rejected:', result.error); return null; }
    return { ...(sleepLog ?? pendingRow(user.id, today)), ...fields } as SleepLog;
  };

  const handleSelect = async (score: number) => {
    if (!user || saving) return;
    setSaving(true);
    try {
      const parsedHours = parseFloat(hoursInput);
      const hoursSlept = hoursInput.trim() !== '' && !isNaN(parsedHours) ? parsedHours : null;
      const wasEdit = editing;
      const saved = await saveSleepLog(score, false, hoursSlept);
      if (saved) {
        // An edit corrects a night already counted — don't log it as a second one.
        if (!wasEdit) trackSleepLogged();
        setSleepLog(saved);
        setEditing(false);
        setExpanded(false);
        onLogged?.();
      }
    } catch (e) {
      console.error('[SleepCard] handleSelect threw:', e);
    } finally {
      setSaving(false);
    }
  };

  const handleSkip = async () => {
    if (!user || saving) return;
    setSaving(true);
    try {
      const saved = await saveSleepLog(null, true);
      if (saved) {
        setSleepLog(saved);
        setEditing(false);
        setExpanded(false);
        onLogged?.();
      }
    } catch (e) {
      console.error('[SleepCard] handleSkip threw:', e);
    } finally {
      setSaving(false);
    }
  };

  // Completed — only if explicitly skipped or scored. A row with score=null and
  // skipped=false is a stale/partial row; fall through to the CTA.
  if (sleepLog !== null && (sleepLog.skipped || sleepLog.score != null) && !editing) {
    const meta = sleepLog.score != null ? sleepScoreToMeta(sleepLog.score) : null;
    const startEditing = () => {
      setHoursInput(sleepLog.hours_slept != null ? String(sleepLog.hours_slept) : '');
      setEditing(true);
    };
    return (
      <View style={styles.block}>
        <View style={styles.loggedCard}>
          <View style={styles.loggedText}>
            <Text style={styles.loggedLabel}>{copy.loggedLabel}</Text>
            {meta === null ? (
              <Text style={styles.loggedValue}>{copy.skippedLabel}</Text>
            ) : (
              <View style={styles.loggedValueRow}>
                <Text style={styles.loggedValue}>{meta.label}</Text>
                <View style={styles.dots}>
                  {[1, 2, 3, 4, 5].map(i => (
                    <View key={i} style={[styles.dot, i <= meta.stars ? styles.dotOn : styles.dotOff]} />
                  ))}
                </View>
                {sleepLog.hours_slept != null && (
                  <Text style={styles.loggedHours}>{sleepLog.hours_slept}h</Text>
                )}
              </View>
            )}
          </View>
          <Text style={styles.tick}>✓</Text>
        </View>

        {isWithinEditWindow && (
          <Pressable
            onPress={startEditing}
            accessibilityRole="button"
            accessibilityLabel={`${copy.edit.cta}, ${minutesRemaining} ${minutesRemaining === 1 ? 'minute' : 'minutes'} remaining`}
            style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}>
            <Text style={styles.editButtonText}>{copy.edit.cta}</Text>
            <Text style={styles.editButtonMeta}>{copy.edit.minutesRemaining(minutesRemaining)}</Text>
          </Pressable>
        )}
      </View>
    );
  }

  if (expanded || editing) {
    return (
      <View style={styles.expanded}>
        <Text style={styles.question}>{copy.question}</Text>

        <Text style={styles.hoursLabel}>{copy.hoursLabel}</Text>
        <TextInput
          accessibilityLabel={copy.hoursLabel}
          value={hoursInput}
          onChangeText={setHoursInput}
          placeholder={copy.hoursPlaceholder}
          placeholderTextColor={th.colors.inkMuted}
          keyboardType="decimal-pad"
          editable={!saving}
          style={styles.hoursInput}
        />

        <View style={styles.options}>
          {SLEEP_OPTIONS.map(option => (
            <Pressable
              key={option.score}
              onPress={() => handleSelect(option.score)}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel={option.label}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <Text style={styles.optionText}>{option.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.footerRow}>
          <Pressable onPress={handleSkip} disabled={saving} accessibilityRole="button" style={styles.footerAction}>
            <Text style={styles.footerLink}>{copy.skipForToday}</Text>
          </Pressable>
          {editing && (
            <Pressable onPress={() => setEditing(false)} disabled={saving} accessibilityRole="button" style={styles.footerAction}>
              <Text style={styles.footerLink}>{copy.edit.cancel}</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  }

  return (
    <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" style={({ pressed }) => [styles.ctaCard, primary && styles.ctaCardPrimary, pressed && styles.pressed]}>
      <View>
        <Text style={[styles.ctaLabel, primary && styles.ctaOnBrand]}>{copy.card.sectionLabel}</Text>
        <Text style={[styles.ctaText, primary && styles.ctaOnBrand]}>{copy.card.cta}</Text>
      </View>
      <ChevronRightIcon size={16} color={primary ? th.colors.onBrand : accent.text} />
    </Pressable>
  );
}

const useStyles = makeComfortStyles(makeStyles);

function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  block: { marginBottom: 12 },
  pressed: { opacity: 0.7 },

  loggedCard: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.card,
    paddingVertical: 14, paddingHorizontal: SPACE['4'], flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between',
  },
  loggedText: { flex: 1 },
  loggedLabel: { fontSize: t.fs(12), color: th.colors.inkMuted, marginBottom: 3 },
  loggedValueRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  loggedValue: { fontSize: t.fs(15), color: th.colors.inkMuted },
  loggedHours: { fontSize: t.fs(15), color: th.colors.inkMuted },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  // A sleep score is a measurement, so it takes sleep's data colour, not the accent.
  dotOn: { backgroundColor: th.data.sleep },
  dotOff: { backgroundColor: th.colors.raised },
  tick: { fontSize: t.fs(14), color: th.colors.inkMuted },

  editButton: {
    marginTop: 8, backgroundColor: th.colors.raised,
    borderRadius: RADIUS.pill, minHeight: SIZE.target, paddingVertical: 12, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  editButtonText: { fontSize: t.fs(13), color: b.text },
  editButtonMeta: { fontSize: t.fs(13), color: th.colors.inkMuted },

  expanded: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.card,
    padding: SPACE['4'], marginBottom: 12,
  },
  question: { fontSize: t.fs(15), fontWeight: '600', color: th.colors.ink, marginBottom: 14 },
  hoursLabel: { fontSize: t.fs(13), color: th.colors.inkMuted, marginBottom: 6 },
  hoursInput: {
    backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    minHeight: SIZE.control, paddingVertical: 12, paddingHorizontal: 16, fontSize: t.fs(14), color: th.colors.ink, marginBottom: 14,
  },
  options: { gap: SIZE.gap, marginBottom: 12 },
  option: {
    backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.chip,
    minHeight: SIZE.control, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16,
  },
  optionText: { fontSize: t.fs(14), color: th.colors.ink },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  footerAction: { minHeight: SIZE.target, justifyContent: 'center' },
  footerLink: { fontSize: t.fs(13), color: th.colors.inkMuted },

  ctaCard: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.card, minHeight: SIZE.control,
    paddingVertical: 14, paddingHorizontal: SPACE['4'], marginBottom: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  ctaLabel: { fontSize: t.fs(12), color: th.colors.inkMuted, marginBottom: 3 },
  ctaText: { fontSize: t.fs(15), color: th.colors.ink, fontWeight: '500' },
  // Today's one primary, when Today hands it to sleep.
  ctaCardPrimary: { backgroundColor: th.colors.brand, borderColor: th.colors.brand },
  ctaOnBrand: { color: th.colors.onBrand },
  });
}
