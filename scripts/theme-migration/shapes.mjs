// Moves shapes onto the design system's radii and control sizes, by rule.
//
// The old screens used a 12px radius for nearly everything. The design system
// gives each kind of thing its own shape (docs/design-system/README.md, Shape
// and space; Controls and boxes):
//
//   primary and destructive buttons   pill, at least 48px tall
//   outlined buttons                  pill, at least 48px tall
//   pills, tags and choice chips      pill
//   text fields                       16px
//   cards                             22px
//   the big cards on Today            30px
//
// A style is classified from what it is made of (its fill, border, padding and
// name), never from its radius alone. Anything that fits no rule is left as it
// was and listed with --where.
//
//   node scripts/theme-migration/shapes.mjs            apply
//   node scripts/theme-migration/shapes.mjs --dry      classify only
//
// One-off tooling for the move to themes.

import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { createRequire } from 'node:module';

import { ROOT, sourceFiles } from './analyse.mjs';

const ts = createRequire(import.meta.url)('typescript');
const dry = process.argv.includes('--dry');
const FACTORIES = new Set(['makeAccentStyles', 'makeComfortStyles', 'makeThemeStyles', 'StyleSheet.create']);

const BRAND_FILL = /^(b\.fill|b\.fillAlt|b\.signIn|t\.accent|th\.colors\.brand|accent\.fill)$/;
const tally = new Map(), samples = new Map(), skipped = [];
let changed = 0, files = 0;

function classify(name, p) {
  const radius = Number(p.borderRadius);
  if (!Number.isFinite(radius) || radius < 6 || radius > 28) return null;
  // The big cards on Today are the app's question cards: the full card radius.
  if (radius > 20) return p.backgroundColor === 'th.colors.surface' ? 'hero' : null;
  const fixedBox = p.width !== undefined && p.height !== undefined;
  const padded = p.padding !== undefined || p.paddingVertical !== undefined || p.paddingHorizontal !== undefined;
  const lower = name.toLowerCase();
  const isText = p.fontSize !== undefined;
  if (fixedBox || isText && !/input|notes|textarea|field/.test(lower)) {
    return /input|notes|textarea|field/.test(lower) ? 'field' : null;
  }
  if (/input|textarea|notes(?!count)|field(?!label)/.test(lower)) return 'field';
  if (BRAND_FILL.test(p.backgroundColor ?? '') && padded) return 'button';
  if (p.backgroundColor === 'th.colors.danger' && padded) return 'button';
  if (/(button|btn|cta|submit|save|cancel)(?!text|label)/.test(lower) && padded && !/row|group|wrap|bar/.test(lower)) return 'button';
  if (/pill|tag|chip|badge/.test(lower) && padded) return 'pill';
  if (/tab|seg/.test(lower)) return null;
  if (p.backgroundColor === 'th.colors.surface' && !/row|item|option|dropdown|menu|toast|banner|tooltip/.test(lower) && (padded || /card$|block$|box$/.test(lower))) return 'card';
  return null;
}

for (const path of sourceFiles()) {
  const text = readFileSync(path, 'utf8');
  if (!/borderRadius/.test(text)) continue;
  const rel = relative(ROOT, path).replace(/\\/g, '/');
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const edits = [];
  let usesRadius = false, usesSize = false;

  const visit = node => {
    if (ts.isPropertyAssignment(node) && ts.isObjectLiteralExpression(node.initializer)) {
      // Is this a named style directly inside a sheet?
      let inSheet = false;
      for (let n = node.parent; n; n = n.parent) {
        if (ts.isCallExpression(n) && FACTORIES.has(n.expression.getText())) { inSheet = true; break; }
        if (ts.isFunctionDeclaration(n) && n.name?.getText() === 'makeStyles') { inSheet = true; break; }
      }
      const obj = node.initializer;
      const props = {};
      const nodes = {};
      for (const pr of obj.properties) if (ts.isPropertyAssignment(pr)) { props[pr.name.getText()] = pr.initializer.getText(sf); nodes[pr.name.getText()] = pr; }
      if (inSheet && props.borderRadius !== undefined) {
        const name = node.name.getText();
        const kind = classify(name, props);
        const key = kind ?? 'left alone';
        tally.set(key, (tally.get(key) || 0) + 1);
        if (!samples.has(key)) samples.set(key, new Set());
        samples.get(key).add(name);
        if (!kind) skipped.push(`${rel}  ${name}  radius ${props.borderRadius}`);
        else {
          const radius = { button: 'RADIUS.pill', pill: 'RADIUS.pill', field: 'RADIUS.field', card: 'RADIUS.tile', hero: 'RADIUS.card' }[kind];
          edits.push({ start: nodes.borderRadius.initializer.getStart(sf), end: nodes.borderRadius.initializer.getEnd(), text: radius });
          usesRadius = true;
          if (kind === 'button' && props.minHeight === undefined && props.height === undefined) {
            // A small inline button grows to the minimum target, not the full control height.
            const height = /small|edit|flag|mini|inline|add|side|diffuse/i.test(name) ? 'SIZE.target' : 'SIZE.control';
            const extra = `, minHeight: ${height}${props.justifyContent === undefined ? ", justifyContent: 'center'" : ''}`;
            edits.push({ start: nodes.borderRadius.getEnd(), end: nodes.borderRadius.getEnd(), text: extra });
            usesSize = true;
          }
          changed++;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length || dry) continue;

  let out = text;
  for (const e of edits.sort((p, q) => q.start - p.start || q.end - p.end)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  const names = [usesRadius && 'RADIUS', usesSize && 'SIZE'].filter(Boolean);
  const existing = /import \{([^}]*)\} from '@\/theme\/tokens\.generated';/.exec(out);
  if (existing) out = out.replace(existing[0], `import { ${[...new Set([...existing[1].split(',').map(s => s.trim()).filter(Boolean), ...names])].sort().join(', ')} } from '@/theme/tokens.generated';`);
  else {
    const eol = out.includes('\r\n') ? '\r\n' : '\n';
    const last = [...out.matchAll(/^import [^;]*;[ \t]*\r?$/gm)].pop();
    const at = last.index + last[0].replace(/\r$/, '').length;
    out = out.slice(0, at) + `${eol}import { ${names.join(', ')} } from '@/theme/tokens.generated';` + out.slice(at);
  }
  writeFileSync(path, out);
  files++;
}

console.log(`${dry ? 'would change' : 'changed'} ${changed} styles${dry ? '' : ` in ${files} files`}\n`);
for (const [k, v] of [...tally].sort((a, b) => b[1] - a[1])) console.log(String(v).padStart(4), k.padEnd(11), [...samples.get(k)].slice(0, 14).join(', '));
if (process.argv.includes('--where')) console.log('\n' + skipped.join('\n'));
