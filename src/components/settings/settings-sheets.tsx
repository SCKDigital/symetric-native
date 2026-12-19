import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { SheetButton, SheetCancel, SheetShell } from '@/components/settings/settings-primitives';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { formatWindowTime, type TimeFormat } from '@/lib/time-format';
import { makeAccentStyles } from '@/lib/accent-styles';
import { dateToTimeString, timeStringToDate } from '@/lib/date-utils';
import { clampToWindow, defaultQuietHours, fitQuietHours, quietHoursProblem, type TimeRange } from '@/lib/quiet-hours';
import { RADIUS, TYPE } from '@/theme/tokens.generated';

// The scheduling and preference sheets, ported from the web app's
// ActiveWindowSheet.tsx, FrequencySheet.tsx and sheets/SettingsSheets.tsx.
// Mechanic swap throughout: every <input type="time"> becomes a
// @react-native-community/datetimepicker, the same pattern body-tracking-sheet.tsx
// already established here.

function timeToMinutes(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

/** A tappable time value that opens the platform time picker. */
function TimeField({ label, value, timeFormat, onChange }: {
  label: string; value: string; timeFormat: TimeFormat; onChange: (v: string) => void;
}) {
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.timeField}>
      <Text style={styles.timeFieldLabel}>{label}</Text>
      <Pressable onPress={() => setPicking(true)} style={({ pressed }) => [styles.timeInput, pressed && styles.pressed]}>
        <Text style={styles.timeInputText}>{formatWindowTime(value, timeFormat)}</Text>
      </Pressable>
      {picking && (
        <PlatformPicker
          variant="plain"
          mode="time"
          value={timeStringToDate(value)}
          onPick={selected => onChange(dateToTimeString(selected))}
          onClose={() => setPicking(false)}
        />
      )}
    </View>
  );
}

// ── Active window ────────────────────────────────────────────────────────────

