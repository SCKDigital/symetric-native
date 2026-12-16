// Translucent overlays that assumed a dark ground: white at 4–12% as a track
// or hairline, and amber, slate and red tints behind status pills. On a pale
// ground they vanish or invert, so each becomes the token that does its job.
//
// Dark scrims behind modals (rgba(0,0,0,…), rgba(10,12,18,…)) are left alone:
// a scrim is dark in every theme.
//
//   node scripts/theme-migration/tints.mjs
//
// One-off tooling for the move to themes.

import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../../src/', import.meta.url);
const TINT = String.raw`'rgba\((255,255,255|245,158,11|148,163,184|248,113,113|176,80,80),[\d.]+\)'`;
const files = [
  'components/insights/body-site-heatmap.tsx', 'components/insights/cluster-card.tsx', 'components/insights/domain-sparkline.tsx',
  'components/insights/mind-area-detail.tsx', 'components/insights/pattern-detail-screen.tsx', 'components/prepare/questions-section.tsx',
  'components/settings/settings-primitives.tsx', 'components/body/body-map.tsx',
];
let n = 0;
for (const f of files) {
  let s = readFileSync(new URL(f, ROOT), 'utf8');
  const before = s;
  // `to` may use $1, so count matches first and let replace() expand it.
  const sub = (re, to) => { n += (s.match(re) || []).length; s = s.replace(re, to); };
  // A red tint is an error: its edge is danger, its fill and text follow.
  sub(new RegExp(String.raw`(border\w*Color: )'rgba\(248,113,113,[\d.]+\)'`, 'g'), '$1th.colors.danger');
  sub(new RegExp(String.raw`(color: )'rgba\(176,80,80,[\d.]+\)'`, 'g'), '$1th.colors.danger');
  sub(new RegExp(String.raw`(backgroundColor: )${TINT}`, 'g'), '$1th.colors.raised');
  sub(new RegExp(String.raw`(border\w*Color: )${TINT}`, 'g'), '$1th.colors.line');
  // SVG props, already inside a JSX expression.
  sub(/: 'rgba\(255,255,255,0\.04\)'\}/g, ': th.colors.raised}');
  sub(/: 'rgba\(255,255,255,0\.12\)'\}/g, ': th.colors.lineStrong}');
  if (s !== before) writeFileSync(new URL(f, ROOT), s);
}

// The body map's figure is its own component and needs the theme in scope.
{
  const f = 'components/body/body-map.tsx';
  let s = readFileSync(new URL(f, ROOT), 'utf8');
  const eol = s.includes('\r\n') ? '\r\n' : '\n';
  const sig = `export function Silhouette({ aspect }: { aspect: BodyAspect }) {`;
  if (!s.includes(sig)) throw new Error('Silhouette signature');
  if (!s.includes(sig + eol + '  const th = useTheme();')) s = s.replace(sig, sig + eol + '  const th = useTheme();');
  writeFileSync(new URL(f, ROOT), s);
}
console.log(`replaced ${n} tints`);
