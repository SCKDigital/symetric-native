import { DomainType, supabase } from '@/lib/supabase';
import { dateToString } from '@/lib/date-utils';

// Port of the web app's src/lib/dataExport.ts. Same queries, same columns,
// same JSON shape — the difference is the delivery mechanic. The web version
// ends in downloadBlob(); a phone has no downloads folder, so these functions
// return { name, content } and the caller writes them to the cache directory
// and hands them to the share sheet, the same way the PDF report already does
// in prepare/generate-report-section.tsx.

const ALL_DOMAIN_COLUMNS: DomainType[] = [
  'mood', 'energy', 'anxiety', 'concentration', 'irritability',
  'social_battery', 'sensory_sensitivity', 'motivation',
];

export interface ExportFile {
  name: string;
  content: string;
  mimeType: string;
}

/** Always quoted, so commas, newlines and quotes inside a note are safe. */
function e(val: unknown): string {
  if (val === null || val === undefined) return '';
  return `"${String(val).replace(/"/g, '""')}"`;
}

/**
 * A stored instant as the phone's own date and time, "2026-09-27 08:54".
 * The database keeps UTC, which put a morning check-in in Sydney on the day
 * before; the JSON export already gave local time, so the two disagreed.
 */
function localDateTime(val: unknown): string {
  if (!val) return '';
  const d = new Date(String(val));
  if (Number.isNaN(d.getTime())) return String(val);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "2026-09-26T22:54:00.000Z", with or without the fraction or an offset. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

function arrayToCSV(headers: string[], rows: string[][]): string {
  return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
}

type Row = Record<string, unknown>;

function generateCheckInsCSV(checkIns: Row[]): string {
  const headers = [
    'scheduled_date', 'scheduled_at', 'completed_at', 'status',
    ...ALL_DOMAIN_COLUMNS,
    'notes', 'edited_at', 'edit_count',
  ];
  const rows = checkIns.map(ci => [
    e(ci.scheduled_at ? dateToString(new Date(ci.scheduled_at as string)) : ''),
    e(localDateTime(ci.scheduled_at)),
    e(localDateTime(ci.completed_at)),
    e(ci.status ?? ''),
    // An expired check-in has no reported values; exporting whatever sits in
    // those columns would present never-answered questions as answers.
    ...ALL_DOMAIN_COLUMNS.map(d => e(ci.status === 'expired' ? '' : (ci[d] ?? ''))),
    e(ci.notes ?? ''),
    e(localDateTime(ci.edited_at)),
    e(ci.edit_count ?? ''),
  ]);
  return arrayToCSV(headers, rows);
}

function generateSleepLogsCSV(sleepLogs: Row[]): string {
  const headers = ['log_date', 'sleep_score', 'hours_slept', 'skipped', 'edited_at', 'edit_count'];
  const rows = sleepLogs.map(sl => [
    e(sl.log_date ?? ''), e(sl.score ?? ''), e(sl.hours_slept ?? ''),
    e(sl.skipped ? 'true' : 'false'), e(localDateTime(sl.edited_at)), e(sl.edit_count ?? ''),
  ]);
  return arrayToCSV(headers, rows);
}

function generateClustersCSV(clusters: Row[], tagsByCluster: Map<string, string[]>): string {
  const headers = [
    'cluster_type', 'domains', 'start_date', 'end_date', 'ongoing',
    'severity_score', 'flagged_for_report', 'data_quality',
    'avg_sleep_during_pattern', 'user_notes', 'context_tags',
  ];
  const rows = clusters.map(c => [
    e(c.cluster_type ?? ''),
    e(Array.isArray(c.domains_involved) ? (c.domains_involved as string[]).join(', ') : ''),
    e(c.start_date ?? ''),
    e(c.end_date ?? ''),
    e(c.ongoing ? 'true' : 'false'),
    e(c.severity_score ?? ''),
    e(c.flagged_for_report ? 'true' : 'false'),
    e(c.data_quality ?? ''),
    e(c.avg_sleep_during_pattern ?? ''),
    e(c.user_notes ?? ''),
    e((tagsByCluster.get(c.id as string) ?? []).join(', ')),
  ]);
  return arrayToCSV(headers, rows);
}

function generateMarkersCSV(markers: Row[]): string {
  const headers = ['marker_date', 'marker_type', 'medication_action', 'label'];
  const rows = markers.map(m => [
    e(m.marker_date ?? ''), e(m.marker_type ?? ''), e(m.medication_action ?? ''), e(m.label ?? ''),
  ]);
  return arrayToCSV(headers, rows);
}

/** Every column the rows have, minus user_id. Body tables gain columns as
 *  body tracking grows, and a hand-picked header list would silently drop the
 *  new ones from a user's export. Arrays are joined, any other object (pain
 *  descriptors) goes out as JSON. */
function withoutUserId(row: Row): Row {
  const { user_id: _userId, ...rest } = row;
  return rest;
}

function generateGenericCSV(rows: Row[]): string {
  const clean = rows.map(withoutUserId);
  const headers = [...new Set(clean.flatMap(r => Object.keys(r)))];
  return arrayToCSV(headers, clean.map(r => headers.map(h => {
    const v = r[h];
    if (Array.isArray(v)) return e(v.join(', '));
    if (v !== null && typeof v === 'object') return e(JSON.stringify(v));
    if (typeof v === 'string' && ISO_INSTANT.test(v)) return e(localDateTime(v));
    return e(v ?? '');
  })));
}

function describeSite(s: Row): string {
  const detail = [s.side, s.aspect].filter(Boolean).join(', ');
  return detail ? `${s.region} (${detail})` : String(s.region);
}

function sitesBy(sites: Row[], key: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  sites.forEach(s => {
    const id = s[key] as string;
    if (!map.has(id)) map.set(id, []);
    map.get(id)!.push(describeSite(s));
  });
  return map;
}

const PAGE = 1000;

/**
 * Every row of a query, read a page at a time, and a failed read thrown.
 *
 * The server returns at most 1,000 rows to one request. A whole-history read
 * of check-ins passes that in under a year, and ordered oldest first it was
 * the newest months that went missing, with nothing to say so. And a read
 * that failed came back as no rows, so one timeout gave a header-only file
 * that was shared as if complete. The export sheet already shows "didn't
 * build" on a throw.
 *
 * `build` makes the query afresh for each page, already ordered; `id` is
 * added as a tie-break so pages can't overlap or skip.
 */
async function fetchAll(build: () => any): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const query = build();
    // The website demo's in-memory client has no paging; it returns everything.
    const paged = typeof query.range === 'function' ? query.order('id', { ascending: true }).range(from, from + PAGE - 1) : query;
    const { data, error } = await paged;
    if (error) throw new Error(error.message ?? 'export read failed');
    const rows = (data as Row[] | null) ?? [];
    out.push(...rows);
    if (rows.length < PAGE || typeof query.range !== 'function') return out;
  }
}

