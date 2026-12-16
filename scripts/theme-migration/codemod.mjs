// Moves hard-coded interface colours onto theme tokens, by rule.
//
// The app's old chrome was one dark blue-grey palette typed out as hex at
// every use. This rewrites each of those literals to the token that does the
// same job (`th.colors.inkMuted` and so on), choosing by the style property it
// feeds and how light it is. Anything that is not a grey doing an obvious job
// is left alone and listed, for a person to decide.
//
//   node scripts/theme-migration/codemod.mjs factory     literals inside make*Styles factories
//   node scripts/theme-migration/codemod.mjs stylesheet  module-level StyleSheet.create sheets
//   node scripts/theme-migration/codemod.mjs report      change nothing; list what is left
//
// One-off tooling for the move to themes. Safe to delete once no hex is left.

import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { analyse } from './analyse.mjs';
import { hexToLab } from '../../src/theme/colour-math.ts';

const ts = createRequire(import.meta.url)('typescript');
const mode = process.argv[2] ?? 'report';

// Measurement colours and other deliberate hues: never rewritten by rule.
const KEEP = new Set(['#818cf8', '#34d399', '#fb923c', '#38bdf8', '#f472b6', '#a78bfa', '#fbbf24', '#c084fc', '#7b9eb8', '#bc812f', '#fff', '#ffffff', '#000', '#000000']);

const full = hex => (hex.length === 4 ? '#' + [...hex.slice(1)].map(c => c + c).join('') : hex.slice(0, 7));

/** Which token a literal becomes, or null to leave it for a person. */
export function tokenFor(hex, prop) {
  if (KEEP.has(hex) || hex.length === 9) return null;
  const [L, a, b] = hexToLab(full(hex));
  const chroma = Math.hypot(a, b), hue = (Math.atan2(b, a) * 180 / Math.PI + 360) % 360;
  const kind = !prop ? null
    : prop === 'color' || prop === 'placeholderTextColor' ? 'text'
    : prop === 'backgroundColor' ? 'bg'
    : /^border\w*Color$/.test(prop) || prop === 'dividerColor' ? 'border'
    : prop === 'stroke' ? 'stroke' : null;
  if (!kind) return null;

  // The one red the old palette had: errors and destructive actions.
  const red = chroma > 28 && (hue < 45 || hue > 345);
  if (red) return kind === 'text' || kind === 'border' ? 'danger' : null;

  // The old greys all lean blue, some of them a long way (#6b7a99), so a grey
  // here is "low chroma, or blue-leaning and not vivid".
  const grey = chroma < 8 || (hue > 235 && hue < 300 && chroma < 24);
  if (!grey) return null;

  if (kind === 'text') return L >= 72 ? 'ink' : 'inkMuted';
  if (kind === 'bg') return L <= 4.5 ? 'ground' : L <= 11 ? 'surface' : L <= 40 ? 'raised' : null;
  if (kind === 'border') return L <= 19 ? 'line' : L <= 60 ? 'lineStrong' : null;
  if (kind === 'stroke') return L <= 19 ? 'line' : L <= 45 ? 'lineStrong' : L >= 72 ? 'ink' : 'inkMuted';
  return null;
}

/** Make sure a make*Styles factory takes the theme as its last parameter. */
function themeParamEdit(call, sf) {
  const fn = call.arguments[0];
  if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return 'unsupported';
  const callee = call.expression.getText();
  const want = callee === 'makeThemeStyles' ? 1 : callee === 'makeAccentStyles' ? 2 : 3;
  const names = fn.parameters.map(p => p.name.getText());
  if (names.includes('th')) return null;
  if (names.length >= want) return 'unsupported';
  const pad = callee === 'makeAccentStyles' ? ['_b'] : callee === 'makeComfortStyles' ? ['_t', '_b'] : [];
  const params = [...names, ...pad.slice(names.length), 'th'];
  // Replace from the first parameter (or the opening paren) to the arrow.
  const arrow = fn.equalsGreaterThanToken;
  return { start: fn.getStart(sf), end: arrow.getStart(sf), text: `(${params.join(', ')}) ` };
}

const found = analyse();
const edits = new Map(); // path -> [{start,end,text}]
const add = (f, e) => { if (!edits.has(f.path)) edits.set(f.path, { text: f.text, list: [] }); edits.get(f.path).list.push(e); };
const left = [];
const paramDone = new Set();
const needsThemeType = new Set();
const needsUseTheme = new Set();
let rewritten = 0;

