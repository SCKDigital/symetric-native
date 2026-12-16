import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import Svg, { Line, Rect } from 'react-native-svg';

import AppointmentContext from '@/components/prepare/appointment-context';
import DateRangeControl from '@/components/prepare/date-range-control';
import GenerateReportSection from '@/components/prepare/generate-report-section';
import PostAppointmentSection from '@/components/prepare/post-appointment-section';
import PrepareInfoSheet from '@/components/prepare/prepare-info-sheet';
import QuestionsSection from '@/components/prepare/questions-section';
import { PulseLoadingScreen } from '@/components/pulse-loading-screen';
import { useAuth } from '@/contexts/auth-context';
import { fetchUpcomingAppointment, fetchAllAppointments } from '@/lib/api/appointments';
import { trackPrepareTabOpened } from '@/lib/analytics';
import { fetchClustersForDateRangeOrThrow } from '@/lib/cluster-detection';
import { readThrough } from '@/lib/offline/read-through';
import { overlayClusters } from '@/lib/offline/overlays';
import { useIsOnline } from '@/lib/offline/connectivity';
import OfflineSnapshotNote from '@/components/shared/offline-snapshot-note';
import { addDays, todayDateString } from '@/lib/date-utils';
import { defaultRangeForPreset, describeRangeForReport, loadSavedRange, saveRange, type PrepareRange } from '@/lib/prepare-range';
import { buildPastVisits, type PastVisit } from '@/lib/past-visits';
import { fetchMarkers } from '@/lib/queries/markers';
import type { Appointment, DetectedCluster } from '@/lib/supabase';
import type { InterventionMarker } from '@/types/marker';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { RADIUS } from '@/theme/tokens.generated';


// The Prepare tab: appointment, date range, questions, report and
// post-appointment notes. The web app's pattern review and notable-changes
// sections are deliberately absent (9152075): the report decides what it
// includes, and markers are edited from History.
export default function PrepareScreen() {
  const styles = useStyles();
  const accent = useAccent();
  const { user } = useAuth();
  const online = useIsOnline();
  const [appointment, setAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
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
      setPastRefresh(n => n + 1);
    } catch (e) {
      console.error('[PrepareScreen] loadAppointment:', e);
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
    const from = addDays(todayStr, -90);
    // One fixed name, not the dates: offline the next day, yesterday's
    // 90-day read is still the best there is.
    readThrough('clusters.prepare', () => fetchClustersForDateRangeOrThrow(user.id, from, todayStr))
      // Flags set offline count, so the report picker matches Insights.
      .then(data => setAllClusters(overlayClusters(data ?? [])))
      .catch(console.error);

  }, [user]);

  // Visits and events are re-read whenever the tab comes into view, not once
  // on mount: tabs stay mounted, so an appointment logged as an event on
  // Today never reached "Since appointment" until the app restarted. Also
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

  if (loading) return <PulseLoadingScreen />;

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
          <Pressable onPress={() => setShowInfo(true)} hitSlop={8}>
            <Text style={styles.infoIcon}>ⓘ</Text>
          </Pressable>
        </View>

        {!online && (
          <OfflineSnapshotNote
            what="your appointments"
            extra="Appointments and questions you add or change sync when you’re back online." />
        )}

        <AppointmentContext appointment={appointment} onAppointmentChange={loadAppointment} />

        {appointment ? (
          <>
            {rangeReady && (
              <DateRangeControl range={range} onChange={handleRangeChange} pastVisits={pastVisits} mostRecentMarker={mostRecentMarker} />
            )}

            <QuestionsSection appointmentId={appointment.id} />

            <GenerateReportSection clusters={rangeClusters} appointmentId={appointment.id} fromDate={range.start} toDate={range.end} rangeLabel={rangeLabel} />

            <PostAppointmentSection appointment={appointment} onComplete={loadAppointment} />
          </>
        ) : (
          <View style={styles.emptyCard}>
            <Svg width={32} height={32} viewBox="0 0 16 16" fill="none" stroke={accent.textFlat}
              strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" style={styles.emptyIcon}>
              <Rect x={2} y={3} width={12} height={11} rx={1.5} />
              <Line x1={2} y1={7} x2={14} y2={7} />
              <Line x1={5} y1={1} x2={5} y2={4} />
              <Line x1={11} y1={1} x2={11} y2={4} />
              <Line x1={6} y1={10.5} x2={10} y2={10.5} />
            </Svg>
            <Text style={styles.emptyTitle}>Set your next appointment</Text>
            <Text style={styles.emptyBody}>
              Add your next appointment and Prepare gets a report and your questions ready for it.
            </Text>
            <Text style={styles.emptyHint}>Tap the card above to get started.</Text>
          </View>
        )}
      </ScrollView>

      <PrepareInfoSheet isOpen={showInfo} onClose={() => setShowInfo(false)} />
    </SafeAreaView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  heading: { fontSize: th.fs(34), lineHeight: th.fs(36), fontWeight: '800', color: th.colors.ink, letterSpacing: -0.68 },
  infoIcon: { fontSize: 18, color: th.colors.inkMuted },
  emptyCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 28, paddingHorizontal: 24, alignItems: 'center' },
  emptyIcon: { marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '600', color: th.colors.ink, marginBottom: 8 },
  emptyBody: { fontSize: 14, color: th.colors.inkMuted, lineHeight: 22, marginBottom: 20, textAlign: 'center' },
  emptyHint: { fontSize: 13, color: th.colors.inkMuted },
}));
