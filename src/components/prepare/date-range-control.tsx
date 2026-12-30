import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChoiceChip } from '@/components/shared/choice-chip';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { addDays, dateToString, parseDateString, todayDateString } from '@/lib/date-utils';
import { visitCategoryLabel, visitDescription, type PastVisit } from '@/lib/past-visits';
import { defaultRangeForPreset, weeksBetween, type PrepareRange } from '@/lib/prepare-range';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/** "9 days" under a fortnight, weeks from there: a short range used to read
 *  "1 weeks". Days count both ends, as the report does. */
function spanLabel(start: string, end: string): string {
  const days = Math.round((parseDateString(end).getTime() - parseDateString(start).getTime()) / 86_400_000) + 1;
  if (days < 14) return days === 1 ? '1 day' : `${days} days`;
  return `${weeksBetween(start, end)} weeks`;
}

function fmtLabel(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** "21 Sept", with the year only when it isn't this year. */
function fmtShort(d: string): string {
  const date = parseDateString(d);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  range: PrepareRange;
  onChange: (r: PrepareRange) => void;
  /** Newest first (buildPastVisits). */
  pastVisits: PastVisit[];
  /** Inside a sheet: no card of its own. */
  bare?: boolean;
}

const PRESETS: ('30' | '90')[] = ['30', '90'];
const VISIT_PAGE = 5;

// Ported from the web app's DateRangeControl (defined inline in
// PrepareScreen.tsx). Mechanic swaps: two <input type="date"> fields ->
// one @react-native-community/datetimepicker shared between the start/end
// pills, tracked by which field is currently being edited.
//
// Four choices: 30 days, 90 days, since the last appointment, or custom dates.
//
// "Since last appointment" starts from the most recent past appointment in
// one tap. Under it, "Other appointments and notes" opens the list of past
// appointments, five at a time: the visit that matters for this one is not
// always the latest. That list replaced Prepare's separate Past appointments
// card, so it is also where past appointment notes are read: tapping a visit
// shows them.
export default function DateRangeControl({ range, onChange, pastVisits, bare = false }: Props) {
  const styles = useStyles();
  // Read each render, not once: Prepare stays mounted across midnight.
  const today = todayDateString();
  const [editingField, setEditingField] = useState<'start' | 'end' | null>(null);
  const [pickingVisit, setPickingVisit] = useState(false);
  const [visitCount, setVisitCount] = useState(VISIT_PAGE);
  const isCustom = range.preset === 'custom';
  const sinceVisit = range.preset === 'since_visit';
  const lastVisit = pastVisits[0] ?? null;
  const pickedVisit = sinceVisit ? pastVisits.find(v => v.date === range.start) ?? null : null;
  // An earlier appointment than the last one names its date on the chip.
  const sinceLabel = sinceVisit && lastVisit && range.start !== lastVisit.date ? `Since ${fmtShort(range.start)}` : 'Since last appointment';

  function applyPreset(p: '30' | '90') {
    setPickingVisit(false);
    onChange(defaultRangeForPreset(p, today));
  }

  function toggleVisitPicker() {
    setEditingField(null);
    setVisitCount(VISIT_PAGE);
    setPickingVisit(o => !o);
  }

  // The list stays open so the picked appointment's notes show beneath it;
  // the pill closes it.
  function applySinceVisit(visit: PastVisit) {
    onChange({ preset: 'since_visit', start: visit.date, end: today });
  }

  function applySinceLastVisit() {
    setEditingField(null);
    setPickingVisit(false);
    if (lastVisit) applySinceVisit(lastVisit);
  }

  function applyCustom(start: string, end: string) {
    const clampedEnd = end > today ? today : end;
    const clampedStart = start > clampedEnd ? addDays(clampedEnd, -1) : start;
    onChange({ preset: 'custom', start: clampedStart, end: clampedEnd });
  }

  function handleDatePick(selectedDate: Date) {
    if (!editingField) return;
    const value = dateToString(selectedDate);
    if (editingField === 'start') applyCustom(value, range.end);
    else applyCustom(range.start, value);
  }

  return (
    <View style={bare ? styles.bare : styles.card}>
      <Text style={[styles.label, bare && styles.labelBare]}>Date range</Text>

      <View style={styles.pillRow}>
        {PRESETS.map(p => (
          <ChoiceChip key={p} role="radio" label={`${p} days`} selected={range.preset === p} onPress={() => applyPreset(p)} />
        ))}
        {lastVisit && (
          <ChoiceChip role="radio" label={sinceLabel} selected={sinceVisit} onPress={applySinceLastVisit} />
        )}
        <ChoiceChip role="radio" label="Custom" selected={isCustom} onPress={() => { setPickingVisit(false); if (!isCustom) applyCustom(addDays(today, -30), today); }} />
      </View>

      {sinceVisit && lastVisit && (
        <View style={styles.sinceRow}>
          <Text style={styles.sinceText}>
            From {fmtLabel(range.start)}{pickedVisit && visitDescription(pickedVisit) ? `, ${visitDescription(pickedVisit)}` : ''}
          </Text>
          <Pressable
            onPress={toggleVisitPicker}
            accessibilityRole="button"
            accessibilityState={{ expanded: pickingVisit }}
            style={({ pressed }) => [styles.loadMore, pressed && { opacity: 0.7 }]}>
            <Text style={styles.sinceAction}>{pickingVisit ? 'Hide appointments' : 'Other appointments and notes'}</Text>
          </Pressable>
        </View>
      )}

      {sinceVisit && pickingVisit && (
        <View style={styles.visitList}>
          <Text style={styles.visitPrompt}>Start the report from which appointment?</Text>
          {pastVisits.slice(0, visitCount).map(visit => {
            const category = visitCategoryLabel(visit.categories);
            const description = visitDescription(visit);
            const selected = sinceVisit && range.start === visit.date;
            return (
              <Pressable
                key={visit.key}
                onPress={() => applySinceVisit(visit)}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [styles.visitRow, selected && styles.visitRowSelected, pressed && { opacity: 0.7 }]}>
                <View style={styles.visitHeader}>
                  <Text style={[styles.visitDate, selected && styles.visitDateSelected]}>{fmtLabel(visit.date)}</Text>
                  {category && (
                    <View style={styles.categoryPill}>
                      <Text style={styles.categoryText}>{category}</Text>
                    </View>
                  )}
                  {visit.notes && !selected && <Text style={styles.notesHint}>Notes</Text>}
                </View>
                {description && <Text style={styles.visitDescription} numberOfLines={selected ? undefined : 1}>{description}</Text>}
                {selected && visit.notes && <Text style={styles.visitNotes}>{visit.notes}</Text>}
              </Pressable>
            );
          })}
          {pastVisits.length > visitCount && (
            <Pressable onPress={() => setVisitCount(n => n + VISIT_PAGE)} style={styles.loadMore} hitSlop={6}>
              <Text style={styles.loadMoreText}>Load more ({pastVisits.length - visitCount} older)</Text>
            </Pressable>
          )}
        </View>
      )}

      {isCustom && (
        <View style={styles.customRow}>
          <View style={styles.customField}>
            <Text style={styles.customLabel}>Start</Text>
            <Pressable onPress={() => setEditingField('start')} style={styles.customInput}>
              <Text style={styles.customInputText}>{fmtLabel(range.start)}</Text>
            </Pressable>
          </View>
          <Text style={styles.customDash}>to</Text>
          <View style={styles.customField}>
            <Text style={styles.customLabel}>End</Text>
            <Pressable onPress={() => setEditingField('end')} style={styles.customInput}>
              <Text style={styles.customInputText}>{fmtLabel(range.end)}</Text>
            </Pressable>
          </View>
        </View>
      )}

      {editingField && (
        <PlatformPicker
          style={styles.pickerWrap}
          mode="date"
          value={parseDateString(editingField === 'start' ? range.start : range.end)}
          maximumDate={parseDateString(today)}
          onPick={handleDatePick}
          onClose={() => setEditingField(null)}
        />
      )}

      <Text style={styles.summary}>{fmtLabel(range.start)} to {fmtLabel(range.end)}, {spanLabel(range.start, range.end)}</Text>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 18, paddingHorizontal: 20, marginBottom: 16 },
  label: { fontSize: 16, fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  bare: { marginBottom: 8 },
  labelBare: { marginTop: 14, fontSize: th.fs(14), fontWeight: '400' },
  sinceRow: { marginBottom: 8 },
  sinceText: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  sinceAction: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pillRow: { flexDirection: 'row', gap: SIZE.gap, flexWrap: 'wrap', marginBottom: 12 },
  visitList: { marginBottom: 12, borderTopWidth: 1, borderTopColor: th.colors.line, paddingTop: 12 },
  visitPrompt: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 6 },
  visitRow: { paddingVertical: 10, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: RADIUS.field },
  visitRowSelected: { backgroundColor: th.colors.raised },
  visitHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  visitDate: { fontSize: 14, fontWeight: '500', color: th.colors.ink },
  // Selected shows in weight, not in the link colour (which means "tap me").
  visitDateSelected: { fontWeight: '700' },
  visitDescription: { fontSize: 13, color: th.colors.inkMuted, marginTop: 3 },
  notesHint: { marginLeft: 'auto', fontSize: 13, color: th.colors.inkMuted },
  visitNotes: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 19, marginTop: 8 },
  categoryPill: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: RADIUS.pill, backgroundColor: th.colors.raised },
  categoryText: { fontSize: 13, fontWeight: '600', color: b.text },
  loadMore: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  loadMoreText: { fontSize: 13, fontWeight: '500', color: b.text },
  customRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-end', marginBottom: 8, flexWrap: 'wrap' },
  customField: { gap: 3 },
  customLabel: { fontSize: 13, color: th.colors.inkMuted },
  customInput: { backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 12 },
  customInputText: { fontSize: th.fs(15), color: th.colors.ink },
  customDash: { color: th.colors.inkMuted, marginBottom: 12 },
  pickerWrap: { marginBottom: 10 },
  summary: { fontSize: 13, color: th.colors.inkMuted },
}));
