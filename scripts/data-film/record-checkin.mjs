// Records a real check-in in the web demo, for the CheckIn film.
//
// It serves dist/demo (npm run build:demo, from the app root), opens it in
// headless Chrome at phone size, and does what a person would: taps Log now,
// moves three sliders, scrolls, taps Save, and waits for Today to come back.
// Every frame Chrome paints is saved with its time, and so is every touch, so
// the film can replay the screen and draw the finger where it really was.
//
// Nothing on the screen is drawn here. Two things are staged:
//   - the clock is set to 09:10, so the times on screen read as a morning
//   - the demo's tour card is hidden, because the real app has none
//
// Writes public/checkin/ (frames) and src/checkin.generated.json (timings).
//   node record-checkin.mjs            record
//   node record-checkin.mjs --probe    save stills of each state to out/probe/

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..', '..', 'dist', 'demo');
const PROBE = process.argv.includes('--probe');

// `npm run data` calls this with --stub, so the project still builds on a
// machine that has never recorded: the film is simply not registered.
const recording = path.join(here, 'src', 'checkin.generated.json');
if (process.argv.includes('--stub')) {
  if (!fs.existsSync(recording)) fs.writeFileSync(recording, JSON.stringify({ width: 390, height: 844, length: 0, marks: { begin: 0, tap: 0, form: 0, done: 0, logged: 0, home: 0, end: 0 }, frames: [], touches: [] }));
  process.exit(0);
}
const W = 390;
const H = 844;
const SCALE = 2;
const CLOCK = [9, 10]; // the time the app believes it is when it opens
// Headless Chrome hands over about five frames a second at this size. So the
// whole take runs SLOW times slower than life (the hand, the app's clock and
// its timers together) and every time is divided back down on the way out.
const SLOW = 8;
// The answers given: a slightly rough morning, top to bottom.
const MOVES = [
  ['Anxiety', 6],
  ['Energy', 3],
  ['Sensory overwhelm', 6],
];

if (!fs.existsSync(path.join(site, 'index.html'))) throw new Error('dist/demo is missing: run `npm run build:demo` in the app root first');

// --- a static server with Vercel's cleanUrls ---
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const tries = url === '/' ? ['index.html'] : [url, `${url}.html`];
  for (const t of tries) {
    const file = path.join(site, t);
    if (file.startsWith(site) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
      return;
    }
  }
  res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('No Chrome or Edge found to record with');

const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb'] });
const page = await browser.newPage();
await page.setViewport({ width: W, height: H, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true });
const problems = [];
page.on('console', (m) => (m.type() === 'error' || m.text().includes('[demo]')) && problems.push(m.text()));
page.on('pageerror', (e) => problems.push(String(e)));

// The app's clock, shifted so it opens at CLOCK and keeps ticking from there.
const start = new Date();
start.setHours(CLOCK[0], CLOCK[1], 0, 0);
await page.evaluateOnNewDocument(
  (opensAt, slow) => {
    const Real = Date;
    const loaded = Real.now();
    const now = () => opensAt + (Real.now() - loaded) / slow;
    class Shifted extends Real {
      constructor(...a) {
        if (a.length === 0) super(now());
        else super(...a);
      }
      static now() {
        return now();
      }
    }
    window.Date = Shifted;
    // The app's own waits (the "Logged" screen holds for 1.5s) stretch too.
    const timeout = window.setTimeout;
    const interval = window.setInterval;
    window.setTimeout = (fn, ms, ...a) => timeout(fn, (ms ?? 0) * slow, ...a);
    window.setInterval = (fn, ms, ...a) => interval(fn, (ms ?? 0) * slow, ...a);
  },
  start.getTime(),
  SLOW,
);

// The tour belongs to the demo, not the app. Hide its card, and the pill it
// folds into, whenever either is drawn.
await page.evaluateOnNewDocument(() => {
  const hide = () => {
    for (const el of document.querySelectorAll('div[dir="auto"]')) {
      const t = el.textContent;
      if (t !== 'Tour' && !/^\d of \d$/.test(t)) continue;
      let box = el;
      while (box.parentElement && getComputedStyle(box).position !== 'absolute') box = box.parentElement;
      if (getComputedStyle(box).position === 'absolute') box.style.display = 'none';
    }
  };
  new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
});

await page.goto(origin + '/', { waitUntil: 'networkidle0' });
const text = (t) => page.waitForFunction((t) => [...document.querySelectorAll('div[dir="auto"]')].some((e) => e.textContent === t && e.getBoundingClientRect().width > 0), { timeout: 120000 }, t);
await text('Log now');
const real = (ms) => new Promise((r) => setTimeout(r, ms));
await real(1500);

const cdp = await page.createCDPSession();
// CSS transitions and animations slow down with everything else.
await cdp.send('Animation.enable');
await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
/** Waits `ms` of film time. */
const sleep = (ms) => real(ms * SLOW);
const frames = [];
const touches = []; // { t, x, y, down }
const marks = {}; // named moments, for the film's captions

