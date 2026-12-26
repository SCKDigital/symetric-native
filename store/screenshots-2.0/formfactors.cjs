// Google Play's other screenshot sections, and the feature graphic, as PNGs.
//   NODE_PATH=../../scripts/data-film/node_modules node formfactors.cjs [live-cards-dir]
// Run export.cjs first: the tablet sets reuse its Play cards 1 and 7, which show no device.
//
// The app is locked to portrait, so every device here is drawn upright, with a
// real capture of the app at that screen size (sshots/large, taken by cap.cjs
// with VIEW=600x960x3, 800x1280x2 and 720x760x2.5 from the store-record demo).
//
//   tablet-7, tablet-10   9:16, 1809 x 3216, seven cards each
//   foldable              1:1 and 4:3 (unfolded), two at 10:16 (outer screen)
//   desktop               16:9, 3840 x 2160, seven cards (Chromebook slot)
//   feature-graphic       1024 x 500, from the live canvas file when a dir is given
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const here = f => path.join(__dirname, f);
const url = f => 'file:///' + here(f).split(path.sep).join('/');
const liveDir = process.argv[2] ? path.resolve(process.argv[2]) : here('canvas/project');

const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Figtree:wght@400;500;600;700&display=swap">';
const DISPLAY = "font-family: 'Bricolage Grotesque', Figtree, sans-serif; font-weight: 800";
const RIBBON_ALT = 'The sample’s 90 days drawn as five stacked ribbons. Gaps are days with no check-in.';

// The seven messages, as worded on the canvas on 2026-12-26.
const M = [
  { file: 'Final 1 Appointment', small: 'A short appointment.', big: 'One clear<br>page.', shot: null },
  { file: 'Final 2 Mornings', small: 'Mornings are worse.', big: 'Now it<br>shows.', shot: 'insights', phone: 'sshots/n1-insights.png', alt: 'Insights. Your Brain fog tends to be higher first thing than by evening, holding true on 58 of 60 days.' },
  { file: 'Final 3 Miss a week', small: 'Missed a week?', big: 'Nothing<br>breaks.', shot: 'record', phone: 'sshots/n3-record.png', alt: 'Your record: five ribbons over 90 days with a gap where a week was missed. 21 days with no check-in.' },
  { file: 'Final 4 Seconds', small: 'Three times a day.', big: 'Twenty<br>seconds.', shot: 'checkin', phone: 'assets/s3-checkin.png', alt: 'Mind check-in: one question with the numbers 0 to 10 to tap.' },
  { file: 'Final 5 Choose', small: 'No diagnosis yet?', big: 'Track what<br>you feel.', shot: 'settings', phone: 'sshots/n5-settings.png', alt: 'Settings: your tracking setup, with the mind and body measures you have switched on.' },
  { file: 'Final 6 No AI', small: 'Your record.', big: 'No AI<br>summaries.', shot: 'yourdata', phone: 'assets/s7-yourdata.png', alt: 'Your data: No AI. Never sold, and no ads. Export my data.' },
  { file: 'Final 7 Pay once', small: 'Pay once.', big: 'No<br>subscription.', shot: null },
];

// level keeps the band at the same height on every card (the strip is tilted, so sliding it along would lift it).
const ribbon = (i, top, k, level) => `<div style="position: absolute; left: ${-i * 700 * k}px; top: ${top + (level ? i * 700 * k * 0.1228 : 0)}px; width: ${8442 * k}px; height: ${525 * k}px; transform: rotate(-7deg); transform-origin: 0 50%"><img src="${url('assets/ribbons-pan4.svg')}" alt="${RIBBON_ALT}" style="display: block; width: ${8442 * k}px; height: ${525 * k}px; max-width: none"></div>`;
const label = (x, y, k) => `<p style="position: absolute; left: ${x}px; top: ${y}px; margin: 0; font-size: ${26 * k}px; line-height: 1.2; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #9FB9B6">Sample data</p>`;
// A plain upright frame around a capture: w is the frame's width, ratio the capture's height over width.
const device = (src, alt, x, y, w, ratio, lean, radius) => {
  const pad = Math.round(w * 0.016), inner = w - pad * 2;
  return `<div style="position: absolute; left: ${x}px; top: ${y}px; width: ${w}px; box-sizing: border-box; padding: ${pad}px; border-radius: ${radius}px; background: #142C31; box-shadow: 0 0 0 3px #1F3B41; transform: rotate(${lean}deg); transform-origin: 50% 30%"><div style="border-radius: ${radius - pad}px; overflow: hidden; background: #071518"><img src="${url(src)}" alt="${alt}" style="display: block; width: ${inner}px; height: ${Math.round(inner * ratio)}px"></div></div>`;
};
const frame = (W, H, inner) => `<div style="position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: #071518; font-family: Figtree, system-ui, sans-serif">${inner}</div>`;

