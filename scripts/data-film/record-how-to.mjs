// Records the website's how-to films: plain screen recordings of the web demo,
// one per flow, for symetric-marketing's how-to pages.
//
// It serves dist/demo (npm run build:demo, from the app root), opens it in
// headless Chrome at phone size, and does what a person would: taps, drags,
// swipes and types. Every frame Chrome paints is saved with its time, then the
// frames are joined into an mp4 at their real pace, with a still for the
// page's poster. The method is record-checkin.mjs's; read that file's notes.
//
// Nothing on the screen is drawn here. Three things are staged:
//   - the clock is set to 09:10, so the times on screen read as a morning
//   - the demo's tour card is hidden, because the real app has none
//   - a ring shows where each touch lands, since a recording has no finger
//
//   node record-how-to.mjs <flow>...          record these flows
//   node record-how-to.mjs --list             name the flows
//   node record-how-to.mjs <flow> --out <dir> write somewhere else
//
// Writes <name>.mp4 and <name>.jpg to ../../../symetric-marketing/public/how-to
// and stills of each flow's states to out/how-to/<name>/ for checking.
//
// What the demo cannot show, so no flow here does: Settings (hidden in the
// demo), the share sheet, PDF printing, notifications, the keyboard.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, '..', '..', 'dist', 'demo');
const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const OUT = outAt >= 0 ? path.resolve(args[outAt + 1]) : path.resolve(here, '..', '..', '..', 'symetric-marketing', 'public', 'how-to');
const wanted = args.filter((a, i) => !a.startsWith('--') && (outAt < 0 || i !== outAt + 1));

const W = 390;
const H = 844;
const SCALE = 2;
const FILM_W = 720; // the how-to pages' films are 720 wide
const CLOCK = [9, 10];
// Headless Chrome hands over about five frames a second at this size, so the
// take runs SLOW times slower than life and every time is divided back down.
const SLOW = 8;
const TAPPABLE = '[role="button"], button, [tabindex="0"], [role="tab"], [role="checkbox"], [role="radio"], [role="switch"], input, textarea';

// --- the flows -------------------------------------------------------------
// Each has `before` (not filmed: gets the app to where the film starts) and
// `film`. Times are film time, in milliseconds.
const FLOWS = {
  // A mind check-in, start to finish, at the pace a person does one. The demo
  // opens on the Numbers style, as a new account does: one question at a
  // time, tap a number.
  'do-a-check-in': {
    film: async (h) => {
      await h.rest(1400);
      await h.tap('Log now');
      await h.see('Skip this one');
      await h.rest(900);
      const answers = [['Anxiety', 6], ['Concentration', 5], ['Energy', 3], ['Mood', 6], ['Sensory overwhelm', 6]];
      for (const [measure, value] of answers) {
        await h.see(`${measure}, ${value} of 10`);
        await h.rest(450);
        await h.tap(`${measure}, ${value} of 10`);
        await h.rest(350);
        await h.still(measure.toLowerCase().replace(/ /g, '-'));
        await h.tap('Next');
      }
      // The answers, listed back, with room for a note.
      await h.see('Ready to save');
      await h.rest(1500);
      await h.still('ready');
      await h.tap('Save');
      await h.see('Logged');
      await h.still('logged');
      await h.see('Next mind check-in');
      await h.gone('Logged'); // the "Logged" screen sits over Today for a moment
      await h.rest(2400);
      await h.still('home');
    },
  },

  // Comfort mode, then a check-in answered with one tap.
  'check-in-on-a-bad-day': {
    film: async (h) => {
      await h.rest(1400);
      await h.tap('Turn on comfort mode');
      await h.see('Rest of today');
      await h.rest(1500);
      await h.still('sheet');
      await h.tap('Rest of today');
      await h.see('Nothing unusual today');
      await h.rest(1800);
      await h.still('comfort');
      await h.tap('Nothing unusual today');
      await h.see('Next mind check-in');
      await h.gone('Logged'); // the "Logged" screen sits over Today for a moment
      await h.rest(2600);
      await h.still('home');
    },
  },

  // Prepare: choose what the report covers, then read it on the phone.
  // "Make the report" itself prints a PDF and opens the share sheet, which
  // only a phone can do.
  'make-the-report': {
    film: async (h) => {
      await h.rest(1200);
      await h.tap('Prepare');
      await h.see('What you want to raise');
      await h.rest(1300);
      await h.reach('View on phone');
      await h.rest(900);
      await h.still('section');
      await h.tap('Change the dates');
      await h.see('Report options');
      await h.rest(1300);
      await h.tap('30 days');
      await h.rest(1100);
      await h.still('options');
      await h.tap('90 days');
      await h.rest(900);
      await h.tap('Done');
      await h.gone('Report options');
      await h.rest(900);
      await h.tap('View on phone');
      await h.see('Your report');
      await h.rest(1800);
      await h.still('report');
      await h.swipe(430);
      await h.rest(1200);
      await h.swipe(430);
      await h.rest(2000);
      await h.still('report-2');
    },
  },

  // A medication change, added as an event, and where it shows afterwards.
  'record-a-medication-change': {
    before: async (h) => {
      // "+ Add an event" sits on Today once the due check-in is out of the
      // way. Snoozed, not answered, so this works in either check-in style.
      await h.tap('Snooze 5 min');
      await h.see('+ Add an event');
      await h.rest(1500);
    },
    film: async (h) => {
      await h.rest(1400);
      await h.tap('+ Add an event');
      await h.see('What changed?');
      await h.rest(1100);
      await h.tap('Medication');
      await h.rest(900);
      await h.tap('Started');
      await h.rest(800);
      await h.still('type');
      await h.tapField();
      await h.rest(400);
      await h.type('iron tablets'); // the form has already written "Started "
      await h.rest(900);
      await h.still('filled');
      await h.tap('Save ');
      await h.gone('What changed?');
      await h.rest(1200);
      await h.still('saved');
      await h.tap('History');
      await h.rest(2600);
      await h.still('history');
    },
  },
};

