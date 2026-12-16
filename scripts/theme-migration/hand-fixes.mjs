// The colours the rules could not decide, fixed one by one.
//
// Each entry is an exact replacement with a reason. The script fails loudly if
// a target string is missing, so it cannot half-apply.
//
//   node scripts/theme-migration/hand-fixes.mjs
//
// One-off tooling for the move to themes.

import { readFileSync, writeFileSync } from 'node:fs';

const ROOT = new URL('../../src/', import.meta.url);
const files = new Map();
const load = f => { if (!files.has(f)) files.set(f, readFileSync(new URL(f, ROOT), 'utf8')); return files.get(f); };
const eolOf = s => (s.includes('\r\n') ? '\r\n' : '\n');

/** Replace `from` (string or regex) with `to`; `count` is how many times it must occur. */
function rep(f, from, to, count = 1) {
  const s = load(f);
  const found = typeof from === 'string' ? s.split(from).length - 1 : (s.match(new RegExp(from.source, from.flags.includes('g') ? from.flags : from.flags + 'g')) || []).length;
  if (found !== count) throw new Error(`${f}: expected ${count} of ${from}, found ${found}`);
  files.set(f, typeof from === 'string' ? s.split(from).join(to) : s.replace(new RegExp(from.source, from.flags.includes('g') ? from.flags : from.flags + 'g'), to));
}
function addImport(f, line) {
  let s = load(f);
  if (s.includes(line)) return;
  const eol = eolOf(s), last = [...s.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop();
  const at = last.index + last[0].replace(/\r$/, '').length;
  files.set(f, s.slice(0, at) + eol + line + s.slice(at));
}
const USE_THEME = `import { useTheme } from '@/theme/theme-context';`;
/** Add `const th = useTheme();` as the first line of the function whose signature line contains `sig`. */
function addHook(f, sig) {
  const s = load(f), eol = eolOf(s);
  const i = s.indexOf(sig); if (i < 0) throw new Error(`${f}: no ${sig}`);
  const brace = s.indexOf('{' + eol, i); if (brace < 0) throw new Error(`${f}: no body for ${sig}`);
  if (s.slice(brace, brace + 60).includes('const th = useTheme()')) return;
  files.set(f, s.slice(0, brace + 1) + `${eol}  const th = useTheme();` + s.slice(brace + 1));
  addImport(f, USE_THEME);
}

// ── Errors and destructive actions: danger, with on-danger for the label ────
rep('app/settings.tsx', `borderColor: '#3b1515'`, `borderColor: th.colors.danger`);
rep('components/marker-modal.tsx', `backgroundColor: '#dc2626'`, `backgroundColor: th.colors.danger`);
rep('components/marker-modal.tsx', `fontWeight: '600', color: '#fff' },`, `fontWeight: '600', color: th.colors.onDanger },`);
rep('components/marker-modal.tsx', `<ActivityIndicator color="#fff" />`, `<ActivityIndicator color={th.colors.onDanger} />`);
rep('components/settings/settings-primitives.tsx', `sheetButtonDanger: { backgroundColor: '#7f1d1d' }`, `sheetButtonDanger: { backgroundColor: th.colors.danger }`);
rep('components/settings/settings-icons.tsx', `<Frame stroke="#b05050">`, `<Frame stroke={th.colors.danger}>`);
addHook('components/settings/settings-icons.tsx', 'export function XDangerIcon()');

// ── Status notes had an amber. There is no warning colour: they are written
//    in ink, which is stronger than the muted text around them. ──────────────
rep('components/checkin/check-in-form.tsx', `notesCountWarn: { color: '#f6ad55' }`, `notesCountWarn: { color: th.colors.ink, fontWeight: '600' }`);
rep('components/insights/cluster-card.tsx', `color: '#f59e0b'`, `color: th.colors.ink`, 2);
rep('components/insights/cluster-card.tsx', `dataQualityWarning: { color: '#92701e' }`, `dataQualityWarning: { color: th.colors.ink }`);
rep('components/insights/pattern-detail-screen.tsx', `color: '#f59e0b'`, `color: th.colors.ink`);

// ── The "typical for you" mark on a chart or slider: line-strong, the same
//    dashed-line colour the design system gives it. Axis labels are muted. ───
rep('components/checkin/domain-slider.tsx', `backgroundColor: '#556072'`, `backgroundColor: th.colors.lineStrong`);
rep('components/insights/domain-sparkline.tsx', `backgroundColor: '#4a5e8a'`, `backgroundColor: th.colors.lineStrong`);
rep('components/insights/mind-area-detail.tsx', `backgroundColor: '#4a5e8a'`, `backgroundColor: th.colors.lineStrong`);
rep('components/insights/domain-sparkline.tsx', `stroke="rgba(255,255,255,0.04)"`, `stroke={th.colors.line}`);
rep('components/insights/domain-sparkline.tsx', `fill="#3d4b60"`, `fill={th.colors.inkMuted}`);
rep('components/insights/domain-sparkline.tsx', `stroke="#4a5e8a"`, `stroke={th.colors.lineStrong}`);
rep('components/insights/domain-sparkline.tsx', `fill="#4a5e8a"`, `fill={th.colors.inkMuted}`);
rep('components/insights/pattern-sections.tsx', `group.domain === CROSS_DOMAIN ? '#8892a4' :`, `group.domain === CROSS_DOMAIN ? th.colors.inkMuted :`);

// ── White that was really "text on the dark ground" or "label on a fill" ────
rep('components/auth/auth-screen.tsx', `color: '#ffffff', letterSpacing: -0.5`, `color: th.colors.ink, letterSpacing: -0.5`);
rep('components/onboarding/onboarding-controls.tsx', `stroke="#fff"`, `stroke={th.colors.onBrand}`);
rep('components/prepare/appointment-modal.tsx', `<ActivityIndicator color="#fff" />`, `<ActivityIndicator color={th.colors.onBrand} />`);
rep('components/today/body-check-in-cards.tsx', `stroke="#34d399"`, `stroke={th.colors.ink}`); // a "done" tick: never green, a tick says it
addHook('components/today/body-check-in-cards.tsx', 'function TickIcon()');

// ── Icons whose default colour was a hard-coded grey ───────────────────────
rep('components/marker-icons.tsx', /color = '#8892a4' \}: IconProps\) \{/, `color: colorProp }: IconProps) {\n  const th = useTheme();\n  const color = colorProp ?? th.colors.inkMuted;`, 6);
addImport('components/marker-icons.tsx', USE_THEME);
rep('components/shared/chevrons.tsx', /color = '#(6b7a99|8892a4)' \}: \{ size\?: number; color\?: string \}\) \{/, `color: colorProp }: { size?: number; color?: string }) {\n  const th = useTheme();\n  const color = colorProp ?? th.colors.inkMuted;`, 2);
addImport('components/shared/chevrons.tsx', USE_THEME);
rep('components/settings/settings-primitives.tsx', `export function ChevronRight({ color = '#555c72' }: { color?: string }) {`, `export function ChevronRight({ color: colorProp }: { color?: string }) {\n  const th = useTheme();\n  const color = colorProp ?? th.colors.inkMuted;`);
addImport('components/settings/settings-primitives.tsx', USE_THEME);

