import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import AppointmentContext from '@/components/prepare/appointment-context';
import DateRangeControl from '@/components/prepare/date-range-control';
import FindingsSection from '@/components/prepare/findings-section';
import GenerateReportSection from '@/components/prepare/generate-report-section';
import PostAppointmentSection from '@/components/prepare/post-appointment-section';
import PrepareInfoSheet from '@/components/prepare/prepare-info-sheet';
import QuestionsSection from '@/components/prepare/questions-section';
import { Notice, ScreenSkeleton } from '@/components/shared/states';
import { useAuth } from '@/contexts/auth-context';
import { fetchUpcomingAppointment, fetchAllAppointments } from '@/lib/api/appointments';
import { trackPrepareTabOpened } from '@/lib/analytics';
import { fetchClustersForDateRangeOrThrow } from '@/lib/cluster-detection';
import { readThrough } from '@/lib/offline/read-through';
import { overlayClusters } from '@/lib/offline/overlays';
import { submit } from '@/lib/offline/outbox';
import { useIsOnline } from '@/lib/offline/connectivity';
import OfflineSnapshotNote from '@/components/shared/offline-snapshot-note';
import { addDays, todayDateString } from '@/lib/date-utils';
import { defaultRangeForPreset, describeRangeForReport, loadSavedRange, saveRange, type PrepareRange } from '@/lib/prepare-range';
import { buildPastVisits, type PastVisit } from '@/lib/past-visits';
import { fetchMarkers } from '@/lib/queries/markers';
import type { Appointment, DetectedCluster } from '@/lib/supabase';
import type { InterventionMarker } from '@/types/marker';
import { makeThemeStyles } from '@/lib/accent-styles';
import { SIZE } from '@/theme/tokens.generated';


