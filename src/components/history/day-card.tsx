import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import BodySection from '@/components/history/body-section';
import MindSection from '@/components/history/mind-section';
import { CalendarIcon, MoonIcon, NoteIcon, PillIcon, PinIcon } from '@/components/marker-icons';
import { formatEventLabel, formatPainSiteLabel } from '@/lib/body/format-body-event';
import { BODY_DOMAIN_ORDER, MORNING_READABLE_DOMAIN_ORDER } from '@/lib/body/constants';
import type { BodyColumnMode } from '@/lib/history/day-card-helpers';
import { ensureUTC, todayDateString } from '@/lib/date-utils';
import { formatTime, type TimeFormat } from '@/lib/time-format';
import { summariseDay, type BodyReadingPair, type DaySummaryCheckIn } from '@/lib/summarise-day';
import { BodyCheckIn, BodyEvent, BodyEventSite, BodyPainSite, CheckIn, DomainType, Profile, SleepLog } from '@/lib/supabase';
import type { InterventionMarker } from '@/types/marker';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/** Same-day am/pm pairs for the body-direction clause — only domains logged
 *  at both times of day count (see BodyReadingPair). */
function buildBodyPairs(columnMode: Exclude<BodyColumnMode, 'off'> | 'off', bodyEntry?: BodyCheckIn): BodyReadingPair[] {
  if (columnMode !== 'twice' || !bodyEntry) return [];
  const pairs: BodyReadingPair[] = [];
  for (const key of MORNING_READABLE_DOMAIN_ORDER) {
    const am = bodyEntry[`morning_${key}` as keyof BodyCheckIn] as number | null | undefined;
    const pm = bodyEntry[key] as number | null | undefined;
    if (am != null && pm != null) pairs.push({ am, pm });
  }
  return pairs;
}

function getSleepDescriptor(score: number | null): string {
  switch (score) {
    case 1:
      return 'Very poor';
    case 2:
      return 'Poor';
    case 3:
      return 'Average';
    case 4:
      return 'Well';
    case 5:
      return 'Very well';
    default:
      return '';
  }
}

// Sleep is intentionally not in this table: it's handled inline below, not
// as an InterventionMarker. Cycle-phase markers never appear in the marker
// row at all (they're context for a future cycle Day-N view, not ported).
const MARKER_ICON: Partial<Record<InterventionMarker['marker_type'], typeof PillIcon>> = {
  medication: PillIcon,
  therapy: CalendarIcon,
  life_event: PinIcon,
};

/** The cycle colour as a small dot: the marker row's pink, without adding a
 *  bespoke icon for a chip that is only ever a number. */
function CycleDot() {
  const th = useTheme();
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: th.colors.inkMuted, marginHorizontal: 3 }} />;
}

function ChevronIcon({ expanded }: { expanded: boolean }) {
  const accent = useAccent();
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={accent.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ transform: [{ rotate: expanded ? '180deg' : '0deg' }] }}>
      <Path d="M6 9l6 6 6-6" />
    </Svg>
  );
}

export interface DayCardProps {
  date: string;
  dayLabel: string;
  fullDateLabel: string;
  completedCheckIns: CheckIn[];
  profile: Profile | null | undefined;
  sleepLog: SleepLog | null;
  dayMarkers: InterventionMarker[];
  bodyColumnMode: BodyColumnMode;
  bodyEntry?: BodyCheckIn;
  bodyPainSites: BodyPainSite[];
  bodyEvents: (BodyEvent & { body_event_sites: BodyEventSite[] })[];
  /** Cycle day number (see cycleDayForDate); null hides the chip. */
  cycleDay: number | null;
  /** The day fell in a break she took: an empty day reads "Break". */
  onBreak?: boolean;
  timeFormat: TimeFormat;
  /** Current mind baselines, for the sparklines' dashed typical line. */
  baselines?: Partial<Record<DomainType, number>>;
  onEditMarker: (marker: InterventionMarker) => void;
}

