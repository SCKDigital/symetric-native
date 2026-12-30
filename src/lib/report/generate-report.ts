import { buildDayScores, mergeDays } from '@/lib/day-scores';
import { detectInterventionImpacts } from '@/lib/detection/intervention-impact';
import { detectDayOfWeekPatterns } from '@/lib/detection/day-of-week-patterns';
import { detectLagRelationships } from '@/lib/detection/lag-relationships';
import { detectPatternEvolution } from '@/lib/detection/pattern-evolution';
import { detectRareEvents } from '@/lib/detection/rare-events';
import { rollingBodyBaseline } from '@/lib/detection/body-baseline';
import { dailyBodyValue } from '@/lib/detection/body-daily-value';
import { detectBodyEventFrequency } from '@/lib/detection/body-event-frequency';
import { detectBodyEventImpacts } from '@/lib/detection/body-event-impact';
import { detectBodyTimeOfDayPatterns, MorningEveningPair } from '@/lib/detection/body-time-of-day';
import type { CircadianPattern } from '@/lib/circadian-detection';
import { BODY_DOMAINS, MORNING_READABLE_DOMAIN_ORDER } from '@/lib/body/constants';
import { resolveActiveDomains } from '@/lib/domains';
import { PRINT_BODY_COLOR as BODY_COLOR } from '@/lib/report/theme';
import { PAGE_HEIGHT_PT, PAGE_WIDTH_PT } from '@/lib/report/page-geometry';
import { median } from '@/lib/baseline-stats';
import { localDayEndISO, localDayStartISO } from '@/lib/date-utils';
import { calculateSortWeight } from '@/lib/priority-scoring';
import { isBodyDomain } from '@/lib/pattern-findings';
import { fetchQuestionsForAppointment } from '@/lib/api/questions';
import { fetchPatternReviewsForAppointment } from '@/lib/api/pattern-reviews';
import { buildBodyChartDomains, buildChartCoordinates, computeDomainConnections, computeSleepConnections, type ChartDomain } from '@/lib/report/chart-coordinates';
import { buildBasicReportPages } from '@/lib/report/basic-report';
import { buildBodyOverviewPages } from '@/lib/report/page-body-overview-html';
import { buildContextConnectionsPages } from '@/lib/report/page-context-connections-html';
import { buildDataQualityHtml, buildMethodologyHtml } from '@/lib/report/page-data-quality-html';
import { buildPage1Pages, METHODOLOGY_PAGE_TOKEN } from '@/lib/report/page1-html';
import { buildPage2Pages, SPARKLINE_EXPLAINER_HTML } from '@/lib/report/page2-html';
import { computeDomainTrends } from '@/lib/report/period-trend';
import { buildSleepPages } from '@/lib/report/page-sleep-html';
import { decidePageInclusion } from '@/lib/report/page-inclusion';
import { buildCharacterEntries, buildCharacterPages } from '@/lib/report/symptom-character';
import { buildPeriodNotes, buildPeriodNotesSection } from '@/lib/report/period-notes';
import { buildCheckedNotFoundSection, computeCheckedNotFound } from '@/lib/report/checked-not-found';
import { dayOneIntervals, detectCycleProximity, detectPreDayOneWindow } from '@/lib/detection/cycle-proximity';
import { detectSleepHoursConnections, hoursSleptByDate } from '@/lib/detection/sleep-hours-connections';
import { detectEventProximity } from '@/lib/detection/event-proximity';
import { groupConnections, type ConnectionRow, type CorrelationGrouping } from '@/lib/correlation-groups';
import { fetchLatestSleepConnections } from '@/lib/queries/sleep-connections';
import { layOutSparklines } from '@/lib/report/page2-findings-html';
import { computeBodySiteFrequency, computeBodySummaries, buildBodyEventOccurrences } from '@/lib/report/body-summary';
import { buildReportDocument } from '@/lib/report/report-document';
import { computeWeeklyCompletion } from '@/lib/report/weekly-completion';
import { summariseMissedByTimeOfDay, summariseOneTap } from '@/lib/report/how-collected';
import { supabase } from '@/lib/supabase';
import type { BodyDomainType, DetectedCluster, PrepareQuestion } from '@/lib/supabase';
import type { InterventionMarker } from '@/types/marker';
import { buildPageHeadline } from '@/lib/report/page-headline';
import { buildUnifiedFindings } from '@/lib/report/report-findings';
import { buildReportSummary, type ReportSummary } from '@/lib/report/report-summary';
import { loadReportFontCss } from '@/lib/report/report-font-loader';

// expo-print makes a US Letter page (612 x 792) unless told otherwise. The CSS
// @page rule in report-document.ts asks for A4 as well, for the engines that
// read it; this is what sets it for the ones that do not.
const PRINT_PAGE = { width: PAGE_WIDTH_PT, height: PAGE_HEIGHT_PT } as const;