// ── The switch: off track is raised, the knob is the label colour on brand ──
rep('components/settings/settings-primitives.tsx', `false: '#252b3b' }}`, `false: th.colors.lineStrong }}`);
rep('components/settings/settings-primitives.tsx', `thumbColor="#ffffff"`, `thumbColor={value ? th.colors.onBrand : th.colors.surface}`);
rep('components/settings/settings-primitives.tsx', `activeThumbColor: '#ffffff'`, `activeThumbColor: th.colors.onBrand`);
rep('components/settings/settings-primitives.tsx', `  const accent = useAccent();\n  return (\n    <Switch`.replace(/\n/g, eolOf(load('components/settings/settings-primitives.tsx'))), `  const accent = useAccent();\n  const th = useTheme();\n  return (\n    <Switch`.replace(/\n/g, eolOf(load('components/settings/settings-primitives.tsx'))));

// ── Markers mark time, not a measurement: never a hue (Marker guide). A
//    selected marker pill is a selected chip: brand fill, on-brand label. ────
rep('components/history/day-card.tsx', `backgroundColor: markerColors.cycle_phase,`, `backgroundColor: th.colors.inkMuted,`);
addHook('components/history/day-card.tsx', 'function CycleDot()');
rep('components/history/day-card.tsx', /import \{ markerColors \} from '@\/lib\/marker-colors';\r?\n/, '');
rep('components/insights/all-events-list.tsx', `  const color = markerColors[type];`, `  const th = useTheme();\n  const color = th.colors.inkMuted;`);
addImport('components/insights/all-events-list.tsx', USE_THEME);
rep('components/insights/all-events-list.tsx', `import { markerColors, markerTypeLabels } from '@/lib/marker-colors';`, `import { markerTypeLabels } from '@/lib/marker-colors';`);

