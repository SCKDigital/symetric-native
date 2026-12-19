// The other end of fixture-report.ts: reports with almost nothing in them.
//
// The maximal fixture proves every page fits when every list is full. This one
// proves the pages still make sense when the lists are empty: a first report
// after three days, a period with nothing scheduled, a body tracker with no
// events or sites, sleep timed but never rated, cycle tracking on with no
// Day 1, a short report whose measures all moved. Each scenario's pages are
// appended to one document (section titles prefixed), measured the same way,
// and the visible text is scanned for the things an empty page tends to print
// instead of a sentence: NaN, undefined, "0 of 0", a lone dash.
//
//   npx esbuild scripts/report-layout/fixture-sparse.ts --bundle --platform=node \
//     --format=cjs --alias:@=./src --outfile=<tmp>/sparse.js
//   node <tmp>/sparse.js <tmp>/sparse.html [--no-fonts]
//   node scripts/report-layout/measure-report.mjs <tmp>/sparse.html
//
// Exits non-zero if the scan finds anything.
import * as fs from 'fs';

import { buildBasicReportPages } from '@/lib/report/basic-report';
import { buildPageHeadline } from '@/lib/report/page-headline';
import { buildUnifiedFindings } from '@/lib/report/report-findings';
import { buildReportDocument, type ReportPage } from '@/lib/report/report-document';
import { buildPage1Pages } from '@/lib/report/page1-html';
import { buildPage2Pages, SPARKLINE_EXPLAINER_HTML } from '@/lib/report/page2-html';
import { layOutSparklines } from '@/lib/report/page2-findings-html';
import { buildSleepPages } from '@/lib/report/page-sleep-html';
import { decidePageInclusion } from '@/lib/report/page-inclusion';
import { buildBodyOverviewPages } from '@/lib/report/page-body-overview-html';
import { buildContextConnectionsPages } from '@/lib/report/page-context-connections-html';
import { buildDataQualityHtml, buildMethodologyHtml } from '@/lib/report/page-data-quality-html';
import { computeDomainTrends } from '@/lib/report/period-trend';
import { buildCheckedNotFoundSection, computeCheckedNotFound } from '@/lib/report/checked-not-found';
import type { ChartDomain } from '@/lib/report/chart-coordinates';
import { loadReportFontCss } from '../sample-report/node-font-loader';

function mkDates(n: number, start = '2026-09-01'): string[] {
  const d = new Date(start + 'T12:00:00Z');
  return Array.from({ length: n }, (_, i) => new Date(d.getTime() + i * 86400000).toISOString().slice(0, 10));
}

interface Scenario {
  name: string;
  days: number;
  mind: string[];
  /** Days (by index) with a mind reading. */
  mindDays: number[];
  body: string[];
  bodyDays: number[];
  /** Body events and sites: none in most scenarios. */
  bodyEvents: number;
  completed: number;
  scheduled: number;
  sleepHoursDays: number[];
  sleepRatedDays: number[];
  includeBody: boolean;
  /** profiles.cycle_tracking_enabled. No scenario logs a Day 1. */
  cycleTracking: boolean;
  /** Mind scores climb steadily, so every measure moves. */
  rising?: boolean;
}

const SCENARIOS: Scenario[] = [
  // A first report: three days in, two measures, nothing else set up.
  { name: 'Three days', days: 3, mind: ['mood', 'anxiety'], mindDays: [0, 2], body: [], bodyDays: [], bodyEvents: 0, completed: 4, scheduled: 9, sleepHoursDays: [], sleepRatedDays: [], includeBody: false, cycleTracking: false },
  // A period with nothing scheduled and nothing logged, body asked for.
  { name: 'Nothing', days: 14, mind: ['mood', 'energy', 'anxiety'], mindDays: [], body: [], bodyDays: [], bodyEvents: 0, completed: 0, scheduled: 0, sleepHoursDays: [], sleepRatedDays: [], includeBody: true, cycleTracking: false },
  // Ten days: body scores but no events or sites, sleep timed never rated,
  // cycle tracking on and no Day 1 logged.
  { name: 'Ten days', days: 10, mind: ['mood', 'energy'], mindDays: [0, 1, 2, 4, 5, 7, 9], body: ['fatigue', 'pain_mechanical'], bodyDays: [1, 3, 6, 8], bodyEvents: 0, completed: 9, scheduled: 30, sleepHoursDays: [0, 1, 2, 3, 5, 6, 8, 9], sleepRatedDays: [], includeBody: true, cycleTracking: true },
  // Two weeks, two measures, both moved: "Biggest changes" already draws every
  // mind measure, so page 1 leaves "Every mind measure" out.
  { name: 'Two moved', days: 14, mind: ['mood', 'anxiety'], mindDays: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13], body: [], bodyDays: [], bodyEvents: 0, completed: 14, scheduled: 28, sleepHoursDays: [], sleepRatedDays: [], includeBody: false, cycleTracking: false, rising: true },
];

