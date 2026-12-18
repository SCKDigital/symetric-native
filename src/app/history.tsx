import { useState } from 'react';
import { FlatList, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import DayCard from '@/components/history/day-card';
import { breakSpans, dayInBreak } from '@/lib/break';
import AppLogoHeader from '@/components/shared/app-logo-header';
import { OfflineUnavailable } from '@/components/shared/offline-gate';
import OfflineSnapshotNote from '@/components/shared/offline-snapshot-note';
import MarkerModal from '@/components/marker-modal';
import { EmptyState, Notice, ScreenSkeleton } from '@/components/shared/states';
import { useIsOnline } from '@/lib/offline/connectivity';
import { useAuth } from '@/contexts/auth-context';
import { DayData, useHistory } from '@/hooks/use-history';
import { resolveBodyColumnMode } from '@/lib/history/day-card-helpers';
import { addDays, parseDateString, todayDateString } from '@/lib/date-utils';
import { deleteMarker, updateMarker } from '@/lib/queries/markers';
import type { InterventionMarker } from '@/types/marker';
import { makeThemeStyles } from '@/lib/accent-styles';

function formatDayLabel(dateStr: string): string {
  // Read per call, not once at module load: a module-level "today" went stale
  // the first midnight the app stayed open, and every label shifted by a day.
  // Yesterday by calendar, not 24 hours back, which misses on DST changeovers.
  // The card shows one date line, so Today and Yesterday carry their date too.
  const today = todayDateString();
  const short = parseDateString(dateStr).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  if (dateStr === today) return `Today, ${short}`;
  if (dateStr === addDays(today, -1)) return `Yesterday, ${short}`;
  return short;
}

function formatFullDate(dateStr: string): string {
  return parseDateString(dateStr).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// Scoped port of the web app's HistoryScreen.tsx — the Timeline (list) view
// only. Intervention markers and body tracking (chunk 2 of the body-tracking
// port) ARE now included. Still not ported: the Calendar view
// (MonthViewCalendar), cluster/pattern highlighting, edit/delete check-in
// actions, the info sheet. See use-history.ts and day-card.tsx for the
// specific scoping notes.
export default function HistoryScreen() {
  const styles = useStyles();
  const { profile } = useAuth();
  const { loading, days, timeFormat, refresh, offlineUnavailable, offlineCopy } = useHistory();
  const [editingMarker, setEditingMarker] = useState<InterventionMarker | null>(null);
  const online = useIsOnline();

  if (loading) return <ScreenSkeleton what="your history" />;

  const spans = breakSpans(profile);
  const bodyColumnMode = resolveBodyColumnMode(profile?.body_tracking_enabled ?? false, profile?.body_morning_enabled ?? false);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <FlatList
        data={days}
        keyExtractor={d => d.date}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            <AppLogoHeader />
            <Text style={styles.heading}>History</Text>
            {offlineUnavailable && (online ? (
              // Online and still nothing: the read failed, not the connection.
              <Notice kind="alert" lead="Your history didn’t load." body="Nothing you’ve logged is lost." actionLabel="Try again" onAction={refresh} />
            ) : (
              <OfflineUnavailable detail="Your history hasn’t loaded on this phone yet. It will once you’re back online. Anything you log now still shows here." />
            ))}
            {offlineCopy && <OfflineSnapshotNote what="your history" extra="Entries you log offline are included." />}
          </>
        }
        renderItem={({ item }: { item: DayData }) => (
          <DayCard
            date={item.date}
            dayLabel={formatDayLabel(item.date)}
            fullDateLabel={formatFullDate(item.date)}
            completedCheckIns={item.checkIns.filter(ci => ci.status === 'completed')}
            profile={profile}
            onBreak={dayInBreak(item.date, spans)}
            sleepLog={item.sleepLog}
            dayMarkers={item.markers}
            bodyColumnMode={bodyColumnMode}
            bodyEntry={item.bodyEntry}
            bodyPainSites={item.bodyPainSites}
            bodyEvents={item.bodyEvents}
            cycleDay={item.cycleDay}
            timeFormat={timeFormat}
            onEditMarker={setEditingMarker}
          />
        )}
        ListEmptyComponent={offlineUnavailable ? null : (
          <EmptyState
            title="Your record starts with your first check-in."
            body="Each day you check in shows here, with sleep, notes and events alongside."
          />
        )}
      />

      {editingMarker && (
        <MarkerModal
          marker={editingMarker}
          onSave={async input => {
            await updateMarker({ id: editingMarker.id, ...input });
            await refresh();
          }}
          onDelete={async id => {
            await deleteMarker(id);
            await refresh();
          }}
          onClose={() => setEditingMarker(null)}
          cycleTrackingEnabled={profile?.cycle_tracking_enabled ?? false}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  list: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 8 },
  heading: { fontSize: th.fs(34), lineHeight: th.fs(36), fontWeight: '800', color: th.colors.ink, letterSpacing: -0.68, marginBottom: 12 },
}));
