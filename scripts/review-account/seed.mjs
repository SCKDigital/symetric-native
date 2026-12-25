// Fills a store review account with the sample data (the same 90 days as the
// website demo and the sample report), so an App Store or Play reviewer sees
// History, Insights, Prepare and the report working.
//
//   node scripts/review-account/seed.mjs --account ios              (dry run)
//   node scripts/review-account/seed.mjs --account ios --write      (writes)
//
// Options:
//   --account ios|google   which review account (.env.review holds both)
//   --tz <IANA zone>       zone the check-in times are laid out in, so a 9am
//                          check-in reads 9am to the reviewer.
//                          Default America/Los_Angeles.
//   --gate                 leave the age and consent screens for the reviewer.
//                          Note: finishing them switches body tracking off
//                          (record-consent sends body_tracking_enabled:false),
//                          so the body history is hidden until it's turned
//                          back on from Today's offer card or Settings.
//   --write                actually write; without it nothing is changed
//
// Safety: it signs in AS the review account with the anon key, so row-level
// security limits every read, delete and insert to that one account. It
// refuses any account whose email doesn't start with "review+". It never
// deletes the profiles row (most tables cascade from it); it updates it.
//
// Rerunning is safe: it deletes the account's own rows, then inserts fresh
// ones, with history ending yesterday. Rerun before each submission.

import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const flag = name => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

const account = option('account');
const tz = option('tz', 'America/Los_Angeles');
const leaveGate = flag('gate');
const write = flag('write');
if (!['ios', 'google'].includes(account)) {
  console.error('Usage: node scripts/review-account/seed.mjs --account ios|google [--tz Zone] [--gate] [--write]');
  process.exit(1);
}

// Must be set before any Date is made. (A TZ variable on the command line is
// not reliably honoured by Node on Windows; assigning it here is.)
process.env.TZ = tz;

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readEnv(file) {
  const out = {};
  for (const line of readFileSync(join(root, file), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

const env = { ...readEnv('.env'), ...readEnv('.env.review') };
const KEY = account.toUpperCase();
const email = env[`REVIEW_${KEY}_EMAIL`];
const password = env[`REVIEW_${KEY}_PASSWORD`];
if (!email || !password) throw new Error(`.env.review needs REVIEW_${KEY}_EMAIL and REVIEW_${KEY}_PASSWORD`);
if (!email.toLowerCase().startsWith('review+')) throw new Error(`Refusing: ${email} doesn't look like a review account`);

// The same two Supabase packages the app is built from (src/lib/supabase.ts).
const { AuthClient } = await import('@supabase/auth-js');
const { PostgrestClient } = await import('@supabase/postgrest-js');
const URL_BASE = env.EXPO_PUBLIC_SUPABASE_URL;
const ANON = env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

const auth = new AuthClient({
  url: `${URL_BASE}/auth/v1`,
  headers: { apikey: ANON, Authorization: `Bearer ${ANON}` },
  persistSession: false,
  autoRefreshToken: false,
});
const { data: signIn, error: signInError } = await auth.signInWithPassword({ email, password });
if (signInError) throw new Error(`Sign-in failed for ${email}: ${signInError.message}`);
const userId = signIn.user.id;

// Every request carries the review account's own token, so row-level
// security applies exactly as it does in the app.
const supabase = new PostgrestClient(`${URL_BASE}/rest/v1`, {
  headers: { apikey: ANON, Authorization: `Bearer ${signIn.session.access_token}` },
});

// ── Load and reshape the sample ───────────────────────────────────────────

const aisha = JSON.parse(readFileSync(join(root, 'src/lib/demo/aisha-tables.json'), 'utf8'));

function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Same rule as src/lib/demo/seed.ts: move every date forward so the history
// ends yesterday, reading wall-clock times in the chosen zone.
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const WALL_CLOCK = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})$/;
function shift(value, days) {
  if (typeof value === 'string') {
    let m = value.match(DATE_ONLY);
    if (m) return localDate(new Date(+m[1], +m[2] - 1, +m[3] + days));
    m = value.match(WALL_CLOCK);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3] + days, +m[4], +m[5], +m[6]).toISOString();
    return value;
  }
  if (Array.isArray(value)) return value.map(v => shift(v, days));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v, days)]));
  }
  return value;
}

const now = new Date();
const [by, bm, bd] = aisha.builtFor.split('-').map(Number);
const days = Math.round(
  (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(by, bm - 1, bd).getTime()) / 86_400_000,
);
const tables = shift(aisha.tables, days);

// Columns in the sample that production doesn't have (checked against the
// live catalog on 2026-12-26). Inserting them would fail the whole batch.
const DROP = {
  baselines: ['created_at', 'updated_at'],
  check_ins: ['updated_at'],
  sleep_logs: ['updated_at'],
  body_pain_sites: ['created_at', 'updated_at'],
  body_events: ['updated_at'],
  body_event_sites: ['created_at', 'updated_at'],
  detected_clusters: ['updated_at'],
  domain_connections: ['created_at', 'updated_at'],
  sleep_symptom_connections: ['created_at', 'updated_at'],
};

// Fresh ids for every row, with the references between rows carried across.
const idMap = new Map();
for (const rows of Object.values(tables)) for (const r of rows) if (r.id) idMap.set(r.id, randomUUID());
const REFS = ['appointment_id', 'body_checkin_id', 'body_event_id', 'pattern_id'];

