// Classifies every hex colour literal in src/ by where it sits and which style
// property it feeds, so the move onto theme tokens can be done by rule.
//
//   node scripts/theme-migration/analyse.mjs            summary
//   node scripts/theme-migration/analyse.mjs --json     every literal, as JSON

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

export const ROOT = new URL('../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
export const SRC = join(ROOT, 'src');

// Not interface colour: the PDF is print, the theme folder is the source, the
// accent file is being retired whole.
const SKIP = [/[\\/]lib[\\/]report[\\/]/, /[\\/]theme[\\/]/, /[\\/]constants[\\/]accents\.ts$/, /[\\/]lib[\\/]demo[\\/]/];

export function sourceFiles(dir = SRC, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !SKIP.some(r => r.test(p))) out.push(p);
  }
  return out;
}

const HEX = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8}|[0-9a-fA-F]{3})$/;
const FACTORIES = new Set(['makeAccentStyles', 'makeComfortStyles', 'makeThemeStyles']);

/** The property or JSX attribute a literal is the value of, looking up through
 *  conditionals, arrays and parentheses. */
export function propertyOf(node) {
  let n = node;
  while (n.parent) {
    const p = n.parent;
    if (ts.isPropertyAssignment(p) && p.initializer === n) return p.name.getText();
    if (ts.isJsxAttribute(p)) return p.name.getText();
    if (ts.isJsxExpression(p) || ts.isConditionalExpression(p) || ts.isParenthesizedExpression(p) || ts.isBinaryExpression(p) || ts.isArrayLiteralExpression(p) || ts.isAsExpression(p) || ts.isTemplateSpan(p)) { n = p; continue; }
    if (ts.isVariableDeclaration(p) && p.initializer === n) return 'const ' + p.name.getText();
    return null;
  }
  return null;
}

/** Where the literal lives: inside a style factory (which is handed the theme),
 *  inside a module-level StyleSheet.create, inside a function, or at module level. */
export function contextOf(node) {
  let fn = null;
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isCallExpression(n)) {
      const callee = n.expression.getText();
      if (FACTORIES.has(callee)) return { kind: 'factory', callee, call: n };
      if (callee === 'StyleSheet.create' && !fn) return { kind: 'stylesheet', call: n };
    }
    if (!fn && (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n))) fn = n;
  }
  return fn ? { kind: 'function', fn } : { kind: 'module' };
}

export function analyse() {
  const found = [];
  for (const file of sourceFiles()) {
    const text = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = node => {
      if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && HEX.test(node.text)) {
        found.push({ node, sf, path: file, text, file: relative(ROOT, file).replace(/\\/g, '/'), start: node.getStart(sf), end: node.getEnd(), hex: node.text.toLowerCase(), prop: propertyOf(node), ctx: contextOf(node), line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1 });
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return found;
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('theme-migration/analyse.mjs')) {
  const found = analyse();
  if (process.argv.includes('--json')) { console.log(JSON.stringify(found.map(({ node, sf, ctx, ...rest }) => ({ ...rest, ctx: ctx.kind })))); process.exit(0); }
  const tally = (key) => { const m = new Map(); for (const f of found) m.set(key(f), (m.get(key(f)) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]); };
  console.log(`${found.length} colour literals in ${new Set(found.map(f => f.file)).size} files\n`);
  console.log('by context:'); for (const [k, v] of tally(f => f.ctx.kind + (f.ctx.callee ? ' ' + f.ctx.callee : ''))) console.log('  ', String(v).padStart(4), k);
  console.log('\nby property:'); for (const [k, v] of tally(f => f.prop ?? '(none)').slice(0, 22)) console.log('  ', String(v).padStart(4), k);
  console.log('\nby colour and property (top 45):'); for (const [k, v] of tally(f => f.hex + '  ' + (f.prop ?? '(none)')).slice(0, 45)) console.log('  ', String(v).padStart(4), k);
}
