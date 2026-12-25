// Draws the store mock-up pictures from the sample dataset. Shapes only (no text): labels are set in the artboards.
const fs = require('fs');
const path = require('path');
const [, , marketingData, tablesPath, outDir] = process.argv;
const ninety = JSON.parse(fs.readFileSync(path.join(marketingData, 'ninety-days.json'), 'utf8'));
const evidence = JSON.parse(fs.readFileSync(path.join(marketingData, 'evidence.json'), 'utf8'));
const tables = JSON.parse(fs.readFileSync(tablesPath, 'utf8')).tables;
fs.mkdirSync(outDir, { recursive: true });

const GROUND = '#071518', RAISED = '#142C31', LINE_STRONG = '#557A80', INK = '#E7F2EF', MUTED = '#9FB9B6';
const COL = ['#A090FF', '#A2D66E', '#F5A23A', '#62D4CB', '#EAC65C']; // mood, energy, anxiety, concentration, sensory
const BODY = '#B07E57';
const f = (n) => n.toFixed(1);

function smooth(p) {
  let d = '';
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
    d += ` C${f(b[0] + (c[0] - a[0]) / 6)},${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)},${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])},${f(c[1])}`;
  }
  return d;
}
function segments(rows) {
  const segs = []; let cur = [];
  rows.forEach((r, i) => { if (!r) { if (cur.length) segs.push(cur); cur = []; } else cur.push(i); });
  if (cur.length) segs.push(cur);
  return segs;
}
function band(top, bot, fill, stroke, sw) {
  const rb = bot.slice().reverse();
  return `<path d="M${f(top[0][0])},${f(top[0][1])}${smooth(top)} L${f(rb[0][0])},${f(rb[0][1])}${smooth(rb)}Z" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`;
}
// a lone day between two missed days still shows, as a short piece half a day wide
function xsFor(seg, x, step) {
  if (seg.length > 1) return seg.map((i) => [x(i)]);
  return [[x(seg[0]) - step * 0.25], [x(seg[0]) + step * 0.25]];
}

