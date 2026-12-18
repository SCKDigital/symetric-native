// Six Ribbons colour systems + a validator using the same CIE76 / WCAG maths as
// symetric-native/scripts/check-accents.mjs. Writes palettes.json with every measured figure.
const fs = require('fs');
const out = process.argv[2] || (fs.mkdirSync(__dirname + '/out', { recursive: true }), __dirname + '/out/palettes.json');

// ---------- colour maths ----------
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const lin = v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; };
function labFromLin([r, g, b]) {
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  [x, y, z] = [f(x), f(y), f(z)];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const lab = h => labFromLin(rgb(h).map(lin));
const dE = (a, b) => { const p = lab(a), q = lab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const L = h => { const [r, g, b] = rgb(h).map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// Machado 2009, severity 1.0, applied in linear RGB
const CVD = {
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.011820, 0.042940, 0.968881]],
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.303900]],
};
const simLab = (h, m) => { const c = rgb(h).map(lin); const s = m.map(r => Math.min(1, Math.max(0, r[0] * c[0] + r[1] * c[1] + r[2] * c[2]))); return labFromLin(s); };
const dEsim = (a, b, m) => { const p = simLab(a, m), q = simLab(b, m); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
// OKLCH -> hex (for the equal-lightness wheel)
function oklch(Lc, C, H) {
  const hr = H * Math.PI / 180, a = C * Math.cos(hr), b = C * Math.sin(hr);
  const l_ = Lc + 0.3963377774 * a + 0.2158037573 * b, m_ = Lc - 0.1055613458 * a - 0.0638541728 * b, s_ = Lc - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  const enc = v => { v = Math.min(1, Math.max(0, v)); v = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(v * 255).toString(16).padStart(2, '0'); };
  return '#' + enc(r) + enc(g) + enc(bb);
}

const KEYS = ['mood', 'energy', 'anxiety', 'concentration', 'irritability', 'social_battery', 'sensory_sensitivity', 'motivation', 'sleep', 'body'];

// Equal-lightness wheel: 10 hues, every 36 degrees, ordered so neighbours in the ribbon stack differ most
const wheel = (() => { const hs = [257, 149, 41, 221, 5, 293, 77, 329, 185, 113]; return hs.map(h => oklch(0.79, 0.125, h)); })();

const P = [
  { id: 'mineral', name: 'Mineral', line: 'Ground pigments on slate. Earthy, made by hand, never neon.',
    ui: { ground: '#121110', surface: '#1D1A17', raised: '#28241F', line: '#38322B', text: '#EFE8DB', muted: '#B5AC9D' },
    brand: { fill: '#E6DCC8', onFill: '#16130F', accent: '#C9B48A', name: 'Bone' },
    data: ['#7C95D6', '#5CB48C', '#E06A4C', '#4DB0B5', '#D9779E', '#B7A9E8', '#D7A743', '#B96AB3', '#97A6B4', '#B97A50'] },
  { id: 'spectrum', name: 'Even Spectrum', line: 'Ten hues at exactly the same lightness on OLED black, so no measurement looks louder than another.',
    ui: { ground: '#000000', surface: '#0F0F11', raised: '#1A1A1D', line: '#2B2B30', text: '#F2F2F0', muted: '#ABABB0' },
    brand: { fill: '#F2F2F0', onFill: '#000000', accent: '#C4C4C8', name: 'White' },
    data: wheel },
  { id: 'riso', name: 'Riso', line: 'Fluorescent print inks on warm charcoal, like a zine printed at night.',
    ui: { ground: '#1A1714', surface: '#25211C', raised: '#302A24', line: '#40392F', text: '#F5EFE4', muted: '#BEB4A6' },
    brand: { fill: '#F5EFE4', onFill: '#1A1714', accent: '#F3C7A8', name: 'Newsprint' },
    data: ['#8A8CF2', '#3FC77C', '#FF7B3A', '#36C9DA', '#FF5FA8', '#C9AEF8', '#FFD640', '#E07FE6', '#8FA2C6', '#C8A06C'] },
  { id: 'tidepool', name: 'Tidepool', line: 'Deep teal water with coral-sand chrome. The colours of rock-pool life.',
    ui: { ground: '#071518', surface: '#0D2125', raised: '#142C31', line: '#1F3B41', text: '#E7F2EF', muted: '#9FB9B6' },
    brand: { fill: '#FFD2BC', onFill: '#071518', accent: '#F7B99A', name: 'Coral sand' },
    data: ['#A090FF', '#A2D66E', '#FF7766', '#62D4CB', '#F47CBC', '#CDB0F5', '#EAC65C', '#D86BE6', '#74A8E6', '#B07E57'] },
  { id: 'aurora', name: 'Aurora', line: 'Cold night sky, luminous pastel light. Calm for evening use.',
    ui: { ground: '#080B16', surface: '#10152A', raised: '#181F38', line: '#252D4A', text: '#E6ECF8', muted: '#A2AEC9' },
    brand: { fill: '#E9EEF9', onFill: '#080B16', accent: '#9FE3D4', name: 'Frost' },
    data: ['#8C9BFF', '#6FE3A4', '#FF9A6E', '#5CCBF2', '#FF86C6', '#D3C2FF', '#F4D96A', '#E894F4', '#86A9D4', '#DCA86A'] },
  { id: 'velvet', name: 'Velvet', line: 'Jewel tones on deep plum, with champagne chrome. Rich without being loud.',
    ui: { ground: '#170D19', surface: '#22152A', raised: '#2D1D36', line: '#3D2A47', text: '#F4EAE6', muted: '#C2B0BB' },
    brand: { fill: '#ECDAB6', onFill: '#170D19', accent: '#DCC08C', name: 'Champagne' },
    data: ['#7A8DF2', '#38C38D', '#F28D40', '#42C5D2', '#F2647F', '#BCA6F3', '#E9C53C', '#D774CC', '#98AACB', '#C98A5B'] },
];

P.unshift({ id: "current", name: "Current (Tailwind)", line: "What ships today, for comparison.", ui: { ground: "#0a0c12", surface: "#141821", raised: "#1c2230", line: "#2D3748", text: "#e2e8f0", muted: "#8892a4" }, brand: { fill: "#334155", onFill: "#E2E8F0", accent: "#A6A8AB", name: "Slate" }, data: ["#818cf8","#34d399","#fb923c","#38bdf8","#f472b6","#a78bfa","#fbbf24","#c084fc","#7B9EB8","#BC812F"] });
const res = P.map(p => {
  const d = Object.fromEntries(KEYS.map((k, i) => [k, p.data[i]]));
  const pairs = []; for (let i = 0; i < KEYS.length; i++) for (let j = i + 1; j < KEYS.length; j++) pairs.push([KEYS[i], KEYS[j], dE(p.data[i], p.data[j])]);
  pairs.sort((a, b) => a[2] - b[2]);
  const cvd = {}; for (const [n, m] of Object.entries(CVD)) { let min = [null, null, 1e9]; for (let i = 0; i < KEYS.length; i++) for (let j = i + 1; j < KEYS.length; j++) { const v = dEsim(p.data[i], p.data[j], m); if (v < min[2]) min = [KEYS[i], KEYS[j], v]; } cvd[n] = { a: min[0], b: min[1], dE: +min[2].toFixed(1) }; }
  const brandVsData = Math.min(...p.data.flatMap(c => [dE(c, p.brand.fill), dE(c, p.brand.accent)]));
  const brandVsDataWho = KEYS[p.data.map(c => Math.min(dE(c, p.brand.fill), dE(c, p.brand.accent))).indexOf(brandVsData)];
  const checks = {
    dataMinDE: { v: +pairs[0][2].toFixed(1), who: pairs[0][0] + ' / ' + pairs[0][1], ok: pairs[0][2] >= 15 },
    dataOnGround: { v: +Math.min(...p.data.map(c => cr(c, p.ui.ground))).toFixed(2), who: KEYS[p.data.map(c => cr(c, p.ui.ground)).indexOf(Math.min(...p.data.map(c => cr(c, p.ui.ground))))], ok: Math.min(...p.data.map(c => cr(c, p.ui.ground))) >= 4.5 },
    brandVsData: { v: +brandVsData.toFixed(1), who: brandVsDataWho, ok: brandVsData >= 15 },
    labelOnFill: { v: +cr(p.brand.onFill, p.brand.fill).toFixed(1), ok: cr(p.brand.onFill, p.brand.fill) >= 4.5 },
    accentOnGround: { v: +cr(p.brand.accent, p.ui.ground).toFixed(1), ok: cr(p.brand.accent, p.ui.ground) >= 4.5 },
    accentVsText: { v: +dE(p.brand.accent, p.ui.text).toFixed(1), ok: dE(p.brand.accent, p.ui.text) >= 15 },
    textOnSurface: { v: +cr(p.ui.text, p.ui.surface).toFixed(1), ok: cr(p.ui.text, p.ui.surface) >= 4.5 },
    mutedOnSurface: { v: +cr(p.ui.muted, p.ui.surface).toFixed(1), ok: cr(p.ui.muted, p.ui.surface) >= 6 },
  };
  return { ...p, d, checks, cvd, allOk: Object.values(checks).every(c => c.ok) };
});
for (const r of res) {
  console.log(`\n${r.name}  ${r.allOk ? 'PASS' : 'FAIL'}`);
  for (const [k, c] of Object.entries(r.checks)) console.log(`  ${c.ok ? ' ' : '✗'} ${k.padEnd(15)} ${c.v}${c.who ? '  (' + c.who + ')' : ''}`);
  console.log('  cvd', Object.entries(r.cvd).map(([n, c]) => `${n.slice(0, 4)} ${c.dE} ${c.a}/${c.b}`).join(' · '));
  if (r.id === 'spectrum') console.log('  wheel', r.data.join(' '));
}
fs.writeFileSync(out, JSON.stringify(res));
