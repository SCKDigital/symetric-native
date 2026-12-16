// Asserts every floor the design system states, in all three themes.
//
// Reads the design system snapshot (docs/design-system/tokens.json) and the
// app's own filter functions (src/theme/colour-math.ts), so it cannot quietly
// agree with a stale copy of either. Exits non-zero on any failure, so it is
// usable as a pre-build gate.
//
//   node scripts/check-theme.mjs
//
// It checks, per theme:
//   - text and control contrast on every surface
//   - every data colour reads on the ground, and every pair is told apart
//   - no data colour sits close to a control colour (brand, link, unknown,
//     danger)
//   - data colours stay apart under simulated colour blindness
// and across themes:
//   - the Comfort mode and Shoreline filters reproduce the published colours
//   - a domain keeps its hue from Tidepool
//   - src/theme/tokens.generated.ts matches the snapshot

import { readFileSync } from 'node:fs';

import { generate } from './build-theme.mjs';
import { comfortFilter, contrastRatio, deltaE, deltaEUnderCvd, hexToLab, shorelineFilter } from '../src/theme/colour-math.ts';

const ROOT = new URL('../', import.meta.url);
const tokens = JSON.parse(readFileSync(new URL('docs/design-system/tokens.json', ROOT), 'utf8'));
const themes = tokens.color.themes.map(t => t.id);

const failures = [];
const lines = [];
function floor(label, value, min) {
  const ok = value >= min;
  if (!ok) failures.push(`${label}: ${value.toFixed(2)} is under ${min}`);
  return ok;
}

const hue = hex => { const [, a, b] = hexToLab(hex); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
const hueGap = (a, b) => { const d = Math.abs(hue(a) - hue(b)); return Math.min(d, 360 - d); };

for (const theme of themes) {
  const c = Object.fromEntries(tokens.color.tokens.map(t => [t.name, t.value[theme].slice(0, 7)]));
  const data = Object.entries(c).filter(([name]) => name.startsWith('data-'));
  const surfaces = ['ground', 'surface', 'raised'];

  for (const s of surfaces) {
    floor(`${theme}: ink on ${s}`, contrastRatio(c.ink, c[s]), 4.5);
    floor(`${theme}: link on ${s}`, contrastRatio(c.link, c[s]), 4.5);
    floor(`${theme}: line-strong on ${s}`, contrastRatio(c['line-strong'], c[s]), 3);
    floor(`${theme}: brand (focus ring, button edge) on ${s}`, contrastRatio(c.brand, c[s]), 3);
  }
  floor(`${theme}: ink-muted on ground`, contrastRatio(c['ink-muted'], c.ground), 4.5);
  floor(`${theme}: ink-muted on surface`, contrastRatio(c['ink-muted'], c.surface), 6);
  floor(`${theme}: ink-muted on raised`, contrastRatio(c['ink-muted'], c.raised), 6);
  floor(`${theme}: on-brand on brand`, contrastRatio(c['on-brand'], c.brand), 4.5);
  floor(`${theme}: on-brand on brand-press`, contrastRatio(c['on-brand'], c['brand-press']), 4.5);
  // Error text is small, so danger holds the same 6:1 as secondary text.
  for (const s of surfaces) floor(`${theme}: danger on ${s}`, contrastRatio(c.danger, c[s]), 6);
  floor(`${theme}: on-danger on danger`, contrastRatio(c['on-danger'], c.danger), 4.5);
  floor(`${theme}: danger vs ink`, deltaE(c.danger, c.ink), 15);

  let closest = [Infinity], cvd = { deuteranopia: [Infinity], protanopia: [Infinity] }, faintest = [Infinity];
  for (let i = 0; i < data.length; i++) {
    const [name, hex] = data[i];
    const onGround = contrastRatio(hex, c.ground);
    floor(`${theme}: ${name} on ground`, onGround, 4.5);
    if (onGround < faintest[0]) faintest = [onGround, name];
    for (const control of ['brand', 'link', 'unknown-factor', 'danger']) floor(`${theme}: ${name} vs ${control}`, deltaE(hex, c[control]), 15);
    for (let j = i + 1; j < data.length; j++) {
      const d = deltaE(hex, data[j][1]);
      if (d < closest[0]) closest = [d, name, data[j][0]];
      for (const type of Object.keys(cvd)) {
        const dc = deltaEUnderCvd(hex, data[j][1], type);
        if (dc < cvd[type][0]) cvd[type] = [dc, name, data[j][0]];
      }
    }
  }
  floor(`${theme}: closest data pair (${closest[1]}, ${closest[2]})`, closest[0], 15);
  // No published floor for colour blindness, only figures. 4.5 is under the
  // weakest of them (Comfort mode, 5.0) and far above the 0.2 that a first
  // draft of Shoreline produced, which is the failure this exists to catch.
  for (const type of Object.keys(cvd)) floor(`${theme}: closest data pair under ${type} (${cvd[type][1]}, ${cvd[type][2]})`, cvd[type][0], 4.5);

  lines.push(`${theme.padEnd(10)} closest pair ${closest[0].toFixed(1)}  ·  deuteranopia ${cvd.deuteranopia[0].toFixed(1)}  ·  protanopia ${cvd.protanopia[0].toFixed(1)}  ·  faintest on ground ${faintest[0].toFixed(2)} (${faintest[1]})`);
}

// The filters are the app's source for two of the three palettes.
const filters = { comfort: comfortFilter, shoreline: shorelineFilter };
for (const t of tokens.color.tokens.filter(t => t.name.startsWith('data-'))) {
  for (const [theme, filter] of Object.entries(filters)) {
    const got = filter(t.value.tidepool), want = t.value[theme].toUpperCase();
    if (got !== want) failures.push(`${theme} filter: ${t.name} gives ${got}, the design system says ${want}`);
    if (hueGap(t.value.tidepool, want) > 15) failures.push(`${theme}: ${t.name} has drifted ${hueGap(t.value.tidepool, want).toFixed(1)}° from its Tidepool hue (limit 15°)`);
  }
}

const generated = readFileSync(new URL('src/theme/tokens.generated.ts', ROOT), 'utf8').replace(/\r\n/g, '\n');
if (generated !== generate()) failures.push('src/theme/tokens.generated.ts is out of date. Run: node scripts/build-theme.mjs');

console.log(lines.join('\n'));
if (failures.length) {
  console.error(`\n${failures.length} check${failures.length === 1 ? '' : 's'} failed:\n` + failures.map(f => '  ' + f).join('\n'));
  process.exit(1);
}
console.log('\nEvery theme floor holds, both filters reproduce the design system, and the generated tokens are current.');
