// "Mineral Quiet": Tidepool data through a warm pigment filter on a warm slate ground with bone/lemon chrome.
// Searches filter strength so every domain keeps its hue (<=15 deg shift) and floors pass with most room.
const fs = require('fs');
const dir = __dirname; fs.mkdirSync(dir + '/out', { recursive: true });
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
const Wn = [0.95047, 1, 1.08883];
const labLin = ([r, g, b]) => { let x = (r * .4124 + g * .3576 + b * .1805) / Wn[0], y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / Wn[2]; const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;[x, y, z] = [f(x), f(y), f(z)]; return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const lab = h => labLin(rgb(h).map(lin));
function hexFromLab([L, a, b]) { const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200; const fi = t => t ** 3 > .008856 ? t ** 3 : (t - 16 / 116) / 7.787; const x = fi(fx) * Wn[0], y = fi(fy), z = fi(fz) * Wn[2];
  return '#' + [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.2040 * y + 1.0570 * z].map(v => { v = Math.min(1, Math.max(0, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, '0'); }).join('').toUpperCase(); }
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const Lm = h => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const cr = (a, b) => { const x = Lm(a), y = Lm(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const hue = h => { const [, a, b] = lab(h); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
const hg = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };
const CV = { deut: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]], prot: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] };
const sim = (h, m) => { const c = rgb(h).map(lin); return labLin(m.map(r => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])))); };
const cvdMin = d => Math.min(...Object.values(CV).map(m => { let x = 1e9; for (let i = 0; i < d.length; i++) for (let j = i + 1; j < d.length; j++) { const p = sim(d[i], m), q = sim(d[j], m); x = Math.min(x, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); } return x; }));

const STD = ['#A090FF', '#A2D66E', '#F5A23A', '#62D4CB', '#F47CBC', '#CDB0F5', '#EAC65C', '#5BE4A3', '#74A8E6', '#B07E57'];
const UIW = { ground: '#14120F', surface: '#1E1B17', raised: '#29251F', line: '#3A342C', text: '#E3DACB', muted: '#B0A796' };
const filt = (h, k, pull, wa, wb) => { const [L, a, b] = lab(h); return hexFromLab([L + (68 - L) * pull, a * k + wa, b * k + wb]); };

let best = null;
for (let k = 0.55; k <= 0.72; k += 0.025) for (let pull = 0.15; pull <= 0.45; pull += 0.05) for (let wa = 0; wa <= 8; wa += 1) for (let wb = 4; wb <= 22; wb += 1) {
  const d = STD.map(h => filt(h, k, pull, wa, wb));
  if (Math.max(...STD.map((h, i) => hg(h, d[i]))) > 15) continue;
  if (Math.min(...d.map(c => cr(c, UIW.ground))) < 4.5) continue;
  let mn = 1e9; for (let i = 0; i < 10; i++) for (let j = i + 1; j < 10; j++) mn = Math.min(mn, dE(d[i], d[j]));
  if (mn < 15) continue;
  const warmth = wb + wa * 0.5;                        // how clearly it reads as a warm filter
  const score = mn + 0.6 * warmth + 0.4 * Math.min(cvdMin(d), 8) - 8 * k;   // prefer quieter (lower k)
  if (!best || score > best.score) best = { d, k, pull, wa, wb, mn, score };
}
const D = best.d;
console.log(`filter: chroma ×${best.k.toFixed(3)}, lightness pull ${best.pull.toFixed(2)} → L68, warm shift a+${best.wa} b+${best.wb}`);
console.log('warm data', D.join(' '), '| min ΔE', best.mn.toFixed(1), '| max hue shift', Math.max(...STD.map((h, i) => hg(h, D[i]))).toFixed(0) + '°');

// lemon chrome through the same filter idea: bone-lemon, never brighter than standard lemon
let bc = null;
const [lL, la, lb] = lab('#F4EDB8');
for (let L = 78; L <= 88; L += 1) for (let k = 0.5; k <= 1.0; k += 0.05) for (let w = 0; w <= 10; w += 1) {
  const fill = hexFromLab([L, la * k + w * 0.3, lb * k + w]); if (cr(UIW.ground, fill) < 4.5) continue;
  const [fl, fa, fb] = lab(fill); const link = hexFromLab([fl - 7, fa * 1.15, fb * 1.25]);
  if (cr(link, UIW.ground) < 4.5 || dE(link, UIW.text) < 18) continue;
  const m = Math.min(...D.map(q => Math.min(dE(q, fill), dE(q, link)))); if (m < 15) continue;
  const score = m + 0.5 * w - Math.abs(L - 84) * 0.3;
  if (!bc || score > bc.score) bc = { fill, link, m, score };
}
console.log('bone-lemon', bc.fill, 'link', bc.link, 'nearest data ΔE', bc.m.toFixed(1));

let s = fs.readFileSync(dir + '/validate-palettes.cjs', 'utf8');
const a = s.indexOf('const P = ['), b = s.indexOf('P.unshift(');
const prev = JSON.parse(fs.readFileSync(dir + '/tidepool-lemon.json', 'utf8'));
const asP = p => `{ id: '${p.id}', name: '${p.name}', line: '', ui: ${JSON.stringify(p.ui)}, brand: ${JSON.stringify(p.brand)}, data: ${JSON.stringify(p.data)} }`;
const P = `const P = [
  ${asP(prev[0])},
  ${asP(prev[1])},
  { id: 'tidewarm', name: 'Tidepool Quiet · Mineral', line: '', ui: ${JSON.stringify({ ...UIW })}, brand: { fill: '${bc.fill}', onFill: '#14120F', accent: '${bc.link}', name: 'Bone lemon' }, data: ${JSON.stringify(D)} },
];
P.unshift = () => {};
`;
fs.writeFileSync(dir + '/out/comfort-variants.cjs', s.slice(0, a) + P + s.slice(b));
require('child_process').execSync(`node "${dir}/out/comfort-variants.cjs" "${dir}/out/comfort.json"`, { stdio: 'inherit' });
fs.writeFileSync(dir + '/out/comfort-filter.json', JSON.stringify({ k: best.k, pull: best.pull, wa: best.wa, wb: best.wb, shifts: STD.map((h, i) => Math.round(hg(h, D[i]))) }));
