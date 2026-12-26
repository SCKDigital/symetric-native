// Store screenshot variations: the agreed seven messages in the current layout
// (Base), then three directions: A in motion, B call and response, C numbers first.
//   node variations.cjs   -> canvas/project/*.dc.html, canvas.json, preview-var.html
const fs = require('fs');
const path = require('path');
const PROJECT = path.join(__dirname, 'canvas', 'project');
fs.mkdirSync(PROJECT, { recursive: true });

const W = 1206, H = 2622;
const INK = '#E7F2EF', MUTED = '#9FB9B6', GROUND = '#071518', RAISED = '#142C31', LINE = '#1F3B41', STRONG = '#557A80', LEMON = '#F4EDB8';
const FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Figtree:wght@400;500;600;700&display=swap">';
const DISPLAY = "font-family: 'Bricolage Grotesque', Figtree, sans-serif; font-weight: 800";

const BLOB = {
  ribbons: '70c64409e9218d279a52b0f393ff62d9', paper: '6c1b6e94e8874b0acb75d1cbe7e1708c', mark: 'f7049e8290cf21df3d164678b16e1e87',
  s1: 'ea8e174c85fc4cbe6b433ad6b4646c4b', s2: 'f2b12782bed97960ac953ed72ad861f3', s3: 'a56c13d84feff0ab0d2de7314ec4b2be',
  s7: '81cffd4e5172802feca031fa21a470fa', s9: '35227531fdf30a5209d2adbdcd71655b', s10: '9afda8247dfd60996bc4d1585bbb3572',
};
const LOCAL = {
  ribbons: 'assets/ribbons-pan4.svg', paper: 'assets/report-page-store2.webp', mark: 'assets/symetric-mark.svg',
  s1: 'sshots/n1-insights.png', s2: 'assets/s2-report.png', s3: 'assets/s3-checkin.png',
  s7: 'assets/s7-yourdata.png', s9: 'sshots/n3-record.png', s10: 'sshots/n5-settings.png',
};
const RIBBON_ALT = 'The sample’s 90 days drawn as five stacked ribbons: Mood, Energy, Anxiety, Concentration and Sensory overwhelm. Gaps are days with no check-in.';
const PAPER_ALT = 'Page 1 of the sample report: three numbered findings, each with its count, then things to discuss and changes this period';

// The seven messages. crop is the piece of the capture (1170 x 2532) that proves the line.
const M = [
  { key: 'appointment', kind: 'paper', screen: 's2', crop: [40, 440, 1090, 200], alt: 'The Share PDF button on the Your report screen' },
  { key: 'mornings', screen: 's1', crop: [30, 750, 1110, 370], alt: 'Insights: Your Brain fog tends to be higher first thing than by evening, holding true on 58 of 60 days. Clear.' },
  { key: 'miss', screen: 's9', crop: [62, 56, 1046, 1150], alt: 'Your record: five measures over 90 days with a missed week showing as a gap, 21 days with no check-in, and the patterns still found' },
  { key: 'seconds', screen: 's3', crop: [90, 500, 990, 770], alt: 'Mind check-in: How much energy do you have right now? Numbers 1 to 10, with 5 selected.' },
  { key: 'choose', screen: 's10', crop: [62, 488, 1046, 870], alt: 'Your tracking setup: Mind tracking, 5 of 8 active, with the chosen measures highlighted' },
  { key: 'noai', screen: 's7', crop: [62, 36, 1046, 300], alt: 'No AI. No AI summaries, no AI chatbot, and no AI reading your record. Patterns are calculated on this phone.' },
  { key: 'pay', kind: 'mark' },
];

const label = (color = MUTED) => `<p style="position: absolute; left: 84px; top: 84px; margin: 0; font-size: 26px; line-height: 32px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: ${color}">Sample data</p>`;
const frame = (inner, bg = GROUND) => `<div style="position: relative; width: ${W}px; height: ${H}px; overflow: hidden; background: ${bg}; font-family: Figtree, system-ui, sans-serif">${inner}\n</div>`;

