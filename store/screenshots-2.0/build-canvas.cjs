// Writes the store-screenshot canvas files (project/*.dc.html + canvas.json) and a
// local preview page that points at the same pictures on disk.
//   node build-canvas.cjs
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, 'canvas');
const PROJECT = path.join(ROOT, 'project');
fs.mkdirSync(PROJECT, { recursive: true });

const W = 1206, H = 2622;
const BLOB = {
  ribbons: '70c64409e9218d279a52b0f393ff62d9', ribbonsFeature: 'deb9df8c7bc2469fb28fd8bdfea0d57d',
  paper: '58531e5a094d9864fafb7d94629c7ddc', mark: 'f7049e8290cf21df3d164678b16e1e87',
  s1: 'f5a823f987ba397e9f2bd8d1fcc536b6', s2: 'f2b12782bed97960ac953ed72ad861f3', s3: 'a56c13d84feff0ab0d2de7314ec4b2be',
  s4: '734c8d2a1164b6708f098dd36859e012', s5: '5a88564007dd79222e26def69be7590a', s6: 'bd11eb7a24d4bf9c2ffa01e3da353290',
  s7: '81cffd4e5172802feca031fa21a470fa', s8: '54bca65cb43b647175f2a8a8dbceb288',
};
const LOCAL = {
  ribbons: 'ribbons-pan4.svg', ribbonsFeature: 'ribbons-feature.svg', paper: 'report-page-store.webp', mark: 'symetric-mark.svg',
  s1: 's1-insights.png', s2: 's2-report.png', s3: 's3-checkin.png', s4: 's4-day.png', s5: 's5-findings.png',
  s6: 's6-comfort.png', s7: 's7-yourdata.png', s8: 's8-export.png',
};

const INK = '#E7F2EF', MUTED = '#9FB9B6', GROUND = '#071518', RAISED = '#142C31', LINE = '#1F3B41';
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Figtree:wght@400;500;600;700&display=swap">';

// Each card: file, title, headline (lines joined by <br>), small line, screen, and layout options.
const CARDS = [
  { file: 'Main', title: '1 Within the day', h: 'Three check-ins<br>a day show what<br>one can’t.', screen: 's1', ribbons: true, crop: [30, 750, 1110, 370], cropAlt: 'Your Dizziness tends to be higher first thing than by evening, holding true on 57 of 58 days. Clear.', alt: 'Insights screen with what stands out and the record of each measure' },
  { file: 'S2Report', title: '2 The report', h: 'One page<br>for your GP.', screen: 's2', paper: true, crop: [40, 440, 1090, 200], alt: 'The Share PDF button on the Your report screen' },
  { file: 'S3CheckIn', title: '3 The check-in', h: 'Twenty seconds<br>a check-in.', screen: 's3', big: true, crop: [90, 500, 990, 770], cropAlt: 'How much energy do you have right now? Numbers 1 to 10, with 5 selected.', alt: 'Mind check-in, one question on screen' },
  { file: 'S7NoAI', title: '4 No AI', h: 'No AI.<br>Calculated on<br>your phone.', screen: 's7', big: true, crop: [62, 36, 1046, 300], cropAlt: 'No AI. No AI summaries, no AI chatbot, and no AI reading your record. Patterns are calculated on this phone.', alt: 'Settings, Your data: never sold and no ads, export my data, delete a date range' },
  { file: 'S4OneRecord', title: '5 Mind and body', h: 'Mind and body,<br>in one record.', screen: 's4', big: true, crop: [62, 30, 1046, 640], cropAlt: 'Mind across one day: Mood, Energy, Anxiety, Concentration and Sensory overwhelm, each drawn as a coloured line', alt: 'One day in History: five mind measures across the day, then eight body measures, morning and evening' },
  { file: 'S5Confidence', title: '6 How sure', h: 'How clear?<br>Early, Likely<br>or Clear.', screen: 's5', big: true, crop: [62, 415, 1046, 455], cropAlt: 'Joint and muscle pain has shifted from around 5.5 to around 4.5 since 28 Sept. 51 check-ins. Clear.', alt: 'Body findings, each with its check-in count and how sure it is' },
  { file: 'S6Comfort', title: '7 Rough days', h: 'Rough day?<br>Switch to<br>Comfort mode.', screen: 's6', big: true, alt: 'Today in Comfort mode: warm dark colours, larger text, Mind check-in open whenever you are ready' },
  { file: 'S8YourData', title: '8 Yours to take', h: 'Export or delete<br>everything,<br>any time.', screen: 's8', alt: 'Export my data sheet: CSV or JSON, Export as CSV' },
];

const STRONG = '#557A80';
// A piece of a real capture (1170 px wide), lifted out and shown larger.
function crop(src, alt, [x, y, w, h], left, top, width) {
  const k = width / w;
  return `<div style="position: absolute; left: ${left}px; top: ${Math.round(top)}px; width: ${width}px; height: ${Math.round(h * k)}px; overflow: hidden; border-radius: 44px; background: ${GROUND}; box-shadow: 0 0 0 3px ${STRONG}, 0 36px 70px rgba(0,0,0,0.6)">
<img src="${src}" alt="${alt}" style="position: absolute; left: ${Math.round(-x * k)}px; top: ${Math.round(-y * k)}px; width: ${Math.round(1170 * k)}px; height: ${Math.round(2532 * k)}px; max-width: none">
</div>`;
}