function scenarioPages(s: Scenario): ReportPage[] {
  const dates = mkDates(s.days);
  const dateFrom = dates[0];
  const dateTo = dates[dates.length - 1];
  const series = (domain: string, on: number[], i: number): ChartDomain => ({
    domain,
    points: dates.map((date, k) => ({ date, value: !on.includes(k) ? null : s.rising ? 3 + k * 0.4 + i * 0.1 : 4 + ((k + i) % 3) })),
    baseline: 5, dashPattern: '', observedMin: 1, observedMax: 10,
  } as unknown as ChartDomain);
  const mindDomains = s.mind.map((d, i) => series(d, s.mindDays, i));
  const bodyDomains = s.body.map((d, i) => series(d, s.bodyDays, i));
  const dayRows = (cds: ChartDomain[]) => dates.map((date, k) => ({
    date, scores: Object.fromEntries(cds.map(cd => [cd.domain, cd.points[k].value ?? undefined])),
  })).filter(r => Object.values(r.scores).some(v => v != null));
  const mindTrends = computeDomainTrends(dayRows(mindDomains), [...s.mind, 'sleep']);
  const bodyTrends = computeDomainTrends(dayRows(bodyDomains), s.body);
  // A baseline only for a measure with readings, as the app computes one.
  const baselineMap: Record<string, number> = {};
  for (const cd of [...mindDomains, ...bodyDomains]) if (cd.points.some(p => p.value != null)) baselineMap[cd.domain] = 5;
  // The same page decisions the app makes (src/lib/report/page-inclusion.ts).
  const inclusion = decidePageInclusion({
    dates, mindChartDomains: mindDomains, bodyChartDomains: bodyDomains,
    bodyMeasuresWithReadings: bodyDomains.filter(cd => cd.points.some(p => p.value != null)).length,
    bodyEvents: s.bodyEvents,
    sleepRatedDays: s.sleepRatedDays.length,
    sleepTimedNights: s.sleepHoursDays.length,
    includeBody: s.includeBody, includeBodyDetail: false,
    cycleTrackingOn: s.cycleTracking, includeCycle: s.cycleTracking, cycleDayOnes: 0,
  });
  const mindEnough = inclusion.mindChartsHaveEnoughData;
  const bodyEnough = inclusion.bodyChartsHaveEnoughData;
  const hasBody = inclusion.body;

  const page1Input = {
    userName: 'Sam', dateFrom, dateTo, completedCheckIns: s.completed, totalScheduled: s.scheduled,
    trackedDomains: s.mind, baselineMap, trends: mindTrends, questions: [], methodologyPageNum: 9,
    bodyTrackedDomains: s.body, bodyBaselineMap: baselineMap, bodyTrends,
    flaggedClusters: [], domainConnections: [], lagRelationships: [], dayOfWeekPatterns: [],
    circadianPatterns: [], rareEvents: [], patternEvolution: [], interventionImpacts: [],
    bodyFlaggedClusters: [], bodyPatternEvolution: [], bodyRareEvents: [],
  } as never;
  const findings = buildUnifiedFindings(page1Input);

  const mindSparklines = layOutSparklines({
    chartDomains: mindDomains, baselineMap, trends: mindTrends, chartHasEnoughData: mindEnough,
    chartMarkers: [], dates, trailingHtml: SPARKLINE_EXPLAINER_HTML,
  });
  const bodySparklines = hasBody ? layOutSparklines({
    chartDomains: bodyDomains, baselineMap, trends: bodyTrends, chartHasEnoughData: bodyEnough,
    chartMarkers: [], dates, lineColor: '#8a5a20', isLowerBetterFn: () => true, trailingHtml: SPARKLINE_EXPLAINER_HTML,
  }) : { inline: '', pages: [] };

  const hoursPoints = dates.map((date, k) => ({ date, hours: s.sleepHoursDays.includes(k) ? 6 + (k % 3) : null }));
  const hours = hoursPoints.map(p => p.hours).filter((h): h is number => h != null).sort((a, b) => a - b);
  const sleepRated = s.sleepRatedDays.length > 0 ? series('sleep', s.sleepRatedDays, 0) : null;
  const sleepPages = !inclusion.sleep ? [] : buildSleepPages({
    qualityDomain: sleepRated, dates, baselineMap, currentRollingMedians: sleepRated ? { sleep: 3 } : {},
    trends: mindTrends, chartMarkers: [], hoursPoints,
    medianHours: hours.length > 0 ? hours[Math.floor(hours.length / 2)] : null,
    persistedConnections: [], fallbackConnections: [], hoursConnections: [], lagRelationships: [],
  } as never);

  const dailyMeans: Record<string, Record<string, number | null>> = {};
  dates.forEach((d, k) => { dailyMeans[d] = Object.fromEntries(mindDomains.map(cd => [cd.domain, cd.points[k].value])); });

  const bodyOverview = hasBody ? buildBodyOverviewPages({
    headline: buildPageHeadline(findings, 'body', { chartDomains: bodyDomains, dates, markers: [], trends: bodyTrends, clusters: [] }),
    dateFrom, eventProximity: [], sparklinesInline: bodySparklines.inline,
    bodyEventOccurrences: [], bodySiteFrequency: [], bodyFlaggedClusters: [], dates,
    bodyRareEvents: [], bodyPatternEvolution: [],
  }) : [];

  const sections: [string, string[]][] = [
    ['Summary', buildPage1Pages(page1Input)],
    ['Mind Overview', buildPage2Pages({
      headline: buildPageHeadline(findings, 'mind', { chartDomains: mindDomains, dates, markers: [], trends: mindTrends, clusters: [] }),
      notesSection: null, chartMarkers: [], flaggedClusters: [], dates, interventionImpacts: [],
      rareEvents: [], patternEvolution: [], sparklinesInline: mindSparklines.inline,
    })],
    ['Mind Charts', mindSparklines.pages],
    ['Sleep', sleepPages],
    ['Body Overview', bodyOverview],
    ['Body Charts', bodySparklines.pages],
    ['Context & Connections', buildContextConnectionsPages({
      headline: buildPageHeadline(findings, 'timing'),
      grouping: null, dayOfWeekPatterns: [], circadianPatterns: [], domainConnections: [],
      cycleProximity: [], preDayOne: [], cycleIntervals: [],
      cycleNoDayOne: inclusion.cycleNoDayOne ? { dateFrom, dateTo } : null,
      checkedNotFound: buildCheckedNotFoundSection(computeCheckedNotFound(dates, dailyMeans, s.mind, new Set())),
    })],
    ['Data Quality', [buildDataQualityHtml({
      completedCheckIns: s.completed, totalScheduled: s.scheduled,
      weeklyCompletion: s.scheduled === 0 ? [] : [{ weekStart: dateFrom, scheduled: s.scheduled, completed: s.completed, pct: Math.round((s.completed / s.scheduled) * 100), oneTap: 0 }],
      oneTap: { completed: s.completed, oneTap: 0, share: 0 },
      missed: { missed: s.scheduled - s.completed, scheduled: s.scheduled, byBlock: { morning: { missed: 0, scheduled: 0 }, midday: { missed: 0, scheduled: 0 }, afternoon: { missed: 0, scheduled: 0 }, evening: { missed: 0, scheduled: 0 } }, standout: null },
      notRecorded: inclusion.notRecorded,
    } as never)]],
    ['Methodology', [buildMethodologyHtml(dateFrom, dateTo)]],
  ];
  const pages: ReportPage[] = sections.flatMap(([title, bodies]) => bodies.map(bodyHtml => ({ sectionTitle: `${s.name}: ${title}`, bodyHtml })));

  pages.push(...buildBasicReportPages({
    page1: page1Input, dates, chartMarkers: [], interventionImpacts: [], sleepMedianHours: hours.length > 0 ? hours[0] : null,
    mind: { chartDomains: mindDomains, chartHasEnoughData: mindEnough, flaggedClusters: [], rareEvents: [] },
    body: hasBody ? {
      dateFrom, eventProximity: [], bodyEventOccurrences: [], bodySiteFrequency: [], bodyFlaggedClusters: [], dates,
      bodyRareEvents: [], bodyPatternEvolution: [], chartDomains: bodyDomains, chartHasEnoughData: bodyEnough, lineColor: '#523216',
    } : null,
  } as never).map(p => ({ ...p, sectionTitle: `${s.name}: Basic ${p.sectionTitle}` })));

  return pages;
}