function prepare(table, row) {
  const out = { ...row, id: idMap.get(row.id), user_id: userId };
  for (const ref of REFS) {
    if (out[ref] == null) continue;
    if (!idMap.has(out[ref])) throw new Error(`${table}.${ref} points at ${out[ref]}, which isn't in the sample`);
    out[ref] = idMap.get(out[ref]);
  }
  for (const col of DROP[table] ?? []) delete out[col];
  // The sample generator (scripts/sample-report/aisha-data.ts) marks starting
  // baselines 'default', which production's baseline_source enum doesn't
  // have. A real account's starting baseline is 'onboarding'.
  if (table === 'baselines' && out.source === 'default') out.source = 'onboarding';
  return out;
}

// Parents before children; deletes run in the reverse order.
const ORDER = [
  'appointments',
  'detected_clusters',
  'body_checkins',
  'body_events',
  'baselines',
  'check_ins',
  'sleep_logs',
  'intervention_markers',
  'circadian_patterns',
  'domain_connections',
  'sleep_symptom_connections',
  'body_pain_sites',
  'body_event_sites',
  'prepare_questions',
  'prepare_pattern_reviews',
];
const rowsFor = Object.fromEntries(ORDER.map(t => [t, (tables[t] ?? []).map(r => prepare(t, r))]));

// ── Profile and settings ──────────────────────────────────────────────────

const started = new Date(now);
started.setDate(started.getDate() - 91);
const startedIso = started.toISOString();
const sampleProfile = tables.profiles[0];

const consent = leaveGate
  ? { onboarding_complete: false }
  : {
      onboarding_complete: true,
      date_of_birth: '1990-06-15',
      age_confirmed_18: true,
      mind_not_health_service_ack: true,
      mind_data_consent: true,
      mind_consent_recorded_at: startedIso,
      body_consent_recorded_at: startedIso,
      cycle_consent_recorded_at: startedIso,
    };

const profileUpdate = {
  created_at: startedIso,
  timezone: tz,
  report_display_name: sampleProfile.report_display_name,
  body_tracking_enabled: sampleProfile.body_tracking_enabled,
  body_domains_active: sampleProfile.body_domains_active,
  body_morning_enabled: sampleProfile.body_morning_enabled,
  body_morning_domains: sampleProfile.body_morning_domains,
  cycle_tracking_enabled: sampleProfile.cycle_tracking_enabled,
  accent: sampleProfile.accent,
  body_setup_complete: true,
  body_available_from: '18:00',
  body_reminder_time: '20:00',
  body_backfill_days: 3,
  body_morning_time: '08:00',
  push_enabled: false,
  comfort_mode: false,
  comfort_until: null,
  app_lock_enabled: false,
  ...consent,
};

const sampleSettings = tables.check_in_settings[0];
const settingsRow = {
  user_id: userId,
  active_domains: sampleSettings.active_domains,
  quick_checkin_domains: sampleSettings.active_domains,
  check_ins_per_day: sampleSettings.check_ins_per_day,
  window_start: sampleSettings.window_start,
  window_end: sampleSettings.window_end,
  time_format: sampleSettings.time_format,
  dnd_enabled: false,
  setup_times_confirmed_at: startedIso,
  setup_notifications_ack_at: startedIso,
  setup_preferences_ack_at: startedIso,
};

// ── Report what would happen ──────────────────────────────────────────────

async function countExisting(table) {
  const { count, error } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('user_id', userId);
  if (error) throw new Error(`count ${table}: ${error.message}`);
  return count;
}

const allDates = rowsFor.check_ins.map(r => r.scheduled_date).sort();
console.log(`${write ? 'WRITING' : 'DRY RUN (nothing will change)'}`);
console.log(`Account:   ${email} (${userId})`);
console.log(`Time zone: ${tz}`);
console.log(`History:   ${allDates[0]} to ${allDates.at(-1)} (today is ${localDate(now)})`);
console.log(`Consent:   ${leaveGate ? 'left for the reviewer (age + consent screens show first)' : 'recorded; the reviewer lands on Today'}`);
console.log('');
console.log('table'.padEnd(28) + 'existing'.padStart(9) + '   new');
for (const t of ['check_in_settings', ...ORDER]) {
  const n = t === 'check_in_settings' ? 1 : rowsFor[t].length;
  console.log(t.padEnd(28) + String(await countExisting(t)).padStart(9) + '   ' + n);
}
console.log('profiles'.padEnd(28) + '        1   updated, not replaced: ' + Object.keys(profileUpdate).length + ' fields');

if (!write) {
  console.log('\nDry run only. Add --write to replace the existing rows above with the new ones.');
  process.exit(0);
}

// ── Write ─────────────────────────────────────────────────────────────────

async function check(label, promise) {
  const { error } = await promise;
  if (error) throw new Error(`${label}: ${error.message}${error.details ? ` (${error.details})` : ''}`);
}

for (const t of [...ORDER].reverse()) await check(`delete ${t}`, supabase.from(t).delete().eq('user_id', userId));
await check('delete check_in_settings', supabase.from('check_in_settings').delete().eq('user_id', userId));

await check('update profile', supabase.from('profiles').update(profileUpdate).eq('id', userId));
await check('insert check_in_settings', supabase.from('check_in_settings').insert(settingsRow));

for (const t of ORDER) {
  const rows = rowsFor[t];
  for (let i = 0; i < rows.length; i += 200) {
    // defaultToNull: false — a field some rows leave out gets the column's
    // default rather than null (check_ins.low_demand is NOT NULL DEFAULT false).
    await check(`insert ${t}`, supabase.from(t).insert(rows.slice(i, i + 200), { defaultToNull: false }));
  }
  console.log(`  ${t}: ${rows.length}`);
}

console.log('\nDone. Sign in on a phone with this account to check it.');
await auth.signOut();