/** Body check-ins and events, each with its sites folded in as a list, so a
 *  CSV reader gets one file per kind instead of having to join four. */
async function fetchBodyData(userId: string): Promise<{ checkIns: Row[]; events: Row[] }> {
  const [checkIns, painSites, events, eventSites] = await Promise.all([
    fetchAll(() => supabase.from('body_checkins').select('*').eq('user_id', userId).order('entry_date', { ascending: true })),
    fetchAll(() => supabase.from('body_pain_sites').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('body_events').select('*').eq('user_id', userId).order('event_date', { ascending: true })),
    fetchAll(() => supabase.from('body_event_sites').select('*').eq('user_id', userId)),
  ]);
  const painByCheckIn = sitesBy(painSites, 'body_checkin_id');
  const sitesByEvent = sitesBy(eventSites, 'body_event_id');
  return {
    checkIns: checkIns.map(c => ({ ...c, pain_sites: painByCheckIn.get(c.id as string) ?? [] })),
    events: events.map(ev => ({ ...ev, sites: sitesByEvent.get(ev.id as string) ?? [] })),
  };
}

/** The four files the web version downloads, plus a body check-ins and a
 *  body events file for anyone who has body data. */
export async function buildCsvExport(userId: string): Promise<ExportFile[]> {
  const exportDate = dateToString(new Date());

  const [checkIns, sleepLogs, clusters, markers, contextTags, appointments, questions, body] = await Promise.all([
    fetchAll(() => supabase.from('check_ins').select('*').eq('user_id', userId).order('scheduled_at', { ascending: true })),
    fetchAll(() => supabase.from('sleep_logs').select('*').eq('user_id', userId).order('log_date', { ascending: true })),
    fetchAll(() => supabase.from('detected_clusters').select('*').eq('user_id', userId).order('start_date', { ascending: true })),
    fetchAll(() => supabase.from('intervention_markers').select('*').eq('user_id', userId).order('marker_date', { ascending: true })),
    fetchAll(() => supabase.from('context_tags').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('appointments').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('prepare_questions').select('*').eq('user_id', userId)),
    fetchBodyData(userId),
  ]);

  const tagsByCluster = new Map<string, string[]>();
  contextTags.forEach(ct => {
    const key = ct.cluster_id as string;
    if (!tagsByCluster.has(key)) tagsByCluster.set(key, []);
    tagsByCluster.get(key)!.push(ct.tag as string);
  });

  const csv = 'text/csv';
  const files: ExportFile[] = [
    { name: `symetric_check_ins_${exportDate}.csv`, mimeType: csv, content: generateCheckInsCSV(checkIns) },
    { name: `symetric_sleep_logs_${exportDate}.csv`, mimeType: csv, content: generateSleepLogsCSV(sleepLogs) },
    { name: `symetric_patterns_${exportDate}.csv`, mimeType: csv, content: generateClustersCSV(clusters, tagsByCluster) },
    { name: `symetric_markers_${exportDate}.csv`, mimeType: csv, content: generateMarkersCSV(markers) },
  ];
  // Skipped when empty: most people don't track body, and each file is
  // another share sheet to dismiss.
  if (body.checkIns.length) files.push({ name: `symetric_body_check_ins_${exportDate}.csv`, mimeType: csv, content: generateGenericCSV(body.checkIns) });
  if (body.events.length) files.push({ name: `symetric_body_events_${exportDate}.csv`, mimeType: csv, content: generateGenericCSV(body.events) });
  // Appointments and the questions written for them are things the person
  // typed, so the CSV carries them too. Only the JSON used to, and "export
  // everything you logged" has to hold for either format.
  if (appointments.length) files.push({ name: `symetric_appointments_${exportDate}.csv`, mimeType: csv, content: generateGenericCSV(appointments) });
  if (questions.length) files.push({ name: `symetric_appointment_questions_${exportDate}.csv`, mimeType: csv, content: generateGenericCSV(questions) });
  return files;
}

