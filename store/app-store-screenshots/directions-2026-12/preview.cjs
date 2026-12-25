// Local preview of the strips: unwraps each artboard into a plain page and screenshots it in two halves.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const [, , canvasDir, assetsDir, outDir, chrome] = process.argv;
const BLOBS = {
  '063d767687611c1727552b58d39d11c6': 'ribbons-wide.svg', eef4d11c5654d1b6ef8829c77f4e34af: 'ribbons-card.svg',
  c41b950603fc75ec58599c87933644a6: 'lanes-dark.svg', aa8af93b7793f1a5b63cc67ce661e0dd: 'lanes-paper.svg',
  f0c3942d2fec7aa463d1010df6125703: 'days-90.svg', f9f7dd56b6055477b754bc627e7ac84c: 'weekdays.svg',
  '96c627d090385d32de21bf818bf6ec50': 'dizziness.svg', '777a4dda0a09af85548b6a0ff48787c1': 'pair.svg',
  d5ec97fbc6707a1a61ff57df75535e2f: 'symetric-mark.svg',
  '07857f46970026e2d464a78465872a7c': 'lanes-paper-tall.svg', d1fdf3837648bc92fc12850288a63bb8: 'ribbons-tall.svg',
  '6080b65709a67b191361bec085b8a60d': 'dizziness-tall.svg', ff1413aa49a37b9dc476ea24b758b696: 'pair-tall.svg',
};
fs.mkdirSync(outDir, { recursive: true });
const url = (p) => 'file:///' + p.split(path.sep).join('/');
const css = fs.readFileSync(path.join(canvasDir, 'shots.css'), 'utf8');
const only = process.argv[6];
for (const file of fs.readdirSync(canvasDir).filter((f) => f.endsWith('.dc.html'))) {
  if (only && !file.startsWith(only)) continue;
  const src = fs.readFileSync(path.join(canvasDir, file), 'utf8');
  const body = src.slice(src.indexOf('<x-dc>') + 6, src.indexOf('</x-dc>'));
  const helmet = body.slice(body.indexOf('<helmet>') + 8, body.indexOf('</helmet>'));
  let markup = body.slice(body.indexOf('</helmet>') + 9);
  for (const id in BLOBS) markup = markup.split('/_blob/' + id).join(url(path.join(assetsDir, BLOBS[id])));
  for (const half of [0, 1]) {
    const page = `<!doctype html><html><head><meta charset="utf-8">${helmet}<style>${css}</style><style>html{background:#333}body{margin:0;width:2258px;overflow:hidden}.strip{transform:translateX(${-half * 2270}px)}</style></head><body>${markup}</body></html>`;
    const name = file.replace('.dc.html', '') + '-' + (half + 1);
    const html = path.join(outDir, name + '.html');
    fs.writeFileSync(html, page);
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--virtual-time-budget=6000', '--window-size=2258,932', '--screenshot=' + path.join(outDir, name + '.png'), url(html)], { stdio: 'ignore' });
    console.log(name);
  }
}