function phone(img, m, { left, top, width, rotate = 0 }) {
  const sw = width - 28, r = Math.round(width * 0.117);
  return `<div style="position: absolute; left: ${left}px; top: ${top}px; width: ${width}px; box-sizing: border-box; padding: 14px; border-radius: ${r}px; background: ${RAISED}; box-shadow: 0 0 0 3px ${LINE}${rotate ? `; transform: rotate(${rotate}deg); transform-origin: 50% 30%` : ''}">
<div style="border-radius: ${r - 14}px; overflow: hidden; background: ${GROUND}">
<img src="${img(m.screen)}" alt="${m.alt}" style="display: block; width: ${sw}px; height: ${Math.round(2532 * sw / 1170)}px">
</div>
</div>`;
}
function cropBox(img, m, { left, top, width, radius = 44, border = STRONG, shadow = true, rotate = 0 }) {
  const [x, y, w, h] = m.crop, k = width / w;
  return `<div style="position: absolute; left: ${left}px; top: ${Math.round(top)}px; width: ${width}px; height: ${Math.round(h * k)}px; overflow: hidden; border-radius: ${radius}px; background: ${GROUND}; box-shadow: 0 0 0 3px ${border}${shadow ? ', 0 36px 70px rgba(0,0,0,0.6)' : ''}${rotate ? `; transform: rotate(${rotate}deg)` : ''}">
<img src="${img(m.screen)}" alt="${m.alt}" style="position: absolute; left: ${Math.round(-x * k)}px; top: ${Math.round(-y * k)}px; width: ${Math.round(1170 * k)}px; height: ${Math.round(2532 * k)}px; max-width: none">
</div>`;
}
const paper = (img, { left, top, width, rotate = 0, shadow = '0 36px 70px rgba(0,0,0,0.6)' }) =>
  `<img src="${img('paper')}" alt="${PAPER_ALT}" style="position: absolute; left: ${left}px; top: ${top}px; width: ${width}px; height: ${Math.round(width * 2942 / 2080)}px; border-radius: 10px; box-shadow: ${shadow}${rotate ? `; transform: rotate(${rotate}deg)` : ''}">`;
const band = (img, { left, top, width, height }) =>
  `<div style="position: absolute; left: 0; top: ${top}px; width: ${W}px; height: ${height}px; overflow: hidden">
<img src="${img('ribbons')}" alt="${RIBBON_ALT}" style="position: absolute; left: ${left}px; top: 0; width: ${width}px; height: ${height}px; max-width: none">
</div>`;
const mark = (img, { left, top, size }) => `<img src="${img('mark')}" alt="The symetric mark" style="position: absolute; left: ${left}px; top: ${top}px; width: ${size}px; height: ${size}px; border-radius: ${Math.round(size * 0.22)}px">`;
const h1 = (html, { top, height, size = 132, color = INK, justify = 'center' }) =>
  `<div style="position: absolute; left: 84px; right: 84px; top: ${top}px; height: ${height}px; display: flex; flex-direction: column; justify-content: ${justify}">
<h1 style="margin: 0; ${DISPLAY}; font-size: ${size}px; line-height: 1; letter-spacing: -0.025em; color: ${color}">${html}</h1>
</div>`;

// ---------- Base: the agreed seven in the current layout ----------
const BASE_H = ['Make every<br>appointment<br>count.', 'Worse in the<br>mornings?<br>Show it.', 'Miss a week.<br>Nothing breaks.', 'Twenty seconds,<br>then you’re done.', 'Track only<br>what you choose.', 'No AI.<br>Calculated on<br>your phone.', 'Pay once.<br>No subscription.'];
function base(m, i, img) {
  let body;
  if (m.kind === 'paper') body = paper(img, { left: 83, top: 800, width: 1040 }) + '\n' + cropBox(img, m, { left: 83, top: 2336, width: 1040 });
  else if (m.kind === 'mark') body = mark(img, { left: 403, top: 980, size: 400 }) + '\n' + band(img, { left: 0, top: 1760, width: 4 * W, height: 300 });
  else if (m.key === 'mornings') {
    const top = 800, ks = 772 / 1170, hh = m.crop[3] * 1110 / m.crop[2];
    body = phone(img, m, { left: 203, top, width: 800 }) + '\n' + cropBox(img, m, { left: 48, top: top + 14 + (m.crop[1] + m.crop[3] / 2) * ks - hh / 2, width: 1110 });
  } else body = phone(img, m, { left: 73, top: 800, width: 1060 });
  return frame(`\n${label()}\n${h1(BASE_H[i], { top: 116, height: 684 })}\n${body}`);
}

// ---------- A: in motion. One ribbon runs uphill through all seven; phones lean ----------
const TAN = Math.tan(7 * Math.PI / 180);
function dirA(m, i, img) {
  const PAN = 4824 * 1.75, PH = 525;
  const ribbon = `<div style="position: absolute; left: ${-i * W}px; top: 1900px; width: ${PAN}px; height: ${PH}px; transform: rotate(-7deg); transform-origin: 0 50%">
<img src="${img('ribbons')}" alt="${RIBBON_ALT}" style="display: block; width: ${PAN}px; height: ${PH}px; max-width: none">
</div>`;
  const lean = i % 2 ? 5 : -5;
  let body;
  if (m.kind === 'paper') body = paper(img, { left: 113, top: 860, width: 980, rotate: -4 }) + '\n' + cropBox(img, m, { left: 163, top: 2340, width: 880, rotate: 2 });
  else if (m.kind === 'mark') body = mark(img, { left: 383, top: 1500, size: 440 });
  else body = phone(img, m, { left: 173, top: 900, width: 860, rotate: lean });
  return frame(`\n${ribbon}\n${label()}\n${h1(BASE_H[i], { top: 116, height: 684 })}\n${body}`);
}

