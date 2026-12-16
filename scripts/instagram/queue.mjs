// Fills and manages the Instagram queue (instagram_posts) from posts.json and
// the rendered data films. Process: docs/instagram-scheduler.md.
//
//   node scripts/instagram/queue.mjs plan             what would be queued; touches nothing
//   node scripts/instagram/queue.mjs push             upload films, write rows as drafts
//   node scripts/instagram/queue.mjs list             the queue as the database has it
//   node scripts/instagram/queue.mjs approve <slug…>  draft -> approved (or --all)
//   node scripts/instagram/queue.mjs hold <slug…>     approved -> draft
//   node scripts/instagram/queue.mjs connect          store the Instagram token
//
// Nothing here publishes. A row goes out only after `approve`, and only once
// the instagram-publish function is deployed and its cron job registered.
//
// Everything but `plan` needs scripts/instagram/.env (gitignored):
//   SUPABASE_SERVICE_ROLE_KEY=…
//   INSTAGRAM_TOKEN=…          (only for `connect`)

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const filmDir = join(here, '..', 'data-film');
const SUPABASE_URL = process.env.SUPABASE_URL ?? 'https://ovfnewvetuimfqitswdk.supabase.co';
const BUCKET = 'marketing';
const GRAPH = 'https://graph.instagram.com/v27.0';
const CAPTION_MAX = 2200;
// A new post is never slotted sooner than this, so there is time to read it.
const LEAD_MS = 24 * 60 * 60 * 1000;

const envFile = join(here, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

function die(message) {
  console.error(message);
  process.exit(1);
}

// ---- posts.json -----------------------------------------------------------

function loadPlan() {
  const plan = JSON.parse(readFileSync(join(here, 'posts.json'), 'utf8'));
  const dataFile = join(filmDir, 'src', 'data.generated.json');
  if (!existsSync(dataFile)) die('No data.generated.json. Run `npm run render:all` in scripts/data-film first.');
  const data = JSON.parse(readFileSync(dataFile, 'utf8'));

  // Captions take their figures from the same file the films do, so a caption
  // can't disagree with the film under it: {{finding.gap}}, {{totals.days}}.
  const fill = (caption, slug) =>
    caption.replace(/\{\{([\w.]+)\}\}/g, (_, path) => {
      const value = path.split('.').reduce((o, k) => o?.[k], data);
      if (value === undefined || typeof value === 'object') die(`${slug}: {{${path}}} is not a value in data.generated.json`);
      return String(value);
    });

  const seen = new Set();
  const posts = plan.posts.map((p) => {
    if (seen.has(p.slug)) die(`Duplicate slug: ${p.slug}`);
    seen.add(p.slug);
    const file = join(filmDir, 'out', `${p.film}.mp4`);
    if (!existsSync(file)) die(`${p.slug}: ${file} is missing. Render it first.`);
    const caption = fill(p.caption, p.slug);
    if (caption.length > CAPTION_MAX) die(`${p.slug}: caption is ${caption.length} characters, the limit is ${CAPTION_MAX}`);
    return { ...p, file, caption };
  });
  return { cadence: plan.cadence, posts };
}

// ---- slots ----------------------------------------------------------------

const DAY_INDEX = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

function zoneParts(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    year: +get('year'),
    month: +get('month'),
    day: +get('day'),
    hour: +get('hour'),
    minute: +get('minute'),
    weekday: DAY_INDEX[get('weekday').toLowerCase()],
  };
}

// The instant at which a wall clock in `timeZone` reads the given time.
function zonedTime(year, month, day, hour, minute, timeZone) {
  const wanted = Date.UTC(year, month - 1, day, hour, minute);
  let guess = wanted;
  for (let i = 0; i < 2; i++) {
    const p = zoneParts(new Date(guess), timeZone);
    guess -= Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - wanted;
  }
  return new Date(guess);
}

// Yields the cadence's slots strictly after `after`, in order.
function* slotsAfter(after, cadence) {
  const days = cadence.days.map((d) => DAY_INDEX[d] ?? die(`Unknown cadence day: ${d}`));
  const [hour, minute] = cadence.time.split(':').map(Number);
  const start = zoneParts(after, cadence.timezone);
  for (let offset = 0; ; offset++) {
    // Date.UTC normalises day overflow, so this walks the calendar.
    const d = new Date(Date.UTC(start.year, start.month - 1, start.day + offset));
    if (!days.includes(d.getUTCDay())) continue;
    const slot = zonedTime(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, minute, cadence.timezone);
    if (slot > after) yield slot;
  }
}

// Gives every post a time: its own `publish_at`, else the time the database
// already holds for it, else the next free slot after everything queued.
function assignSlots(posts, cadence, existing) {
  const bySlug = new Map(existing.map((r) => [r.slug, r]));
  const taken = new Set(existing.map((r) => new Date(r.publish_at).getTime()));
  const latest = Math.max(Date.now() + LEAD_MS, ...taken);
  const slots = slotsAfter(new Date(latest), cadence);
  return posts.map((p) => {
    const row = bySlug.get(p.slug);
    if (p.publish_at) return { ...p, publishAt: new Date(p.publish_at), row };
    if (row) return { ...p, publishAt: new Date(row.publish_at), row };
    return { ...p, publishAt: slots.next().value, row };
  });
}