// The Prepare tab, read top to bottom as one path: the appointment (the
// hero), what she wants to raise, findings to bring, then the report with its
// one primary, and the post-appointment notes after the visit. Markers are
// edited from History.
export default function PrepareScreen() {
  const styles = useStyles();
  const { user } = useAuth();
  const online = useIsOnline();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showInfo, setShowInfo] = useState(false);
  const [pastRefresh, setPastRefresh] = useState(0);

  const [range, setRange] = useState<PrepareRange>(() => defaultRangeForPreset('30'));
  const [rangeReady, setRangeReady] = useState(false);
  const [allClusters, setAllClusters] = useState<DetectedCluster[]>([]);
  const [pastVisits, setPastVisits] = useState<PastVisit[]>([]);
  const [markers, setMarkers] = useState<InterventionMarker[]>([]);

  const loadAppointment = useCallback(async () => {
    if (!user) return;
    if (!loaded) setLoading(true);
    try {
      const appt = await fetchUpcomingAppointment(user.id);
      setAppointment(appt);
      setLoadFailed(false);
      setPastRefresh(n => n + 1);
    } catch (e) {
      console.error('[PrepareScreen] loadAppointment:', e);
      setLoadFailed(true);
    } finally {
      setLoading(false);
      setLoaded(true);
    }
  }, [user, loaded]);

  useEffect(() => { trackPrepareTabOpened(); }, []);
  useEffect(() => {
    // See use-history.ts for why this needs the disable comment: load() is a
    // locally-defined async function, and the linter traces into it and
    // flags the eventual setState calls even though they only run after
    // internal awaits resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAppointment();
  }, [loadAppointment]);

  useEffect(() => {
    if (!user) return;
    loadSavedRange(user.id).then(saved => {
      setRange(saved);
      setRangeReady(true);
    });
  }, [user]);

  const handleRangeChange = useCallback((r: PrepareRange) => {
    setRange(r);
    if (user) saveRange(user.id, r);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const todayStr = todayDateString();
    // Back to the start of the chosen range when that is further than 90
    // days: a custom range, or "since" an appointment months ago, used to
    // lose every finding flagged before the 90-day mark.
    const ninetyAgo = addDays(todayStr, -90);
    const from = range.start < ninetyAgo ? range.start : ninetyAgo;
    // One fixed name, not the dates: offline the next day, yesterday's
    // 90-day read is still the best there is.
    readThrough('clusters.prepare', () => fetchClustersForDateRangeOrThrow(user.id, from, todayStr))
      // Flags set offline count, so the report picker matches Insights.
      .then(data => setAllClusters(overlayClusters(data ?? [])))
      .catch(console.error);

  }, [user, range.start]);

  // Visits and events are re-read whenever the tab comes into view, not once
  // on mount: tabs stay mounted, so an appointment logged as an event on
  // Today never reached "Since last appointment" until the app restarted. Also
  // re-read after an appointment is saved or marked done (pastRefresh).
  // The list counts both sources (buildPastVisits).
  useFocusEffect(useCallback(() => {
    if (!user) return;
    let cancelled = false;
    Promise.all([fetchAllAppointments(user.id), fetchMarkers()]).then(([appts, allMarkers]) => {
      if (cancelled) return;
      setMarkers(allMarkers);
      setPastVisits(buildPastVisits(appts, allMarkers));
    }).catch(() => {});
    return () => { cancelled = true; };
    // pastRefresh is only a trigger to re-read; nothing inside uses it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pastRefresh]));

  // The same flag as "Flag for report" on Insights, through the outbox so it
  // works offline; the report sends the queue before it is built.
  const toggleFlag = useCallback(async (cluster: DetectedCluster) => {
    if (!user) return;
    const flagged = !cluster.flagged_for_report;
    setAllClusters(prev => prev.map(c => (c.id === cluster.id ? { ...c, flagged_for_report: flagged } : c)));
    const result = await submit(user.id, 'cluster.flag', { id: cluster.id, flagged });
    if (result.status === 'rejected') {
      console.error('[PrepareScreen] toggleFlag:', result.error);
      setAllClusters(prev => prev.map(c => (c.id === cluster.id ? { ...c, flagged_for_report: !flagged } : c)));
    }
  }, [user]);

  if (loading) return <ScreenSkeleton what="your appointment and questions" />;

  const rangeClusters = allClusters.filter(c => c.start_date <= range.end && (c.ongoing || !c.end_date || c.end_date >= range.start));
  const mostRecentMarker = [...markers].sort((a, b) => b.marker_date.localeCompare(a.marker_date))[0] ?? null;
  // Printed at the top of the report, so it names the appointment or event
  // the range was started from.
  const rangeLabel = describeRangeForReport(range, {
    visit: range.preset === 'since_visit' ? pastVisits.find(v => v.date === range.start) : null,
    marker: mostRecentMarker,
  });

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.heading}>Prepare</Text>
          {/* Words, not an icon (design system: icons only for Close and Back). */}
          <Pressable onPress={() => setShowInfo(true)} accessibilityRole="button" accessibilityLabel="How Prepare works" style={({ pressed }) => [styles.infoButton, pressed && styles.pressed]}>
            <Text style={styles.infoText}>How this works</Text>
          </Pressable>
        </View>

        {!online && (
          <OfflineSnapshotNote
            what="your appointments"
            extra="Appointments and questions you add or change sync when you’re back online." />
        )}

        {/* A failed read is not "no appointment": say it didn't load, so the
            empty state never claims she has none. */}
        {loadFailed && !appointment ? (
          <Notice
            kind="alert"
            lead="Your appointment didn’t load."
            body="Nothing you saved is lost."
            actionLabel="Try again"
            onAction={loadAppointment}
          />
        ) : (
          <AppointmentContext appointment={appointment} onAppointmentChange={loadAppointment} />
        )}

        {appointment && (
          <>
            <QuestionsSection appointmentId={appointment.id} />

            <FindingsSection clusters={rangeClusters} onToggle={toggleFlag} />

            {rangeReady && (
              <GenerateReportSection
                clusters={rangeClusters}
                appointmentId={appointment.id}
                fromDate={range.start}
                toDate={range.end}
                rangeLabel={rangeLabel}
                rangeControl={<DateRangeControl bare range={range} onChange={handleRangeChange} pastVisits={pastVisits} />}
              />
            )}

            <PostAppointmentSection appointment={appointment} onComplete={loadAppointment} />
          </>
        )}
      </ScrollView>

      <PrepareInfoSheet isOpen={showInfo} onClose={() => setShowInfo(false)} />
    </SafeAreaView>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 96 },
  // Wraps at large text sizes, so the link drops under the title instead of
  // squeezing it.
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12, marginBottom: 20 },
  heading: { fontSize: th.fs(34), lineHeight: th.fs(36), fontWeight: '800', color: th.colors.ink, letterSpacing: -0.68 },
  infoButton: { minHeight: SIZE.target, justifyContent: 'center' },
  infoText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.6 },
}));