// 1. Stacked ribbons, 90 days, as one wide picture
function ribbons(W, H, padX, padY, sw) {
  const rows = ninety.smooth, n = rows.length;
  const step = (W - 2 * padX) / (n - 1), x = (i) => padX + i * step;
  let maxT = 0; rows.forEach((r) => { if (r) maxT = Math.max(maxT, r.reduce((a, b) => a + b, 0)); });
  const sc = (H - 2 * padY) / maxT;
  let out = '';
  segments(rows).forEach((seg) => {
    const xs = xsFor(seg, x, step);
    const idx = seg.length > 1 ? seg : [seg[0], seg[0]];
    let base = idx.map((i) => H / 2 - rows[i].reduce((a, b) => a + b, 0) * sc / 2);
    COL.forEach((c, di) => {
      const top = idx.map((i, j) => [xs[j][0], base[j]]);
      const bot = idx.map((i, j) => [xs[j][0], base[j] + rows[i][di] * sc]);
      out += band(top, bot, c, GROUND, sw);
      base = bot.map((p) => p[1]);
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`;
}
fs.writeFileSync(path.join(outDir, 'ribbons-wide.svg'), ribbons(4516, 520, 30, 10, 3));
fs.writeFileSync(path.join(outDir, 'ribbons-card.svg'), ribbons(1200, 300, 8, 6, 1.4));

// 2. Ribbon lanes: one ribbon per measurement, thicker when higher; a missed day is a break and a column
function lanes(W, laneH, gap, theme) {
  const rows = ninety.smooth, n = rows.length, H = COL.length * laneH + (COL.length - 1) * gap;
  const step = W / (n - 1), x = (i) => i * step;
  const cols = theme === 'paper' ? ['#3E3986', '#51782C', '#834F01', '#187872', '#826B1A'] : COL;
  const colFill = theme === 'paper' ? '#E2EBE7' : RAISED;
  let out = '';
  rows.forEach((r, i) => { if (!r) out += `<rect x="${f(x(i) - step / 2)}" y="0" width="${f(step)}" height="${H}" fill="${colFill}"/>`; });
  segments(rows).forEach((seg) => {
    const idx = seg.length > 1 ? seg : [seg[0], seg[0]];
    const xs = xsFor(seg, x, step);
    cols.forEach((c, di) => {
      const mid = di * (laneH + gap) + laneH / 2;
      const half = (i) => (rows[i][di] / 10) * (laneH / 2);
      const top = idx.map((i, j) => [xs[j][0], mid - half(i)]);
      const bot = idx.map((i, j) => [xs[j][0], mid + half(i)]);
      out += band(top, bot, c, 'none', 0);
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`;
}
fs.writeFileSync(path.join(outDir, 'lanes-dark.svg'), lanes(900, 96, 30, 'dark'));
fs.writeFileSync(path.join(outDir, 'lanes-paper.svg'), lanes(900, 70, 22, 'paper'));
fs.writeFileSync(path.join(outDir, 'lanes-paper-tall.svg'), lanes(500, 96, 30, 'paper'));
fs.writeFileSync(path.join(outDir, 'ribbons-tall.svg'), ribbons(860, 500, 6, 6, 1.2));
(function () {
  const days = evidence.dizziness.days, step = 20, H = 840, y = (v) => H - 30 - (v - 1) * ((H - 60) / 9);
  let out = '';
  days.forEach((d, i) => {
    const cx = 10 + i * step;
    out += `<line x1="${cx}" y1="${f(y(d.morning))}" x2="${cx}" y2="${f(y(d.evening))}" stroke="${BODY}" stroke-width="6" stroke-linecap="round"/>`;
    out += `<circle cx="${cx}" cy="${f(y(d.morning))}" r="8" fill="${BODY}"/>`;
    out += `<circle cx="${cx}" cy="${f(y(d.evening))}" r="6" fill="${GROUND}" stroke="${BODY}" stroke-width="3.5"/>`;
  });
  fs.writeFileSync(path.join(outDir, 'dizziness-tall.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${20 + (days.length - 1) * step}" height="${H}" viewBox="0 0 ${20 + (days.length - 1) * step} ${H}">${out}</svg>`);
  const d = evidence.painAnxiety.days, W = 800, PH = 520, x = (i) => 12 + i * ((W - 24) / (d.length - 1)), py = (v) => PH - 16 - (v - 1) * ((PH - 32) / 9);
  const line = (k, c) => `<path d="M${f(x(0))},${f(py(d[0][k]))}${smooth(d.map((r, i) => [x(i), py(r[k])]))}" fill="none" stroke="${c}" stroke-width="10" stroke-linecap="round"/>`;
  fs.writeFileSync(path.join(outDir, 'pair-tall.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${PH}" viewBox="0 0 ${W} ${PH}">${line('anxiety', '#F5A23A')}${line('pain', BODY)}</svg>`);
})();

// 3. Ninety days as ninety squares: a day with no check-in stays empty
(function () {
  const cell = 60, gap = 14, cols = 10, missed = new Set(ninety.missed);
  let out = '';
  for (let i = 0; i < 90; i++) {
    const cx = (i % cols) * (cell + gap), cy = Math.floor(i / cols) * (cell + gap);
    out += missed.has(i)
      ? `<rect x="${cx + 2}" y="${cy + 2}" width="${cell - 4}" height="${cell - 4}" rx="15" fill="none" stroke="${LINE_STRONG}" stroke-width="4"/>`
      : `<rect x="${cx}" y="${cy}" width="${cell}" height="${cell}" rx="15" fill="${INK}"/>`;
  }
  const W = cols * cell + (cols - 1) * gap, H = 9 * cell + 8 * gap;
  fs.writeFileSync(path.join(outDir, 'days-90.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`);
  console.log('days', 90 - missed.size, 'with a check-in,', missed.size, 'without');
})();

// 4. Sensory overwhelm by day: 13 weeks down, Sunday to Saturday across, dot size is that day's average
(function () {
  const byDate = {};
  tables.check_ins.forEach((c) => {
    if (c.status !== 'completed' || c.sensory_sensitivity == null) return;
    (byDate[c.scheduled_date] = byDate[c.scheduled_date] || []).push(c.sensory_sensitivity);
  });
  const cell = 84; let out = ''; const wd = [[], [], [], [], [], [], []];
  ninety.dates.forEach((d, i) => {
    const col = i % 7, row = Math.floor(i / 7); // 16 Aug 2026 is a Sunday
    const cx = col * cell + cell / 2, cy = row * cell + cell / 2, v = byDate[d];
    if (!v) { out += `<circle cx="${cx}" cy="${cy}" r="5" fill="none" stroke="${LINE_STRONG}" stroke-width="3"/>`; return; }
    const m = v.reduce((a, b) => a + b, 0) / v.length; wd[col].push(m);
    out += `<circle cx="${cx}" cy="${cy}" r="${f(4 + m * 4.2)}" fill="#EAC65C"/>`;
  });
  fs.writeFileSync(path.join(outDir, 'weekdays.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${7 * cell}" height="${13 * cell}" viewBox="0 0 ${7 * cell} ${13 * cell}">${out}</svg>`);
  console.log('sensory weekday means Sun..Sat', wd.map((a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2)).join(' '), 'days per weekday', wd.map((a) => a.length).join(' '));
})();

// 5. Dizziness, morning to evening, one stroke per day with both readings
(function () {
  const days = evidence.dizziness.days, step = 20, H = 420, y = (v) => H - 20 - (v - 1) * ((H - 40) / 9);
  let out = '';
  days.forEach((d, i) => {
    const cx = 10 + i * step;
    out += `<line x1="${cx}" y1="${f(y(d.morning))}" x2="${cx}" y2="${f(y(d.evening))}" stroke="${BODY}" stroke-width="5" stroke-linecap="round"/>`;
    out += `<circle cx="${cx}" cy="${f(y(d.morning))}" r="7" fill="${BODY}"/>`;
    out += `<circle cx="${cx}" cy="${f(y(d.evening))}" r="5" fill="${GROUND}" stroke="${BODY}" stroke-width="3"/>`;
  });
  const W = 20 + (days.length - 1) * step;
  fs.writeFileSync(path.join(outDir, 'dizziness.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out}</svg>`);
  const mm = days.reduce((a, d) => a + d.morning, 0) / days.length, em = days.reduce((a, d) => a + d.evening, 0) / days.length;
  console.log('dizziness days', days.length, 'held', days.filter((d) => d.held).length, 'morning mean', mm.toFixed(1), 'evening mean', em.toFixed(1));
})();

// 6. Anxiety and widespread pain, the 19 compared days, as two lines
(function () {
  const d = evidence.painAnxiety.days; console.log('painAnxiety sample', JSON.stringify(d.slice(0, 3)), d.length);
  const keys = Object.keys(d[0]).filter((k) => typeof d[0][k] === 'number');
  console.log('keys', keys);
  const W = 800, H = 300, x = (i) => 12 + i * ((W - 24) / (d.length - 1)), y = (v) => H - 16 - (v - 1) * ((H - 32) / 9);
  const line = (k, c) => `<path d="M${f(x(0))},${f(y(d[0][k]))}${smooth(d.map((r, i) => [x(i), y(r[k])]))}" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/>`;
  if (keys.length >= 2) fs.writeFileSync(path.join(outDir, 'pair.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${line(keys[0], '#F5A23A')}${line(keys[1], BODY)}</svg>`);
})();

console.log('sleep', JSON.stringify(evidence.sleep.summary));
console.log('totals', JSON.stringify(ninety.totals), ninety.from, ninety.to);
console.log('markers', tables.intervention_markers.map((m) => m.marker_date + ' ' + m.marker_type + ' ' + m.label).join(' | '));
console.log('clusters', tables.detected_clusters.map((c) => c.start_date + '>' + c.end_date + ' ' + c.domains_involved.join('+') + ' ' + c.direction + ' ' + c.data_quality).join(' | '));
console.log('questions', tables.prepare_questions.map((q) => q.question_text).join(' | '));
console.log('baselines', tables.baselines.filter((b) => b.is_current).map((b) => b.domain + ':' + b.baseline_score).join(' '));
for (const fn of fs.readdirSync(outDir)) console.log(fn, fs.statSync(path.join(outDir, fn)).size);