const MM = 'components/marker-modal.tsx';
rep(MM, `(Object.keys(markerColors) as MarkerType[])`, `MARKER_TYPES`);
rep(MM, /\r?\n\s*const color = markerColors\[type\];/, '');
rep(MM, /\r?\n\s*const color = markerColors\.therapy;/, '');
rep(MM, `{ borderColor: selected ? color : th.colors.lineStrong }, selected && { backgroundColor: \`\${color}33\` }]}`, `selected ? styles.pillOn : null]}`);
rep(MM, `selected && { color, fontWeight: '600' }`, `selected && styles.pillTextOn`);
rep(MM, `{ borderColor: selectedAction === 'day_one' ? th.colors.danger : th.colors.lineStrong }, selectedAction === 'day_one' && { backgroundColor: 'rgba(236,72,153,0.13)' }]}`, `selectedAction === 'day_one' ? styles.pillOn : null]}`);
rep(MM, `<View style={[styles.dot, { backgroundColor: '#ec4899' }]} />`, `<View style={[styles.dot, { backgroundColor: selectedAction === 'day_one' ? th.colors.onBrand : th.colors.inkMuted }]} />`);
rep(MM, `selectedAction === 'day_one' && { color: th.colors.danger, fontWeight: '600' }`, `selectedAction === 'day_one' && styles.pillTextOn`);
rep(MM, `{ borderColor: active ? color : th.colors.lineStrong }, active && { backgroundColor: \`\${color}22\` }]}`, `active ? styles.pillOn : null]}`);
rep(MM, `active && { color, fontWeight: '600' }`, `active && styles.pillTextOn`);
rep(MM, /\{ borderColor: active \? '#f59e0b' : th\.colors\.lineStrong \}, active && \{ backgroundColor: 'rgba\(245,158,11,0\.\d+\)' \}\]\}/, `active ? styles.pillOn : null]}`);
rep(MM, `active && { color: '#fbbf24', fontWeight: '600' }`, `active && styles.pillTextOn`);
rep(MM, `import { markerColors, markerTypeLabels, MarkerType } from '@/lib/marker-colors';`, `import { MARKER_TYPES, markerTypeLabels, MarkerType } from '@/lib/marker-colors';`);
rep(MM, `  deleteButton: {`, `  pillOn: { borderColor: th.colors.brand, backgroundColor: th.colors.brand },\n  pillTextOn: { color: th.colors.onBrand, fontWeight: '600' },\n  deleteButton: {`);

const CD = 'components/setup/cycle-day-one-screen.tsx';
rep(CD, /const PINK = markerColors\.cycle_phase;\r?\n/, '');
rep(CD, /import \{ markerColors \} from '@\/lib\/marker-colors';\r?\n/, '');
rep(CD, `dayOn: { backgroundColor: PINK, borderColor: PINK }`, `dayOn: { backgroundColor: th.colors.brand, borderColor: th.colors.brand }`);
rep(CD, `dayTextOn: { color: '#ffffff', fontWeight: '700' }`, `dayTextOn: { color: th.colors.onBrand, fontWeight: '700' }`);
rep(CD, `backgroundColor: brandTint(PINK, 0.08), borderWidth: 1, borderColor: brandTint(PINK, 0.3),`, `backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.line,`);
rep(CD, `color: '#f9a8d4' }`, `color: th.colors.ink }`);