export interface GenerateReportInput {
  userId: string;
  userName?: string;
  dateFrom: string;
  dateTo: string;
  /** How the patient chose the range ("Since appointment on 8 August 2026",
   *  "Last 30 days"), printed at the top of the first page. */
  rangeLabel?: string;
  /** Unfiltered — every cluster (mind or body) in range, same as the web
   *  app's own `clusters` prop. Split into mind-only/body-only internally
   *  via isBodyDomain, matching web's mindClusters/bodyClusters split. */
  clusters: DetectedCluster[];
  appointmentId?: string;
  /** Gates the body_checkins/body_events/body_pain_sites fetches and the
   *  conditional Body Overview page. Defaults includeBody when that isn't
   *  given, so a caller that only knows whether the user tracks body still
   *  behaves as before. */
  bodyTrackingEnabled?: boolean;
  /** Report-level include toggles, matching the web app's three checkboxes.
   *  includeMind gates the circadian patterns (the only mind content the web
   *  generator gates); includeBody gates every body fetch and the Body
   *  Overview page; includeCycle keeps or drops cycle_phase markers, which is
   *  enough to zero out every cycle computation downstream without touching
   *  the rest of the pipeline — same trick the web caller uses. */
  includeMind?: boolean;
  includeBody?: boolean;
  includeCycle?: boolean;
  /** "Include full detail" under the body toggle. Off, the Symptom
   *  Character pages (every pain and breathing description the patient
   *  chose) are left out; everything else on the body side still prints.
   *  Defaults off: those pages can run to three or four sheets. */
  includeBodyDetail?: boolean;
  /** 'basic' is a summary sheet plus at most two sheets each of mind and
   *  body, fitted by rank (see basic-report.ts); 'comprehensive', the
   *  default, prints every entry. */
  reportVariant?: 'basic' | 'comprehensive';
}

