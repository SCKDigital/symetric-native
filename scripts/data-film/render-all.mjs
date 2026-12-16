// Renders films to out/.
//   node render-all.mjs          the seven data films
//   node render-all.mjs boards   one film per artboard, to out/boards/
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const kebab = (s) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
const render = (id, file) => execFileSync('npx', ['remotion', 'render', 'src/index.ts', id, file], { stdio: 'inherit', shell: true });

if (process.argv[2] === 'boards') {
  const { boards } = JSON.parse(fs.readFileSync('src/boards.generated.json', 'utf8'));
  for (const b of boards) render(b.id, `out/boards/${b.id}.mp4`);
} else {
  const { frames } = JSON.parse(fs.readFileSync('src/checkin.generated.json', 'utf8'));
  // CheckIn is only there once record-checkin.mjs has run.
  for (const id of ['NinetyDays', 'Wednesdays', 'Notes', 'Pairs', 'Month', 'Number', 'Paper', ...(frames.length ? ['CheckIn'] : [])]) render(id, `out/${kebab(id)}.mp4`);
}