const fmt = (date, timeZone) =>
  new Intl.DateTimeFormat('en-AU', { timeZone, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(date));

// ---- Supabase -------------------------------------------------------------

function key() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY ?? die('Set SUPABASE_SERVICE_ROLE_KEY in scripts/instagram/.env');
}

async function rest(method, path, body, prefer) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key(),
      Authorization: `Bearer ${key()}`,
      'Content-Type': 'application/json',
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) die(`${method} ${path.split('?')[0]} failed (${res.status}): ${text}`);
  return text ? JSON.parse(text) : null;
}

const allRows = () => rest('GET', 'instagram_posts?select=*&order=publish_at');

// Uploads under a name that carries the file's hash, so a re-rendered film
// gets a new URL and a post already queued keeps the file it was approved with.
async function upload(post) {
  const bytes = readFileSync(post.file);
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 10);
  const path = `instagram/${post.film}-${hash}.mp4`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'video/mp4', 'x-upsert': 'true' },
    body: bytes,
  });
  if (!res.ok) die(`Upload of ${post.film} failed (${res.status}): ${await res.text()}`);
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

// ---- commands -------------------------------------------------------------

function show(planned, timeZone) {
  for (const p of planned) {
    const state = p.row ? p.row.status : 'new';
    console.log(`\n${fmt(p.publishAt, timeZone)}  ${p.slug}  [${state}]  ${p.film}.mp4`);
    console.log(p.caption.replace(/^/gm, '    '));
  }
  console.log(`\nTimes are ${timeZone}.`);
}

const commands = {
  async plan() {
    const { cadence, posts } = loadPlan();
    const existing = process.env.SUPABASE_SERVICE_ROLE_KEY ? await allRows() : [];
    show(assignSlots(posts, cadence, existing), cadence.timezone);
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) console.log('No service key set, so this ignores what is already queued.');
  },

  async push() {
    const { cadence, posts } = loadPlan();
    const planned = assignSlots(posts, cadence, await allRows());
    for (const p of planned) {
      if (p.row && p.row.status !== 'draft') {
        console.log(`${p.slug}: already ${p.row.status}, left alone`);
        continue;
      }
      const fields = { video_url: await upload(p), caption: p.caption, publish_at: p.publishAt.toISOString() };
      if (p.row) {
        await rest('PATCH', `instagram_posts?id=eq.${p.row.id}&status=eq.draft`, fields);
        console.log(`${p.slug}: draft updated, ${fmt(p.publishAt, cadence.timezone)}`);
      } else {
        await rest('POST', 'instagram_posts', { slug: p.slug, ...fields });
        console.log(`${p.slug}: queued as draft, ${fmt(p.publishAt, cadence.timezone)}`);
      }
    }
    console.log('\nNothing is approved yet. Read them with `list`, then `approve <slug>`.');
  },

  async list() {
    const { cadence } = loadPlan();
    const rows = await allRows();
    if (!rows.length) return console.log('The queue is empty.');
    for (const r of rows) {
      console.log(`${fmt(r.publish_at, cadence.timezone)}  ${r.status.padEnd(10)}  ${r.slug}  ${r.permalink ?? r.error ?? ''}`);
    }
  },

  async approve(args) {
    await setStatus(args, 'draft', 'approved');
  },

  async hold(args) {
    await setStatus(args, 'approved', 'draft');
  },

  // Reads INSTAGRAM_TOKEN, asks Instagram whose it is, and stores both.
  async connect() {
    const token = process.env.INSTAGRAM_TOKEN ?? die('Set INSTAGRAM_TOKEN in scripts/instagram/.env');
    const res = await fetch(`${GRAPH}/me?fields=user_id,username,account_type&access_token=${encodeURIComponent(token)}`);
    const me = await res.json();
    if (!res.ok) die(`Instagram rejected the token: ${me.error?.message ?? res.status}`);
    // The token's real age is unknown here, so record half its 60-day life.
    // The function refreshes two weeks before this date and learns the true
    // expiry from Instagram's answer.
    const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await rest(
      'POST',
      'instagram_account?on_conflict=id',
      { id: 1, ig_user_id: String(me.user_id), access_token: token, token_expires_at: expires, token_refreshed_at: new Date().toISOString() },
      'resolution=merge-duplicates',
    );
    console.log(`Connected @${me.username} (${me.account_type}). Now delete INSTAGRAM_TOKEN from scripts/instagram/.env.`);
  },
};

async function setStatus(args, from, to) {
  if (!args.length) die(`Name the posts, or pass --all.`);
  const filter = args.includes('--all') ? '' : `&slug=in.(${args.map((s) => `"${s}"`).join(',')})`;
  const rows = await rest('PATCH', `instagram_posts?status=eq.${from}${filter}`, { status: to }, 'return=representation');
  if (!rows.length) return console.log(`No ${from} posts matched.`);
  for (const r of rows) console.log(`${r.slug}: ${to}`);
}

const [name = 'plan', ...args] = process.argv.slice(2);
if (!commands[name]) die(`Unknown command "${name}". One of: ${Object.keys(commands).join(', ')}`);
await commands[name](args);
