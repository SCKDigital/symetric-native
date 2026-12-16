// Turns module-level `const styles = StyleSheet.create({...})` into a theme
// factory, and adds the hook call to every component that uses the sheet.
//
//   const styles = StyleSheet.create({ ... });
// becomes
//   const useStyles = makeThemeStyles(th => ({ ... }));
// and each top-level component or hook that mentions `styles` gains
//   const styles = useStyles();
// as its first line.
//
// It does not touch colours: run `codemod.mjs factory` afterwards, which now
// sees these sheets as factories.
//
//   node scripts/theme-migration/stylesheets.mjs          apply
//   node scripts/theme-migration/stylesheets.mjs --dry    list what would change
//
// One-off tooling for the move to themes.

import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { createRequire } from 'node:module';

import { ROOT, sourceFiles } from './analyse.mjs';

const ts = createRequire(import.meta.url)('typescript');
const dry = process.argv.includes('--dry');
const manual = [];
let converted = 0;

/** The top-level function a node sits in, with the name it is declared under. */
function topLevelFunction(node, sf) {
  let fn = null, name = null;
  for (let n = node; n && n !== sf; n = n.parent) {
    if (ts.isFunctionDeclaration(n) || ts.isArrowFunction(n) || ts.isFunctionExpression(n)) {
      fn = n;
      name = n.name?.getText() ?? null;
      // const Thing = memo(function Thing() {}) / const Thing = () => {}
      for (let p = n.parent; p && p !== sf; p = p.parent) {
        if (ts.isVariableDeclaration(p)) { name = name ?? p.name.getText(); break; }
        if (!(ts.isCallExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p))) break;
      }
    }
  }
  return fn ? { fn, name } : null;
}

for (const path of sourceFiles()) {
  const text = readFileSync(path, 'utf8');
  if (!/^const \w+ = StyleSheet\.create\(/m.test(text)) continue;
  const rel = relative(ROOT, path).replace(/\\/g, '/');
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const edits = [];

  for (const stmt of sf.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      const init = decl.initializer;
      if (!init || !ts.isCallExpression(init) || init.expression.getText() !== 'StyleSheet.create') continue;
      const sheet = decl.name.getText();
      let hook = 'use' + sheet[0].toUpperCase() + sheet.slice(1);
      if (new RegExp(`\\b(const|function) ${hook}\\b`).test(text)) hook = hook.replace(/^use/, 'useBase');

      // Every use of the sheet, grouped by the top-level function it is in.
      const owners = new Map();
      let blocked = false;
      const visit = node => {
        if (ts.isIdentifier(node) && node.text === sheet && node !== decl.name) {
          const p = node.parent;
          const isMember = ts.isPropertyAccessExpression(p) && p.name === node;
          const isKey = (ts.isPropertyAssignment(p) && p.name === node) || ts.isBindingElement(p) || ts.isParameter(p);
          if (!isMember && !isKey) {
            const owner = topLevelFunction(node, sf);
            if (!owner) { manual.push(`${rel}: \`${sheet}\` is used at module level (line ${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1})`); blocked = true; }
            else owners.set(owner.fn, owner.name);
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);

      for (const [fn, name] of owners) {
        const isComponentOrHook = name && (/^[A-Z]/.test(name) || /^use[A-Z]/.test(name));
        if (!isComponentOrHook) { manual.push(`${rel}: \`${name ?? '(anonymous)'}\` uses \`${sheet}\` but is not a component or hook`); blocked = true; continue; }
        if (!fn.body || !ts.isBlock(fn.body)) { manual.push(`${rel}: \`${name}\` has no block body to add the hook to`); blocked = true; continue; }
        const indent = /^[ \t]*/.exec(text.slice(text.lastIndexOf('\n', fn.body.statements[0]?.getStart(sf) ?? fn.body.getStart(sf)) + 1))[0] || '  ';
        edits.push({ start: fn.body.getStart(sf) + 1, end: fn.body.getStart(sf) + 1, text: `${eol}${indent}const ${sheet} = ${hook}();` });
      }
      if (blocked) continue;

      edits.push({ start: decl.name.getStart(sf), end: decl.name.getEnd(), text: hook });
      edits.push({ start: init.expression.getStart(sf), end: init.arguments[0].getStart(sf), text: 'makeThemeStyles(th => (' });
      edits.push({ start: init.arguments[0].getEnd(), end: init.getEnd(), text: '))' });
      converted++;
    }
  }
  if (!edits.length) continue;

  let out = text;
  for (const e of edits.sort((p, q) => q.start - p.start || q.end - p.end)) out = out.slice(0, e.start) + e.text + out.slice(e.end);

  // Imports: add makeThemeStyles, and drop StyleSheet if nothing else uses it.
  const existing = /import \{([^}]*)\} from '@\/lib\/accent-styles';/.exec(out);
  if (existing) out = out.replace(existing[0], `import { ${[...new Set([...existing[1].split(',').map(s => s.trim()).filter(Boolean), 'makeThemeStyles'])].sort().join(', ')} } from '@/lib/accent-styles';`);
  else {
    const lastImport = [...out.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop();
    const at = lastImport.index + lastImport[0].length;
    out = out.slice(0, at) + `${eol}import { makeThemeStyles } from '@/lib/accent-styles';` + out.slice(at);
  }
  if (!/\bStyleSheet\./.test(out)) {
    out = out.replace(/import \{([^}]*)\} from 'react-native';/, (m, names) => {
      const kept = names.split(',').map(s => s.trim()).filter(s => s && s !== 'StyleSheet');
      return kept.length ? `import { ${kept.join(', ')} } from 'react-native';` : '';
    });
  }

  if (dry) console.log(`would convert ${rel}`);
  else writeFileSync(path, out);
}

console.log(`${dry ? 'would convert' : 'converted'} ${converted} sheets`);
if (manual.length) console.log(`\n${manual.length} left for a person:\n` + manual.map(m => '  ' + m).join('\n'));
