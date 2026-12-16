# Data films

Marketing videos drawn in code ([Remotion](https://www.remotion.dev)) from the
sample dataset and the app's own colour file. Nothing is typed in by hand:

- **Colours and the mark** are parsed out of `src/lib/domains.ts` and
  `src/components/symetric-logo.tsx` by `prepare-data.mjs`.
- **Numbers** come from `src/lib/demo/aisha-tables.json`. Every figure on
  screen (the weekday gap, the week count) is computed from those rows, so
  rebuilding the sample data changes the film.

This is its own package, so Remotion never enters the app's dependencies.

```
cd scripts/data-film
npm install
npm run studio    # preview and scrub in the browser
npm run render:all   # every film, to out/
```

## Films

All 1080 x 1920, 30fps. `npm run render:all` renders every one to `out/`.

| Id | Length | What it does |
|---|---|---|
| `NinetyDays` | 11s | Every check-in arrives as a stripe, then the film closes in on the weekday that stands out. |
| `Wednesdays` | 8s | The question, then the average-by-weekday chart and the gap. |
| `Notes` | 10s | Scribbled notes land, then recede behind two real findings. The notes are a dramatisation; the findings are not. |
| `Pairs` | 11s | Three links drawn one at a time: two from the detector's own output, one weekday link. |
| `Month` | 9s | The last 30 days as a calendar; missed days are blanks. The headline count is computed. |
| `Number` | 8s | The gap, huge, counting up, then the ninety days it came from. |
| `Paper` | 10s | A report page slides in and a pen marks it. Every line on the page is computed or read from the sample tables. |

`src/kit.tsx` holds the shared pieces: fonts, colours, easing, the headline,
the lockup and the sentence shapes.

## Board films

`BoardFilm` animates an App Store artboard exactly as it stands: the headline
a line at a time, then each block from the top down, with bars, tiles and
other repeated marks arriving left to right in quick succession. It reads the
board's own markup, so it adds motion and nothing else.

`prepare-boards.mjs` reads one page of `store/app-store-screenshots/canvas.json`
(page 4, "Aisha variants", by default; pass another page id to change it) and
registers one film per board, named after its file (`V1aWeek`, `V3cNumber`...).

```
npm run render:boards   # every board on the page, to out/boards/
```

Each is 8s at 1080 x 1920. The board (1290 x 2796) is fitted by height, so
there is a 97px margin either side in the board's ground colour. Rebuild the
boards first (`node store/app-store-screenshots/build-artboards.mjs`) if the
sample data or the app's screens have changed.

## The check-in film

`CheckIn` (15s) is a recording of the app, not a drawing of it: a due
check-in on Today, Log now, three sliders moved, Done, and Today again.

```
npm run build:demo        # in the app root: builds dist/demo
npm run record:checkin    # here: plays the check-in and records it
npx remotion render src/index.ts CheckIn out/check-in.mp4
```

`record-checkin.mjs` opens the web demo in headless Chrome at phone size and
uses it by touch, saving each screen and each touch with its time. The film
plays that back at the speed it happened and draws the phone, the finger dot
and three captions around it. Which sliders move, and to what, is `MOVES` at
the top of the script.

Two things are staged, and both are in the script's header: the app's clock
is set to 09:10, and the demo's tour card is hidden. The demo also has no
Settings tab, so the tab bar shows four tabs where the app has five.

The recording (`public/checkin/`, `src/checkin.generated.json`) is not
committed. Without one, the film is not registered and everything else
still builds.

### The website hero loop

`HeroLoop` is the same recording with the finger dot and nothing else (no
phone, no captions), 624 x 1350, about 15s, for the phone in symetric.app's
hero. The check-in plays at the speed it happened; only the app's "Logged"
confirmation afterwards runs at 3x (`SKIP`), because in a small loop its
mostly empty screen read as a black gap. The site draws the phone and says "Sample data" under it. The last half
second dips to the background and comes back on the first frame, so it loops
without a jump.

The poster is frame 160, the sliders mid check-in: the opening frame is a
near-empty Today with "Expires in 24 minutes", which reviewers read as
pressure. The site starts playback at the same moment (`data-start="5.33"`
on the video, 160 / 30fps), so keep the two in step if the timing changes.

```
npx remotion render src/index.ts HeroLoop out/hero-loop.mp4 --crf=20
npx remotion still src/index.ts HeroLoop out/hero-poster.jpg --frame=160 --image-format=jpeg --jpeg-quality=82
cp out/hero-loop.mp4   ../../../symetric-marketing/public/hero/check-in.mp4
cp out/hero-poster.jpg ../../../symetric-marketing/public/hero/check-in.jpg
```

Re-record and re-render it whenever Today or the check-in screen changes, or
the hero shows an app that no longer exists. (The 2 Dec 2026 render was about
370 KB.)

## Rules a film has to keep (docs/brand.md)

- A colour names a measurement. Take every hue from `data.generated.json`.
- Every number is computed, and shown with its count.
- Ease out, no bounce.
- "Sample data" stays on screen for as long as data does.

Remotion is free for individuals and companies of up to three people; check
its licence before the team grows.