function card(c, i, img) {
  const size = c.size || 132;
  const hero = !!c.ribbons;
  const ribbons = hero
    ? `
<div style="position: absolute; left: 0; top: 610px; width: ${W}px; height: 300px; overflow: hidden">
<img src="${img('ribbons')}" alt="The sample’s 90 days drawn as five stacked ribbons: Mood, Energy, Anxiety, Concentration and Sensory overwhelm. Gaps are days with no check-in." style="position: absolute; left: 0; top: 0; width: ${4 * W}px; height: 300px; max-width: none">
</div>`
    : '';
  const phoneTop = hero ? 870 : 800, PW = c.big ? 1060 : 800, R = c.big ? 124 : 100, SW = PW - 28, ks = SW / 1170;
  let body;
  if (c.paper) {
    body = `
<img src="${img('paper')}" alt="Page 1 of the sample report: a summary with three numbered findings, each with its count, then things to discuss and changes this period" style="position: absolute; left: 83px; top: 800px; width: 1040px; height: 1472px; border-radius: 10px; box-shadow: 0 36px 70px rgba(0,0,0,0.6)">
${crop(img(c.screen), c.alt, c.crop, 83, 2336, 1040)}`;
  } else {
    let callout = '';
    if (c.crop && !c.big) {
      const width = 1110, h = c.crop[3] * width / c.crop[2];
      const mid = phoneTop + 14 + (c.crop[1] + c.crop[3] / 2) * ks;
      callout = '\n' + crop(img(c.screen), c.cropAlt, c.crop, 48, Math.max(phoneTop + 90, mid - h / 2), width);
    }
    body = `
<div style="position: absolute; left: ${(W - PW) / 2}px; top: ${phoneTop}px; width: ${PW}px; box-sizing: border-box; padding: 14px 14px 0; border-radius: ${R}px ${R}px 0 0; background: ${RAISED}; box-shadow: 0 0 0 3px ${LINE}">
<div style="border-radius: ${R - 14}px ${R - 14}px 0 0; overflow: hidden; background: ${GROUND}">
<img src="${img(c.screen)}" alt="${c.alt}" style="display: block; width: ${SW}px; height: ${Math.round(2532 * ks)}px">
</div>
</div>${callout}`;
  }
  return `<div style="position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: ${GROUND}; font-family: Figtree, system-ui, sans-serif">
<p style="position: absolute; left: 84px; top: 84px; margin: 0; font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${MUTED}">Sample data</p>
<div style="position: absolute; left: 84px; right: 84px; top: 116px; height: ${hero ? 470 : 684}px; display: flex; flex-direction: column; justify-content: ${hero ? 'flex-end' : 'center'}">
<h1 style="margin: 0; font-family: 'Bricolage Grotesque', Figtree, sans-serif; font-weight: 800; font-size: ${size}px; line-height: 1; letter-spacing: -0.025em; color: ${INK}">${c.h}</h1>
</div>${ribbons}${body}
</div>`;
}

function feature(img) {
  return `<div style="position: relative; width: 1024px; height: 500px; overflow: hidden; background: ${GROUND}; font-family: Figtree, system-ui, sans-serif">
<div style="position: absolute; left: 64px; top: 56px; display: flex; align-items: center; gap: 18px">
<img src="${img('mark')}" alt="" style="width: 64px; height: 64px; border-radius: 14px">
<span style="font-family: 'Bricolage Grotesque', Figtree, sans-serif; font-weight: 800; font-size: 40px; letter-spacing: -0.02em; color: ${INK}">symetric</span>
</div>
<h1 style="position: absolute; left: 64px; top: 150px; width: 760px; margin: 0; font-family: 'Bricolage Grotesque', Figtree, sans-serif; font-weight: 800; font-size: 68px; line-height: 0.98; letter-spacing: -0.035em; color: ${INK}">Three check-ins a day<br>show what one can’t.</h1>
<img src="${img('ribbonsFeature')}" alt="The sample’s 90 days drawn as five stacked ribbons" style="position: absolute; left: 0; top: 318px; width: 1024px; height: 150px">
<p style="position: absolute; left: 64px; top: 466px; margin: 0; font-size: 12px; line-height: 16px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${MUTED}">Sample data, 90 days of made-up check-ins</p>
</div>`;
}

