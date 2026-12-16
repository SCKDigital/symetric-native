// Moves the static data-colour constants and helpers onto the theme.
//
//   BODY_COLOR                              -> th.data.body
//   UNKNOWN_FACTOR_COLOR                    -> th.colors.unknownFactor
//   getDomainColorFromProfile(d, profile)   -> th.dataColor(d)
//   getDomainColor(d)                       -> th.dataColor(d)
//
// `th` comes from the style factory's last parameter, or from useTheme() in a
// component body. Anything used outside both is listed for a person.
//
//   node scripts/theme-migration/data-colours.mjs [--dry]
//
// One-off tooling for the move to themes.

import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { createRequire } from 'node:module';

import { ROOT, sourceFiles } from './analyse.mjs';

const ts = createRequire(import.meta.url)('typescript');
const dry = process.argv.includes('--dry');
const IDENT = { BODY_COLOR: 'th.data.body', UNKNOWN_FACTOR_COLOR: 'th.colors.unknownFactor' };
const CALLS = new Set(['getDomainColorFromProfile', 'getDomainColor']);
const FACTORIES = { makeThemeStyles: [], makeAccentStyles: ['_b'], makeComfortStyles: ['_t', '_b'] };
const manual = [];
let count = 0, files = 0;

for (const path of sourceFiles()) {
  if (/[\\/]lib[\\/]domains\.ts$|[\\/]constants[\\/]/.test(path)) continue;
  const text = readFileSync(path, 'utf8');
  if (!/\b(BODY_COLOR|UNKNOWN_FACTOR_COLOR|getDomainColor(FromProfile)?)\b/.test(text)) continue;
  const rel = relative(ROOT, path).replace(/\\/g, '/');
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const edits = [], done = new Set();
  let needsUseTheme = false, needsThemeType = false;

  /** Make `th` available where `node` sits; false if it can't be. */
  function provideTheme(node) {
    let top = null, topName = null;
    for (let n = node.parent; n && n !== sf; n = n.parent) {
      if (ts.isCallExpression(n) && FACTORIES[n.expression.getText()]) {
        const fn = n.arguments[0];
        if (!fn || !(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return false;
        if (done.has(fn)) return true;
        const names = fn.parameters.map(p => p.name.getText());
        if (!names.includes('th')) {
          const pad = FACTORIES[n.expression.getText()];
          if (names.length > pad.length) return false;
          edits.push({ start: fn.getStart(sf), end: fn.equalsGreaterThanToken.getStart(sf), text: `(${[...names, ...pad.slice(names.length), 'th'].join(', ')}) ` });
        }
        done.add(fn);
        return true;
      }
      if (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
        top = n; topName = n.name?.getText() ?? null;
        for (let p = n.parent; p && p !== sf; p = p.parent) {
          if (ts.isVariableDeclaration(p)) { topName = topName ?? p.name.getText(); break; }
          if (!(ts.isCallExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) break;
        }
      }
    }
    if (!top) return false;
    // function makeStyles(t, b[, th]) handed to makeComfortStyles
    if (ts.isFunctionDeclaration(top) && topName === 'makeStyles') {
      if (!done.has(top) && !top.parameters.some(p => p.name.getText() === 'th')) {
        const last = top.parameters[top.parameters.length - 1];
        edits.push({ start: last.getEnd(), end: last.getEnd(), text: ', th: Theme' });
        needsThemeType = true;
      }
      done.add(top);
      return true;
    }
    const isComponentOrHook = topName && (/^[A-Z]/.test(topName) || /^use[A-Z]/.test(topName));
    if (!isComponentOrHook || !top.body || !ts.isBlock(top.body)) return false;
    if (!done.has(top)) {
      if (!/\bconst th = useTheme\(\)/.test(top.body.getText(sf))) {
        const first = top.body.statements[0];
        const indent = first ? /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', first.getStart(sf)) + 1))[0] : '  ';
        edits.push({ start: top.body.getStart(sf) + 1, end: top.body.getStart(sf) + 1, text: `${eol}${indent}const th = useTheme();` });
      }
      needsUseTheme = true;
      done.add(top);
    }
    return true;
  }

  const where = node => `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1}`;
  const visit = node => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && CALLS.has(node.expression.text)) {
      if (provideTheme(node)) { edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `th.dataColor(${node.arguments[0].getText(sf)})` }); count++; }
      else manual.push(`${where(node)}  ${node.expression.text}() outside a component or style factory`);
      node.arguments.forEach(visit);
      return;
    }
    if (ts.isIdentifier(node) && IDENT[node.text] && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node)) {
      if (provideTheme(node)) { edits.push({ start: node.getStart(sf), end: node.getEnd(), text: IDENT[node.text] }); count++; }
      else manual.push(`${where(node)}  ${node.text} outside a component or style factory`);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length) continue;
  files++;
  if (dry) continue;

  let out = text;
  // A nested call's edit sits inside its parent's; apply inner (later) ones first and skip overlaps.
  edits.sort((p, q) => q.start - p.start || q.end - p.end);
  let floor = Infinity;
  for (const e of edits) { if (e.end > floor) continue; out = out.slice(0, e.start) + e.text + out.slice(e.end); floor = e.start; }

  const addImport = line => { const last = [...out.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop(); const at = last.index + last[0].replace(/\r$/, '').length; out = out.slice(0, at) + eol + line + out.slice(at); };
  if (needsUseTheme && !/\buseTheme\b[^;]*from '@\/theme\/theme-context'/.test(out)) addImport(`import { useTheme } from '@/theme/theme-context';`);
  if (needsThemeType && !/import type \{[^}]*\bTheme\b[^}]*\} from '@\/theme\/theme';/.test(out)) addImport(`import type { Theme } from '@/theme/theme';`);

  // Drop names from the domains import that nothing uses any more.
  out = out.replace(/import \{([^}]*)\} from '@\/lib\/domains';/, (m, names) => {
    const body = out.replace(m, '');
    const kept = names.split(',').map(s => s.trim()).filter(Boolean).filter(n => new RegExp(`\\b${n.replace(/^type\s+/, '').split(/\s+as\s+/).pop()}\\b`).test(body));
    return kept.length ? `import { ${kept.join(', ')} } from '@/lib/domains';` : '';
  });
  writeFileSync(path, out);
}

console.log(`${dry ? 'would rewrite' : 'rewrote'} ${count} uses in ${files} files`);
if (manual.length) console.log(`\n${manual.length} left for a person:\n` + manual.map(m => '  ' + m).join('\n'));
