// One-off: brings styles into line with the design system's rules that the
// December 2026 review found broken across the app. Kept, like the other
// codemods here, as a record of what was changed by rule.
//
//   node scripts/theme-migration/guide-alignment.mjs
//
// 1. No coloured left-border cards (README, Shape and space). The 3-6px
//    coloured edge is removed from every card style. A hairline rule beside a
//    quoted note (history/day-card.tsx) is not a card and is left alone.
// 2. Fonts that are not bundled: 'DM Mono' becomes tabular figures in Figtree,
//    and italic (there is no italic file, so it was a synthesised slant) goes.
// 3. A black 30% wash is a grey smudge on Shoreline: it becomes `raised`.

import fs from 'node:fs';
import path from 'node:path';

const SKIP_LEFT_BORDER = new Set(['src/components/history/day-card.tsx']);

function walk(dir, out = []) {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name)) out.push(full.replace(/\\/g, '/'));
  }
  return out;
}

let changed = 0;
for (const file of walk('src')) {
  if (file.startsWith('src/lib/report/')) continue;
  const before = fs.readFileSync(file, 'utf8');
  let s = before;

  if (!SKIP_LEFT_BORDER.has(file)) {
    // In a style object: with a following comma, or as the last property.
    s = s.replace(/[ \t]*borderLeft(Width|Color): [^,\n}]+,[ \t]*\n/g, '');
    s = s.replace(/ ?borderLeft(Width|Color): [^,\n}]+, ?/g, ' ');
    s = s.replace(/,\s*borderLeft(Width|Color): [^,\n}]+(\s*})/g, '$2');
  }

  s = s.replace(/, fontFamily: 'DM Mono'/g, ", fontVariant: ['tabular-nums']");
  s = s.replace(/, fontStyle: 'italic'/g, '');
  s = s.replace(/backgroundColor: 'rgba\(0,0,0,0\.3\)'/g, 'backgroundColor: th.colors.raised');

  if (s !== before) {
    fs.writeFileSync(file, s);
    changed++;
    console.log(file);
  }
}
console.log(`${changed} files changed`);