// Upright card (9:16 and 10:16): the phone set's layout with another device in it.
function tall(W, H, i, src, ratio, devW, radius) {
  const m = M[i];
  return frame(W, H, ribbon(i, H - 330, 1) + label(84, 84, 1)
    + `<p style="position: absolute; left: 84px; top: 196px; margin: 0; font-size: 68px; line-height: 1.1; font-weight: 600; color: #9FB9B6">${m.small}</p>`
    + `<h1 style="position: absolute; left: 84px; right: 60px; top: 300px; margin: 0; ${DISPLAY}; font-size: 184px; line-height: 0.94; letter-spacing: -0.03em; color: #E7F2EF">${m.big}</h1>`
    + device(src, m.alt, Math.round((W - devW) / 2), 800, devW, ratio, i % 2 ? -3 : 3, radius));
}

// Wide card (1:1, 4:3, 16:9): words on the left, the device upright on the right.
function wide(W, H, i, o) {
  const m = M[i], k = o.k;
  let right = '';
  if (i === 0) right = `<img src="${url('assets/report-page-store2.webp')}" alt="Page one of the report: a one-page summary with the main findings and things to discuss." style="position: absolute; left: ${o.x}px; top: ${o.y}px; width: ${o.w}px; border-radius: 6px; transform: rotate(-4deg); box-shadow: 0 30px 80px rgba(0,0,0,.45)">`;
  else if (i === 6) right = `<img src="${url('assets/symetric-mark.svg')}" alt="The symetric mark" style="position: absolute; left: ${o.x + o.w / 2 - 150 * k}px; top: ${H * 0.2}px; width: ${300 * k}px; height: ${300 * k}px; border-radius: ${66 * k}px"><p style="position: absolute; left: ${o.x}px; width: ${o.w}px; top: ${H * 0.2 + 340 * k}px; margin: 0; text-align: center; ${DISPLAY}; font-size: ${84 * k}px; line-height: 1; letter-spacing: -0.02em; color: #E7F2EF">symetric.app</p>`;
  else right = device(o.src(m), m.alt, o.x, o.y, o.w, o.ratio, i % 2 ? -2 : 2, o.radius);
  return frame(W, H, ribbon(i, o.ribbonTop, 0.8, true) + label(o.left, o.top, k)
    + `<p style="position: absolute; left: ${o.left}px; top: ${o.top + 74 * k}px; margin: 0; font-size: ${52 * k}px; line-height: 1.1; font-weight: 600; color: #9FB9B6">${m.small}</p>`
    + `<h1 style="position: absolute; left: ${o.left}px; top: ${o.top + 150 * k}px; margin: 0; ${DISPLAY}; font-size: ${o.big}px; line-height: 0.94; letter-spacing: -0.03em; color: #E7F2EF">${m.big}</h1>`
    + right);
}

const jobs = [];
const add = (set, name, W, H, scale, html) => jobs.push({ set, name, W, H, scale, html });

