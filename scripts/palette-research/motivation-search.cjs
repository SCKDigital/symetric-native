// Searches CIELab for a Motivation colour that separates from Irritability (and everything else)
// in BOTH standard Tidepool and its quiet derivative, then a muted coral for quiet mode.
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
const Wn = [0.95047, 1, 1.08883];
const labLin = ([r, g, b]) => { let x = (r * .4124 + g * .3576 + b * .1805) / Wn[0], y = r * .2126 + g * .7152 + b * .0722, z = (r * .0193 + g * .1192 + b * .9505) / Wn[2]; const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;[x, y, z] = [f(x), f(y), f(z)]; return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
const lab = h => labLin(rgb(h).map(lin));
function hexFromLab([L, a, b], strict) { const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200; const fi = t => t ** 3 > .008856 ? t ** 3 : (t - 16 / 116) / 7.787; const x = fi(fx) * Wn[0], y = fi(fy), z = fi(fz) * Wn[2];
  const c = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.2040 * y + 1.0570 * z];
  if (strict && c.some(v => v < -0.001 || v > 1.001)) return null;
  return '#' + c.map(v => { v = Math.min(1, Math.max(0, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, '0'); }).join(''); }
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const Lm = h => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const cr = (a, b) => { const x = Lm(a), y = Lm(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const M = { deut: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]], prot: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]] };
const sim = (h, m) => { const c = rgb(h).map(lin); return labLin(m.map(r => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2])))); };
const dS = (a, b, m) => { const p = sim(a, m), q = sim(b, m); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const quietOf = h => { const [L, a, b] = lab(h); return hexFromLab([L + (70 - L) * 0.3, a * 0.7, b * 0.7]); };

const KEYS = ['mood', 'energy', 'anxiety', 'concentration', 'irritability', 'social_battery', 'sensory_sensitivity', 'motivation', 'sleep', 'body'];
const STD = { mood: '#A090FF', energy: '#A2D66E', anxiety: '#F5A23A', concentration: '#62D4CB', irritability: '#F47CBC', social_battery: '#CDB0F5', sensory_sensitivity: '#EAC65C', motivation: '#D86BE6', sleep: '#74A8E6', body: '#B07E57' };
const G = '#071518', GQ = '#131C1E';
const BRAND = ['#FA7268', '#F9A48E'];
console.log('now: motivation/irritability ΔE', dE(STD.motivation, STD.irritability).toFixed(1), '| quiet', dE(quietOf(STD.motivation), quietOf(STD.irritability)).toFixed(1),
  '| deut', dS(STD.motivation, STD.irritability, M.deut).toFixed(1), '| prot', dS(STD.motivation, STD.irritability, M.prot).toFixed(1));

const others = KEYS.filter(k => k !== 'motivation');
let best = [];
for (let L = 50; L <= 88; L += 2) for (let a = -70; a <= 90; a += 3) for (let b = -90; b <= 90; b += 3) {
  const h = hexFromLab([L, a, b], true); if (!h) continue;
  const hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360, C = Math.hypot(a, b);
  if (C < 30 || C > 72 || L < 62 || L > 84) continue;                                   // must read as a colour, not a grey (that's UNKNOWN_FACTOR)
  if (hue < 50 && C > 35) continue;                       // keep out of red/coral: the brand lives there and red reads as alarm
  if (cr(h, G) < 4.5) continue;
  const q = quietOf(h); if (cr(q, GQ) < 4.5) continue;
  const sd = Math.min(...others.map(k => dE(h, STD[k])), ...BRAND.map(x => dE(h, x)));
  const qd = Math.min(...others.map(k => dE(q, quietOf(STD[k]))));
  const cv = Math.min(...others.map(k => Math.min(dS(h, STD[k], M.deut), dS(h, STD[k], M.prot))));
  const vsIrr = dE(h, STD.irritability); const hueOf=x=>{const[l,a2,b2]=lab(x);return (Math.atan2(b2,a2)*180/Math.PI+360)%360}; const hd=x=>{const d=Math.abs(hueOf(x)-hue);return Math.min(d,360-d)}; const hueGap=Math.min(...others.map(k=>hd(STD[k])));
  if (hueGap < 18) continue; const score = Math.min(sd, qd * 1.25) + 0.6 * Math.min(cv, 12) + 0.4 * hueGap;
  best.push({ hg: hueGap.toFixed(0), h, q, L, C: +C.toFixed(0), hue: +hue.toFixed(0), sd, qd, cv, vsIrr, score });
}
best.sort((x, y) => y.score - x.score);
const seen = []; const pick = [];
for (const c of best) { if (seen.some(s => dE(s, c.h) < 12)) continue; seen.push(c.h); pick.push(c); if (pick.length >= 8) break; }
for (const c of pick) {
  const near = others.concat(['brand']).map(k => [k, k === 'brand' ? Math.min(...BRAND.map(x => dE(c.h, x))) : dE(c.h, STD[k])]).sort((x, y) => x[1] - y[1])[0];
  console.log(c.h, 'quiet', c.q, `hue ${c.hue} C ${c.C} L ${c.L}`, '| vs irritability', c.vsIrr.toFixed(1), '| nearest', near[0], near[1].toFixed(1), '| quiet min', c.qd.toFixed(1), '| cvd min to others', c.cv.toFixed(1), '| hue gap', c.hg);
}