/** What an empty page prints when it has not been designed for. */
const SUSPECT: [RegExp, string][] = [
  [/\bNaN\b/, 'NaN'],
  [/\bundefined\b/, 'undefined'],
  [/\bnull\b/, 'null'],
  [/\bInfinity\b/, 'Infinity'],
  [/\b0 of 0\b/, '"0 of 0"'],
  [/\b0\/0\b/, '"0/0"'],
  [/(^|\n)\s*[-–]\s*(\n|$)/, 'a lone dash'],
];

function visibleText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<(p|div|tr|td|th|span|text|tspan)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ');
}

const allPages = SCENARIOS.flatMap(scenarioPages);
let problems = 0;
for (const page of allPages) {
  const text = visibleText(page.bodyHtml);
  for (const [re, what] of SUSPECT) {
    const m = text.match(re);
    if (m) {
      problems++;
      const at = Math.max(0, (m.index ?? 0) - 60);
      console.log(`  ${page.sectionTitle}: prints ${what} near "${text.slice(at, at + 120).replace(/\s+/g, ' ').trim()}"`);
    }
  }
}

const withFonts = !process.argv.includes('--no-fonts');
loadReportFontCss().then(fontCss => {
  const html = buildReportDocument({ pages: allPages, generationDate: '20 September 2026', dateFrom: '2026-09-01', dateTo: '2026-09-14', fontCss: withFonts ? fontCss : '' });
  fs.writeFileSync(process.argv[2], html);
  console.log(`wrote ${allPages.length} logical pages, fonts ${withFonts && fontCss ? 'embedded' : 'not embedded'}`);
  allPages.forEach((p, i) => console.log(`  ${i + 1}. ${p.sectionTitle}`));
  console.log(problems === 0 ? 'SCAN PASS - no NaN, undefined, 0 of 0 or lone dash' : `SCAN FAIL - ${problems} problem(s)`);
  process.exit(problems === 0 ? 0 : 1);
});