// Tablets: 9:16. Cards 2 to 6 get the tablet capture; 1 and 7 come from the Play phone set.
for (const [set, tag, ratio] of [['tablet-7', 't7', 960 / 600], ['tablet-10', 't10', 1280 / 800]]) {
  for (let i = 1; i <= 5; i++) add(set, M[i].file, 1206, 2144, 1.5, tall(1206, 2144, i, `sshots/large/${tag}-${M[i].shot}.png`, ratio, 1010, 56));
}
// Foldable: unfolded at 1:1 and 4:3, the outer screen at 10:16.
const foldSrc = m => `sshots/large/fold-${m.shot}.png`;
add('foldable', 'Foldable 1 Unfolded 1x1 Mornings', 1440, 1440, 1.5, wide(1440, 1440, 1, { k: 1, left: 72, top: 64, big: 150, x: 600, y: 560, w: 780, ratio: 760 / 720, radius: 44, ribbonTop: 1040, src: foldSrc }));
add('foldable', 'Foldable 2 Unfolded 4x3 Miss a week', 1920, 1440, 1.5, wide(1920, 1440, 2, { k: 1.15, left: 96, top: 96, big: 190, x: 960, y: 200, w: 860, ratio: 760 / 720, radius: 48, ribbonTop: 960, src: foldSrc }));
add('foldable', 'Foldable 3 Outer 10x16 Seconds', 1200, 1920, 1.5, tall(1200, 1920, 3, M[3].phone, 2532 / 1170, 760, 96));
add('foldable', 'Foldable 4 Outer 10x16 Choose', 1200, 1920, 1.5, tall(1200, 1920, 4, M[4].phone, 2532 / 1170, 760, 96));
// Desktop (Chromebook): 16:9, the app in an upright window.
for (let i = 0; i < 7; i++) add('desktop', M[i].file, 1920, 1080, 2, wide(1920, 1080, i, { k: 1, left: 110, top: 110, big: 168, x: i === 0 ? 1130 : 1090, y: i === 0 ? 70 : 96, w: i === 0 ? 640 : 700, ratio: 1280 / 800, radius: 40, ribbonTop: 810, src: m => `sshots/large/t10-${m.shot}.png` }));
// Feature graphic, from the canvas file.
const featureFile = path.join(liveDir, 'Feature.dc.html');
if (fs.existsSync(featureFile)) {
  let body = fs.readFileSync(featureFile, 'utf8').split('</helmet>')[1].split('</x-dc>')[0];
  body = body.split('/_blob/f7049e8290cf21df3d164678b16e1e87').join(url('assets/symetric-mark.svg')).split('/_blob/deb9df8c7bc2469fb28fd8bdfea0d57d').join(url('assets/ribbons-feature.svg'));
  if (body.includes('/_blob/')) throw new Error('feature graphic uses a picture with no local copy');
  add('feature-graphic', 'Feature graphic', 1024, 500, 1, body);
}

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] });
  const page = here('export/_card.html');
  for (const j of jobs) {
    fs.mkdirSync(here('export/' + j.set), { recursive: true });
    fs.writeFileSync(page, '<!doctype html><html><head><meta charset="utf-8">' + FONTS + '<style>body{margin:0}</style></head><body>' + j.html + '</body></html>');
    const pg = await b.newPage();
    await pg.setViewport({ width: j.W, height: j.H, deviceScaleFactor: j.scale });
    await pg.goto('file:///' + page.split(path.sep).join('/'), { waitUntil: 'networkidle0' });
    await pg.evaluate(() => document.fonts.ready);
    const raw = await pg.screenshot({ type: 'png', clip: { x: 0, y: 0, width: j.W, height: j.H } });
    fs.writeFileSync(here('export/' + j.set + '/' + j.name + '.png'), raw);
    console.log(j.set, j.name, raw.readUInt32BE(16) + 'x' + raw.readUInt32BE(20));
    await pg.close();
  }
  fs.unlinkSync(page);
  await b.close();
  for (const set of ['tablet-7', 'tablet-10']) for (const i of [0, 6]) fs.copyFileSync(here('export/google-play/' + M[i].file + '.png'), here('export/' + set + '/' + M[i].file + '.png'));
})();
