// Store-art report page: the committed sample tables, moved to end yesterday
// exactly as the demo does (src/lib/demo/seed.ts), with neutral marker labels,
// through the app's own generateReport for the last 90 days ending today.
import * as fs from 'fs';
import { seed } from '../../../scripts/sample-report/fake-supabase';
import { fetchClustersForDateRange } from '@/lib/cluster-detection';
import { generateReport } from '@/lib/report/generate-report';
import aisha from '../record/store-tables.json';

const localDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;
const RELABEL: [string, string][] = [
  ['Increased sertraline to 150mg', 'Medication dose increased'],
  ['ADHD assessment referral letter arrived', 'Assessment referral letter arrived'],
  ['Started hypermobility physiotherapy', 'Started physiotherapy'],
  ['the ADHD assessment letter', 'the assessment letter'],
];
function shift(value: unknown, days: number): unknown {
  if (typeof value === 'string') {
    let m = value.match(DATE_ONLY);
    if (m) return localDate(new Date(+m[1], +m[2] - 1, +m[3] + days));
    m = value.match(WALL_CLOCK);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3] + days, +m[4], +m[5], +m[6]).toISOString();
    let v = value;
    for (const [a, b] of RELABEL) v = v.split(a).join(b);
    return v;
  }
  if (Array.isArray(value)) return value.map(v => shift(v, days));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v, days)]));
  return value;
}

async function main() {
  const now = new Date();
  const [y, m, d] = aisha.builtFor.split('-').map(Number);
  const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86_400_000);
  const tables = shift(aisha.tables, days) as Record<string, Record<string, unknown>[]>;
  for (const [t, r] of Object.entries(tables)) seed(t, r);
  const from = new Date(now); from.setDate(from.getDate() - 89);
  const dateFrom = localDate(from), dateTo = localDate(now);
  const clusters = await fetchClustersForDateRange('demo-aisha', dateFrom, dateTo);
  await generateReport({
    userId: 'demo-aisha', userName: 'Sample', dateFrom, dateTo, rangeLabel: 'Last 90 days',
    clusters, appointmentId: 'appt-aisha', bodyTrackingEnabled: true,
    includeMind: true, includeBody: true, includeCycle: true, includeBodyDetail: true, reportVariant: 'basic',
  } as any);
  const html = (globalThis as { __reportHtml?: string }).__reportHtml;
  if (!html) throw new Error('no html');
  fs.writeFileSync(process.argv[2], html);
  console.log('shifted', days, 'days;', dateFrom, 'to', dateTo, '; clusters', clusters.length);
}
main().catch(e => { console.error(e); process.exit(1); });