// ---------- B: call and response. A small line sets it up, a huge one answers; lemon and dark alternate ----------
const B_TEXT = [
  ['A short appointment.', 'One clear<br>page.'], ['Mornings are worse.', 'Now it<br>shows.'], ['Missed a week?', 'Nothing<br>breaks.'],
  ['Three times a day.', 'Twenty<br>seconds.'], ['No diagnosis yet?', 'Track what<br>you feel.'], ['Your record.', 'No AI<br>reads it.'], ['Pay once.', 'No sub&shy;scription.'],
];
function dirB(m, i, img) {
  const light = i % 2 === 0, bg = light ? LEMON : GROUND, ink = light ? GROUND : INK, soft = light ? '#3E4A3A' : MUTED;
  const [call, answer] = B_TEXT[i];
  const text = `<p style="position: absolute; left: 84px; top: 190px; margin: 0; font-size: 68px; line-height: 1.1; font-weight: 600; color: ${soft}">${call}</p>
<h1 style="position: absolute; left: 84px; right: 60px; top: 300px; margin: 0; ${DISPLAY}; font-size: ${i === 6 ? 168 : 196}px; line-height: 0.94; letter-spacing: -0.03em; color: ${ink}; hyphens: manual">${answer}</h1>`;
  let body;
  if (m.kind === 'paper') body = paper(img, { left: 84, top: 900, width: 1260, shadow: `0 0 0 3px ${GROUND}` });
  else if (m.kind === 'mark') body = mark(img, { left: 84, top: 1000, size: 520 }) + '\n' + band(img, { left: -W, top: 1800, width: 4 * W * 1.6, height: 480 });
  else body = cropBox(img, m, { left: 84, top: 900, width: 1122, radius: 64, border: light ? GROUND : STRONG, shadow: false });
  return frame(`\n${label(soft)}\n${text}\n${body}`, bg);
}

// ---------- C: numbers first. One figure from the screen, very large, then the phone ----------
const C_TEXT = [
  ['1', 'clear page for<br>your appointment.'], ['58', 'of 60 days,<br>foggier first thing.'], ['0', 'streaks to break.<br>Miss a week,<br>nothing breaks.'],
  ['20', 'seconds<br>a check-in.'], ['5', 'of 8 measures.<br>Track only what<br>you choose.'], ['0', 'AI reading<br>your record.'], ['1', 'payment.<br>No subscription.'],
];
function dirC(m, i, img) {
  const [num, cap] = C_TEXT[i];
  const text = `<p style="position: absolute; left: 70px; top: 120px; margin: 0; ${DISPLAY}; font-size: 640px; line-height: 0.8; letter-spacing: -0.04em; color: ${LEMON}">${num}</p>
<h1 style="position: absolute; left: 84px; right: 84px; top: 700px; margin: 0; ${DISPLAY}; font-size: 104px; line-height: 1; letter-spacing: -0.025em; color: ${INK}">${cap}</h1>`;
  const top = 1120;
  let body;
  if (m.kind === 'paper') body = paper(img, { left: 83, top, width: 1040 });
  else if (m.kind === 'mark') body = mark(img, { left: 84, top: 1180, size: 360 }) + '\n' + band(img, { left: -2 * W, top: 1760, width: 4 * W, height: 300 });
  else body = phone(img, m, { left: 73, top, width: 1060 });
  return frame(`\n${label()}\n${text}\n${body}`);
}

// ---------- Final: A's layout (one ribbon through all seven, leaning phones) with B's wording ----------
function dirFinal(m, i, img) {
  const PAN = 4824 * 1.75, PH = 525;
  const [call, answer] = B_TEXT[i];
  const big = i === 6 ? 'No<br>subscription.' : answer;
  const ribbon = `<div style="position: absolute; left: ${-i * W}px; top: 1900px; width: ${PAN}px; height: ${PH}px; transform: rotate(-7deg); transform-origin: 0 50%">
<img src="${img('ribbons')}" alt="${RIBBON_ALT}" style="display: block; width: ${PAN}px; height: ${PH}px; max-width: none">
</div>`;
  const text = `<p style="position: absolute; left: 84px; top: 196px; margin: 0; font-size: 68px; line-height: 1.1; font-weight: 600; color: ${MUTED}">${call}</p>
<h1 style="position: absolute; left: 84px; right: 60px; top: 300px; margin: 0; ${DISPLAY}; font-size: ${i === 6 ? 160 : 184}px; line-height: 0.94; letter-spacing: -0.03em; color: ${INK}">${big}</h1>`;
  const lean = i % 2 ? 5 : -5;
  let body;
  if (m.kind === 'paper') body = paper(img, { left: 113, top: 800, width: 980, rotate: -4 }) + '\n' + cropBox(img, m, { left: 163, top: 2290, width: 880, rotate: 2 });
  else if (m.kind === 'mark') body = mark(img, { left: 383, top: 1420, size: 440 }) + `\n<p style="position: absolute; left: 0; width: ${W}px; top: 1940px; margin: 0; text-align: center; ${DISPLAY}; font-size: 104px; line-height: 1; letter-spacing: -0.02em; color: ${INK}">symetric.app</p>`;
  else body = phone(img, m, { left: 173, top: 820, width: 860, rotate: lean });
  return frame(`\n${ribbon}\n${label()}\n${text}\n${body}`);
}