export function ActiveWindowSheet({ currentStart, currentEnd, timeFormat, onSave, onClose }: {
  currentStart: string; currentEnd: string; timeFormat: TimeFormat;
  onSave: (start: string, end: string) => Promise<void>; onClose: () => void;
}) {
  const styles = useStyles();
  const [start, setStart] = useState(currentStart);
  const [end, setEnd] = useState(currentEnd);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Six hours minimum, same as the web sheet — below that the scheduler can't
  // space the day's check-ins far enough apart to be worth asking separately.
  const isValid = timeToMinutes(end) - timeToMinutes(start) >= 360;

  const handleSave = async () => {
    if (!isValid) return;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(start, end);
      onClose();
    } catch {
      setSaveError('Your active window didn’t save. Your times are still here. Try again.');
      setSaving(false);
    }
  };

  return (
    <SheetShell title="Active window" description="The hours check-ins can be scheduled in." onClose={onClose}>
      <View style={styles.timeRow}>
        <TimeField label="Opens" value={start} timeFormat={timeFormat} onChange={setStart} />
        <TimeField label="Closes" value={end} timeFormat={timeFormat} onChange={setEnd} />
      </View>
      {!isValid && <Text style={styles.error}>Your window needs to be at least six hours long.</Text>}
      {saveError && <Text style={styles.error}>{saveError}</Text>}
      <SheetButton label={saving ? 'Saving...' : 'Save'} onPress={handleSave} disabled={!isValid || saving} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Check-ins per day ────────────────────────────────────────────────────────

export function FrequencySheet({ current, onSave, onClose }: {
  current: number; onSave: (freq: number) => Promise<void>; onClose: () => void;
}) {
  const styles = useStyles();
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await onSave(selected);
      onClose();
    } catch {
      setSaveError('That didn’t save. Try again.');
      setSaving(false);
    }
  };

  return (
    <SheetShell title="Mind check-ins per day" description="How many times a day to ask." onClose={onClose}>
      <View style={styles.segmented}>
        {[2, 3, 4].map(n => (
          <Pressable key={n} onPress={() => setSelected(n)} style={[styles.segment, selected === n && styles.segmentActive]}>
            <Text style={[styles.segmentText, selected === n && styles.segmentTextActive]}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>Three is enough for most people. More check-ins is not more accurate.</Text>
      {saveError && <Text style={styles.error}>{saveError}</Text>}
      <SheetButton label={saving ? 'Saving...' : 'Save'} onPress={handleSave} disabled={saving} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Do not disturb hours ─────────────────────────────────────────────────────

/**
 * Quiet hours, limited to waking hours (2026-11-14). A pair saved before that
 * rule, possibly overnight, opens already fitted to the window.
 */
export function DndSheet({ dndStartTime, dndEndTime, window, timeFormat, onTimeChange, onClose }: {
  dndStartTime: string; dndEndTime: string; window: TimeRange; timeFormat: TimeFormat;
  onTimeChange: (start: string, end: string) => void; onClose: () => void;
}) {
  const styles = useStyles();
  const [initial] = useState(() => fitQuietHours({ start: dndStartTime, end: dndEndTime }, window) ?? defaultQuietHours(window));
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);
  const problem = quietHoursProblem({ start, end }, window);
  return (
    <SheetShell
      title="Do not disturb hours"
      description={`No notifications during these hours. They sit inside your waking hours (${formatWindowTime(window.start, timeFormat)} to ${formatWindowTime(window.end, timeFormat)}). Check-ins still appear when you open the app.`}
      onClose={onClose}>
      <View style={styles.timeRow}>
        {/* Clamped on the way in: Android's time dialog can't be limited. */}
        <TimeField label="From" value={start} timeFormat={timeFormat} onChange={v => setStart(clampToWindow(v, window))} />
        <TimeField label="Until" value={end} timeFormat={timeFormat} onChange={v => setEnd(clampToWindow(v, window))} />
      </View>
      {problem && <Text style={styles.error}>{problem}</Text>}
      <SheetButton label="Save" disabled={!!problem} onPress={() => { onTimeChange(start, end); onClose(); }} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Time format ──────────────────────────────────────────────────────────────

export function TimeFormatSheet({ current, onChange, onClose }: {
  current: TimeFormat; onChange: (v: TimeFormat) => void; onClose: () => void;
}) {
  const styles = useStyles();
  const opts: { value: TimeFormat; label: string; sub: string }[] = [
    { value: '12hr', label: '12-hour', sub: '7:30 am' },
    { value: '24hr', label: '24-hour', sub: '07:30' },
  ];
  return (
    <SheetShell title="Time format" onClose={onClose}>
      <View style={styles.optionList}>
        {opts.map(o => (
          <Pressable
            key={o.value}
            onPress={() => { onChange(o.value); onClose(); }}
            style={[styles.option, current === o.value && styles.optionActive]}>
            <Text style={[styles.optionLabel, current === o.value && styles.optionLabelActive]}>{o.label}</Text>
            <Text style={[styles.optionSub, current === o.value && styles.optionLabelActive]}>{o.sub}</Text>
          </Pressable>
        ))}
      </View>
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Domain enable/disable confirmations ──────────────────────────────────────

export function ConfirmDisableSheet({ domainLabel, onConfirm, onClose }: {
  domainLabel: string; onConfirm: () => Promise<void>; onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <SheetShell
      title={`Stop tracking ${domainLabel}?`}
      description="Your existing data is kept. You just won't be asked about it in check-ins from now on, and you can turn it back on any time."
      onClose={onClose}>
      <SheetButton
        label={saving ? 'Saving...' : 'Stop tracking it'}
        disabled={saving}
        onPress={async () => { setSaving(true); await onConfirm(); setSaving(false); }}
      />
      <SheetCancel onPress={onClose} label="Keep tracking it" />
    </SheetShell>
  );
}

/** Asked when a domain is turned on with no baseline on record, so the first
 *  check-in has something to compare against. */
export function BaselineModal({ domainLabel, onSubmit, onClose }: {
  domainLabel: string; onSubmit: (score: number) => Promise<void>; onClose: () => void;
}) {
  const styles = useStyles();
  const [saving, setSaving] = useState(false);
  return (
    <SheetShell
      title={`Where does ${domainLabel} usually sit?`}
      description="A rough starting point, 0 to 10. It gets recalculated from your real check-ins as they build up."
      onClose={onClose}>
      <View style={styles.scaleRow}>
        {Array.from({ length: 11 }, (_, i) => i).map(n => (
          <Pressable
            key={n}
            disabled={saving}
            onPress={async () => { setSaving(true); await onSubmit(n); setSaving(false); }}
            style={({ pressed }) => [styles.scaleButton, pressed && styles.pressed]}>
            <Text style={styles.scaleButtonText}>{n}</Text>
          </Pressable>
        ))}
      </View>
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  pressed: { opacity: 0.7 },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },
  hint: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 18, marginBottom: 12 },

  timeRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  timeField: { flex: 1 },
  // Caption style, sentence case: uppercase is kept for chart captions.
  timeFieldLabel: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted, marginBottom: 6 },
  timeInput: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 11, paddingHorizontal: 14,
  },
  timeInputText: { fontSize: 15, color: th.colors.ink },

  segmented: {
    flexDirection: 'row', backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.line,
    borderRadius: RADIUS.pill, padding: 4, gap: 2, marginBottom: 14,
  },
  segment: { flex: 1, paddingVertical: 10, borderRadius: RADIUS.pill, alignItems: 'center' },
  segmentActive: { backgroundColor: th.colors.raised },
  segmentText: { fontSize: 15, color: th.colors.inkMuted },
  segmentTextActive: { color: th.colors.ink, fontWeight: '600' },

  optionList: { gap: 8, marginBottom: 8 },
  option: {
    paddingVertical: 14, paddingHorizontal: 16, backgroundColor: th.colors.raised,
    borderRadius: RADIUS.chip,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  // The design system's option: selected fills with brand and rounds further.
  optionActive: { backgroundColor: th.colors.brand, borderRadius: RADIUS.chipOn },
  optionLabel: { fontSize: 15, color: th.colors.ink },
  optionLabelActive: { color: th.colors.onBrand },
  optionSub: { fontSize: 13, color: th.colors.inkMuted },

  scaleRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  scaleButton: {
    width: 44, height: 44, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center',
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
  },
  scaleButtonText: { fontSize: 15, color: th.colors.ink },
}));