function dc(title, body, w, h) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
${FONTS}
<style>
body{margin:0}
</style>
</helmet>
${body}
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${w},"height":${h}}}'>
class Component extends DCLogic {
renderVals() {
return {};
}
}
</script>
</body>
</html>
`;
}

const blob = k => '/_blob/' + BLOB[k];
const boards = {}, order = [];
CARDS.forEach((c, i) => {
  const file = c.file + '.dc.html';
  fs.writeFileSync(path.join(PROJECT, file), dc(c.title, card(c, i, blob), W, H));
  boards[file] = { x: i * (W + 80), y: 0, w: W, h: H, title: c.title };
  order.push(file);
});
fs.writeFileSync(path.join(PROJECT, 'Feature.dc.html'), dc('Play feature graphic', feature(blob), 1024, 500));
boards['Feature.dc.html'] = { x: 0, y: H + 420, w: 1024, h: 500, title: 'Google Play feature graphic, 1024 x 500' };
order.push('Feature.dc.html');

const canvas = {
  v: 3,
  createdOnFiles: { v: 1, at: new Date().toISOString() },
  title: 'Symetric store screenshots, 2.0',
  launch: { view: 'canvas' },
  pages: [],
  boards,
  order,
  notes: {
    t1: { x: 0, y: -330, text: 'App Store and Google Play screenshots, 1206 x 2622', kind: 'title1', maxW: 8 * W + 7 * 80 },
    t2: { x: 0, y: H + 120, text: 'Google Play feature graphic', kind: 'title1', maxW: 2400 },
  },
  designSystems: [],
};
fs.writeFileSync(path.join(PROJECT, 'canvas.json'), JSON.stringify(canvas, null, 1));

// Local preview: the same markup, pictures from disk, every card at quarter size.
const local = k => 'assets/' + LOCAL[k];
const cards = CARDS.map((c, i) => `<div style="width:${W}px;height:${H}px;flex:none">${card(c, i, local)}</div>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview.html'), `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>body{margin:0;background:#2a2a2a}</style></head><body>
<div style="zoom:0.2;display:flex;gap:80px;padding:60px">${cards}</div>
<div style="zoom:0.1;display:flex;gap:80px;padding:60px 120px">${cards}</div><div style="zoom:0.6;padding:20px 20px 40px">${feature(local)}</div></body></html>`);
// One card at full size, for a close look: preview-<n>.html
CARDS.forEach((c, i) => fs.writeFileSync(path.join(__dirname, `preview-${i + 1}.html`), `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>body{margin:0;background:#2a2a2a}</style></head><body><div style="zoom:0.5">${card(c, i, local)}</div></body></html>`));
// Direction B: the first three cards in the light theme (Shoreline), with
// headlines about what the person gets. Same layout, colours swapped.
Object.assign(BLOB, { l1: 'f88c131e2ba9b34c7ecb40ad1eea99da', l2: '09ff19e77ca2f31deaef0d788fa451d4', l3: '9bdd3111a06cbf43a170e9e207092e46', ribbonsLight: '549f85d2ecd069d0cd01176c346c8811' });
Object.assign(LOCAL, { l1: 'l1-insights.png', l2: 'l2-report.png', l3: 'l3-checkin.png', ribbonsLight: 'ribbons-light.svg' });
const LIGHT = [
  { ...CARDS[0], file: 'L1Within', title: 'B1 Within the day', h: 'Worse in the<br>mornings?<br>Show it.', screen: 'l1' },
  { ...CARDS[1], file: 'L2Report', title: 'B2 The report', h: 'Walk in with<br>one clear page.', screen: 'l2' },
  { ...CARDS[2], file: 'L3CheckIn', title: 'B3 The check-in', h: 'Twenty seconds,<br>then you’re done.', screen: 'l3' },
];
const SWAP = [[GROUND, '#EEF3F0'], [INK, '#0A2125'], [MUTED, '#3E5A5D'], [RAISED, '#123A40'], [LINE, '#D2DDD9'], [STRONG, '#6F8A8C'], ['rgba(0,0,0,0.6)', 'rgba(10,33,37,0.22)']];
function lightCard(c, i, img) {
  let html = card(c, i, k => img(k === 'ribbons' ? 'ribbonsLight' : k));
  for (const [a, b] of SWAP) html = html.split(a).join(b);
  return html;
}
const LIGHT_Y = H + 420 + 500 + 420;
LIGHT.forEach((c, i) => {
  const file = c.file + '.dc.html';
  fs.writeFileSync(path.join(PROJECT, file), dc(c.title, lightCard(c, i, blob), W, H));
  boards[file] = { x: i * (W + 80), y: LIGHT_Y, w: W, h: H, title: c.title };
  order.push(file);
});
canvas.notes.t3 = { x: 0, y: LIGHT_Y - 300, text: 'Direction B: light theme, headlines about what you get (first three cards)', kind: 'title1', maxW: 3 * W + 160 };
fs.writeFileSync(path.join(PROJECT, 'canvas.json'), JSON.stringify(canvas, null, 1));
fs.writeFileSync(path.join(__dirname, 'preview-light.html'), `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>body{margin:0;background:#2a2a2a}</style></head><body>
<div style="zoom:0.3;display:flex;gap:80px;padding:60px">${CARDS.slice(0, 3).map((c, i) => `<div style="flex:none">${card(c, i, local)}</div>`).join('')}${LIGHT.map((c, i) => `<div style="flex:none">${lightCard(c, i, local)}</div>`).join('')}</div></body></html>`);
console.log('wrote', order.length, 'artboards');