function dc(title, body) {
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
<script type="text/x-dc" data-dc-script data-props='{"$preview":{"width":${W},"height":${H}}}'>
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

const NAMES = ['Appointment', 'Mornings', 'Miss a week', 'Seconds', 'Choose', 'No AI', 'Pay once'];
const ROWS = [
  { id: 'Final', fn: dirFinal, note: 'Chosen: A layout with B wording' },
  { id: 'A', fn: dirA, note: 'A. In motion: one ribbon runs through all seven, phones lean' },
  { id: 'B', fn: dirB, note: 'B. Call and response: a small line sets it up, a huge one answers' },
  { id: 'C', fn: dirC, note: 'C. Numbers first: one figure from the screen, then the proof' },
];
const blob = k => '/_blob/' + BLOB[k], local = k => LOCAL[k];
const ROW_H = H + 560;
const boards = {}, order = [], notes = {};
ROWS.forEach((row, r) => {
  notes['v' + r] = { kind: 'title1', maxW: 8000, text: row.note, w: 240, x: 0, y: r * ROW_H - 330 };
  M.forEach((m, i) => {
    const file = `${row.id}${i + 1}.dc.html`;
    fs.writeFileSync(path.join(PROJECT, file), dc(`${row.id} ${i + 1} ${NAMES[i]}`, row.fn(m, i, blob)));
    boards[file] = { h: H, title: `${row.id} ${i + 1} ${NAMES[i]}`, w: W, x: i * (W + 80), y: r * ROW_H };
    order.push(file);
  });
});
// The earlier set and the feature graphic stay on the canvas, below.
const OLD = [['Main', '1 Within the day'], ['S2Report', '2 The report'], ['S3CheckIn', '3 The check-in'], ['S7NoAI', '4 No AI'], ['S4OneRecord', '5 Mind and body'], ['S5Confidence', '6 How sure'], ['S6Comfort', '7 Rough days'], ['S8YourData', '8 Yours to take']];
const OLD_Y = ROWS.length * ROW_H;
notes.t1 = { kind: 'title1', maxW: 8000, text: 'Earlier set, kept for comparison', w: 240, x: 0, y: OLD_Y - 330 };
OLD.forEach(([f, title], i) => { boards[f + '.dc.html'] = { h: H, title, w: W, x: i * (W + 80), y: OLD_Y }; order.push(f + '.dc.html'); });
notes.t2 = { kind: 'title1', maxW: 2400, text: 'Google Play feature graphic', w: 240, x: 0, y: OLD_Y + ROW_H - 330 };
boards['Feature.dc.html'] = { h: 500, title: 'Google Play feature graphic, 1024 x 500', w: 1024, x: 0, y: OLD_Y + ROW_H };
order.push('Feature.dc.html');

const sortKeys = v => Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, sortKeys(v[k])])) : v;
const canvas = { v: 3, ...sortKeys({ attachments: {}, boards, createdOnFiles: { at: '2026-12-26T00:25:05.631Z', v: 1 }, designSystems: [], launch: { view: 'canvas' }, notes, order, pages: [], title: 'Symetric store screenshots, 2.0' }) };
fs.writeFileSync(path.join(PROJECT, 'canvas.var.json'), JSON.stringify(canvas, null, 2) + '\n');

const rowsHtml = ROWS.map(row => `<div style="color:#fff;font:600 90px sans-serif;margin:60px 0 30px">${row.note}</div><div style="display:flex;gap:80px">${M.map((m, i) => `<div style="flex:none">${row.fn(m, i, local)}</div>`).join('')}</div>`).join('');
fs.writeFileSync(path.join(__dirname, 'preview-var.html'), `<!doctype html><html><head><meta charset="utf-8">${FONTS}<style>body{margin:0;background:#2a2a2a}</style></head><body><div style="zoom:0.2;padding:40px">${rowsHtml}</div></body></html>`);
console.log('wrote', order.length, 'boards');
