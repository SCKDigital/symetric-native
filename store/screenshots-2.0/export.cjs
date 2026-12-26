// Exports the cards as store-sized PNGs.
//   NODE_PATH=../../scripts/data-film/node_modules node export.cjs [cards-dir]
// cards-dir holds Final1..7.dc.html (default canvas/project; pass a folder of
// files saved from the live canvas to pick up edits made on its page).
// Sizes: Play Console's phone slot takes 9:16 (it turned down 2:1 and taller
// on 2026-12-26), so its set is the top 1206 x 2144 of each card at 1.5x, with
// the last card's mark and web address moved up to stay in the frame.
// App Store sets are the whole card at 6.9 inch and 6.3 inch sizes.
const fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const dir = path.resolve(process.argv[2] || path.join(__dirname, 'canvas/project'));
const src = fs.readFileSync(path.join(__dirname, 'variations.cjs'), 'utf8');
const pairs = block => { const o = {}; const body = src.split('const ' + block + ' = {')[1].split('};')[0]; for (const m of body.matchAll(/([a-z0-9]+): '([^']+)'/gi)) o[m[1]] = m[2]; return o; };
const BLOB = pairs('BLOB'), LOCAL = pairs('LOCAL');
const url = f => 'file:///' + path.join(__dirname, f).split(path.sep).join('/');
const SETS = [
  { name: 'google-play', w: 1809, h: 3216, scale: 1.5, cssH: 2144, lift: 160 },
  { name: 'app-store-6.9', w: 1320, h: 2868, scale: 1320 / 1206, cssH: 2620 },
  { name: 'app-store-6.3', w: 1206, h: 2622, scale: 1, cssH: 2622 },
];
(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--allow-file-access-from-files'] });
  for (let i = 1; i <= 7; i++) {
    const html = fs.readFileSync(path.join(dir, 'Final' + i + '.dc.html'), 'utf8');
    const title = html.split('<title>')[1].split('</title>')[0];
    const head = html.split('<helmet>')[1].split('</helmet>')[0];
    let body = html.split('</helmet>')[1].split('</x-dc>')[0];
    for (const k of Object.keys(BLOB)) body = body.split('/_blob/' + BLOB[k]).join(url(LOCAL[k]));
    if (body.includes('/_blob/')) throw new Error('card ' + i + ' uses a picture with no local copy');
    const page = path.join(__dirname, 'export', '_card.html');
    fs.mkdirSync(path.dirname(page), { recursive: true });
    fs.writeFileSync(page, '<!doctype html><html><head><meta charset="utf-8">' + head + '</head><body>' + body + '</body></html>');
    for (const s of SETS) {
      const pg = await b.newPage();
      await pg.setViewport({ width: 1206, height: 2622, deviceScaleFactor: s.scale });
      await pg.goto('file:///' + page.split(path.sep).join('/'), { waitUntil: 'networkidle0' });
      await pg.evaluate(() => document.fonts.ready);
      if (s.lift && i === 7) await pg.evaluate(lift => { for (const el of document.querySelectorAll('body > div > img, body > div > p')) { const t = parseFloat(el.style.top); if (t > 1500) el.style.top = (t - lift) + 'px'; } }, s.lift);
      const out = path.join(__dirname, 'export', s.name);
      fs.mkdirSync(out, { recursive: true });
      const raw = await pg.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1206, height: s.cssH }, omitBackground: false });
      fs.writeFileSync(path.join(out, title + '.png'), raw);
      const w = raw.readUInt32BE(16), h = raw.readUInt32BE(20);
      if (w !== s.w || h !== s.h) console.log('SIZE MISMATCH', s.name, title, w + 'x' + h);
      await pg.close();
    }
    console.log('exported', title);
  }
  fs.unlinkSync(path.join(__dirname, 'export', '_card.html'));
  await b.close();
})();
