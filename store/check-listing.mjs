// Counts every field in the two listing files against its store limit.
// Run from the repo root: node store/check-listing.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const limits = {
  'name-au': 30, 'subtitle-au': 30, 'keywords-au': 100, 'promo-au': 170,
  'promo-au-april': 170, 'description-au': 4000,
  'name-gb': 30, 'subtitle-gb': 30, 'keywords-gb': 100,
  title: 30, short: 80, description: 4000,
};

let failed = false;
const fields = {};
for (const file of ['app-store-listing.md', 'play-store-listing.md']) {
  const text = readFileSync(join(here, file), 'utf8').replace(/\r\n/g, '\n');
  for (const m of text.matchAll(/```([a-z-]+)\n([\s\S]*?)\n```/g)) {
    const [, key, body] = m;
    if (!(key in limits)) continue;
    fields[key] = body;
    const ok = body.length <= limits[key];
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'OVER'} ${file} ${key}: ${body.length}/${limits[key]}`);
  }
}

// Apple treats a keyword that repeats the name or subtitle as wasted.
for (const loc of ['au', 'gb']) {
  const used = `${fields[`name-${loc}`]} ${fields[`subtitle-${loc}`]}`.toLowerCase().match(/[a-z]+/g) ?? [];
  const kws = (fields[`keywords-${loc}`] ?? '').split(',');
  const repeats = kws.filter((k) => used.includes(k));
  const dupes = kws.filter((k, i) => kws.indexOf(k) !== i);
  const short = kws.filter((k) => k.length < 3);
  if (repeats.length || dupes.length || short.length) {
    failed = true;
    console.log(`BAD  keywords-${loc}: repeats [${repeats}] duplicates [${dupes}] too short [${short}]`);
  }
}

// Words the store rules or the brand rules keep out of listing text.
const banned = /\u00b7|!|#1|\bbest\b|\bfree\b|wellness|\bmonitor|\bdetect|\bpredict|Android|Google Play/i;
for (const [key, body] of Object.entries(fields)) {
  const hit = body.match(banned);
  if (hit) { failed = true; console.log(`BAD  ${key}: contains "${hit[0]}"`); }
}

process.exit(failed ? 1 : 0);
