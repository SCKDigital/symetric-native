import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ChoiceChip } from '@/components/shared/choice-chip';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { addDays, dateToString, parseDateString, todayDateString } from '@/lib/date-utils';
import { visitCategoryLabel, visitDescription, type PastVisit } from '@/lib/past-visits';
import { defaultRangeForPreset, weeksBetween, type PrepareRange } from '@/lib/prepare-range';
import type { InterventionMarker } from '@/types/marker';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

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
  mostRecentMarker: InterventionMarker | null;
  /** Inside a sheet: no card of its own and no heading. */
  bare?: boolean;
}

const PRESETS: ('14' | '30' | '60' | '90')[] = ['14', '30', '60', '90'];
const VISIT_PAGE = 5;

// Ported from the web app's DateRangeControl (defined inline in
// PrepareScreen.tsx). Mechanic swaps: two <input type="date"> fields ->
// one @react-native-community/datetimepicker shared between the start/end
// pills, tracked by which field is currently being edited.
//
// "Since appointment" opens a list of past appointments to start from, five
// at a time: the visit that matters for this one is not always the latest.
// This list replaced Prepare's separate Past appointments card, so it is
// also where past appointment notes are read: tapping a visit shows them.
export default function DateRangeControl({ range, onChange, pastVisits, mostRecentMarker, bare = false }: Props) {
  const styles = useStyles();
  const [today] = useState(() => todayDateString());
  const [editingField, setEditingField] = useState<'start' | 'end' | null>(null);
  const [pickingVisit, setPickingVisit] = useState(false);
  const [visitCount, setVisitCount] = useState(VISIT_PAGE);
  const isCustom = range.preset === 'custom';
  const sinceVisit = range.preset === 'since_visit';

  function applyPreset(p: '14' | '30' | '60' | '90') {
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

  function applySinceMarker() {
    if (!mostRecentMarker) return;
    onChange({ preset: 'since_marker', start: mostRecentMarker.marker_date, end: today });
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
        {pastVisits.length > 0 && (
          <ChoiceChip
            role="radio"
            label={sinceVisit ? `Since ${fmtShort(range.start)}` : 'Since appointment'}
            selected={sinceVisit}
            onPress={toggleVisitPicker}
            accessibilityLabel={`${sinceVisit ? `Since ${fmtShort(range.start)}` : 'Since appointment'}, ${pickingVisit ? 'list open' : 'opens a list of appointments'}`}
          />
        )}
        {mostRecentMarker && (
          <ChoiceChip role="radio" label={`Since ${mostRecentMarker.label}`} selected={range.preset === 'since_marker'} onPress={() => { setPickingVisit(false); applySinceMarker(); }} />
        )}
        <ChoiceChip role="radio" label="Custom" selected={isCustom} onPress={() => { setPickingVisit(false); if (!isCustom) applyCustom(addDays(today, -30), today); }} />
      </View>

      {pickingVisit && (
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

      <Text style={styles.summary}>{fmtLabel(range.start)} to {fmtLabel(range.end)}, {weeksBetween(range.start, range.end)} weeks</Text>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 18, paddingHorizontal: 20, marginBottom: 16 },
  label: { fontSize: 16, fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  bare: { marginBottom: 8 },
  labelBare: { marginTop: 14, fontSize: th.fs(14), fontWeight: '400' },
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