// ── The setup kit kept its own copy of the palette as constants ─────────────
const SK = 'components/setup/setup-kit.tsx';
rep(SK, /const BG = '#0a0c12';\r?\nconst CARD = '#141820';\r?\nconst LINE = '#1e2533';\r?\nconst TITLE = '#e2e8f0';\r?\nconst BODY = '#8892a4';\r?\nconst DIM = '#6b7a99';\r?\nconst FAINT = '#4a5568';\r?\n/, '');
rep(SK, `stroke={BG}`, `stroke={th.colors.onBrand}`);
rep(SK, `stroke={TITLE}`, `stroke={th.colors.ink}`);
addHook(SK, 'export function SelectTile(');
addHook(SK, 'export function ConfirmDialog(');
{
  let s = load(SK);
  const map = { 'backgroundColor: BG': 'backgroundColor: th.colors.ground', 'backgroundColor: CARD': 'backgroundColor: th.colors.surface', 'backgroundColor: LINE': 'backgroundColor: th.colors.raised', 'Color: LINE': 'Color: th.colors.line', 'color: TITLE': 'color: th.colors.ink', 'color: BODY': 'color: th.colors.inkMuted', 'color: DIM': 'color: th.colors.inkMuted', 'color: FAINT': 'color: th.colors.inkMuted' };
  for (const [from, to] of Object.entries(map)) s = s.split(from).join(to);
  files.set(SK, s);
}

// ── The body map's figure ───────────────────────────────────────────────────
const BM = 'components/body/body-map.tsx';
rep(BM, /const SILHOUETTE = '#232838';\r?\nconst SILHOUETTE_STROKE = '#323a52';\r?\n/, '');
{
  let s = load(BM);
  s = s.split('{SILHOUETTE_STROKE}').join('{th.colors.lineStrong}').split('{SILHOUETTE}').join('{th.colors.raised}');
  s = s.split(`'rgba(255,255,255,0.08)'`).join('th.colors.raised').split(`'rgba(255,255,255,0.25)'`).join('th.colors.lineStrong');
  files.set(BM, s);
}

// ── Sleep's own colour, read from the theme ─────────────────────────────────
rep('components/insights/sleep-area-detail.tsx', `DOMAIN_COLORS.sleep`, `th.data.sleep`, 2);
rep('components/insights/sleep-area-detail.tsx', /import \{ DOMAIN_COLORS \} from '@\/lib\/domains';\r?\n/, '');

// ── The tab bar ─────────────────────────────────────────────────────────────
const AT = 'components/app-tabs.tsx';
rep(AT, /const NAV_INACTIVE = '#4a5568';\r?\n/, '');
rep(AT, `  const colors = Colors.dark;`, `  const th = useTheme();`);
rep(AT, `tabBarInactiveTintColor: NAV_INACTIVE,`, `tabBarInactiveTintColor: th.colors.inkMuted,`);
rep(AT, `tabBarActiveTintColor: accent.text,`, `tabBarActiveTintColor: th.colors.ink,`);
rep(AT, `backgroundColor: colors.background,`, `backgroundColor: th.colors.ground,`);
rep(AT, `borderTopColor: colors.border,`, `borderTopColor: th.colors.line,`);
rep(AT, `import { Colors } from '@/constants/theme';`, USE_THEME);

for (const [f, s] of files) {
  const original = readFileSync(new URL(f, ROOT), 'utf8');
  // Replacement text above uses \n; keep each file on its own line ending.
  writeFileSync(new URL(f, ROOT), eolOf(original) === '\r\n' ? s.replace(/\r?\n/g, '\r\n') : s);
}
console.log(`hand-fixed ${files.size} files`);
