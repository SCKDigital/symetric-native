import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Note, OptOutLink, PrimaryButton, SetupScreen } from '@/components/setup/setup-kit';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { makeAccentStyles } from '@/lib/accent-styles';
import { cycleDayForDate, dateToString, parseDateString, todayDateString } from '@/lib/date-utils';
import { createMarker } from '@/lib/queries/markers';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

const WEEKS = 6;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

/**
 * "When did your last period start?" as its own screen (2026-11-14).
 *
 * The setup card used to open the general Add marker form: find Cycle among
 * four types, confirm "Day 1", pick a date from week-sized shortcuts or a raw
 * 2026-11-14, and fill in "What changed?". This asks the one question, with a
 * calendar of the last six weeks, and shows what the answer gives straight
 * away: the same Day N that History shows.
 *
 * The marker it saves is identical to the form's (cycle_phase, day_one,
 * "Day 1"), so nothing that reads markers changes.
 */
export function CycleDayOneScreen({ onSaved, onClose, onOptOut, turningOn }: {
  /** True when this is the Today offer being accepted: cycle tracking is off
   *  and saving a Day 1 is what turns it on, so the consent sentence shows. */
  turningOn?: boolean;
  onSaved: () => void;
  onClose: () => void;
  onOptOut: () => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  const todayStr = todayDateString();
  const today = parseDateString(todayStr);
  // Monday-first weeks, the current one last.
  const thisMonday = addDays(today, -((today.getDay() + 6) % 7));
  const start = addDays(thisMonday, -7 * (WEEKS - 1));

  const [picked, setPicked] = useState<string | null>(null);
  const [earlierOpen, setEarlierOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!picked || saving) return;
    setSaving(true);
    setError(null);
    try {
      await createMarker({ marker_type: 'cycle_phase', marker_date: picked, label: 'Day 1', medication_action: 'day_one' });
      onSaved();
    } catch {
      setError('That didn’t save. Your date is still here. Try again.');
      setSaving(false);
    }
  };

  const weeks: { label: string | null; days: Date[] }[] = [];
  let month = -1;
  for (let w = 0; w < WEEKS; w++) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i));
    const opens = days.find(d => d.getMonth() !== month && (w === 0 || d.getDate() === 1));
    if (opens) month = opens.getMonth();
    weeks.push({ label: opens ? MONTHS[opens.getMonth()] : null, days });
  }

  const pickedDate = picked ? parseDateString(picked) : null;
  const dayN = picked ? cycleDayForDate(todayStr, [picked]) : null;

  return (
    <SetupScreen
      stepLabel="Cycle (optional)"
      title="When did your last period start?"
      lede="Tap the first day. An estimate is fine."
      onClose={onClose}
      footer={(
        <>
          <PrimaryButton label={saving ? 'Saving…' : 'Save'} onPress={save} disabled={!picked || saving} wide />
          <OptOutLink label="I don't want to track my cycle" onPress={onOptOut} />
        </>
      )}>
      <View style={styles.cal}>
        <View style={styles.row}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => <Text key={i} style={styles.dow}>{l}</Text>)}
        </View>
        {weeks.map((wk, wi) => (
          <View key={wi}>
            {wk.label && <Text style={styles.month}>{wk.label}</Text>}
            <View style={styles.row}>
              {wk.days.map(d => {
                const iso = dateToString(d);
                const future = iso > todayStr;
                const on = iso === picked;
                const isToday = iso === todayStr;
                return (
                  <View key={iso} style={styles.cell}>
                    <Pressable
                      onPress={() => setPicked(iso)}
                      disabled={future}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on, disabled: future }}
                      accessibilityLabel={`${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`}
                      style={[styles.day, isToday && styles.today, on && styles.dayOn]}>
                      <Text style={[styles.dayText, future && styles.dayFuture, on && styles.dayTextOn]}>{d.getDate()}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ))}
      </View>

      <Pressable onPress={() => setEarlierOpen(true)} accessibilityRole="button" style={styles.earlierBtn}>
        <Text style={styles.earlier}>Earlier than this?</Text>
      </Pressable>
      {earlierOpen && (
        <PlatformPicker
          mode="date"
          value={pickedDate ?? start}
          maximumDate={today}
          onPick={d => setPicked(dateToString(d))}
          onClose={() => setEarlierOpen(false)}
          dividerColor={th.colors.line}
        />
      )}

      {pickedDate ? (
        <View style={styles.result}>
          <Text style={styles.resultTitle}>
            Day 1 was {DAYS[pickedDate.getDay()]} {pickedDate.getDate()} {MONTHS[pickedDate.getMonth()].slice(0, 3)}
          </Text>
          <Text style={styles.resultBody}>
            {dayN !== null
              ? `That makes today day ${dayN}. You'll see the count on History from now on.`
              : "That's more than 60 days ago, so day counts will start from your next Day 1."}
          </Text>
        </View>
      ) : (
        <View style={[styles.result, styles.resultEmpty]}>
          <Text style={styles.resultHint}>Pick a day to see where you are in your cycle.</Text>
        </View>
      )}

      <Text style={styles.why}>It adds day counts to History, and to your report if you include cycle dates.</Text>
      {turningOn && (
        <Text style={styles.why}>
          Saving turns cycle tracking on. You consent to symetric collecting and storing the date of Day 1 of your cycle, and any additional data you provide, for the purposes of record keeping and finding patterns.
        </Text>
      )}
      {error && <Note tone="error">{error}</Note>}
    </SetupScreen>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  cal: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 10, gap: 2 },
  row: { flexDirection: 'row' },
  dow: { flex: 1, textAlign: 'center', fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', paddingBottom: 2 },
  month: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', paddingTop: 6, paddingBottom: 2, paddingLeft: 4 },
  cell: { flex: 1, alignItems: 'center' },
  day: { width: SIZE.target, height: SIZE.target, borderRadius: SIZE.target / 2, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1.5, borderColor: th.colors.lineStrong },
  dayOn: { backgroundColor: th.colors.brand, borderColor: th.colors.brand },
  dayText: { fontSize: 15, color: th.colors.ink, fontVariant: ['tabular-nums'] },
  dayFuture: { color: th.colors.inkMuted, opacity: 0.5 },
  dayTextOn: { color: th.colors.onBrand, fontWeight: '700' },
  earlierBtn: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  earlier: { fontSize: th.fs(14), fontWeight: '600', color: b.text },
  result: { borderRadius: RADIUS.tile, padding: 16, gap: 3, backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.line, minHeight: 64, justifyContent: 'center' },
  resultEmpty: { backgroundColor: 'transparent', borderStyle: 'dashed', borderColor: th.colors.line },
  resultTitle: { fontSize: 15, fontWeight: '600', color: th.colors.ink },
  resultBody: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 19 },
  resultHint: { fontSize: 13, color: th.colors.inkMuted },
  why: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18) },
}));