/** The top-level function a node sits in, with the name it is declared under. */
function topLevelFunction(node, sf) {
  let fn = null, name = null;
  for (let n = node; n && n !== sf; n = n.parent) {
    if (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
      fn = n;
      name = n.name?.getText() ?? null;
      for (let p = n.parent; p && p !== sf; p = p.parent) {
        if (ts.isVariableDeclaration(p)) { name = name ?? p.name.getText(); break; }
        if (!(ts.isCallExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) break;
      }
    }
  }
  return fn ? { fn, name } : null;
}

for (const f of found) {
  const token = tokenFor(f.hex, f.prop);
  if (mode === 'report' || f.ctx.kind !== mode || !token) { left.push({ ...f, token }); continue; }

  if (mode === 'factory') {
    if (!paramDone.has(f.ctx.call)) {
      const e = themeParamEdit(f.ctx.call, f.sf);
      if (e === 'unsupported') { left.push({ ...f, token, why: 'factory shape' }); continue; }
      if (e) add(f, e);
      paramDone.add(f.ctx.call);
    }
    add(f, { start: f.start, end: f.end, text: `th.colors.${token}` });
    rewritten++;
  }

  // A literal in a component's own body: an inline style, an SVG prop, a
  // placeholder colour. The component reads the theme with useTheme().
  if (mode === 'function') {
    const owner = topLevelFunction(f.node, f.sf);
    const ok = owner?.name && (/^[A-Z]/.test(owner.name) || /^use[A-Z]/.test(owner.name)) && owner.fn.body && ts.isBlock(owner.fn.body);
    if (!ok) { left.push({ ...f, token, why: 'not in a component' }); continue; }
    if (!paramDone.has(owner.fn)) {
      const body = owner.fn.body;
      if (!/\bconst th = useTheme\(\)/.test(body.getText(f.sf))) {
        const eol = f.text.includes('\r\n') ? '\r\n' : '\n';
        const first = body.statements[0];
        const indent = first ? /^[ \t]*/.exec(f.text.slice(f.text.lastIndexOf('\n', first.getStart(f.sf)) + 1))[0] : '  ';
        add(f, { start: body.getStart(f.sf) + 1, end: body.getStart(f.sf) + 1, text: `${eol}${indent}const th = useTheme();` });
      }
      needsUseTheme.add(f.path);
      paramDone.add(owner.fn);
    }
    const bare = ts.isJsxAttribute(f.node.parent);
    add(f, { start: f.start, end: f.end, text: bare ? `{th.colors.${token}}` : `th.colors.${token}` });
    rewritten++;
  }

  // A sheet built inside a named function that is handed to makeComfortStyles:
  //   function makeStyles(t: ComfortTokens, b: AccentTokens) { return StyleSheet.create({...}) }
  // The function gains the theme as a third parameter.
  if (mode === 'stylesheet') {
    let fn = f.ctx.call.parent;
    while (fn && !ts.isFunctionDeclaration(fn)) fn = fn.parent;
    if (!fn || fn.parameters.length !== 2) { left.push({ ...f, token, why: 'sheet shape' }); continue; }
    if (!paramDone.has(fn)) {
      const lastParam = fn.parameters[fn.parameters.length - 1];
      add(f, { start: lastParam.getEnd(), end: lastParam.getEnd(), text: ', th: Theme' });
      needsThemeType.add(f.path);
      paramDone.add(fn);
    }
    add(f, { start: f.start, end: f.end, text: `th.colors.${token}` });
    rewritten++;
  }
}

if (mode !== 'report') {
  for (const [path, { text, list }] of edits) {
    let out = text;
    for (const e of list.sort((p, q) => q.start - p.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
    if (needsThemeType.has(path) && !/import type \{[^}]*\bTheme\b[^}]*\} from '@\/theme\/theme';/.test(out)) {
      const eol = out.includes('\r\n') ? '\r\n' : '\n';
      const lastImport = [...out.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop();
      const at = lastImport.index + lastImport[0].replace(/\r$/, '').length;
      out = out.slice(0, at) + `${eol}import type { Theme } from '@/theme/theme';` + out.slice(at);
    }
    if (needsUseTheme.has(path) && !/\buseTheme\b[^;]*from '@\/theme\/theme-context'/.test(out)) {
      const eol = out.includes('\r\n') ? '\r\n' : '\n';
      const lastImport = [...out.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop();
      const at = lastImport.index + lastImport[0].replace(/\r$/, '').length;
      out = out.slice(0, at) + `${eol}import { useTheme } from '@/theme/theme-context';` + out.slice(at);
    }
    writeFileSync(path, out);
  }
  console.log(`${mode}: rewrote ${rewritten} literals in ${edits.size} files`);
}

const tally = new Map();
for (const f of left) { const k = `${f.ctx.kind.padEnd(10)} ${f.hex.padEnd(9)} ${(f.prop ?? '(none)').padEnd(22)} ${f.token ? '-> ' + f.token : 'undecided'}`; tally.set(k, (tally.get(k) || 0) + 1); }
console.log(`\n${left.length} literals not rewritten in this pass:`);
for (const [k, v] of [...tally].sort((a, b) => b[1] - a[1]).slice(0, process.argv.includes('--all') ? 999 : 40)) console.log('  ', String(v).padStart(4), k);
if (process.argv.includes('--where')) for (const f of left.filter(f => !f.token)) console.log(`  ${f.file}:${f.line}  ${f.hex}  ${f.prop ?? ''}  [${f.ctx.kind}]`);