export async function buildJsonExport(userId: string): Promise<ExportFile> {
  const [checkIns, sleepLogs, baselines, clusters, markers, appointments, questions, patternReviews, contextTags, body] = await Promise.all([
    fetchAll(() => supabase.from('check_ins').select('*').eq('user_id', userId).order('scheduled_at', { ascending: true })),
    fetchAll(() => supabase.from('sleep_logs').select('*').eq('user_id', userId).order('log_date', { ascending: true })),
    fetchAll(() => supabase.from('baselines').select('*').eq('user_id', userId).eq('is_current', true)),
    fetchAll(() => supabase.from('detected_clusters').select('*').eq('user_id', userId).order('start_date', { ascending: true })),
    fetchAll(() => supabase.from('intervention_markers').select('*').eq('user_id', userId).order('marker_date', { ascending: true })),
    fetchAll(() => supabase.from('appointments').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('prepare_questions').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('prepare_pattern_reviews').select('*').eq('user_id', userId)),
    fetchAll(() => supabase.from('context_tags').select('*').eq('user_id', userId)),
    fetchBodyData(userId),
  ]);
  // The tags the person put on a pattern, as the CSV has them.
  const tagsByCluster = new Map<string, string[]>();
  contextTags.forEach(ct => {
    const key = ct.cluster_id as string;
    if (!tagsByCluster.has(key)) tagsByCluster.set(key, []);
    tagsByCluster.get(key)!.push(ct.tag as string);
  });
  const rowsOf = (r: Row[]) => r.map(withoutUserId);

  const baselineMap: Record<string, number> = {};
  baselines.forEach(b => { baselineMap[b.domain as string] = b.baseline_score as number; });

  const formatDate = (iso: string) => dateToString(new Date(iso));
  const formatTimeOfDay = (iso: string) => {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const rows = checkIns;
  const to = dateToString(new Date());
  const from = rows.length ? formatDate(rows[0].scheduled_at as string) : to;

  const output = {
    exported_at: new Date().toISOString(),
    date_range: { from, to },
    baselines: baselineMap,
    check_ins: rows.map(ci => {
      const domains: Record<string, number> = {};
      ALL_DOMAIN_COLUMNS.forEach(d => {
        const val = ci[d];
        if (val !== null && val !== undefined) domains[d] = val as number;
      });
      return {
        date: formatDate(ci.scheduled_at as string),
        time: formatTimeOfDay(ci.scheduled_at as string),
        status: ci.status,
        domains,
        notes: ci.notes ?? null,
        completed_at: ci.completed_at ?? null,
        edited_at: ci.edited_at ?? null,
      };
    }),
    sleep_logs: sleepLogs.map(sl => ({
      date: sl.log_date, sleep_score: sl.score, hours_slept: sl.hours_slept, skipped: sl.skipped,
    })),
    patterns: clusters.map(c => ({
      cluster_type: c.cluster_type ?? null,
      domains: c.domains_involved ?? [],
      start_date: c.start_date,
      end_date: c.end_date ?? null,
      ongoing: c.ongoing,
      severity_score: c.severity_score ?? null,
      flagged_for_report: c.flagged_for_report ?? false,
      data_quality: c.data_quality ?? null,
      user_notes: c.user_notes ?? null,
      context_tags: tagsByCluster.get(c.id as string) ?? [],
    })),
    // Everything below is whole rows rather than a hand-picked shape, so the
    // export keeps up as these tables gain columns. Markers include cycle
    // Day 1 entries.
    markers: rowsOf(markers),
    body_check_ins: body.checkIns.map(withoutUserId),
    body_events: body.events.map(withoutUserId),
    appointments: rowsOf(appointments),
    appointment_questions: rowsOf(questions),
    appointment_pattern_reviews: rowsOf(patternReviews),
  };

  return {
    name: `symetric_export_${to}.json`,
    mimeType: 'application/json',
    content: JSON.stringify(output, null, 2),
  };
}
