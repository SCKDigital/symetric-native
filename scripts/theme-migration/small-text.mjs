// One-off: nothing people read is under 13px (the design system's `caption`),
// and the one uppercase style, `label`, is 11px.
//
//   node scripts/theme-migration/small-text.mjs
//
// For every style that sets a font size below 13:
//   - an uppercase or widely tracked style is a label: it becomes 11 (only the
//     10s move);
//   - anything else becomes 13, and a line height under 18 on the same style
//     becomes 18, so the larger text is not clipped.
// A size already wrapped in t.fs()/th.fs() keeps its wrapper.
//
// Left alone: the tab bar (its labels are sized to fit four words in the
// capsule), the report, and chart text set as SVG attributes.

import fs from 'node:fs';
import path from 'node:path';

const SKIP = ['src/lib/report/', 'src/components/report/', 'src/components/tab-bar.tsx'];

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx$/.test(name)) out.push(full.replace(/\\/g, '/'));
  }
  return out;
}

const SIZE = /fontSize: ((?:t|th)\.fs\()?(10|11|11\.5|12|12\.5)(\))?(?=[,\s}])/;
let files = 0;
let styles = 0;

for (const file of walk('src')) {
  if (SKIP.some(s => file.startsWith(s))) continue;
  const before = fs.readFileSync(file, 'utf8');
  const lines = before.split('\n').map(line => {
    const m = line.match(SIZE);
    if (!m) return line;
    const tracking = Number((line.match(/letterSpacing: ([0-9.]+)/) ?? [])[1] ?? 0);
    const isLabel = /textTransform: 'uppercase'/.test(line) || tracking >= 0.5;
    const size = Number(m[2]);
    const target = isLabel ? 11 : 13;
    if (size === target || (isLabel && size > 11)) return line;
    styles++;
    let next = line.replace(SIZE, `fontSize: ${m[1] ?? ''}${target}${m[3] ?? ''}`);
    if (!isLabel) {
      next = next.replace(/lineHeight: ((?:t|th)\.fs\()?(1[0-7](?:\.5)?)(\))?(?=[,\s}])/, (_, open = '', __, close = '') => `lineHeight: ${open}18${close}`);
    }
    return next;
  });
  const after = lines.join('\n');
  if (after !== before) {
    fs.writeFileSync(file, after);
    files++;
  }
}
console.log(`${styles} styles in ${files} files`);