// Mirrors insights.tsx's buildBodyDays/bodyBaselineMap recipe, but scoped to
// the report's own date-range rows (bodyCheckIns) rather than a separate
// 90-day lookback — consistent with how the mind-side detectors in this
// file already only see the report's own checkIns/sleepLogs range. Ported
// from the web app's generateReport.ts's buildBodyDayScores, unchanged.
function buildBodyDayScores(rows: Record<string, unknown>[], domains: BodyDomainType[]): { date: string; scores: Partial<Record<BodyDomainType, number>> }[] {
  return rows
    .map(entry => {
      const scores: Partial<Record<BodyDomainType, number>> = {};
      for (const d of domains) {
        const v = dailyBodyValue(entry, d);
        if (v !== null) scores[d] = v;
      }
      return { date: entry.entry_date as string, scores };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Ported from the web app's generateReport.ts's buildMorningEveningPairs,
// unchanged — feeds detectBodyTimeOfDayPatterns for Page 1's ranking.
function buildMorningEveningPairs(rows: Record<string, unknown>[], domains: BodyDomainType[]): MorningEveningPair[] {
  const pairs: MorningEveningPair[] = [];
  for (const entry of rows) {
    for (const d of domains) {
      if (!(MORNING_READABLE_DOMAIN_ORDER as string[]).includes(d)) continue;
      const evening = entry[d];
      const morning = entry[`morning_${d}`];
      if (typeof evening === 'number' && typeof morning === 'number') {
        pairs.push({ date: entry.entry_date as string, domain: d, morning, evening });
      }
    }
  }
  return pairs;
}

/**
 * PDF report port (see project_rn_rewrite_scoping.md), mind-only. Chunk 4
 * adds the Context & Connections page (strongest day-of-week/time-of-day
 * bar charts, domain correlation table) — see the pages array below; page
 * builders are named by role rather than position because that position
 * keeps moving, see page-data-quality-html.ts's header comment. It moves
 * again here: domain sparklines are no longer piled onto the overview pages
 * but paginated onto chart pages of their own (layOutSparklines), so the
 * document is Executive Summary, Mind Overview, Mind Charts, optionally Body
 * Overview and Body Charts, then Context & Connections and Data Quality. Domain connections/correlations are real now too
 * (detection/compute-connection.ts's significance-testing math, ported
 * this chunk), feeding both this page's table and a fuller Page 1
 * "Patterns detected" ranking. Renders each page as an HTML fragment and
 * assembles them via report-document.ts, then hands the whole document to
 * expo-print and opens the native share sheet — the RN equivalent of the
 * web version's auto-download anchor click (there's no browser download
 * folder on native to drop a file into). Since ported: the report name
 * field, the mind/body/cycle include options, the cycle Day 1 analyses and
 * the weekly detector's stored connections (domain_connections). Still not
 * ported: copy-as-markdown. Which pages go in is decided by
 * decidePageInclusion (page-inclusion.ts); the basic variant is
 * basic-report.ts; the on-device view reads the same run through
 * loadReportSummary.
 *
 * Body Overview (a later pass, after body tracking + its own Insights
 * detector sub-series both shipped): a third page, inserted between Mind
 * Overview and Context & Connections whenever there's body content in
 * range (hasBodyContent below, mirroring the web app's SymetricReport.tsx
 * gate) — domain sparklines, a dated event table, a ranked pain/instability
 * site list, and body-only rare-event/pattern-evolution detection, reusing
 * page2-findings-html.ts's already-generic section builders. flaggedClusters
 * IS correctly split into mind-only/body-only (previously unfiltered — see
 * the split below), fixing a latent bug where a flagged body cluster could
 * have leaked into the mind-only Page 1/Page 2 sections with an unlabelled
 * domain key.
 *
 * Page 1 body-awareness (a still-later pass, after insights.tsx's own
 * mind+body day-score merge shipped): matches the web app's own
 * reportFindings.tsx structure exactly, not insights.tsx's approach —
 * dayOfWeekPatterns/lagRelationships stay mind-only everywhere, including
 * Page 1 (body's day-of-week/lag-shaped signal is covered by the dedicated
 * bodyTimeOfDay/bodyEventFrequency detectors instead). flaggedClusters and
 * bodyFlaggedClusters stay two separate lists (not unioned) — Page 1 takes
 * both directly as distinct inputs. Only interventionImpacts is always
 * merged (mind+body), since a medication/therapy marker's effect can land
 * on either area and that single variable already feeds every page's
 * EpisodeTimeline. report-findings.ts's buildUnifiedFindings needed no
 * area-split to make any of this work — it just labels whatever domain key
 * an input carries via DOMAIN_LABELS (already covers body domains, see
 * theme.ts) — so giving Page 1 real body-awareness was entirely about
 * which inputs it receives (six new optional body fields, reusing
 * clusterFindings/patternEvolutionFindings/rareEventFindings/
 * bodyTimeOfDayFindings/bodyEventFrequencyFindings/bodyEventImpactFindings,
 * all already ported for Insights), not a change to its ranking logic. A
 * new "Body domain summary" table (bodySummary's existing per-domain
 * averages, already computed for the Body Overview page) sits alongside
 * the existing "Mind domain summary" table, sharing the same
 * domainToFindingKind lookup so a body domain's "active pattern" column
 * resolves the same way a mind domain's already does. Page 2 and Context &
 * Connections deliberately stay mind-only throughout (a body-domain bar on
 * either page's charts would be just as mislabelled as it would have been
 * on Page 1's own tables).
 */
export async function generateReport(input: GenerateReportInput): Promise<{ uri: string }> {
  const { uri } = await runReport(input, 'pdf');
  return { uri };
}

/**
 * The same report as data, for the on-device view: every fetch, detector and
 * figure the PDF uses, stopped before layout. Nothing is printed.
 */
export async function loadReportSummary(input: GenerateReportInput): Promise<ReportSummary> {
  const { summary } = await runReport(input, 'summary');
  if (!summary) throw new Error('The report summary was not built.');
  return summary;
}

async function runReport(input: GenerateReportInput, want: 'pdf' | 'summary'): Promise<{ uri: string; summary?: ReportSummary }> {
  const {
    userId, userName, dateFrom, dateTo, rangeLabel, clusters, appointmentId,
    bodyTrackingEnabled = false,
    includeMind = true,
    includeCycle = true,
    includeBodyDetail = false,
    reportVariant = 'comprehensive',
  } = input;
  // Body content follows the include toggle when the caller sets one, and
  // otherwise whether the user tracks body at all.
  const includeBody = input.includeBody ?? bodyTrackingEnabled;

  const [
    { data: checkIns },
    { data: allCheckIns },
    { data: sleepLogs },
    { data: baselines },
    { data: settings },
    { data: markersData },
    { data: circadianPatterns },
    patternReviews,
    questions,
    { data: bodyCheckInsRaw },
    { data: bodyEventsRaw },
    { data: profileRow },
  ] = await Promise.all([
    supabase.from('check_ins').select('*').eq('user_id', userId).eq('status', 'completed')
      .gte('scheduled_at', localDayStartISO(dateFrom)).lte('scheduled_at', localDayEndISO(dateTo))
      .order('scheduled_at', { ascending: true }),
    // Unfiltered by status (unlike checkIns above) — the weekly-completion
    // table on the Data Quality page needs to know how many were scheduled
    // vs. actually completed, which a status='completed'-only fetch can't
    // tell it.
    supabase.from('check_ins').select('*').eq('user_id', userId)
      .gte('scheduled_at', localDayStartISO(dateFrom)).lte('scheduled_at', localDayEndISO(dateTo))
      .order('scheduled_at', { ascending: true }),
    supabase.from('sleep_logs').select('*').eq('user_id', userId)
      .gte('log_date', dateFrom).lte('log_date', dateTo).order('log_date', { ascending: true }),
    supabase.from('baselines').select('*').eq('user_id', userId).eq('is_current', true),
    supabase.from('check_in_settings').select('active_domains, quick_checkin_domains').eq('user_id', userId).maybeSingle(),
    supabase.from('intervention_markers').select('*').eq('user_id', userId)
      .gte('marker_date', dateFrom).lte('marker_date', dateTo).order('marker_date', { ascending: false }),
    // Overlapping-window filter matches the web app's own query exactly;
    // fetchCircadianPatterns only has a lower bound, not this range's upper
    // one, so this queries the table directly rather than reusing it.
    supabase.from('circadian_patterns').select('*').eq('user_id', userId)
      .gte('detection_window_end', dateFrom).lte('detection_window_start', dateTo),
    appointmentId ? fetchPatternReviewsForAppointment(appointmentId).catch(() => []) : Promise.resolve([]),
    appointmentId ? fetchQuestionsForAppointment(appointmentId).catch(() => []) : Promise.resolve([]),
    includeBody
      ? supabase.from('body_checkins').select('*').eq('user_id', userId).gte('entry_date', dateFrom).lte('entry_date', dateTo).order('entry_date', { ascending: true })
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    includeBody
      ? supabase.from('body_events').select('*, body_event_sites(*)').eq('user_id', userId).gte('event_date', dateFrom).lte('event_date', dateTo)
      : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    // Whether cycle tracking is on, so a period with no Day 1 in it can say
    // so instead of leaving the cycle section out without a word.
    supabase.from('profiles').select('cycle_tracking_enabled').eq('id', userId).maybeSingle(),
  ]);

  // body_pain_sites has no date column of its own (only body_checkin_id) —
  // fetch it as a follow-up query keyed off the check-ins already fetched,
  // then join entry_date on locally. The ranked site-frequency list needs a
  // date per site to count distinct days. Ported from the web app's
  // GenerateReportSection.tsx, unchanged.
  const bodyCheckInIds = (bodyCheckInsRaw ?? []).map(c => c.id as string);
  const { data: bodyPainSitesRaw } = includeBody && bodyCheckInIds.length > 0
    ? await supabase.from('body_pain_sites').select('*').in('body_checkin_id', bodyCheckInIds)
    : { data: [] as Record<string, unknown>[] };
  const entryDateByCheckInId = new Map((bodyCheckInsRaw ?? []).map(c => [c.id as string, c.entry_date as string]));
  const bodyPainSites = (bodyPainSitesRaw ?? []).map(site => ({ ...site, entry_date: entryDateByCheckInId.get(site.body_checkin_id as string) })) as any[];

  const activeDomains = resolveActiveDomains(settings);
  // Cycle_phase markers drive every cycle computation downstream, so removing
  // them here is enough to exclude cycle dates entirely.
  const allMarkers = (markersData ?? []) as InterventionMarker[];
  const markers = includeCycle ? allMarkers : allMarkers.filter(m => m.marker_type !== 'cycle_phase');
  const dayScores = buildDayScores(checkIns, sleepLogs);

  // Sleep has no stored baseline (the weekly recalculation covers mind
  // domains only), so its "usual" is the median of this period's own ratings.
  // It used to be a fixed 3, the middle of the scale: a norm, which the
  // method page says the report never uses, and it read someone whose nights
  // are usually 2 as "below baseline".
  const sleepRatings = (sleepLogs ?? [])
    .filter(s => !s.skipped && s.score != null)
    .map(s => s.score as number);
  const baselineMap: Record<string, number> = {};
  if (sleepRatings.length > 0) baselineMap.sleep = median(sleepRatings);
  (baselines ?? []).forEach(b => { baselineMap[b.domain] = b.baseline_score; });

  const reviewMap: Record<string, { should_discuss?: boolean | null }> = {};
  patternReviews.forEach(r => { reviewMap[r.pattern_id] = r; });
  // calculateSortWeight requires cluster_type: string; DetectedCluster's is
  // optional (a cluster row without one shouldn't occur in practice, but
  // the type doesn't guarantee it) — default to '' so an untyped edge case
  // just sorts last rather than throwing.
  const sortWeight = (c: DetectedCluster) => calculateSortWeight({ ...c, cluster_type: c.cluster_type ?? '' });
  const flagFilter = (c: DetectedCluster) => c.flagged_for_report === true || reviewMap[c.id]?.should_discuss === true;
  // `clusters` mixes mind- and body-domain rows indiscriminately (see
  // fetchClustersForDateRange) — split by domain before filtering so a
  // body-domain cluster the patient marked "should discuss" can never leak
  // into the mind-only flaggedClusters list with an unlabelled domain key.
  const mindClusters = clusters.filter(c => !isBodyDomain((c.domains_involved ?? [])[0] ?? ''));
  const bodyClustersRaw = includeBody ? clusters.filter(c => isBodyDomain((c.domains_involved ?? [])[0] ?? '')) : [];
  const flaggedClusters = mindClusters.filter(flagFilter).sort((a, b) => sortWeight(b) - sortWeight(a));
  const bodyFlaggedClusters = bodyClustersRaw.filter(flagFilter).sort((a, b) => sortWeight(b) - sortWeight(a));

  // day-of-week/lag-relationship stay mind-only — matching the web app's
  // own generateReport.ts exactly, which never merges body into these two
  // (unlike insights.tsx's own merge pass). Body's day-of-week/lag-shaped
  // signal is covered by the dedicated bodyTimeOfDay/bodyEventFrequency
  // detectors below instead, not by feeding these generic ones merged data.
  const dayOfWeekPatterns = detectDayOfWeekPatterns(dayScores, activeDomains);
  const lagRelationships = detectLagRelationships(dayScores, activeDomains);
  // Uncapped: Insights shows the top three of each, but the report lists
  // everything in its period.
  const rareEvents = detectRareEvents(dayScores, activeDomains, baselineMap, Infinity);
  const patternEvolution = detectPatternEvolution(dayScores, activeDomains, baselineMap, Infinity);

  // ── Body tracking — computed early so intervention-impact detection below
  // can merge it in. Scoped to the report's own date-range rows, same as
  // every mind-side detector call above — not a separate 90-day lookback,
  // matching the web app's own generateReport.ts comment on this exact
  // choice.
  const rawBodySummary = computeBodySummaries(bodyCheckInsRaw ?? [], bodyEventsRaw ?? []);

  // Deprecated domains are dropped from the report entirely. `pain` was split
  // into pain_mechanical and pain_widespread on PAIN_SPLIT_BOUNDARY_DATE, and
  // BODY_DOMAIN_ORDER deliberately still carries it so History and detection
  // can read pre-split rows — but a report whose range straddles that date
  // was charting the retired series alongside both of its replacements, three
  // pain rows deep, and giving the dead one a "now" value and a deviation dot
  // a month after it stopped being written to.
  const bodySummary = {
    ...rawBodySummary,
    domains: rawBodySummary.domains.filter(d => !BODY_DOMAINS[d.domain as BodyDomainType]?.deprecated),
  };
  const bodyTrackedDomains = bodySummary.domains.map(d => d.domain) as BodyDomainType[];
  const bodyDayScores = buildBodyDayScores(bodyCheckInsRaw ?? [], bodyTrackedDomains);

  const bodyBaselineMap: Record<string, number> = {};
  for (const d of bodyTrackedDomains) {
    const history = bodyDayScores.map(bd => bd.scores[d]).filter((v): v is number => v !== undefined);
    bodyBaselineMap[d] = rollingBodyBaseline(history);
  }

  // Unlike dayOfWeekPatterns/lagRelationships, interventionImpacts IS
  // always computed from merged mind+body day-scores, matching the web
  // app's own generateReport.ts exactly (one always-merged variable, no
  // separate mind-only copy) — a medication/therapy marker's effect can
  // land on either area, and this same variable feeds Page 2's and Body
  // Overview's EpisodeTimeline too, where showing the full cross-area
  // picture for one marker is the correct behavior, not a leak.
  const mergedDayScores = mergeDays(dayScores, bodyDayScores);
  const combinedDomains = [...activeDomains, ...bodyTrackedDomains];
  const interventionImpacts = detectInterventionImpacts(markers, mergedDayScores, combinedDomains, Infinity);

  // The report is generated on the patient's own device, so the device zone
  // is the zone its check-ins were scheduled in — no profile read needed.
  const reportTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const completedCheckIns = (checkIns ?? []).length; // already filtered to status='completed'
  const totalScheduled = (allCheckIns ?? []).length;
  const weeklyCompletion = computeWeeklyCompletion(allCheckIns ?? [], dateFrom, dateTo);

  // Priority first, then the order within each group, as Prepare lists them.
  // sort_order restarts inside each group, so sorting on it alone put a
  // question marked as a priority back among the rest.
  const storedQuestions: PrepareQuestion[] = [...questions].sort(
    (a, b) => Number(!!b.is_priority) - Number(!!a.is_priority) || a.sort_order - b.sort_order);

  const generationDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  // ── Page 2 — chart coordinates, sleep connections, sleep hours ────────────

  const coords = buildChartCoordinates(checkIns ?? [], sleepLogs ?? [], baselineMap, activeDomains, { from: dateFrom, to: dateTo }, markers);
  const sleepConnections = computeSleepConnections(coords.dates, coords.dailyMeans, coords.trackedDomains);
  const domainConnections = computeDomainConnections(coords.dates, coords.dailyMeans, coords.trackedDomains);
  const sleepHours = (sleepLogs ?? []).map(s => s.hours_slept).filter((v): v is number => v != null);
  const sleepMedianHours = sleepHours.length > 0 ? median(sleepHours) : null;

  // Per-night durations for the hours chart, laid out over the same date axis
  // the sparklines use so the two line up and an unlogged night stays a gap
  // rather than closing up and shortening the timeline.
  const hoursByDate = new Map<string, number>();
  for (const log of sleepLogs ?? []) {
    if (log.hours_slept != null) hoursByDate.set(log.log_date, log.hours_slept);
  }
  const sleepHoursPoints = coords.dates.map(date => ({ date, hours: hoursByDate.get(date) ?? null }));

  // The detector's own good-vs-poor-sleep comparison, persisted weekly. Much
  // stronger than the mean split this file computes for itself — it carries
  // sample sizes — so it is preferred when a window overlapping this range
  // exists. Failure is not fatal: the fallback is already computed above.
  const persistedConnections = await fetchLatestSleepConnections(userId, dateFrom).catch(() => []);

  // The weekly detector's own connections — mind AND body, which the
  // in-report pass cannot produce because it only sees mind check-ins. Read
  // exactly as Insights reads them (window_end within range, strongest
  // first) and grouped with the same function, so the two never disagree.
  const { data: connectionRows } = await supabase
    .from('domain_connections').select('*')
    .eq('user_id', userId)
    .gte('window_end', dateFrom)
    .order('strength', { ascending: false });

  // One row per pair, not one per weekly re-detection. domain_connections is
  // upserted on (user, domain_a, domain_b, window_start), so a pair tracked
  // across a 90-day report range carries a dozen near-identical rows — the
  // same two domains, a handful of days apart, over and over. Insights reads
  // this unfiltered too, but renders one card per pair and never puts them in
  // a table, so the repeats are invisible there; a group's inner pairs table
  // on a printed page made every re-detection its own row. Keeping the most
  // recent (highest window_end) row per pair is the current state of that
  // relationship, which is what a group's claim should be built from — twelve
  // weekly confirmations are evidence the finding held, not twelve findings.
  const latestByPair = new Map<string, NonNullable<typeof connectionRows>[number]>();
  for (const row of connectionRows ?? []) {
    const key = row.domain_a < row.domain_b ? `${row.domain_a}|${row.domain_b}` : `${row.domain_b}|${row.domain_a}`;
    const existing = latestByPair.get(key);
    if (!existing || row.window_end > existing.window_end) latestByPair.set(key, row);
  }
  const dedupedConnectionRows = [...latestByPair.values()];
  const connectionGrouping: CorrelationGrouping | null = dedupedConnectionRows.length > 0
    ? groupConnections(dedupedConnectionRows as ConnectionRow[])
    : null;

  // ── Body tracking (continued — bodySummary/bodyTrackedDomains/bodyDayScores/
  // bodyBaselineMap were computed early, above, for the intervention-impact
  // merge) ──────────────────────────────────────────────────────────────

  const bodyPatternEvolution = detectPatternEvolution(bodyDayScores, bodyTrackedDomains, bodyBaselineMap, Infinity);
  const bodyRareEvents = detectRareEvents(bodyDayScores, bodyTrackedDomains, bodyBaselineMap, Infinity);

  // These three feed Page 1's unified findings ranking only — Page 3 (Body
  // Overview) never renders them directly, same as on the web app.
  const bodyEventInput = (bodyEventsRaw ?? []).map(e => ({ event_date: e.event_date as string, event_type: e.event_type as any }));
  const bodyTimeOfDayPatterns = detectBodyTimeOfDayPatterns(buildMorningEveningPairs(bodyCheckInsRaw ?? [], bodyTrackedDomains));
  const bodyEventFrequencyPatterns = detectBodyEventFrequency(bodyEventInput, dateTo);
  // Mind-only dayScores/activeDomains, matching the web app exactly — a
  // body event's impact on BODY domains isn't computed (same "no merge
  // for this one" choice already made in insights.tsx).
  const bodyEventImpacts = detectBodyEventImpacts(bodyEventInput, dayScores, activeDomains);

  // Each domain's first days against its last, on the same windows and the
  // same day scores pattern evolution reads, so every trend arrow in the
  // report agrees with every "improving/worsening trend" it prints.
  const mindTrends = computeDomainTrends(dayScores, [...coords.trackedDomains, 'sleep']);
  const bodyTrends = computeDomainTrends(bodyDayScores, bodyTrackedDomains);
  const bodyChartDomains = buildBodyChartDomains(bodyDayScores as any, bodyTrackedDomains, coords.dates, bodyBaselineMap);

  const bodyEventOccurrences = buildBodyEventOccurrences(bodyEventsRaw as any ?? [], bodyCheckInsRaw ?? []);
  const bodySiteFrequency = computeBodySiteFrequency(bodyPainSites, bodyEventsRaw as any ?? []);

  // Sleep quality as a chartable series, null when nothing was rated.
  const sleepQualityPoints = coords.dates.map(date => ({ date, value: coords.dailyMeans[date]?.['sleep'] ?? null }));
  // Cycle Day 1 markers drive the cycle comparison; includeCycle has already
  // removed them from `markers` when the patient excluded cycle data.
  const cycleDayOneDates = markers.filter(m => m.marker_type === 'cycle_phase').map(m => m.marker_date);

  // Which pages go in: one function, shared with the layout fixtures.
  const inclusion = decidePageInclusion({
    dates: coords.dates,
    mindChartDomains: coords.chartDomains,
    bodyChartDomains,
    bodyMeasuresWithReadings: bodySummary.domains.length,
    bodyEvents: bodySummary.events.length,
    sleepRatedDays: sleepQualityPoints.filter(p => p.value != null).length,
    sleepTimedNights: sleepHoursPoints.filter(p => p.hours != null).length,
    includeBody,
    includeBodyDetail,
    cycleTrackingOn: (profileRow as { cycle_tracking_enabled?: boolean } | null)?.cycle_tracking_enabled === true,
    includeCycle,
    cycleDayOnes: cycleDayOneDates.length,
  });
  const hasBodyContent = inclusion.body;
  const bodyChartHasEnoughData = inclusion.bodyChartsHaveEnoughData;

  const characterPages = inclusion.symptomCharacter
    ? buildCharacterPages(buildCharacterEntries(bodyCheckInsRaw ?? []))
    : [];

  // ── Sparkline pagination ──────────────────────────────────────────────
  // Charts get pages of their own, one column, a few to a page; see
  // layOutSparklines.
  const mindSparklines = layOutSparklines({
    chartDomains: coords.chartDomains,
    baselineMap,
    trends: mindTrends,
    chartHasEnoughData: inclusion.mindChartsHaveEnoughData,
    chartMarkers: coords.chartMarkers,
    dates: coords.dates,
    trailingHtml: SPARKLINE_EXPLAINER_HTML,
  });

  const bodySparklines = hasBodyContent
    ? layOutSparklines({
      chartDomains: bodyChartDomains,
      baselineMap: bodyBaselineMap,
      trends: bodyTrends,
      chartHasEnoughData: bodyChartHasEnoughData,
      chartMarkers: coords.chartMarkers,
      dates: coords.dates,
      lineColor: BODY_COLOR,
      isLowerBetterFn: () => true,
      trailingHtml: SPARKLINE_EXPLAINER_HTML,
    })
    : { inline: '', pages: [] };

  const page1Input = {
    userName,
    dateFrom,
    dateTo,
    rangeLabel,
    completedCheckIns,
    totalScheduled,
    trackedDomains: activeDomains,
    baselineMap,
    trends: mindTrends,
    questions: storedQuestions,
    flaggedClusters,
    domainConnections,
    lagRelationships,
    dayOfWeekPatterns,
    circadianPatterns: (includeMind ? (circadianPatterns ?? []) : []) as CircadianPattern[],
    rareEvents,
    patternEvolution,
    interventionImpacts,
    // Filled in once the document is assembled and the page is known.
    methodologyPageNum: METHODOLOGY_PAGE_TOKEN,
    bodyTrackedDomains,
    bodyBaselineMap,
    bodyTrends,
    bodyFlaggedClusters,
    bodyPatternEvolution,
    bodyRareEvents,
    bodyTimeOfDayPatterns,
    bodyEventFrequencyPatterns,
    bodyEventImpacts,
  };

  const page1Pages = buildPage1Pages(page1Input);
  // The same findings, in the same order, choose each section's headline.
  const unifiedFindings = buildUnifiedFindings(page1Input);

  // Days this report already draws attention to, so a note written on one of
  // them is shown before the rest — a note beside a flagged episode is the
  // explanation a clinician is looking for; a note on an ordinary Tuesday is
  // context.
  const notableDates = new Set<string>();
  for (const c of [...flaggedClusters, ...bodyFlaggedClusters]) {
    notableDates.add(c.start_date);
    if (c.end_date) notableDates.add(c.end_date);
  }
  for (const m of markers) notableDates.add(m.marker_date);
  // RareEvent carries occurrence_dates, plural — a rare event is a set of
  // days, not one. Reading a `.date` off it silently added nothing.
  for (const r of [...rareEvents, ...bodyRareEvents]) {
    for (const date of r.occurrence_dates ?? []) notableDates.add(date);
  }

  const periodNotesSection = buildPeriodNotesSection(buildPeriodNotes({
    checkIns: (checkIns ?? []) as never,
    bodyCheckIns: (bodyCheckInsRaw ?? []) as Record<string, unknown>[],
    notableDates,
  }));

  const page2Pages = buildPage2Pages({
    headline: buildPageHeadline(unifiedFindings, 'mind', {
      chartDomains: coords.chartDomains, dates: coords.dates, markers: coords.chartMarkers, trends: mindTrends, clusters: flaggedClusters,
    }),
    notesSection: periodNotesSection,
    chartMarkers: coords.chartMarkers,
    sparklinesInline: mindSparklines.inline,
    flaggedClusters,
    dates: coords.dates,
    interventionImpacts,
    rareEvents,
    patternEvolution,
  });

  // Sleep gets its own page: quality and duration are different measurements
  // on different scales, and both were previously reduced to one number each
  // at the top of a page about something else. Quality has never been charted
  // at all — see page-sleep-html.ts.
  const sleepQualityDomain: ChartDomain | null = sleepQualityPoints.some(p => p.value != null)
    ? {
      domain: 'sleep',
      points: sleepQualityPoints,
      baseline: baselineMap['sleep'] ?? 3,
      dashPattern: '',
      observedMin: 1,
      observedMax: 5,
    }
    : null;

  const sleepPages = !inclusion.sleep ? [] : buildSleepPages({
    qualityDomain: sleepQualityDomain,
    dates: coords.dates,
    baselineMap,
    currentRollingMedians: coords.currentRollingMedians,
    trends: mindTrends,
    chartMarkers: coords.chartMarkers,
    hoursPoints: sleepHoursPoints,
    medianHours: sleepMedianHours,
    persistedConnections,
    fallbackConnections: sleepConnections,
    // Duration's own comparison, mind and body, over this report's range —
    // the same function Insights runs, so the two agree on the same window.
    hoursConnections: detectSleepHoursConnections(
      hoursSleptByDate(sleepLogs),
      mergedDayScores as { date: string; scores: Record<string, number | undefined> }[],
      [...activeDomains, ...bodyTrackedDomains],
    ),
    lagRelationships,
  });

  const bodyOverviewPages = hasBodyContent ? buildBodyOverviewPages({
    headline: buildPageHeadline(unifiedFindings, 'body', {
      chartDomains: bodyChartDomains, dates: coords.dates, markers: coords.chartMarkers, trends: bodyTrends, clusters: bodyFlaggedClusters,
    }),
    dateFrom,
    eventProximity: detectEventProximity(
      (bodyEventsRaw ?? []) as unknown as { event_date: string; event_type: string }[],
      markers,
    ),
    sparklinesInline: bodySparklines.inline,
    bodyEventOccurrences,
    bodySiteFrequency,
    bodyFlaggedClusters,
    dates: coords.dates,
    bodyRareEvents,
    bodyPatternEvolution,
  }) : [];

  const mindDayScoresForCycle = dayScores.map(d => ({ date: d.date, scores: d.scores as Record<string, number | undefined> }));
  const bodyDayScoresForCycle = bodyDayScores.map(d => ({ date: d.date, scores: d.scores as Record<string, number | undefined> }));
  const cycleProximity = [
    ...detectCycleProximity(mindDayScoresForCycle, activeDomains, cycleDayOneDates),
    ...detectCycleProximity(bodyDayScoresForCycle, bodyTrackedDomains, cycleDayOneDates),
  ].sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  const preDayOne = [
    ...detectPreDayOneWindow(mindDayScoresForCycle, activeDomains, cycleDayOneDates),
    ...detectPreDayOneWindow(bodyDayScoresForCycle, bodyTrackedDomains, cycleDayOneDates),
  ].sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
  const cycleIntervals = dayOneIntervals(cycleDayOneDates);

  // Stated negatives, so the positives above have a denominator.
  const foundPairKeys = new Set(domainConnections.map(c => `${c.domainA}|${c.domainB}`));
  const checkedNotFound = buildCheckedNotFoundSection(
    computeCheckedNotFound(coords.dates, coords.dailyMeans, coords.trackedDomains, foundPairKeys),
  );

  const contextConnectionsPages = buildContextConnectionsPages({
    headline: buildPageHeadline(unifiedFindings, 'timing'),
    cycleProximity,
    preDayOne,
    cycleIntervals,
    cycleNoDayOne: inclusion.cycleNoDayOne ? { dateFrom, dateTo } : null,
    checkedNotFound,
    grouping: connectionGrouping,
    dayOfWeekPatterns,
    circadianPatterns: (includeMind ? (circadianPatterns ?? []) : []) as CircadianPattern[],
    domainConnections,
  });

  const dataQualityBody = buildDataQualityHtml({
    // How the record was made, alongside how much of it there is.
    oneTap: summariseOneTap(allCheckIns ?? []),
    missed: summariseMissedByTimeOfDay(allCheckIns ?? [], reportTimezone),
    weeklyCompletion,
    completedCheckIns,
    totalScheduled,
    // Asked for, and nothing there: one line here instead of a page each.
    // buildSleepPages returns no page when neither series has anything.
    notRecorded: inclusion.notRecorded,
  });

  // The on-device view wants the numbers, not the pages. Everything it shows
  // has been worked out by this point, by the same code the PDF goes on to use.
  if (want === 'summary') {
    return {
      uri: '',
      summary: buildReportSummary({
        dateFrom, dateTo, rangeLabel,
        dates: coords.dates,
        completedCheckIns, totalScheduled,
        findings: unifiedFindings,
        questions: storedQuestions,
        mindChartDomains: coords.chartDomains,
        mindBaselines: baselineMap,
        mindTrends,
        sleepQualityDomain,
        bodyChartDomains,
        bodyBaselines: bodyBaselineMap,
        bodyTrends,
      }),
    };
  }

  if (reportVariant === 'basic') {
    const basicPages = buildBasicReportPages({
      page1: page1Input,
      dates: coords.dates,
      chartMarkers: coords.chartMarkers,
      interventionImpacts,
      sleepMedianHours,
      mind: { chartDomains: coords.chartDomains, chartHasEnoughData: inclusion.mindChartsHaveEnoughData, flaggedClusters, rareEvents },
      body: hasBodyContent ? {
        dateFrom,
        eventProximity: detectEventProximity(
          (bodyEventsRaw ?? []) as unknown as { event_date: string; event_type: string }[],
          markers,
        ),
        bodyEventOccurrences,
        bodySiteFrequency,
        bodyFlaggedClusters,
        dates: coords.dates,
        bodyRareEvents,
        bodyPatternEvolution: [],
        chartDomains: bodyChartDomains,
        chartHasEnoughData: bodyChartHasEnoughData,
        lineColor: BODY_COLOR,
      } : null,
    });
    const basicHtml = buildReportDocument({ pages: basicPages, generationDate, dateFrom, dateTo, fontCss: await loadReportFontCss() });
    const { printToFileAsync } = await import('expo-print');
    const { uri } = await printToFileAsync({ html: basicHtml, base64: false, ...PRINT_PAGE });
    return { uri };
  }

  // Each list-bearing section is a run of pages now, as many as its entries
  // need, every one numbered (see flow-pages.ts).
  const pages = [
    ...page1Pages.map(bodyHtml => ({ sectionTitle: 'Summary', bodyHtml })),
    ...page2Pages.map(bodyHtml => ({ sectionTitle: 'Mind Overview', bodyHtml })),
    // Charts follow the page that introduces them. Each one is its own
    // page in this list, so "Page 3 of 7" keeps matching the sheet it is
    // printed on.
    ...mindSparklines.pages.map(bodyHtml => ({ sectionTitle: 'Mind Charts', bodyHtml })),
    ...sleepPages.map(bodyHtml => ({ sectionTitle: 'Sleep', bodyHtml })),
    ...bodyOverviewPages.map(bodyHtml => ({ sectionTitle: 'Body Overview', bodyHtml })),
    ...bodySparklines.pages.map(bodyHtml => ({ sectionTitle: 'Body Charts', bodyHtml })),
    ...characterPages.map(bodyHtml => ({ sectionTitle: 'Symptom Character', bodyHtml })),
    ...contextConnectionsPages.map(bodyHtml => ({ sectionTitle: 'Context & Connections', bodyHtml })),
    { sectionTitle: 'Data Quality', bodyHtml: dataQualityBody },
    { sectionTitle: 'Methodology', bodyHtml: buildMethodologyHtml(dateFrom, dateTo) },
  ];
  // Page 1's "Methodology on page N", counted from the finished list rather
  // than worked out by hand ahead of it.
  const methodologyPageNum = pages.length;
  for (const page of pages) page.bodyHtml = page.bodyHtml.replace(METHODOLOGY_PAGE_TOKEN, String(methodologyPageNum));

  const html = buildReportDocument({
    pages,
    generationDate,
    dateFrom,
    dateTo,
    fontCss: await loadReportFontCss(),
  });

  const { printToFileAsync } = await import('expo-print');
  const { uri } = await printToFileAsync({ html, base64: false, ...PRINT_PAGE });
  return { uri };
}
