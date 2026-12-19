// Which pages and page-level lines go into a report, decided in one place.
//
// generate-report.ts makes these decisions from the patient's data, and the
// layout fixtures in scripts/report-layout/ make them from made-up data. They
// used to be written out twice, so a fixture could keep testing a page the app
// had stopped printing (or miss one it had started to). Both now call this.

interface SeriesLike {
  points: { value: number | null }[];
}

export interface PageInclusionInput {
  /** Every date in the report's range, gaps included. */
  dates: string[];
  /** One series per tracked mind measure, over `dates`. */
  mindChartDomains: SeriesLike[];
  /** One series per tracked body measure, over `dates`. */
  bodyChartDomains: SeriesLike[];
  /** Body measures with at least one reading in range. */
  bodyMeasuresWithReadings: number;
  /** Body events (flares, falls, episodes) in range. */
  bodyEvents: number;
  /** Days with a sleep quality rating. */
  sleepRatedDays: number;
  /** Nights with hours slept recorded. */
  sleepTimedNights: number;
  /** The patient asked for body content (the include toggle, or tracking on). */
  includeBody: boolean;
  /** "Include full detail" under the body toggle. */
  includeBodyDetail: boolean;
  /** profiles.cycle_tracking_enabled. */
  cycleTrackingOn: boolean;
  /** The patient left cycle data in the report. */
  includeCycle: boolean;
  /** Cycle Day 1s logged in range (after the include toggle). */
  cycleDayOnes: number;
}

export interface PageInclusion {
  /** Enough mind readings to draw the sparklines rather than say why not. */
  mindChartsHaveEnoughData: boolean;
  bodyChartsHaveEnoughData: boolean;
  /** Body Overview, Body Charts and the basic report's body sheet. */
  body: boolean;
  /** The Symptom Character pages. */
  symptomCharacter: boolean;
  /** The Sleep pages. */
  sleep: boolean;
  /** Asked for, and nothing there: one line on the Data Quality page instead
   *  of a page each. */
  notRecorded: string[];
  /** Cycle tracking is on and in the report, but no Day 1 was logged in the
   *  range: one line where the cycle comparison would go, so its absence is
   *  stated rather than silent. */
  cycleNoDayOne: boolean;
}

/** Seven days, and one measure read on seven of them, before a chart is drawn. */
const MIN_CHART_DAYS = 7;

function chartsHaveEnoughData(dates: string[], series: SeriesLike[]): boolean {
  return dates.length >= MIN_CHART_DAYS && series.some(s => s.points.filter(p => p.value != null).length >= MIN_CHART_DAYS);
}

export function decidePageInclusion(input: PageInclusionInput): PageInclusion {
  const body = input.bodyMeasuresWithReadings > 0 || input.bodyEvents > 0;
  const sleep = input.sleepRatedDays > 0 || input.sleepTimedNights > 0;
  return {
    mindChartsHaveEnoughData: chartsHaveEnoughData(input.dates, input.mindChartDomains),
    bodyChartsHaveEnoughData: chartsHaveEnoughData(input.dates, input.bodyChartDomains),
    body,
    symptomCharacter: body && input.includeBodyDetail,
    sleep,
    notRecorded: [
      ...(sleep ? [] : ['sleep']),
      ...(input.includeBody && !body ? ['body check-ins'] : []),
    ],
    cycleNoDayOne: input.cycleTrackingOn && input.includeCycle && input.cycleDayOnes === 0,
  };
}
