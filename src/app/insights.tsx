import { useCallback, useEffect, useRef, useState } from 'react';
import { ConfidenceMark } from '@/components/insights/finding-card';
import RecordChart from '@/components/insights/record-chart';
import { FlatList, Modal, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import BodyAreaDetail from '@/components/insights/body-area-detail';
import MedicationAreaDetail from '@/components/insights/medication-area-detail';
import MindAreaDetail from '@/components/insights/mind-area-detail';
import PatternDetailScreen from '@/components/insights/pattern-detail-screen';
import SleepAreaDetail from '@/components/insights/sleep-area-detail';
import { EmptyState, Notice, ScreenSkeleton } from '@/components/shared/states';
import AppLogoHeader from '@/components/shared/app-logo-header';
import OfflineSnapshotNote from '@/components/shared/offline-snapshot-note';
import { OfflineUnavailable } from '@/components/shared/offline-gate';
import { onDetectionAfterSync } from '@/hooks/use-outbox-runner';
import { useComfort } from '@/hooks/use-comfort';
import { notePatternsSeen } from '@/lib/store-review';
import { ChevronDownIcon, ChevronRightIcon } from '@/components/shared/chevrons';
import HighlightedSentence from '@/components/shared/highlighted-sentence';
import { useAuth } from '@/contexts/auth-context';
import { AreaRow, buildAreaRows } from '@/lib/area-rows';
import { BODY_DOMAIN_ORDER, MORNING_READABLE_DOMAIN_ORDER } from '@/lib/body/constants';
import { CircadianPattern, fetchCircadianPatterns } from '@/lib/circadian-detection';
import { fetchClustersForDateRange } from '@/lib/cluster-detection';
import { buildDayScores, DayScores, mergeDays } from '@/lib/day-scores';
import { dateToString, parseDateString } from '@/lib/date-utils';
import { rollingBodyBaseline } from '@/lib/detection/body-baseline';
import { dailyBodyValue } from '@/lib/detection/body-daily-value';
import { detectBodyEventFrequency, BodyEventFrequencyPattern } from '@/lib/detection/body-event-frequency';
import { detectBodyEventImpacts, BodyEventMindImpact } from '@/lib/detection/body-event-impact';
import { detectBodyTimeOfDayPatterns, MorningEveningPair, BodyTimeOfDayPattern } from '@/lib/detection/body-time-of-day';
import { median } from '@/lib/baseline-stats';
import { CycleProximityResult, detectCycleProximity, detectPreDayOneWindow } from '@/lib/detection/cycle-proximity';
import { detectSleepHoursConnections, hoursSleptByDate, SleepHoursConnection } from '@/lib/detection/sleep-hours-connections';
import { DayOfWeekPattern, detectDayOfWeekPatterns } from '@/lib/detection/day-of-week-patterns';
import { detectInterventionImpacts, InterventionImpact, isAwaitingData, readsAsEvent } from '@/lib/detection/intervention-impact';
import { detectLagRelationships, LagRelationship } from '@/lib/detection/lag-relationships';
import { detectPatternEvolution, MIN_SPAN_DAYS as EVOLUTION_MIN_SPAN_DAYS, PatternEvolution } from '@/lib/detection/pattern-evolution';
import { detectRareEvents, RareEvent } from '@/lib/detection/rare-events';
import { resolveActiveDomains } from '@/lib/domains';
import { runPatternDetectionIfNeeded } from '@/lib/pattern-detection-scheduler';
import { type SleepSymptomConnection } from '@/lib/queries/sleep-connections';
import {
  Area, BodyMindConnectionRow, PatternFinding,
  bodyEventFrequencyFindings, bodyEventImpactFindings, bodyMindConnectionFindings, bodyTimeOfDayFindings,
  clusterFindings, cycleProximityFindings, preDayOneFindings, dayOfWeekFindings, factorLabel, interventionImpactFindings, isBodyDomain, lagRelationshipFindings, patternEvolutionFindings, rareEventFindings, sleepConnectionFindings, sleepHoursFindings,
} from '@/lib/pattern-findings';
import { fetchMarkersInRange } from '@/lib/queries/markers';
import { buildBodyEventOccurrences, computeBodySiteFrequency, computeBodySummaries } from '@/lib/report/body-summary';
import type { BodyDomainSummary, BodyEventOccurrence, BodyEventSummary, BodySiteFrequency } from '@/lib/report/types';
import { selectStandoutFindings } from '@/lib/standout-ranking';
import type { VolatilityGroup } from '@/lib/volatility-aggregation';
import { Baseline, BodyDomainType, CheckIn, ContextTag, DetectedCluster, DomainType, IS_DEMO, SleepLog, supabase } from '@/lib/supabase';
import type { InterventionMarker } from '@/types/marker';
import { readCache, writeCache } from '@/lib/offline/cache';
import { isOnline, subscribeOnline } from '@/lib/offline/connectivity';
import { submit } from '@/lib/offline/outbox';
import { overlayClusters } from '@/lib/offline/overlays';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

type RangeDays = 7 | 14 | 30 | 60 | 90;
const RANGE_OPTIONS: RangeDays[] = [7, 14, 30, 60, 90];

/** Day-of-week, lag, rare-event and pattern-evolution findings are only shown
 *  from this range up. Over a week you get one instance of each weekday and
 *  nothing can be "rare"; showing findings computed over 90 days while the
 *  user has 7d selected is worse still, because the dates on screen then
 *  contradict the range they picked. Under this, the sections are empty. */
const MIN_RANGE_FOR_WINDOWED_DETECTORS = 30;

const CLUSTER_TYPE_LABEL: Record<string, string> = {
  sustained_deviation: 'Stayed higher or lower',
  intraday_volatility: 'Swings within a day',
  rapid_cycling: 'Up and down over days',
  expiry_correlated: 'Expiry-correlated',
  baseline_shift: 'New typical level',
};

// factorLabel, not a local copy. This used DOMAIN_NAMES for mind domains,
// which once had its own wording for social_battery, so one screen called the
// same domain two things. Every label on this screen comes from DOMAIN_COPY.
const domainLabel = factorLabel;

function formatRange(cluster: DetectedCluster): string {
  const start = parseDateString(cluster.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  if (!cluster.end_date) return `${start}, ongoing`;
  if (cluster.end_date === cluster.start_date) return start;
  const end = parseDateString(cluster.end_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return `${start} – ${end}`;
}


function fmtDate(dateStr: string): string {
  return parseDateString(dateStr).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// A single dropdown, defaulting to 30 days — ported behavior from the web
// app's RangeControl.tsx. Deliberately no completion percentage anywhere.
//
// This said "dropdown" while rendering a row of 7d/14d/30d/60d/90d pills, which
// is a different control from the web app's <select> and reads as five
// competing options rather than one current selection. RN has no <select>, so
// the select is a button plus a modal sheet; the label, the stat line under it
// and the option wording all match the web control exactly.
function RangeControl({ range, onChange, fromDate, toDate, checkInCount, daysWithCheckIn }: { range: RangeDays; onChange: (r: RangeDays) => void; fromDate: string; toDate: string; checkInCount: number; daysWithCheckIn: number }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.rangeControl}>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Date range, last ${range} days`}
        style={({ pressed }) => [styles.rangeSelect, pressed && styles.pressed]}>
        <Text style={styles.rangeSelectText}>Last {range} days</Text>
        <ChevronDownIcon />
      </Pressable>

      <Text style={styles.rangeStats}>
        {fmtDate(fromDate)} to {fmtDate(toDate)}, {checkInCount} check-in{checkInCount !== 1 ? 's' : ''} on {daysWithCheckIn} day{daysWithCheckIn !== 1 ? 's' : ''}
      </Text>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.rangeBackdrop} onPress={() => setOpen(false)}>
          <View style={styles.rangeMenu}>
            {RANGE_OPTIONS.map(r => (
              <Pressable
                key={r}
                onPress={() => { onChange(r); setOpen(false); }}
                style={({ pressed }) => [styles.rangeOption, pressed && styles.pressed]}>
                <Text style={[styles.rangeOptionText, r === range && styles.rangeOptionTextActive]}>Last {r} days</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

// "The evidence" — one row per tracked area, ported from AreaIndex.tsx. All
// four rows are now tappable (BodyAreaDetail from the body detector sub-
// series; Sleep/Medication/MindAreaDetail from this area-detail series).
function AreaIndex({ rows, onSelect }: { rows: AreaRow[]; onSelect: (area: Area) => void }) {
  const styles = useStyles();
  if (rows.length === 0) return null;
  const TAPPABLE: Area[] = ['mind', 'body', 'sleep', 'medication'];
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>The evidence</Text>
      <View style={styles.sectionList}>
        {rows.map((row, i) => {
          const tappable = TAPPABLE.includes(row.area);
          const rowStyle = [styles.areaRow, i > 0 && styles.areaRowDivided, row.state !== 'active' && styles.areaRowMuted];
          const rowContent = (
            <>
              <View style={styles.areaRowText}>
                <Text style={styles.areaRowLabel}>{row.label}</Text>
                <Text style={styles.areaRowSubtitle}>{row.subtitle}</Text>
              </View>
              {/* The web row is a button with a disclosure chevron; without it a
                  tappable row reads as a static summary. Only on rows that go
                  somewhere. */}
              {tappable && <ChevronRightIcon />}
            </>
          );
          if (tappable) {
            return (
              <Pressable key={row.area} onPress={() => onSelect(row.area)} accessibilityRole="button" style={rowStyle}>
                {rowContent}
              </Pressable>
            );
          }
          return (
            <View key={row.area} style={rowStyle}>
              {rowContent}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const STANDOUT_EMPTY =
  "Nothing stands out yet across these 30 days. Patterns usually need about a month of check-ins before they're worth reading.";

/** Shown whenever the range is too short for the windowed detectors to run at
 *  all. Without it a 7-day selection reads as "you have no patterns", when what
 *  actually happened is that day-of-week, lag, rare-day and evolution detection
 *  were switched off — a week holds one instance of each weekday and nothing
 *  can be rare in it. Saying nothing here is the difference between an empty
 *  answer and a wrong one. */
const RANGE_TOO_SHORT =
  `Day-of-week, rare days, what-follows-what and pattern changes need at least ${MIN_RANGE_FOR_WINDOWED_DETECTORS} days of range to mean anything, so they are not calculated here. Choose a longer range to see them.`;

// Prose, not cards. Ported from the web app's WhatStandsOut.tsx, whose header
// comment calls this the point of the redesign: findings sit above the fold as
// sentences rather than behind bordered panels. Native had them as boxed cards
// with an evidence line underneath and no domain colouring, which buried three
// short sentences under three screens of chrome. The evidence line is dropped
// here for the same reason the web drops it. Confidence is not: the Findings
// guide asks for a confidence word on every finding, so each sentence carries
// the same word-and-dots mark FindingCard shows on the detail screens (Clear
// or Likely; 'limited' findings never reach this list, see standout-ranking).
// The mark is FindingCard's own (ConfidenceMark), so it matches the detail screens.

function WhatStandsOut({ findings, rangeDays }: { findings: PatternFinding[]; rangeDays: RangeDays }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel}>What stands out</Text>
      {findings.length === 0 ? (
        <Text style={styles.standoutEmpty}>
          {rangeDays === 30 ? STANDOUT_EMPTY : `Nothing stands out yet across these ${rangeDays} days.`}
        </Text>
      ) : (
        <View style={styles.standoutList}>
          {/* The first is the strongest: it leads in larger type, so the
              screen opens on one sentence rather than three equal ones. */}
          {findings.map((f, i) => (
            <View key={`${f.patternSource ?? 'x'}-${f.id}`} style={styles.standoutItem}>
              <Text style={[styles.standoutSentence, i === 0 && styles.standoutLead]}>
                <HighlightedSentence sentence={f.sentence} highlights={f.sentenceHighlights} />
              </Text>
              <ConfidenceMark grade={f.grade} />
            </View>
          ))}
        </View>
      )}
      {rangeDays < MIN_RANGE_FOR_WINDOWED_DETECTORS && (
        <Text style={styles.rangeTooShort}>{RANGE_TOO_SHORT}</Text>
      )}
    </View>
  );
}

// The detail sections below sit under "What stands out" and "The evidence",
// which are the summary. Left expanded they pushed the summary off the top of
// a phone screen and made Insights a very long scroll of individually minor
// findings. Collapsed by default, with the count on the header so it's still
// obvious there's something in there.

// Chunk 1–8 of the multi-session Insights port: cluster detection (1),
// circadian detection (2), day-of-week + lag-relationship detection (3),
// the pattern-findings translation layer + "What stands out" ranking (4),
// pattern evolution detection (5), rare-event detection (6), a RangeControl/
// AreaIndex UI pass (7), and intervention-impact detection (8). The
// Medication area row is real (markerCount/tooRecentLabel/findings all
// wired, matching the web app's "too early to read" handling for a too-
// recent marker).
//
// Body detector sub-series chunk 6 (final chunk — depends on 1–5) adds real
// body-domain coverage: bodyTimeOfDayFindings/bodyEventFrequencyFindings/
// bodyEventImpactFindings/bodyMindConnectionFindings feed "What stands out"
// and the Body area row, which is now tappable through to BodyAreaDetail.
// Cluster/day-of-week/lag-relationship findings are now split by area
// (`.areas.includes('mind' | 'body')`) rather than assumed mind-only, since
// clusters share one table with body cluster detection (chunk 1) and can
// carry either tag once isBodyDomain stopped being a permanent `false`
// (pattern-findings.ts chunk 4). Pattern evolution and rare-event detection
// also run a second time against body-only day-scores/baselines, reusing
// the same generic detectors mind uses (both were domain-agnostic already —
// widened to TrackedFactor = DomainType | BodyDomainType this chunk).
//
// Mind+body day-score merge pass (later same day): day-of-week-pattern,
// lag-relationship, and intervention-impact detection now run against
// merged mind+body day-scores (mergeDays, defined inside load()) and a
// combined domain list, closing the gap flagged above. day-of-week-
// patterns.ts/lag-relationships.ts/intervention-impact.ts all had their
// TrackedFactor widened to DomainType | BodyDomainType — each was already
// domain-agnostic, so this was a type-level unlock, not new detection
// logic. The raw (non-PatternFinding) DayOfWeekSection/LagRelationshipSection/
// MedicationSection below needed no changes: they already render whatever
// domain a pattern carries via domainLabel() (body-aware since the body
// detector series), so body-domain entries just started appearing once the
// detectors themselves started producing them. Findings composition
// (mindFindings/bodyFindings) needed no changes either — the area-split
// filters added in the body detector series were already forward-looking
// for exactly this moment. Pattern evolution and rare-event detection
// intentionally stay un-merged (separate per-area passes, own baseline
// maps) — merging is only for detectors whose whole point is cross-area
// pairs or a shared per-day domain list.

/** The range-independent half of the Insights fetch, cached per user so
 *  changing the range costs no network. */
interface InsightsFetchBundle {
  /** Rows come back with the joined context_tags and sort_weight, which the
   *  DetectedCluster type doesn't carry — kept loose here and narrowed at use. */
  clusterData: (DetectedCluster & { sort_weight?: number })[];
  circadianData: CircadianPattern[];
  checkIns90d: CheckIn[] | null;
  sleepLogs90d: SleepLog[] | null;
  settings: { active_domains?: DomainType[] | null; quick_checkin_domains?: DomainType[] | null; time_format?: string | null } | null;
  baselines: Baseline[] | null;
  markersData: InterventionMarker[];
  tagData: ContextTag[] | null;
  bodyCheckIns90dRaw: Record<string, unknown>[] | null;
  bodyEvents90dRaw: { event_date: string; event_type: string }[] | null;
  domainConnectionsData: BodyMindConnectionRow[] | null;
  /** Every window in the last 90 days, newest window first and strongest
   *  difference first within a window. The single window to show is picked
   *  from this in memory — see the comment at its use. */
  sleepConnections90d: SleepSymptomConnection[] | null;
}

export default function InsightsScreen() {
  const styles = useStyles();
  const { user, profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const comfort = useComfort();
  const reviewNoted = useRef(false);
  const hasLoadedOnce = useRef(false);
  // Range-independent query results, cached per user — see the note in load().
  const fetchCache = useRef<{ userId: string; data: InsightsFetchBundle } | null>(null);
  // When the bundle above came from the copy saved on this phone rather than
  // the server: when that copy was saved. Shown as the offline note.
  const [offlineSince, setOfflineSince] = useState<string | null>(null);
  const [offlineUnavailable, setOfflineUnavailable] = useState(false);
  // The website demo opens on the 90 days its sample report covers, so the
  // two show the same findings; its headline flare is older than 30 days.
  const [range, setRange] = useState<RangeDays>(IS_DEMO ? 90 : 30);
  const [clusters, setClusters] = useState<DetectedCluster[]>([]);
  const [circadianPatterns, setCircadianPatterns] = useState<CircadianPattern[]>([]);
  const [dayOfWeekPatterns, setDayOfWeekPatterns] = useState<DayOfWeekPattern[]>([]);
  const [lagRelationships, setLagRelationships] = useState<LagRelationship[]>([]);
  const [patternEvolutions, setPatternEvolutions] = useState<PatternEvolution[]>([]);
  const [rareEvents, setRareEvents] = useState<RareEvent[]>([]);
  const [interventionImpacts, setInterventionImpacts] = useState<InterventionImpact[]>([]);
  const [markers, setMarkers] = useState<InterventionMarker[]>([]);
  const [tooRecentLabel, setTooRecentLabel] = useState<string | null>(null);
  const [awaitingMarkers, setAwaitingMarkers] = useState<InterventionMarker[]>([]);
  const [activeDomains, setActiveDomains] = useState<DomainType[]>([]);
  const [rangeStats, setRangeStats] = useState({ from: '', to: '', checkInCount: 0, daysWithCheckIn: 0 });
  const [activeArea, setActiveArea] = useState<Area | null>(null);
  const [bodyDomains, setBodyDomains] = useState<BodyDomainSummary[]>([]);
  const [bodyEvents, setBodyEvents] = useState<BodyEventSummary[]>([]);
  const [bodyDaysLogged, setBodyDaysLogged] = useState(0);
  const [bodyPatternEvolutions, setBodyPatternEvolutions] = useState<PatternEvolution[]>([]);
  const [bodyRareEvents, setBodyRareEvents] = useState<RareEvent[]>([]);
  const [bodyTimeOfDayPatterns, setBodyTimeOfDayPatterns] = useState<BodyTimeOfDayPattern[]>([]);
  const [bodyEventFrequencyPatterns, setBodyEventFrequencyPatterns] = useState<BodyEventFrequencyPattern[]>([]);
  const [bodyEventImpacts, setBodyEventImpacts] = useState<BodyEventMindImpact[]>([]);
  const [bodyMindConnectionRows, setBodyMindConnectionRows] = useState<BodyMindConnectionRow[]>([]);
  const [sleepConnections, setSleepConnections] = useState<SleepSymptomConnection[]>([]);
  const [avgSleepScore, setAvgSleepScore] = useState<number | null>(null);
  const [sleepDaysLogged, setSleepDaysLogged] = useState(0);
  const [sleepHoursConnections, setSleepHoursConnections] = useState<SleepHoursConnection[]>([]);
  const [medianHoursSlept, setMedianHoursSlept] = useState<number | null>(null);
  const [hoursNightsLogged, setHoursNightsLogged] = useState(0);
  const [cycleProximity, setCycleProximity] = useState<CycleProximityResult[]>([]);
  const [preDayOne, setPreDayOne] = useState<CycleProximityResult[]>([]);
  const [days, setDays] = useState<DayScores[]>([]);
  // Days the rare-day detector actually saw, per area, for the "Based on N
  // days of data" footer. This was days90d.length: a fixed window starting
  // today - 90 (91 calendar days), while rare days are detected over the
  // selected range (today - range + 1), so the Mind screen said 87 days where
  // Insights said 86. The Body screen also printed the mind count.
  const [rareDayCount, setRareDayCount] = useState(0);
  const [bodyRareDayCount, setBodyRareDayCount] = useState(0);
  const [contextTags, setContextTags] = useState<ContextTag[]>([]);
  const [rangeCheckInRows, setRangeCheckInRows] = useState<CheckIn[]>([]);
  const [bodyCheckInRows, setBodyCheckInRows] = useState<Record<string, unknown>[]>([]);
  const [bodyEventOccurrences, setBodyEventOccurrences] = useState<BodyEventOccurrence[]>([]);
  const [bodySiteFrequency, setBodySiteFrequency] = useState<BodySiteFrequency[]>([]);
  const [timeFormat, setTimeFormat] = useState<'12hr' | '24hr'>('12hr');
  const [baselineMap, setBaselineMap] = useState<Partial<Record<DomainType, number>>>({});
  const [viewingCluster, setViewingCluster] = useState<DetectedCluster | null>(null);
  const [patternsOpen, setPatternsOpen] = useState(false);
  const [viewingVolatilityGroup, setViewingVolatilityGroup] = useState<VolatilityGroup | null>(null);

  // load() depended on the whole `profile` object, so any auth-context refresh
  // that handed back a new object identity re-ran all eleven queries and the
  // full detection pass — the screen going back to the pulse for a second with
  // nothing having changed. Only these two fields are actually read, and the
  // array is joined to a string so a re-fetch of identical values compares
  // equal.
  const bodyTrackingEnabled = profile?.body_tracking_enabled ?? false;
  const bodyDomainsActiveKey = ((profile?.body_domains_active as string[] | null) ?? []).join(',');
  const cycleTrackingEnabled = profile?.cycle_tracking_enabled ?? false;

  const load = useCallback(async () => {
    if (!user) return;
    // Only the first load blacks the screen out. load() re-runs on every range
    // change, and resetting to the full-screen pulse each time is what made
    // switching range look like the app had hung and gone back to a splash.
    setLoading(prev => prev || !hasLoadedOnce.current);

    const to = dateToString(new Date());
    const fromRange = (() => {
      const d = new Date();
      d.setDate(d.getDate() - range + 1);
      return dateToString(d);
    })();
    const ninetyDaysAgo = new Date();
    ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
    const from90 = dateToString(ninetyDaysAgo);

    // Everything below covers a fixed 90 days and doesn't depend on the range,
    // so it's fetched once per user and reused. Changing the range used to
    // re-run all fifteen queries and wait on them before redrawing, which is
    // what made switching range feel broken: the dropdown label updated
    // immediately while the numbers under it were still the old range's.
    // Offline, the queries below can only fail. The bundle saved the last time
    // they all came back stands in, dated, until the connection returns.
    if (fetchCache.current?.userId !== user.id && !isOnline()) {
      const saved = await readCache<{ savedAt: string; data: InsightsFetchBundle }>(user.id, 'insights');
      if (saved) {
        fetchCache.current = { userId: user.id, data: saved.data };
        setOfflineSince(saved.savedAt);
      }
    }

    if (fetchCache.current?.userId !== user.id) {
      const [
        clusterData, circadianData, { data: checkIns90d }, { data: sleepLogs90d }, { data: settings }, { data: baselines },
        markersData, { data: tagData },
        { data: bodyCheckIns90dRaw }, { data: bodyEvents90dRaw },
        { data: domainConnectionsData }, { data: sleepConnections90d },
      ] = await Promise.all([
        fetchClustersForDateRange(user.id, from90, to),
        fetchCircadianPatterns(user.id, from90),
        supabase.from('check_ins').select('*').eq('user_id', user.id).eq('status', 'completed').gte('scheduled_at', ninetyDaysAgo.toISOString()).order('scheduled_at', { ascending: true }),
        supabase.from('sleep_logs').select('*').eq('user_id', user.id).gte('log_date', from90).lte('log_date', to).order('log_date', { ascending: true }),
        supabase.from('check_in_settings').select('active_domains, quick_checkin_domains, time_format').eq('user_id', user.id).maybeSingle(),
        supabase.from('baselines').select('*').eq('user_id', user.id).eq('is_current', true),
        fetchMarkersInRange(from90, to).catch(() => [] as InterventionMarker[]),
        supabase.from('context_tags').select('*').eq('user_id', user.id),
        bodyTrackingEnabled
          ? supabase.from('body_checkins').select('*, body_pain_sites(*)').eq('user_id', user.id).gte('entry_date', from90).lte('entry_date', to).order('entry_date', { ascending: true })
          : Promise.resolve({ data: [] as Record<string, unknown>[] }),
        bodyTrackingEnabled
          ? supabase.from('body_events').select('*, body_event_sites(*)').eq('user_id', user.id).gte('event_date', from90).lte('event_date', to)
          : Promise.resolve({ data: [] as { event_date: string; event_type: string }[] }),
        // Not gated on body tracking: the weekly detector writes mind×mind
        // rows too (domain-connections.ts), and those apply to everyone.
        supabase.from('domain_connections').select('*').eq('user_id', user.id).gte('window_end', from90).order('strength', { ascending: false }),
        // Was fetchLatestSleepConnections, two queries deep, awaited *after*
        // this whole block and all the detection below it — three serial
        // network waits before the screen could paint. Its "pick the newest
        // window, then read that window whole" logic is done in memory
        // instead, off one query that joins the parallel batch.
        supabase.from('sleep_symptom_connections').select('*').eq('user_id', user.id)
          .gte('window_end', from90)
          .order('window_start', { ascending: false })
          .order('difference', { ascending: false }),
      ]);
      fetchCache.current = {
        userId: user.id,
        data: {
          clusterData, circadianData, checkIns90d, sleepLogs90d, settings, baselines,
          markersData, tagData, bodyCheckIns90dRaw, bodyEvents90dRaw, domainConnectionsData,
          sleepConnections90d,
        } as InsightsFetchBundle,
      };
      // A failed check-in read comes back as null (success is []), which is
      // the sign the connection dropped mid-load. Prefer the saved copy then;
      // keep a fresh one whenever the read worked.
      if (checkIns90d === null) {
        const saved = await readCache<{ savedAt: string; data: InsightsFetchBundle }>(user.id, 'insights');
        if (saved) {
          fetchCache.current = { userId: user.id, data: saved.data };
          setOfflineSince(saved.savedAt);
        } else {
          // Nothing saved yet: whatever renders below is built from empty
          // reads and would read as "no patterns", which isn't true. Say so,
          // and don't keep the empty bundle, so the next load tries again.
          fetchCache.current = null;
          setOfflineUnavailable(true);
          setLoading(false);
          return;
        }
      } else {
        writeCache(user.id, 'insights', { savedAt: new Date().toISOString(), data: fetchCache.current.data });
        setOfflineSince(null);
        setOfflineUnavailable(false);
      }
    }

    const {
      clusterData, circadianData, checkIns90d, sleepLogs90d, settings, baselines,
      markersData, tagData, bodyCheckIns90dRaw, bodyEvents90dRaw, domainConnectionsData,
      sleepConnections90d,
    } = fetchCache.current.data;

    // Scoped to the selected range. The fetch deliberately covers a fixed 90
    // days so changing range doesn't re-query, but that made every cluster ever
    // detected show up under "Last 30 days" — June patterns listed against a
    // 13 Aug-11 Sept window. A cluster belongs to the range if it overlaps it;
    // an ongoing one (no end_date) runs to today. Judged on its start, a
    // streak now in its 35th day dropped out of "Last 30 days" until it ended.
    const inRangeCluster = (c: { start_date: string; end_date?: string | null }) =>
      (c.end_date ?? to) >= fromRange && c.start_date <= to;
    // Flags set offline and not yet sent stay set when the bundle is re-read.
    const sorted = [...overlayClusters(clusterData)]
      .filter(inRangeCluster)
      .sort((a, b) => (b.sort_weight ?? 0) - (a.sort_weight ?? 0));
    setClusters(sorted as DetectedCluster[]);
    // Circadian rows are written by the scheduled detector over its own fixed
    // window, so they can't be recomputed per range like the others. Filtered
    // to windows that end inside the selected range instead, and hidden below
    // the threshold along with everything else.
    setCircadianPatterns(
      range >= MIN_RANGE_FOR_WINDOWED_DETECTORS
        ? circadianData.filter(p => p.detection_window_end >= fromRange)
        : [],
    );
    setContextTags(tagData ?? []);
    if (settings?.time_format) setTimeFormat(settings.time_format as '12hr' | '24hr');

    const resolvedDomains = resolveActiveDomains(settings);
    setActiveDomains(resolvedDomains);
    const days90d = buildDayScores(checkIns90d as CheckIn[] | null, sleepLogs90d as SleepLog[] | null);

    // ── Body day-scores + baseline — computed early so day-of-week/lag-
    // relationship/intervention-impact detection below can merge them in.
    // Filter rather than cast — see body-cluster-detection.ts for why
    // 'exertion' (a legacy value still in body_domains_active's DB default)
    // is excluded.
    const bodyActiveFromProfile: BodyDomainType[] = bodyTrackingEnabled
      ? ((bodyDomainsActiveKey ? bodyDomainsActiveKey.split(',') : [])
          .filter((d): d is BodyDomainType => (BODY_DOMAIN_ORDER as string[]).includes(d)))
      : [];
    const resolvedBodyDomains: BodyDomainType[] = bodyActiveFromProfile.length > 0
      ? bodyActiveFromProfile
      : (bodyTrackingEnabled ? BODY_DOMAIN_ORDER : []);

    function buildBodyDays(rows: Record<string, unknown>[] | null): { date: string; scores: Partial<Record<BodyDomainType, number>> }[] {
      return (rows ?? []).map(entry => {
        const scores: Partial<Record<BodyDomainType, number>> = {};
        for (const d of resolvedBodyDomains) {
          const v = dailyBodyValue(entry, d);
          if (v !== null) scores[d] = v;
        }
        return { date: entry.entry_date as string, scores };
      }).sort((a, b) => a.date.localeCompare(b.date));
    }
    const bodyDays90d = buildBodyDays(bodyCheckIns90dRaw);

    const bodyBaselineMap: Partial<Record<BodyDomainType, number>> = {};
    for (const d of resolvedBodyDomains) {
      const history = bodyDays90d.map(bd => bd.scores[d]).filter((v): v is number => v !== undefined);
      bodyBaselineMap[d] = rollingBodyBaseline(history);
    }

    // Merge mind + body day-scores by date, for detectors whose math is
    // per-domain/per-pair independent (safe to merge without changing
    // mind-only results) and where cross-area pairs are exactly the point:
    // day-of-week patterns, lag relationships, and medication impact.
    // Pattern evolution and rare events stay un-merged — each runs a
    // separate pass per area (own baseline map), same as clusters already
    // do via the shared detected_clusters table.
    const merged90d = mergeDays(days90d, bodyDays90d);
    const combinedDomains = [...resolvedDomains, ...resolvedBodyDomains];

    // These detectors used to run over a fixed 90 days whatever the range said,
    // so picking 7d still surfaced findings dated weeks back. They now see only
    // the selected window, and are skipped entirely below 30 days.
    const windowed = range >= MIN_RANGE_FOR_WINDOWED_DETECTORS;
    const inRange = <T extends { date: string }>(rows: T[]) => rows.filter(d => d.date >= fromRange);
    const mergedRange = windowed ? inRange(merged90d) : [];
    const daysRangeScoped = windowed ? inRange(days90d) : [];
    const bodyDaysRangeScoped = windowed ? inRange(bodyDays90d) : [];

    setDayOfWeekPatterns(windowed ? detectDayOfWeekPatterns(mergedRange, combinedDomains) : []);
    setLagRelationships(windowed ? detectLagRelationships(mergedRange, combinedDomains) : []);

    const baselineMap: Partial<Record<DomainType, number>> = {};
    (baselines as Baseline[] | null)?.forEach(b => {
      baselineMap[b.domain] = b.baseline_score;
    });
    setBaselineMap(baselineMap);
    setPatternEvolutions(detectPatternEvolution(daysRangeScoped, resolvedDomains, baselineMap));
    setRareEvents(detectRareEvents(daysRangeScoped, resolvedDomains, baselineMap));
    setRareDayCount(daysRangeScoped.length);
    setBodyPatternEvolutions(detectPatternEvolution(bodyDaysRangeScoped, resolvedBodyDomains, bodyBaselineMap));
    setBodyRareEvents(detectRareEvents(bodyDaysRangeScoped, resolvedBodyDomains, bodyBaselineMap));
    setBodyRareDayCount(bodyDaysRangeScoped.length);
    // Scoped the same way as body events: which markers are *reported* follows
    // the selected range, while the maths still sees the full 90 days. A marker
    // needs MIN_DAYS of scores either side of it, so truncating the day data to
    // the range would silently drop every marker near its start — the finding
    // would disappear rather than become correctly scoped.
    const markersInRange = markersData.filter(m => m.marker_date >= fromRange && m.marker_date <= to);
    setMarkers(markersInRange);

    // Merged mind+body window, matching the merge rationale above — a
    // medication/therapy marker's before/after effect can land on either side.
    const impacts = detectInterventionImpacts(markersInRange, merged90d, combinedDomains);
    setInterventionImpacts(impacts);

    // ── Body: time-of-day (morning vs evening) ───────────────────────────────
    // Range-scoped like the other windowed detectors: this is a plain
    // "morning vs evening, over this window" average, so a 30-day selection
    // should not be answered with 90 days of pairs. Its own MIN_DAYS of 10
    // pairs then decides whether there is enough to say anything.
    const moPairs: MorningEveningPair[] = [];
    for (const entry of ((bodyCheckIns90dRaw ?? []) as Record<string, unknown>[])
      .filter(r => (r.entry_date as string) >= fromRange)) {
      for (const d of MORNING_READABLE_DOMAIN_ORDER) {
        const evening = entry[d];
        const morning = entry[`morning_${d}`];
        if (typeof evening === 'number' && typeof morning === 'number') {
          moPairs.push({ date: entry.entry_date as string, domain: d, morning, evening });
        }
      }
    }
    setBodyTimeOfDayPatterns(detectBodyTimeOfDayPatterns(moPairs));

    // ── Body: event frequency + body-event → mind impact ─────────────────────
    const bodyEventOccurrences = (bodyEvents90dRaw ?? []) as { event_date: string; event_type: any }[];

    // Deliberately NOT range-scoped. detectBodyEventFrequency compares its own
    // fixed 14-day recent window against at least 30 days of history before it;
    // handing it 30 days total leaves 16 days of history and it returns nothing.
    // It is a "last two weeks vs your usual" statistic rather than a statement
    // about the selected window, and its sentence says "in the last two weeks"
    // so the reader is told which window it means.
    setBodyEventFrequencyPatterns(detectBodyEventFrequency(bodyEventOccurrences, to));

    // Scoped by which events are reported, not by the data the maths runs on.
    // Truncating days90d would cut the before/after window of an event sitting
    // near the start of the range and change the answer; dropping events from
    // outside the range just stops the screen claiming things that happened
    // before the window the user selected.
    setBodyEventImpacts(detectBodyEventImpacts(
      bodyEventOccurrences.filter(e => e.event_date >= fromRange),
      days90d,
      resolvedDomains,
    ));

    // ── Persisted same-day correlations, mind×mind and body×mind (the weekly
    // scheduler pass writes these; de-duplicate to the highest-strength row
    // per pair, matching the web app's fetchLatestDomainConnections) ────────
    const seenConnectionPairs = new Set<string>();
    const latestConnections: BodyMindConnectionRow[] = [];
    for (const row of ((domainConnectionsData ?? []) as BodyMindConnectionRow[])
      // Persisted rows carry the window they were detected over; only those
      // overlapping the selection belong under it, same rule as sleep
      // connections above.
      .filter(r => (r.window_end ?? '') >= fromRange)) {
      const key = `${row.domain_a}:${row.domain_b}`;
      if (!seenConnectionPairs.has(key)) {
        seenConnectionPairs.add(key);
        latestConnections.push(row);
      }
    }
    // Sleep rows are dropped outright: body-mind-connections.ts used to
    // correlate sleep against every body domain, duplicating what
    // sleep-connections.ts already answers with its good-night/bad-night
    // comparison. The detector no longer writes them, but persisted rows stay
    // readable while their window overlaps the range, so they are filtered on
    // the way in too. 20260918000004 removes the rows themselves. Mind×mind
    // rows are kept: they used to be dropped here, so they reached the report
    // and Today's tip but never this screen. Rows involving a body domain still
    // need body tracking on, as when the whole fetch was gated on it.
    setBodyMindConnectionRows(latestConnections.filter(r =>
      r.domain_a !== 'sleep' && r.domain_b !== 'sleep'
      && (bodyTrackingEnabled || (!isBodyDomain(r.domain_a) && !isBodyDomain(r.domain_b)))));

    // Written by the weekly sleep detector — a separate table from
    // domain_connections, with its own good/poor-sleep grouping rather than a
    // correlation coefficient. Rows are only comparable within one detection
    // window, so a single window is picked (the newest that overlaps the
    // selected range) and read whole; mixing windows would put differently-
    // sampled numbers side by side. The fetch is already ordered newest window
    // first, so the first eligible row names the window.
    const eligibleSleepConnections = (sleepConnections90d ?? []).filter(r => r.window_end >= fromRange);
    const sleepConnectionWindow = eligibleSleepConnections[0]?.window_start ?? null;
    setSleepConnections(
      sleepConnectionWindow
        ? eligibleSleepConnections.filter(r => r.window_start === sleepConnectionWindow)
        : [],
    );

    // Derived, not fetched: every range is 90 days or less, so the range rows
    // are always a subset of what's already in memory. This used to be four
    // more queries, re-run on every range change.
    const bodyCheckInsRangeRaw = ((bodyCheckIns90dRaw ?? []) as Record<string, unknown>[])
      .filter(r => (r.entry_date as string) >= fromRange);
    const bodyEventsRangeRaw = ((bodyEvents90dRaw ?? []) as { event_date: string; event_type: string }[])
      .filter(r => r.event_date >= fromRange);
    setBodyCheckInRows(bodyCheckInsRangeRaw);
    // Flattened out of the nested select, with entry_date joined on from the
    // parent row — computeBodySiteFrequency counts distinct days, so each site
    // needs to know which day it belongs to.
    const painSitesInRange = bodyCheckInsRangeRaw.flatMap(c =>
      ((c.body_pain_sites as Record<string, unknown>[] | undefined) ?? [])
        .map(site => ({ ...site, entry_date: c.entry_date as string })));
    setBodySiteFrequency(computeBodySiteFrequency(painSitesInRange as never[], bodyEventsRangeRaw as never[]));
    // Dates and the day's note per event, so the Body drill-down can open an
    // event type onto when it actually happened. Already built for the PDF
    // report's body page; Insights simply never asked for it.
    setBodyEventOccurrences(buildBodyEventOccurrences(bodyEventsRangeRaw as never[], bodyCheckInsRangeRaw));
    const bodySummary = computeBodySummaries(bodyCheckInsRangeRaw, bodyEventsRangeRaw);
    setBodyDomains(bodySummary.domains);
    setBodyEvents(bodySummary.events);
    setBodyDaysLogged(bodySummary.daysLogged);

    // Ported from the web app's InsightsScreen.tsx: a marker too recent for
    // its impact window to have closed yet reads as "too early to read"
    // rather than silently absent from the medication row. Computed here
    // (not at render time) since it needs Date.now() — impure, and the
    // React Compiler-era lint rules flag that during render even for a
    // one-off "how many days ago" calculation like this.
    //
    // Only events still waiting on data count (isAwaitingData). This used to
    // be every event without a finding, so an event read weeks ago that
    // simply showed no change sat under "too early to read" forever.
    const impactedMarkerIds = new Set(impacts.map(i => i.marker_id));
    const unreadMarkers = markersInRange
      .filter(m => readsAsEvent(m) && !impactedMarkerIds.has(m.id) && isAwaitingData(m, merged90d, to))
      .sort((a, b) => b.marker_date.localeCompare(a.marker_date));
    setAwaitingMarkers(unreadMarkers);
    const mostRecentUnread = [...unreadMarkers].sort((a, b) => b.marker_date.localeCompare(a.marker_date))[0];
    const daysSinceMostRecent = mostRecentUnread ? Math.round((Date.now() - parseDateString(mostRecentUnread.marker_date).getTime()) / 86400000) : null;
    setTooRecentLabel(impacts.length === 0 && mostRecentUnread ? `${mostRecentUnread.label} was ${daysSinceMostRecent} day${daysSinceMostRecent !== 1 ? 's' : ''} ago, too early to read` : null);

    const rangeCheckIns = ((checkIns90d ?? []) as CheckIn[])
      .filter(c => dateToString(new Date(c.scheduled_at)) >= fromRange);
    const rangeSleepLogs = ((sleepLogs90d ?? []) as SleepLog[])
      .filter(l => l.log_date >= fromRange);
    const daysRange = buildDayScores(rangeCheckIns, rangeSleepLogs);
    setRangeStats({ from: fromRange, to, checkInCount: rangeCheckIns.length, daysWithCheckIn: daysRange.length });
    setDays(daysRange);
    setRangeCheckInRows(rangeCheckIns);

    const sleepDaysList = daysRange.filter(d => d.scores['sleep'] !== undefined);
    setAvgSleepScore(sleepDaysList.length > 0 ? sleepDaysList.reduce((s, d) => s + d.scores['sleep']!, 0) / sleepDaysList.length : null);
    setSleepDaysLogged(sleepDaysList.length);

    // ── Hours slept ─────────────────────────────────────────────────────────
    // The weekly detector above only reads the 1-5 quality score. Duration is
    // compared here, over the selected window like the other windowed
    // detectors, against the merged mind+body days. Its own 21-night floor
    // means a 30-day range only answers once most nights have a duration.
    const rangeHours = hoursSleptByDate(rangeSleepLogs);
    const hoursList = [...rangeHours.values()];
    setMedianHoursSlept(hoursList.length > 0 ? median(hoursList) : null);
    setHoursNightsLogged(hoursList.length);
    setSleepHoursConnections(windowed ? detectSleepHoursConnections(rangeHours, mergedRange, combinedDomains) : []);

    // ── Cycle Day 1 ─────────────────────────────────────────────────────────
    // Over the selected range, like everything else on the screen: both the
    // days and the Day 1s are cut to it. This used to read the full 90 days
    // (and every Day 1 ever logged), so a 7-day range still said "across 4
    // cycles". The detectors' own floors (two Day 1s; three for the week
    // before) mean short ranges simply find nothing, and the empty state
    // says to widen the range.
    const cycleDays = inRange(merged90d) as { date: string; scores: Record<string, number | undefined> }[];
    const dayOneDates = markersInRange.filter(m => m.marker_type === 'cycle_phase').map(m => m.marker_date);
    setCycleProximity(cycleTrackingEnabled ? detectCycleProximity(cycleDays, combinedDomains, dayOneDates) : []);
    setPreDayOne(cycleTrackingEnabled ? detectPreDayOneWindow(cycleDays, combinedDomains, dayOneDates) : []);

    hasLoadedOnce.current = true;
    setLoading(false);
  }, [user, bodyTrackingEnabled, bodyDomainsActiveKey, cycleTrackingEnabled, range]);

  // Detection used to be awaited at the top of load(), so every Insights mount
  // — and every range change — waited on a round trip (and, on the day the
  // weekly throttle fires, on cluster/connection/baseline passes) before any
  // of the fifteen queries below even started. Today already runs this at
  // launch, so by the time Insights is opened it has normally run today
  // already; it doesn't need to block this screen as well.
  useEffect(() => {
    if (!user) return;
    runPatternDetectionIfNeeded(user.id).catch(e =>
      console.error('[InsightsScreen] pattern detection error:', e));
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  // The bundle is cached for as long as the tab stays mounted, so new data
  // needs an explicit re-read: once detection has re-run on entries that just
  // synced, and when the connection returns to an offline copy.
  useEffect(() => {
    const reread = () => { fetchCache.current = null; load(); };
    const offDetected = onDetectionAfterSync(reread);
    const offOnline = subscribeOnline(() => { if (isOnline() && (offlineSince || offlineUnavailable)) reread(); });
    return () => { offDetected(); offOnline(); };
  }, [load, offlineSince, offlineUnavailable]);

  // Through the outbox, so a pattern can be flagged offline; the report, which
  // reads flags from the server, sends the queue before it is built.
  const toggleFlag = async (clusterId: string) => {
    const cluster = clusters.find(c => c.id === clusterId);
    if (!cluster || !user) return;
    const result = await submit(user.id, 'cluster.flag', { id: clusterId, flagged: !cluster.flagged_for_report });
    if (result.status === 'rejected') { console.error('[InsightsScreen] toggleFlag:', result.error); return; }
    setClusters(prev => prev.map(c => c.id === clusterId ? { ...c, flagged_for_report: !c.flagged_for_report } : c));
    setViewingCluster(prev => prev?.id === clusterId ? { ...prev, flagged_for_report: !prev.flagged_for_report } : prev);
  };

  // The store's rating card, on the third time Insights has had something to
  // show (store-review.ts). Once per time this screen is mounted, and never in
  // comfort mode.
  const hasFindings = clusters.length > 0 || circadianPatterns.length > 0 || dayOfWeekPatterns.length > 0
    || lagRelationships.length > 0 || bodyTimeOfDayPatterns.length > 0;
  useEffect(() => {
    if (loading || !hasFindings || reviewNoted.current) return;
    reviewNoted.current = true;
    void notePatternsSeen({ quiet: comfort.active });
  }, [loading, hasFindings, comfort.active]);

  if (loading) return <ScreenSkeleton what="your insights" />;

  if (offlineUnavailable) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <View style={styles.list}>
          <AppLogoHeader />
          <Text style={styles.heading}>Insights</Text>
          {isOnline() ? (
            // Online and still nothing: the read failed, not the connection.
            <Notice
              kind="alert"
              lead="Insights didn’t load."
              body="Nothing you’ve logged is lost."
              actionLabel="Try again"
              onAction={() => { fetchCache.current = null; load(); }}
            />
          ) : (
            <OfflineUnavailable detail="Insights haven’t loaded on this phone yet. They’re calculated from your synced entries, so they’ll appear once you’re back online." />
          )}
        </View>
      </SafeAreaView>
    );
  }

  if (viewingCluster) {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <PatternDetailScreen
          cluster={viewingCluster}
          baselines={baselineMap}
          contextTags={contextTags.filter(t => t.cluster_id === viewingCluster.id)}
          onBack={() => { setViewingCluster(null); setViewingVolatilityGroup(null); }}
          onToggleFlag={() => toggleFlag(viewingCluster.id)}
          volatilityGroup={viewingVolatilityGroup ?? undefined}
        />
      </SafeAreaView>
    );
  }

  // A volatility spike is a single day that moved a lot — an event, not a
  // pattern. Left in Patterns they crowded out the sustained deviations and
  // rapid cycling that section exists to surface, often several for the same
  // domain. They read as what they are alongside the other rare days.
  const volatilityClusters = clusters.filter(c => c.cluster_type === 'intraday_volatility');
  const patternClusters = clusters.filter(c => c.cluster_type !== 'intraday_volatility');

  const nothingDetected = clusters.length === 0 && circadianPatterns.length === 0 && dayOfWeekPatterns.length === 0
    && lagRelationships.length === 0 && rareEvents.length === 0 && interventionImpacts.length === 0
    && sleepHoursConnections.length === 0 && cycleProximity.length === 0 && preDayOne.length === 0
    && bodyPatternEvolutions.length === 0 && bodyRareEvents.length === 0 && bodyTimeOfDayPatterns.length === 0
    && bodyEventFrequencyPatterns.length === 0 && bodyEventImpacts.length === 0 && bodyMindConnectionRows.length === 0;

  // Derived, pure, cheap — computed during render rather than stored in its
  // own state/effect. Mirrors the web app's InsightsScreen.tsx mind/sleep
  // split: lag-relationship findings that touch 'sleep' move entirely into
  // sleepFindings (not just mind), everything else stays in mindFindings
  // regardless of any secondary area tag (e.g. a cluster's
  // high_despite_poor_sleep case still counts as mind). Pattern evolution
  // only counts once the selected range covers its own minimum span — same
  // gate the web app applies.
  //
  // clusterFindings/dayOfWeekFindings can each return both mind- and body-
  // tagged findings now (clusters share one table with body cluster
  // detection — body detector sub-series chunk 1) — split by area rather
  // than assuming mind-only, same as the web app's InsightsScreen.tsx.
  const allClusterFindings = clusterFindings(clusters);
  const allDowFindings = dayOfWeekFindings(dayOfWeekPatterns);
  const allLagFindings = lagRelationshipFindings(lagRelationships);
  const connectionInput = bodyMindConnectionRows.map(r => ({
    domain_a: r.domain_a, domain_b: r.domain_b, moves_together: r.moves_together,
    strength: r.strength, sample_size: r.sample_size, window_end: r.window_end,
  }));
  // Rows involving a body domain are Body's findings (cross-area ones are also
  // shown on Mind's drill-down, below); mind×mind rows are Mind's. Each row is
  // a finding in exactly one list so "What stands out" can't pick it twice.
  const bodyConnectionInput = connectionInput.filter(r => isBodyDomain(r.domain_a) || isBodyDomain(r.domain_b));
  const mindOnlyConnectionInput = connectionInput.filter(r => !isBodyDomain(r.domain_a) && !isBodyDomain(r.domain_b));
  const mindFindings = [
    ...allClusterFindings.filter(f => f.areas.includes('mind')),
    ...allDowFindings.filter(f => f.areas.includes('mind')),
    ...allLagFindings.filter(f => f.areas.includes('mind') && !f.areas.includes('sleep')),
    ...(range >= EVOLUTION_MIN_SPAN_DAYS ? patternEvolutionFindings(patternEvolutions) : []),
    ...rareEventFindings(rareEvents, 'mind'),
    ...bodyMindConnectionFindings(mindOnlyConnectionInput),
  ];
  // The Body drill-down's buckets. Each finding has exactly one home there —
  // see pattern-sections.tsx. Day-of-week, lag and rare-event findings are
  // deliberately absent from this list: the drill-down renders those through
  // the shared sections, and passing them as cards *as well* is what made that
  // screen show the same finding twice, once near the top and once further
  // down under a different heading.
  const bodyChangedFindings: PatternFinding[] = [
    ...allClusterFindings.filter(f => f.areas.includes('body')),
    ...(range >= EVOLUTION_MIN_SPAN_DAYS ? patternEvolutionFindings(bodyPatternEvolutions) : []),
    ...bodyEventFrequencyFindings(bodyEventFrequencyPatterns),
  ];
  const bodyImpactFindings = bodyEventImpactFindings(bodyEventImpacts);
  const bodyTimeOfDayFindingList = bodyTimeOfDayFindings(bodyTimeOfDayPatterns);
  // The full set still feeds the index's "What stands out" and the Body area
  // row's count, where there is no second rendering to collide with.
  const bodyFindings: PatternFinding[] = [
    ...bodyChangedFindings,
    ...allDowFindings.filter(f => f.areas.includes('body')),
    ...allLagFindings.filter(f => f.areas.includes('body')),
    ...rareEventFindings(bodyRareEvents, 'body'),
    ...bodyTimeOfDayFindingList,
    ...bodyImpactFindings,
    ...bodyMindConnectionFindings(bodyConnectionInput),
  ];
  const sleepFindings = [
    ...sleepConnectionFindings(sleepConnections),
    ...sleepHoursFindings(sleepHoursConnections),
    ...allLagFindings.filter(f => f.areas.includes('sleep')),
  ];
  const cycleFindings = [...cycleProximityFindings(cycleProximity), ...preDayOneFindings(preDayOne)];
  const medicationFindings = [...interventionImpactFindings(interventionImpacts), ...cycleFindings];
  const eligibleMarkerCount = markers.filter(readsAsEvent).length;

  // Day-of-week and what-follows-what run over merged mind+body days, so their
  // results are mixed. Rare events are already detected per area, and circadian
  // detection only covers mind domains, so only these two need splitting. A
  // cross-area relationship belongs to both screens — that is what it is about.
  const involvesBody = (factors: string[]) => factors.some(isBodyDomain);
  const involvesMind = (factors: string[]) => factors.some(f => f !== 'sleep' && !isBodyDomain(f));
  const mindDayOfWeek = dayOfWeekPatterns.filter(p => involvesMind([p.domain]));
  const bodyDayOfWeek = dayOfWeekPatterns.filter(p => involvesBody([p.domain]));
  const mindLag = lagRelationships.filter(r => involvesMind([r.predictor, r.outcome]));
  const bodyLag = lagRelationships.filter(r => involvesBody([r.predictor, r.outcome]));
  // Same rule for the same-day correlations: Body sees every row involving a
  // body domain, Mind sees every row involving a mind domain (mind×mind and
  // the cross-area ones).
  const mindConnectionRows = connectionInput.filter(r => involvesMind([r.domain_a, r.domain_b]));

  const standoutFindings = selectStandoutFindings([...mindFindings, ...sleepFindings, ...bodyFindings, ...medicationFindings], 3);
  const areaRows = buildAreaRows({
    mind: { findings: mindFindings, trackedDomainCount: activeDomains.length },
    body: {
      tracked: profile?.body_tracking_enabled ?? false,
      daysLogged: bodyDaysLogged,
      findingCount: bodyFindings.filter(f => f.grade !== 'limited').length,
    },
    sleep: { findings: sleepFindings },
    medication: { markerCount: eligibleMarkerCount, tooRecentLabel, findings: medicationFindings },
  });

  if (activeArea === 'mind') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <MindAreaDetail
          onBack={() => setActiveArea(null)}
          days={days}
          baselines={baselineMap}
          clusters={clusters.filter(c => !isBodyDomain(c.domains_involved?.[0] ?? ''))}
          contextTags={contextTags}
          checkIns={rangeCheckInRows}
          trackedDomains={activeDomains}
          dayOfWeekPatterns={mindDayOfWeek}
          lagRelationships={mindLag}
          connectionRows={mindConnectionRows}
          rareEvents={rareEvents}
          circadianPatterns={circadianPatterns}
          days90dCount={rareDayCount}
          timeFormat={timeFormat}
          onViewCluster={setViewingCluster}
          onViewVolatilityGroup={group => {
            setViewingVolatilityGroup(group);
            setViewingCluster(group.clusters[group.clusters.length - 1]);
          }}
          onToggleFlag={toggleFlag}
        />
      </SafeAreaView>
    );
  }

  if (activeArea === 'body') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <BodyAreaDetail
          onBack={() => setActiveArea(null)}
          domains={bodyDomains}
          events={bodyEvents}
          eventOccurrences={bodyEventOccurrences}
          siteFrequency={bodySiteFrequency}
          checkInRows={bodyCheckInRows}
          daysLogged={bodyDaysLogged}
          changedFindings={bodyChangedFindings}
          connectionRows={bodyConnectionInput}
          impactFindings={bodyImpactFindings}
          timeOfDayFindings={bodyTimeOfDayFindingList}
          rareEvents={bodyRareEvents}
          volatilityClusters={volatilityClusters.filter(c => isBodyDomain((c.domains_involved ?? [])[0] ?? ''))}
          lagRelationships={bodyLag}
          dayOfWeekPatterns={bodyDayOfWeek}
          circadianPatterns={[]}
          daysOfData={bodyRareDayCount}
        />
      </SafeAreaView>
    );
  }

  if (activeArea === 'sleep') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <SleepAreaDetail
          onBack={() => setActiveArea(null)}
          findings={sleepFindings}
          avgSleepScore={avgSleepScore}
          nightsLogged={sleepDaysLogged}
          medianHours={medianHoursSlept}
          hoursNightsLogged={hoursNightsLogged}
        />
      </SafeAreaView>
    );
  }

  if (activeArea === 'medication') {
    return (
      <SafeAreaView style={styles.root} edges={['top']}>
        <MedicationAreaDetail
          onBack={() => setActiveArea(null)}
          impacts={interventionImpacts}
          awaitingMarkers={awaitingMarkers}
          // A full re-read when online: the saved bundle holds the events as
          // they were, so a plain load() ran the findings on the old list and
          // a new medication change showed under All events with no finding.
          onEventsChanged={() => { if (isOnline()) fetchCache.current = null; load(); }}
          cycleTrackingEnabled={cycleTrackingEnabled}
          cycleFindings={cycleFindings}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <FlatList
        // Collapsed like every other detail section. It's the list's own data
        // rather than a child, so the toggle empties it instead of hiding it.
        data={patternsOpen ? patternClusters : []}
        keyExtractor={c => c.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <>
            <AppLogoHeader />
            <Text style={styles.heading}>Insights</Text>
            {offlineSince && <OfflineSnapshotNote savedAt={offlineSince} what="insights" />}
            <RangeControl range={range} onChange={r => { setRange(r); setActiveArea(null); }} fromDate={rangeStats.from} toDate={rangeStats.to} checkInCount={rangeStats.checkInCount} daysWithCheckIn={rangeStats.daysWithCheckIn} />
            {/* Every finding now has exactly one home. These five sections used
                to sit here as well as inside the drill-downs, so a top finding
                appeared three times on one screen — once in "What stands out",
                once here, once behind an area row — while body-domain versions
                of the same findings had no drill-down of their own and only
                appeared here, unlabelled as to which area they belonged to.
                The area rows carry the counts, so nothing became unreachable. */}
            <WhatStandsOut findings={standoutFindings} rangeDays={range} />
            <Text style={styles.sectionLabel}>Your record</Text>
            <RecordChart checkIns={rangeCheckInRows} domains={activeDomains} baselines={baselineMap} fromDate={rangeStats.from} toDate={rangeStats.to} />
            <AreaIndex rows={areaRows} onSelect={setActiveArea} />
            {patternClusters.length > 0 && (
              <Pressable
                onPress={() => setPatternsOpen(o => !o)}
                accessibilityRole="button"
                accessibilityState={{ expanded: patternsOpen }}
                style={({ pressed }) => [styles.collapsibleHeader, pressed && styles.pressed]}>
                <Text style={[styles.sectionLabel, styles.collapsibleLabel]}>Patterns</Text>
                <View style={styles.collapsibleMeta}>
                  <Text style={styles.collapsibleCount}>{patternClusters.length}</Text>
                  <View style={patternsOpen ? styles.chevronOpen : undefined}>
                    <ChevronDownIcon />
                  </View>
                </View>
              </Pressable>
            )}
          </>
        }
        renderItem={({ item }) => {
          const domains = (item.domains_involved ?? []).map(domainLabel).join(' + ');
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.cardDomains}>{domains || 'Pattern'}</Text>
                <Text style={styles.cardRange}>{formatRange(item)}</Text>
              </View>
              <Text style={styles.cardType}>
                {CLUSTER_TYPE_LABEL[item.cluster_type ?? ''] ?? item.cluster_type}
                {item.direction ? ` (${item.direction})` : ''}
              </Text>
            </View>
          );
        }}
        ListEmptyComponent={
          nothingDetected ? (
            <View style={styles.empty}>
              <EmptyState
                title="Nothing to read yet, and nothing’s wrong."
                body="Patterns need a few weeks of check-ins before they mean anything. The first ones usually appear after about a month."
              />
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  list: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 8 },
  heading: { fontSize: th.fs(34), lineHeight: th.fs(36), fontWeight: '800', color: th.colors.ink, letterSpacing: -0.68, marginBottom: 20 },
  // Slate, not indigo — matches the web app's section labels on this screen.
  sectionLabel: { fontSize: th.fs(17), lineHeight: th.fs(22), color: th.colors.ink, fontWeight: '600', marginBottom: 12 },
  section: { marginBottom: 24 },
  collapsibleHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: SIZE.target, paddingVertical: 8, marginBottom: 4 },
  collapsibleLabel: { marginBottom: 0 },
  collapsibleMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  collapsibleCount: { fontSize: th.fs(13), color: th.colors.inkMuted },
  chevronOpen: { transform: [{ rotate: '180deg' }] },
  sectionList: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  rangeControl: { marginBottom: 24 },
  rangeSelect: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: SIZE.target, paddingVertical: 9, paddingHorizontal: 14, borderRadius: RADIUS.tile, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line },
  rangeSelectText: { fontSize: th.fs(14), fontWeight: '500', color: th.colors.ink },
  rangeStats: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 10, lineHeight: th.fs(18) },
  rangeBackdrop: { flex: 1, backgroundColor: th.scrim, justifyContent: 'center', paddingHorizontal: 40 },
  rangeMenu: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  rangeOption: { paddingVertical: 14, paddingHorizontal: 18 },
  rangeOptionText: { fontSize: th.fs(15), color: th.colors.inkMuted },
  rangeOptionTextActive: { color: th.colors.ink, fontWeight: '600' },
  areaRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  areaRowDivided: { borderTopWidth: 1, borderTopColor: th.colors.line },
  areaRowMuted: { opacity: 0.7 },
  areaRowText: { flex: 1 },
  areaRowLabel: { fontSize: th.fs(15), fontWeight: '500', color: th.colors.ink, marginBottom: 2 },
  areaRowSubtitle: { fontSize: th.fs(13), color: th.colors.inkMuted },
  smallCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, paddingHorizontal: 20 },
  smallCardTitle: { fontSize: th.fs(14), fontWeight: '500', color: th.colors.ink, marginBottom: 2 },
  smallCardBody: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  smallCardSubtext: { marginTop: 4, color: th.colors.inkMuted },
  rangeTooShort: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18), marginTop: 10 },
  rareGroupHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  rareGroupHeading: { flex: 1 },
  rareGroupDetail: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 12 },
  rareEntryDetail: { gap: 6 },
  rareEntryKind: { color: th.colors.ink },
  rareOccurrence: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  // Nudged down to sit on the first line's optical centre rather than its top.
  rareOccurrenceDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  rareOccurrenceText: { flex: 1 },
  pressed: { opacity: 0.7 },
  standoutList: { gap: 10 },
  standoutSentence: { fontSize: th.fs(15), color: th.colors.ink, lineHeight: th.fs(23) },
  standoutLead: { fontSize: th.fs(20), lineHeight: th.fs(28) },
  standoutItem: { gap: 4 },
  standoutEmpty: { fontSize: th.fs(14), color: th.colors.inkMuted, lineHeight: th.fs(22) },
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 18, paddingHorizontal: 20, marginBottom: 8 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 },
  cardDomains: { fontSize: th.fs(15), fontWeight: '500', color: th.colors.ink },
  cardRange: { fontSize: th.fs(13), color: th.colors.inkMuted },
  cardType: { fontSize: th.fs(13), color: th.colors.inkMuted, textTransform: 'capitalize' },
  empty: { paddingTop: 24 },
}));