/** Centre of the visible element whose whole text is `t`. */
const centre = (t) =>
  page.evaluate((t) => {
    const el = [...document.querySelectorAll('div[dir="auto"]')].find((e) => e.textContent === t && e.getBoundingClientRect().width > 0);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, t);

/** Where a slider's thumb is, and how wide its track runs. */
const slider = (label) =>
  page.evaluate((label) => {
    const title = [...document.querySelectorAll('div[dir="auto"]')].find((e) => e.textContent === label);
    if (!title) return null;
    let root = title;
    while (root && !root.querySelector('[role="slider"]')) root = root.parentElement;
    const s = root?.querySelector('[role="slider"]');
    if (!s) return null;
    const r = s.getBoundingClientRect();
    const all = [...document.querySelectorAll('div[dir="auto"]')];
    // The number beside the label is the slider's value as the app shows it.
    return { left: r.left, width: r.width, y: r.top + r.height / 2, value: Number(all[all.indexOf(title) + 1].textContent) };
  }, label);

const touch = async (type, x, y) => {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  touches.push({ t: Date.now(), x, y, down: type !== 'touchEnd' });
};
const tap = async (p) => {
  // Held briefly in real time: a touch kept still for long is a long press.
  await touch('touchStart', p.x, p.y);
  await real(90);
  await touch('touchEnd', p.x, p.y);
};
const drag = async (from, to, ms) => {
  await touch('touchStart', from.x, from.y);
  await real(40);
  const began = Date.now();
  for (;;) {
    const k = Math.min(1, (Date.now() - began) / (ms * SLOW));
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease in and out, like a hand
    await touch('touchMove', from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
    if (k === 1) break;
    await real(16);
  }
  await real(160); // at rest before lifting, so a scroll doesn't coast
  await touch('touchEnd', to.x, to.y);
};
/** Drags a slider's thumb to `value` (1 to 10). */
const slide = async (label, value, ms = 700) => {
  const s = await slider(label);
  if (!s) throw new Error(`no slider labelled ${label}`);
  // The thumb's centre travels the track less one thumb width.
  const THUMB = 20;
  const at = (v) => s.left + THUMB / 2 + ((v - 1) / 9) * (s.width - THUMB);
  await drag({ x: at(s.value), y: s.y }, { x: at(value), y: s.y }, ms);
  const after = await slider(label);
  if (after.value !== value) throw new Error(`${label}: wanted ${value}, the slider reads ${after.value}`);
};

if (PROBE) {
  const out = path.join(here, 'out', 'probe');
  fs.mkdirSync(out, { recursive: true });
  await page.screenshot({ path: path.join(out, '1-due.png') });
  await tap(await centre('Log now'));
  await text('Save');
  await sleep(500);
  await page.screenshot({ path: path.join(out, '2-form.png') });
  console.log(await page.evaluate(() => [...document.querySelectorAll('[role="slider"]')].map((s) => ({ now: s.getAttribute('aria-valuenow'), box: s.getBoundingClientRect().toJSON(), html: s.outerHTML.slice(0, 400) }))));
  console.log(await page.evaluate(() => [...document.querySelectorAll('div[dir="auto"]')].map((e) => e.textContent)));
  await browser.close();
  server.close();
  console.log(problems);
  process.exit(0);
}

// --- record ---
const dir = path.join(here, 'public', 'checkin');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
// Screenshots, one after another, not a screencast: a screencast ignores the
// device scale and comes back at 390 wide. The clip's scale is what makes
// these sharp; puppeteer's own page.screenshot() stalls the touches. A frame is kept only when the
// screen has changed since the last one.
let filming = true;
let last = '';
const camera = (async () => {
  while (filming) {
    const t = Date.now();
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 94, clip: { x: 0, y: 0, width: W, height: H, scale: SCALE } });
    if (data === last) continue;
    last = data;
    const file = `f${String(frames.length).padStart(4, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, file), Buffer.from(data, 'base64'));
    frames.push({ t, file });
  }
})();
const mark = (name) => (marks[name] = Date.now());

mark('begin');
await sleep(1500); // the due check-in, at rest
mark('tap');
await tap(await centre('Log now'));
await text('Save');
mark('form');
await sleep(900);

for (const [label, value] of MOVES) {
  await slide(label, value);
  await sleep(380);
}

// Swipe up to bring Save into reach, as a thumb would. The swipe starts on a
// label: started on a slider, it would move the slider and scroll nothing.
for (let i = 0; i < 4; i++) {
  const done = await centre('Save');
  if (done && done.y < H - 110) break;
  const grip = (await centre('Mood')) ?? { x: W / 2, y: H * 0.6 };
  await drag({ x: W * 0.6, y: grip.y }, { x: W * 0.58, y: Math.max(60, grip.y - 430) }, 520);
  await sleep(800);
}
const doneAt = await centre('Save');
if (!doneAt || doneAt.y > H - 80) throw new Error('Save never came into reach');
mark('done');
await tap(doneAt);
await text('Logged');
mark('logged');
await text('NEXT MIND CHECK-IN');
mark('home');
await sleep(2600);
mark('end');
filming = false;
await camera;

const t0 = marks.begin;
const rel = (t) => Math.round((t - t0) / SLOW);
fs.writeFileSync(
  recording,
  JSON.stringify({
    width: W,
    height: H,
    length: rel(marks.end),
    marks: Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, rel(v)])),
    frames: frames.map((f) => ({ t: rel(f.t), file: f.file })).filter((f) => f.t <= rel(marks.end)),
    touches: touches.map((p) => ({ t: rel(p.t), x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, down: p.down })),
  }),
);
await browser.close();
server.close();
console.log(`recorded ${frames.length} frames over ${(rel(marks.end) / 1000).toFixed(1)}s of film time`);
if (problems.length) console.log('console problems:\n' + problems.join('\n'));