// Scoped port of the web app's DayCard.tsx — deliberately drops what depends
// on features not ported yet: cluster/pattern
// highlighting, and the edit/delete menu for check-ins (CheckInMenu,
// EditCheckInModal). Intervention markers and body tracking (chunk 2 of the
// body-tracking port) ARE now included. Keeps the part that's genuinely
// self-contained: the day header, the plain-language summary sentence, the
// sleep/marker/notes chips, and the expandable mind sparkline + body section.
export default function DayCard({
  date, dayLabel, fullDateLabel, completedCheckIns, profile, sleepLog, dayMarkers,
  bodyColumnMode, bodyEntry, bodyPainSites, bodyEvents, cycleDay, onBreak, timeFormat, baselines, onEditMarker,
}: DayCardProps) {
  const styles = useStyles();
  const [expanded, setExpanded] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const mindCount = completedCheckIns.length;
  // Read per render, like history.tsx's day label, so it can't go stale.
  const isToday = date === todayDateString();

  const hasSleep = !!sleepLog && (sleepLog.skipped || sleepLog.score !== null);
  // Each check-in's note with its time, oldest first: the Note chip used to
  // say a note existed without any way to read it.
  const notes = completedCheckIns
    .filter(ci => ci.notes?.trim())
    .map(ci => ({ id: ci.id, at: ci.completed_at || ci.scheduled_at, text: ci.notes!.trim() }))
    .sort((a, b) => ensureUTC(a.at).getTime() - ensureUTC(b.at).getTime());
  const hasNotes = notes.length > 0;
  const rowMarkers = dayMarkers.filter(m => m.marker_type !== 'cycle_phase');

  const chips: { icon: React.ReactNode; label: string; onPress?: () => void }[] = [];
  if (hasSleep) {
    const hoursSuffix = sleepLog!.hours_slept != null ? `, ${sleepLog!.hours_slept}h` : '';
    chips.push({ icon: <MoonIcon />, label: sleepLog!.skipped ? 'Sleep skipped' : `${getSleepDescriptor(sleepLog!.score)}${hoursSuffix}` });
  }
  if (cycleDay != null) chips.push({ icon: <CycleDot />, label: `Day ${cycleDay}` });
  rowMarkers.forEach(m => {
    const Icon = MARKER_ICON[m.marker_type] ?? PinIcon;
    chips.push({ icon: <Icon />, label: m.label, onPress: () => onEditMarker(m) });
  });
  if (hasNotes) chips.push({ icon: <NoteIcon />, label: notesOpen ? 'Hide note' : notes.length > 1 ? `${notes.length} notes` : 'Note', onPress: () => setNotesOpen(o => !o) });

  // Pain and joint-instability sites share one body map (see BodyCheckIn's
  // "Where does it hurt or feel unstable?" prompt) — there's no per-domain
  // split in body_pain_sites, so the label names both rather than picking one.
  const sitesLabel = bodyEntry?.pain_diffuse
    ? 'Pain or instability: all over'
    : (bodyPainSites.length > 0 ? `Pain or instability: ${formatPainSiteLabel(bodyPainSites) ?? ''}` : undefined);
  const eventLabels = bodyEvents.map(formatEventLabel);
  // Body data is entered independently of mind check-ins (someone can log a
  // crash day without a single mind check-in) — it must never be hidden
  // behind a mind-check-in-count threshold, only behind bodyColumnMode itself.
  const hasBodyDomainValue = !!bodyEntry && (
    BODY_DOMAIN_ORDER.some(d => bodyEntry[d] != null) ||
    MORNING_READABLE_DOMAIN_ORDER.some(d => bodyEntry[`morning_${d}` as keyof BodyCheckIn] != null)
  );
  const hasBodyData = bodyColumnMode !== 'off' && (hasBodyDomainValue || eventLabels.length > 0 || !!sitesLabel || !!bodyEntry?.note);

  const hasDetail = mindCount >= 2 || hasBodyData;

  // A day with sleep or body data but no mind check-in is described by what
  // was logged ("Body check-in and sleep logged."), never "No check-ins."
  const alsoLogged: string[] = [];
  if (hasBodyData) alsoLogged.push('Body check-in');
  // A skipped night still counts: her chip beside it says "Sleep skipped".
  if (hasSleep) alsoLogged.push('sleep');
  if (rowMarkers.length > 0) alsoLogged.push(rowMarkers.length === 1 ? 'an event' : `${rowMarkers.length} events`);

  const summaryText = summariseDay({
    checkIns: completedCheckIns.map(
      (ci): DaySummaryCheckIn => ({
        time: ci.completed_at || ci.scheduled_at,
        values: {
          mood: ci.mood,
          energy: ci.energy,
          anxiety: ci.anxiety,
          concentration: ci.concentration,
          irritability: ci.irritability,
          social_battery: ci.social_battery,
          sensory_sensitivity: ci.sensory_sensitivity,
          motivation: ci.motivation,
        },
      }),
    ),
    bodyPairs: buildBodyPairs(bodyColumnMode, bodyEntry),
    isToday,
    alsoLogged,
  });

  // A day with nothing logged is one quiet line, not a full card announcing
  // "0 check-ins" and "No check-ins." — a run of those read as a list of
  // failures. The cycle day still shows, since that's known without logging.
  const nothingLogged = mindCount === 0 && !hasSleep && rowMarkers.length === 0 && !hasNotes && !hasBodyData;
  if (nothingLogged) {
    return (
      <View style={[styles.emptyRow, onBreak && styles.breakRow]} accessibilityLabel={`${fullDateLabel}, ${onBreak ? 'break' : 'nothing logged'}`}>
        <Text style={styles.emptyDay}>{dayLabel}</Text>
        {cycleDay != null && (
          <View style={styles.emptyCycle}>
            <CycleDot />
            <Text style={styles.emptyText}>Day {cycleDay}</Text>
          </View>
        )}
        <Text style={[styles.emptyText, styles.emptyNote]}>{onBreak ? 'Break' : 'Nothing logged'}</Text>
      </View>
    );
  }

  return (
    <Pressable
      onPress={hasDetail ? () => setExpanded(e => !e) : undefined}
      style={styles.card}
      accessibilityRole={hasDetail ? 'button' : undefined}
      accessibilityLabel={`${fullDateLabel}. ${summaryText}`}
      accessibilityHint={hasDetail ? (expanded ? 'Hides the day' : 'Shows the day') : undefined}
      accessibilityState={hasDetail ? { expanded } : undefined}>
      <View style={styles.padding}>
        {/* One date, once. It used to be "Mon 30 Nov" and then "Monday, 30
            November 2026" underneath. The whole card opens the day; the
            chevron says so, in place of a "Show the day" link on every card. */}
        <View style={styles.headerRow}>
          <Text style={styles.dayLabel}>{dayLabel}</Text>
          {/* Only when there were mind check-ins: "0 check-ins" beside her
              sleep or body data read as a failure. */}
          {mindCount > 0 && (
            <Text style={styles.countLabel}>
              {mindCount} check-in{mindCount === 1 ? '' : 's'}
            </Text>
          )}
          {hasDetail && <ChevronIcon expanded={expanded} />}
        </View>

        <Text style={styles.summary}>{summaryText}</Text>

        {chips.length > 0 && (
          <View style={styles.chipRow}>
            {(chips.length > 4 && hasNotes ? [...chips.slice(0, 3), chips[chips.length - 1]] : chips.slice(0, 4)).map((chip, i) =>
              chip.onPress ? (
                <Pressable key={i} onPress={chip.onPress} accessibilityRole="button" style={[styles.chip, styles.chipTappable]}>
                  {chip.icon}
                  <Text style={styles.chipLabel}>{chip.label}</Text>
                </Pressable>
              ) : (
                <View key={i} style={styles.chip}>
                  {chip.icon}
                  <Text style={styles.chipLabel}>{chip.label}</Text>
                </View>
              ),
            )}
          </View>
        )}

        {notesOpen && hasNotes && (
          <View style={styles.notes}>
            {notes.map(n => (
              <View key={n.id}>
                <Text style={styles.noteTime}>{formatTime(ensureUTC(n.at).toISOString(), timeFormat)}</Text>
                <Text style={styles.noteText}>{n.text}</Text>
              </View>
            ))}
          </View>
        )}

      </View>

      {expanded && hasDetail && (
        <View style={styles.expandedSection}>
          {mindCount >= 2 && <MindSection completedCheckIns={completedCheckIns} profile={profile} timeFormat={timeFormat} baselines={baselines} isToday={isToday} />}
          {bodyColumnMode !== 'off' && (
            <View style={mindCount >= 2 ? styles.bodySectionSpaced : undefined}>
              <BodySection bodyEntry={bodyEntry} columnMode={bodyColumnMode} sitesLabel={sitesLabel} eventLabels={eventLabels} />
            </View>
          )}
          {/* A long open day could only be closed from its top. */}
          <Pressable
            onPress={() => setExpanded(false)}
            accessibilityRole="button"
            accessibilityLabel={`Close ${fullDateLabel}`}
            style={({ pressed }) => [styles.closeAction, pressed && styles.pressed]}>
            <Text style={styles.closeLabel}>Close</Text>
          </Pressable>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeAccentStyles((_b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  padding: { paddingVertical: 14, paddingHorizontal: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  dayLabel: { flex: 1, fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  countLabel: { fontSize: th.fs(13), color: th.colors.inkMuted },
  summary: { fontSize: th.fs(14), color: th.colors.ink, lineHeight: th.fs(20) },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SIZE.gap, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.pill, paddingVertical: 4, paddingHorizontal: 9 },
  // Markers open their editor and Note opens the notes: nothing tappable is
  // under SIZE.target. Display-only chips (sleep, cycle day) stay compact.
  chipTappable: { minHeight: SIZE.target, paddingHorizontal: 12 },
  chipLabel: { fontSize: th.fs(13), color: th.colors.inkMuted },
  notes: { marginTop: 10, gap: 10, borderLeftWidth: 2, borderLeftColor: th.colors.line, paddingLeft: 12 },
  noteTime: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 2 },
  noteText: { fontSize: th.fs(14), color: th.colors.ink, lineHeight: th.fs(20) },
  bodySectionSpaced: { marginTop: 20 },
  // Separated from the summary above by space alone, not a hairline (the
  // header's 14 bottom padding plus this makes the same 20 as between sections).
  expandedSection: { paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  closeAction: { alignSelf: 'flex-start', minHeight: SIZE.target, justifyContent: 'center', marginTop: 8 },
  closeLabel: { fontSize: th.fs(15), lineHeight: th.fs(20), fontWeight: '700', color: th.colors.link, textDecorationLine: th.isLight ? 'underline' : 'none' },
  pressed: { opacity: 0.7 },
  // A neutral band in `raised`: a break she took, not missing data.
  breakRow: { backgroundColor: th.colors.raised, borderRadius: RADIUS.tile },
  emptyRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 16 },
  emptyDay: { fontSize: th.fs(14), color: th.colors.inkMuted, fontWeight: '500' },
  emptyCycle: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  emptyText: { fontSize: th.fs(13), color: th.colors.inkMuted },
  emptyNote: { marginLeft: 'auto' },
}));