if (args.includes('--list')) {
  console.log(Object.keys(FLOWS).join('\n'));
  process.exit(0);
}
const names = wanted.length ? wanted : [];
if (!names.length) throw new Error(`name a flow: ${Object.keys(FLOWS).join(', ')}`);
for (const n of names) if (!FLOWS[n]) throw new Error(`no flow called ${n}`);
if (!fs.existsSync(path.join(site, 'index.html'))) throw new Error('dist/demo is missing: run `npm run build:demo` in the app root first');

// ffmpeg ships with Remotion's compositor. It is a cut-down build: libx264,
// the concat reader and `scale`, which is all this needs.
const require = createRequire(import.meta.url);
const ffmpeg = path.join(path.dirname(require.resolve('@remotion/compositor-win32-x64-msvc/package.json')), 'ffmpeg.exe');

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
const real = (ms) => new Promise((r) => setTimeout(r, ms));

async function record(name) {
  const flow = FLOWS[name];
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--hide-scrollbars', '--force-color-profile=srgb'] });
  const page = await browser.newPage();
  await page.setViewport({ width: W, height: H, deviceScaleFactor: SCALE, hasTouch: true, isMobile: true });
  const problems = [];
  page.on('console', (m) => (m.type() === 'error' || m.text().includes('[demo]')) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(String(e)));

  // The app's clock, shifted so it opens at CLOCK and runs SLOW times slower,
  // with its timers.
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
      const timeout = window.setTimeout;
      const interval = window.setInterval;
      window.setTimeout = (fn, ms, ...a) => timeout(fn, (ms ?? 0) * slow, ...a);
      window.setInterval = (fn, ms, ...a) => interval(fn, (ms ?? 0) * slow, ...a);
    },
    start.getTime(),
    SLOW,
  );

  // The tour belongs to the demo, not the app: hide its card and its pill.
  // And the touch ring, which this script moves from outside.
  await page.evaluateOnNewDocument(() => {
    const hide = () => {
      for (const el of document.querySelectorAll('div[dir="auto"]')) {
        const t = el.textContent;
        if (t !== 'Tour' && t !== 'A quick look around' && !/^\d of \d$/.test(t)) continue;
        let box = el;
        while (box.parentElement && getComputedStyle(box).position !== 'absolute') box = box.parentElement;
        if (getComputedStyle(box).position === 'absolute') box.style.display = 'none';
      }
    };
    new MutationObserver(hide).observe(document, { childList: true, subtree: true, characterData: true });
    window.__ring = (x, y, on) => {
      let r = document.getElementById('how-to-ring');
      if (!r) {
        r = document.createElement('div');
        r.id = 'how-to-ring';
        r.style.cssText = 'position:fixed;z-index:2147483647;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.22);box-shadow:0 0 0 2px rgba(255,255,255,.6);pointer-events:none;display:none';
        document.body.appendChild(r);
      }
      r.style.left = `${x}px`;
      r.style.top = `${y}px`;
      r.style.display = on ? 'block' : 'none';
    };
  });

  await page.goto(origin + '/', { waitUntil: 'networkidle0' });
  const cdp = await page.createCDPSession();
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });

  const stills = path.join(here, 'out', 'how-to', name);
  fs.rmSync(stills, { recursive: true, force: true });
  fs.mkdirSync(stills, { recursive: true });
  const dir = path.join(stills, 'frames');
  fs.mkdirSync(dir);

  /** Centre of the first visible thing whose label or text is, or starts with, `t`. */
  const find = (t) =>
    page.evaluate(
      (t, sel) => {
        const shown = (e) => e.getBoundingClientRect().width > 0;
        const label = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim().toLowerCase();
        const all = [...document.querySelectorAll(sel)].filter(shown);
        const texts = [...document.querySelectorAll('[dir="auto"]')].filter(shown);
        const el = all.find((e) => label(e) === t) || texts.find((e) => e.textContent.toLowerCase() === t) || all.find((e) => label(e).startsWith(t)) || texts.find((e) => e.textContent.toLowerCase().startsWith(t));
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
      // Case is ignored: the app's wording moves ("comfort mode", "Comfort mode").
      t.toLowerCase(),
      TAPPABLE,
    );
  const waitFor = async (test, what) => {
    const began = Date.now();
    for (;;) {
      if (await test()) return;
      if (Date.now() - began > 120000) throw new Error(`${name}: waited two minutes for ${what}`);
      await real(120);
    }
  };

  const ring = (x, y, on) => page.evaluate((x, y, on) => window.__ring(x, y, on), x, y, on);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const tapAt = async (p) => {
    await ring(p.x, p.y, true);
    await real(260 * SLOW); // the ring is seen landing before anything happens
    await touch('touchStart', p.x, p.y);
    await real(90); // held briefly in real time: a touch kept still is a long press
    await touch('touchEnd', p.x, p.y);
    await real(200 * SLOW);
    await ring(0, 0, false);
  };
  const drag = async (from, to, ms) => {
    await ring(from.x, from.y, true);
    await touch('touchStart', from.x, from.y);
    await real(40);
    const began = Date.now();
    for (;;) {
      const k = Math.min(1, (Date.now() - began) / (ms * SLOW));
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease in and out, like a hand
      const x = from.x + (to.x - from.x) * e;
      const y = from.y + (to.y - from.y) * e;
      await touch('touchMove', x, y);
      await ring(x, y, true);
      if (k === 1) break;
      await real(16);
    }
    await real(160); // at rest before lifting, so a scroll doesn't coast
    await touch('touchEnd', to.x, to.y);
    await ring(0, 0, false);
  };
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
      return { left: r.left, width: r.width, y: r.top + r.height / 2, value: Number(all[all.indexOf(title) + 1].textContent) };
    }, label);

  const h = {
    rest: (ms) => real(ms * SLOW),
    see: (t) => waitFor(async () => (await find(t)) !== null, `"${t}"`),
    has: async (t) => (await find(t)) !== null,
    gone: (t) => waitFor(async () => (await find(t)) === null, `"${t}" to go`),
    // Not page.screenshot(): it resets the device scale while it works, and
    // the camera's frames taken meanwhile come back at half size.
    still: async (n) => {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 80, clip: { x: 0, y: 0, width: W, height: H, scale: SCALE } });
      fs.writeFileSync(path.join(stills, `${n}.jpg`), Buffer.from(data, 'base64'));
    },
    tap: async (t) => {
      const p = await find(t);
      if (!p) throw new Error(`${name}: nothing to tap called "${t}"`);
      if (p.y < 10 || p.y > H - 20) throw new Error(`${name}: "${t}" is off screen at y=${Math.round(p.y)}; reach() it first`);
      await tapAt(p);
    },
    /** One swipe up the screen, moving the page by about `px`. */
    swipe: async (px) => {
      const y = H * 0.68;
      await drag({ x: W * 0.5, y }, { x: W * 0.49, y: y - px }, 520);
    },
    /** Swipes until `t` is comfortably on screen. */
    reach: async (t) => {
      for (let i = 0; i < 12; i++) {
        const p = await find(t);
        if (p && p.y < H - 150 && p.y > 80) return;
        await h.swipe(p && p.y - (H - 200) < 430 ? Math.max(120, p.y - (H - 260)) : 430);
        await real(650 * SLOW);
      }
      throw new Error(`${name}: could not swipe "${t}" into reach`);
    },
    /** Drags a slider's thumb to `value` (0 to 10). */
    slide: async (label, value) => {
      const s = await slider(label);
      if (!s) throw new Error(`${name}: no slider labelled ${label}`);
      const THUMB = 20;
      const at = (v) => s.left + THUMB / 2 + (v / 10) * (s.width - THUMB);
      await drag({ x: at(s.value), y: s.y }, { x: at(value), y: s.y }, 700);
      const after = await slider(label);
      if (after.value !== value) throw new Error(`${name}: ${label}: wanted ${value}, the slider reads ${after.value}`);
    },
    /** Taps the last text field on screen: the free-text one, under any date field. */
    tapField: async () => {
      const p = await page.evaluate(() => {
        const el = [...document.querySelectorAll('input, textarea')].filter((e) => e.getBoundingClientRect().width > 0).pop();
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      if (!p) throw new Error(`${name}: no text field`);
      await tapAt(p);
    },
    type: async (t) => {
      for (const c of t) {
        await page.keyboard.type(c);
        await real(75 * SLOW);
      }
    },
  };

  await h.see('Log now');
  await real(1500);
  if (flow.before) await flow.before(h);

  // Screenshots, one after another, kept only when the screen has changed.
  // (A screencast ignores the device scale; see record-checkin.mjs.)
  const frames = [];
  let filming = true;
  let last = '';
  const began = Date.now();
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
  await flow.film(h);
  const ended = Date.now();
  filming = false;
  await camera;
  await browser.close();

  // Join the frames at their own pace: each is held until the next arrives.
  const length = (ended - began) / SLOW / 1000;
  const list = frames
    .map((f, i) => {
      const until = i + 1 < frames.length ? frames[i + 1].t : ended;
      return `file '${f.file}'\nduration ${Math.max(0.001, (until - f.t) / SLOW / 1000).toFixed(4)}`;
    })
    .concat(`file '${frames[frames.length - 1].file}'`)
    .join('\n');
  fs.writeFileSync(path.join(dir, 'frames.txt'), list);
  fs.mkdirSync(OUT, { recursive: true });
  const film = path.join(OUT, `${name}.mp4`);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', 'frames.txt', '-vf', `scale=${FILM_W}:-2`, '-fps_mode', 'cfr', '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', film], { cwd: dir, stdio: 'inherit' });
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', frames[0].file, '-vf', `scale=${FILM_W}:-2`, '-q:v', '3', path.join(OUT, `${name}.jpg`)], { cwd: dir, stdio: 'inherit' });
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(`${name}: ${frames.length} frames, ${length.toFixed(1)}s, ${(fs.statSync(film).size / 1024).toFixed(0)} KB`);
  if (problems.length) console.log(`${name}: console problems:\n` + problems.join('\n'));
}

for (const n of names) await record(n);
server.close();
