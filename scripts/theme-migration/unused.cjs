// Removes the variables the theme move left unused: `profile` read only to
// pick a colour, an `accent` nobody reads, a helper import.
//
//   npx eslint src -f json > report.json
//   node scripts/theme-migration/unused.cjs report.json
//
// One-off tooling for the move to themes.

const fs = require('fs');

const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
let fixed = 0;
const skipped = [];

for (const r of report) {
  const msgs = r.messages.filter(m => m.ruleId === '@typescript-eslint/no-unused-vars');
  if (!msgs.length) continue;
  const text = fs.readFileSync(r.filePath, 'utf8');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(eol);

  for (const m of msgs.sort((a, b) => b.line - a.line)) {
    const name = /'(\w+)'/.exec(m.message)[1];
    const i = m.line - 1;
    const line = lines[i];
    const wholeLine = new RegExp('^\\s*(const \\{ ' + name + ' \\}|const ' + name + ') = \\w+\\(\\);\\s*$');
    const soleImport = new RegExp('^import \\{ ' + name + ' \\} from [^;]+;\\s*$');
    if (wholeLine.test(line) || soleImport.test(line)) { lines.splice(i, 1); fixed++; continue; }
    // One name among several in a destructure or an import list.
    const next = line
      .replace(new RegExp('\\{ ' + name + ', '), '{ ')
      .replace(new RegExp(', ' + name + '(?= \\}|,)'), '');
    if (next !== line) { lines[i] = next; fixed++; } else skipped.push(r.filePath + ':' + m.line + ' ' + name);
  }
  fs.writeFileSync(r.filePath, lines.join(eol));
}
console.log('fixed', fixed, skipped.length ? 'skipped:\n  ' + skipped.join('\n  ') : '');
