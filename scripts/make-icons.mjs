// Regenerates the app icons from the real Symetric mark.
//
// What was there: Expo's template placeholder. The iOS .icon bundle is
// literally "expo-symbol 2.svg" plus a grid.png on Expo's default blue, and
// the PNGs are a blue chevron. None of it is this app's logo.
//
// The S, its placement and the five ribbons are read from the component's own
// files (symetric-logo.tsx, symetric-logo-ribbons.ts) and the colours from the
// generated theme tokens, so the icon and the in-app mark cannot drift apart.
//
//   node scripts/make-icons.mjs              writes assets/images
//   ICON_OUT=some/dir node scripts/make-icons.mjs   writes elsewhere, to look first

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const NATIVE = 'C:/Users/Sam/Symetric/symetric-native';
const OUT = process.env.ICON_OUT ?? `${NATIVE}/assets/images`;
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const logo = readFileSync(`${NATIVE}/src/components/symetric-logo.tsx`, 'utf8');
const ribbons = readFileSync(`${NATIVE}/src/components/symetric-logo-ribbons.ts`, 'utf8');
const tokens = readFileSync(`${NATIVE}/src/theme/tokens.generated.ts`, 'utf8');

const MARK_PATH = logo.match(/const MARK_PATH =\s*'([^']+)'/)[1];
const TRANSFORM = logo.match(/transform="(translate\([^"]+\))"/)[1];
// The five ribbons, top to bottom, each in its domain's Tidepool colour.
const RIBBON_DOMAINS = ribbons.match(/RIBBON_DOMAINS = \[([^\]]+)\]/)[1].split(',').map(x => x.trim().replace(/'/g, ''));
const RIBBON_PATHS = [...ribbons.match(/RIBBON_PATHS = \[([\s\S]*?)\] as const/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
if (RIBBON_PATHS.length !== RIBBON_DOMAINS.length) throw new Error('ribbon paths and domains do not match');
const tidepoolBlock = name => tokens.split(`export const ${name}`)[1].split('\n  tidepool: {\n')[1].split('\n  },')[0];
const tokenIn = (block, key) => block.match(new RegExp(`\\b${key}: '(#[0-9A-Fa-f]{6})'`))[1];
const DATA = tidepoolBlock('PUBLISHED_DATA_COLORS');
const RIBBONS = RIBBON_PATHS.map((d, i) => `<path d="${d}" fill="${tokenIn(DATA, RIBBON_DOMAINS[i])}"/>`).join('');
/** The S cut from the ribbons. `id` keeps the clip path unique per svg. */
const ribbonS = id => `<clipPath id="${id}"><path d="${MARK_PATH}"/></clipPath><g clip-path="url(#${id})">${RIBBONS}</g>`;

// ── The launcher tile ──────────────────────────────────────────────────────
//
// Tidepool's ground, read from the theme tokens. The launcher icon, splash and
// store art are always the Tidepool version, whatever theme a person has on
// (docs/design-system/README.md, Logo): a runtime preference cannot reach a
// PNG, and the icon is a brand decision of its own. Every ribbon reads at
// least 7.0:1 on it.
const FILL = tokenIn(tidepoolBlock('COLORS'), 'ground');

/** The mark alone, on a transparent ground, filling `scale` of the canvas. */
function markSvg(size, scale) {
  const span = 1024 * scale;
  const offset = (1024 - span) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
    <g transform="translate(${offset},${offset}) scale(${scale})">
      <g transform="${TRANSFORM}">${ribbonS('s')}</g>
    </g>
  </svg>`;
}

function tileSvg(size, radius, scale) {
  const span = 1024 * scale;
  const offset = (1024 - span) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
    <rect width="1024" height="1024" rx="${radius}" fill="${FILL}"/>
    <g transform="translate(${offset},${offset}) scale(${scale})">
      <g transform="${TRANSFORM}">${ribbonS('s')}</g>
    </g>
  </svg>`;
}

/** Solid, for the Android adaptive background layer. */
function solidSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${FILL}"/></svg>`;
}

/** White silhouette, which Android tints itself for themed icons. */
function monoSvg(size, scale) {
  const span = 1024 * scale;
  const offset = (1024 - span) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
    <g transform="translate(${offset},${offset}) scale(${scale})">
      <g transform="${TRANSFORM}"><path d="${MARK_PATH}" fill="#ffffff"/></g>
    </g>
  </svg>`;
}

function shoot(svg, w, h, outPath, transparent) {
  const html = `<!doctype html><html><head><style>
    html,body{margin:0;padding:0;background:${transparent ? 'transparent' : FILL};}
    svg{display:block}
  </style></head><body>${svg}</body></html>`;
  const tmp = join(tmpdir(), `icon-${Date.now()}-${Math.random().toString(36).slice(2)}.html`);
  writeFileSync(tmp, html);
  const args = [
    '--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    `--window-size=${w},${h}`, `--screenshot=${outPath}`,
  ];
  if (transparent) args.push('--default-background-color=00000000');
  args.push(`file:///${tmp.replace(/\\/g, '/')}`);
  execFileSync(CHROME, args, { stdio: ['ignore', 'ignore', 'ignore'] });
  console.log(`  ${outPath.split('/').pop().padEnd(32)} ${w}x${h}`);
}

console.log(`S and ribbons read from the component; tile ${FILL} read from the theme tokens\n`);

// Universal icon, and the iOS fallback. 22% corner radius matches the mark's own tile.
shoot(tileSvg(1024, 225.28, 1.41), 1024, 1024, `${OUT}/icon.png`, false);        // 10% margin top/bottom
// Android adaptive: background is a flat colour, foreground is the mark with
// the safe-zone margin the platform crops to.
shoot(solidSvg(512), 512, 512, `${OUT}/android-icon-background.png`, false);
// The safe zone is a CIRCLE of diameter 66/108 (radius 30.6% of the canvas),
// not a square inset: launchers mask to a circle or squircle, and anything
// outside it can be cut. Was 1.21 (16% square margin), which put the S's
// rounded top and bottom at 34.3% radius, and Android cropped both. 1.04
// puts the furthest pixel at ~29.5%, inside the circle with headroom.
const ADAPTIVE_SCALE = 1.04;
shoot(markSvg(512, ADAPTIVE_SCALE), 512, 512, `${OUT}/android-icon-foreground.png`, true);
shoot(monoSvg(512, ADAPTIVE_SCALE), 512, 512, `${OUT}/android-icon-monochrome.png`, true);
shoot(tileSvg(48, 10.5, 1.41), 48, 48, `${OUT}/favicon.png`, false);
// Splash sits on the app's own background, so the mark alone. Was scale 2.14,
// which this geometry (see markSvg/tileSvg's shared transform math: margin% =
// 50 - 28*scale) puts at -9.9% margin — the glyph's rounded caps were drawn
// past the canvas edge and lost, not just tightly cropped. 1.4 matches
// icon.png's own density instead of guessing a new one.
shoot(markSvg(228, 1.4), 228, 228, `${OUT}/splash-icon.png`, true);             // 10% margin, same as icon.png

// ── iOS .icon bundle ───────────────────────────────────────────────────────
// Scaled down from icon.png's own 1.41 (1.05, ~21% margin): this is the
// layer Xcode's Icon Composer renders from for the iOS 18+ Liquid Glass
// treatment, which adds its own specular/shadow layers and reserves more
// edge headroom than a flat icon needs — Apple's own guidance is to leave
// extra margin here specifically, not to fill the frame the way icon.png
// safely can.
// Follows ICON_OUT too, so a look-first run leaves the real bundle alone.
const ios = process.env.ICON_OUT ? `${OUT}/expo.icon` : `${NATIVE}/assets/expo.icon`;
mkdirSync(`${ios}/Assets`, { recursive: true });
writeFileSync(`${ios}/Assets/symetric-mark.svg`, markSvg(1024, 1.05));

const [r, g, b] = [1, 3, 5].map(i => (parseInt(FILL.slice(i, i + 2), 16) / 255).toFixed(5));
writeFileSync(`${ios}/icon.json`, JSON.stringify({
  fill: { 'automatic-gradient': `extended-srgb:${r},${g},${b},1.00000` },
  groups: [{ layers: [{ 'image-name': 'symetric-mark.svg', name: 'symetric-mark' }] }],
  'supported-platforms': { circles: ['watchOS'], squares: 'shared' },
}, null, 2) + '\n');
console.log(`  expo.icon/                       fill ${FILL} -> extended-srgb ${r},${g},${b}`);
