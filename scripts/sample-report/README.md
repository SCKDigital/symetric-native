# Sample report (Aisha)

Builds the sample PDF the marketing site offers as "read a real report before
you install anything", at
`symetric-marketing/public/symetric-sample-report.pdf`.

```
node scripts/sample-report/build.mjs            # writes the site's PDF
node scripts/sample-report/build.mjs out.pdf    # or anywhere else
```

The site offers both report variants. The command above writes the
comprehensive one; the basic one is built with `REPORT_VARIANT=basic`:

```
REPORT_VARIANT=basic node scripts/sample-report/build.mjs ../symetric-marketing/public/symetric-sample-report-basic.pdf
node scripts/sample-report/build.mjs
```

Run the basic one first, so the comprehensive run leaves its HTML in
`.tmp-sample-report/aisha-report.html` (the layout check below reads it).
After a rebuild, check the three findings quoted on the homepage
(`symetric-marketing/src/content/home/home.md`, `insights`), the page count in
its `report` section, and the images in `public/report/` (see "The website's
report images" below). Then, in `symetric-marketing`,
run `node scripts/ninety-days.mjs` (the homepage ribbons) and
`node scripts/aisha-evidence.mjs` (the days each homepage finding rests on,
the sample export in `public/sample-export/`, and the deleted-week example),
and commit what they write. The second stops if a finding no longer
reproduces what detection stored, or if `home.md` quotes a figure the data
no longer gives.

Every run also writes `src/lib/demo/aisha-tables.json`, the website demo's
starting data: Aisha's rows plus everything detection stored from them. This
keeps the demo showing what the PDF shows. Commit it whenever you commit a new
PDF. See `docs/web-demo.md`.

Needs Node and Chrome (or Edge). The first run installs a private copy of
esbuild into `.tmp-sample-report/`, which is gitignored.

## Why it is built this way

The report is only worth showing if it is what the app would actually produce,
so nothing in it is written by hand. `aisha-data.ts` holds raw rows only:
check-ins, sleep logs, body check-ins, events, markers. Every finding comes
from the app's own code running over them:

1. **Weekly detection, replayed.** In the app the connection, sleep and
   circadian detectors look at the 30 days before "now" and store a row each
   time they run; the report reads those rows back across its whole range.
   So the generator moves the clock to each week of the 90 days in turn, shows
   the detectors only what had been entered by then, and runs the same
   baseline recalc and `forcePatternDetection` the app does.
2. **`generateReport`, unmodified.** Its output is printed to PDF in headless
   Chrome, the engine family Android's print path uses.

Only four things are stand-ins, swapped in at bundle time by `build.mjs`: the
Supabase client (`fake-supabase.ts`, an in-memory store that throws on any
query it does not implement, rather than quietly returning nothing), the
device key-value store, `expo-print`, and React Native itself.

The generator prints a summary of what detection found. If a change to the
detectors or the data empties a section, it shows there before it shows in
the PDF.

## Changing Aisha

The persona and story are specified in `docs/demo-profile-aisha.md`.
Two rules from it matter most: she tracks a curated five mind domains, not all
eight, and nothing may read as the report pointing toward a diagnosis.

The detectors are strict about shape, which is why the story beats are spaced
the way they are (see the comments in `aisha-data.ts`):

- Each day is compared with the median of the fortnight before it, so a
  gradual change is absorbed and never flagged. The flare arrives with the
  letter rather than building up.
- An intervention's effect is read from the 21 days either side of it. Keep
  each marker's windows clear of the flare, or the flare ending gets credited
  to whatever came next.
- A one-tap entry records the person's baseline. Mixed into a day of real
  answers during a flare, it reads as a large swing within the day.

After any change, check the layout under both fonts:

```
node scripts/report-layout/measure-report.mjs .tmp-sample-report/aisha-report.html --font "Noto Sans, sans-serif"
node scripts/report-layout/measure-report.mjs .tmp-sample-report/aisha-report.html --font "Arial, sans-serif"
```

Dates are relative to the day it is built (the 90 days end yesterday), so
rebuilding later produces the same story with current dates.

## Rebuilding without moving the data

A plain rebuild re-anchors the 90 days to today. The story is the same, but
the dates move and some findings with them: on 2 December 2026 a re-anchored
build lost a weekday pattern the homepage drew. Everything on the site (the
three quoted findings, the ribbons, the evidence pages, the export, both PDFs
and the web demo) has to come from one set of data.

So when only the report changed (its layout, wording or charts), rebuild with
the clock held at the committed data's anchor:

```
export NODE_OPTIONS="--require ./scripts/sample-report/pin-clock.cjs"
REPORT_VARIANT=basic node scripts/sample-report/build.mjs ../symetric-marketing/public/symetric-sample-report-basic.pdf
node scripts/sample-report/build.mjs
unset NODE_OPTIONS
```

`pin-clock.cjs` holds the clock at 14 November 2026, 12:53 AEDT, when the
committed `src/lib/demo/aisha-tables.json` was built. The tables it writes
then match the committed ones apart from timestamps, so don't commit them:
`git checkout -- src/lib/demo/aisha-tables.json`. Last done on 19 December
2026 (marketing 246f7f4), for the no-dot wording and the five-page basic report.

Re-anchor only on purpose. Then rerun the website scripts above, re-make the
report images, commit `aisha-tables.json` with the PDFs, push `main` to
`web-demo` (docs/web-demo.md), and change the anchor in `pin-clock.cjs` to
the new build's moment.

## The website's report images

The site shows two report images, both in `symetric-marketing/public/report/`,
used by the homepage's report section (`src/pages/index.astro`) and the
report page (`src/content/pages/report.md`):

- `basic-page-01.webp`: page 1 of the basic PDF, 960 pixels wide (A4
  portrait, so 960x1359).
- `mobile-report.webp`: the same report on a phone, the in-app view behind
  Prepare's "View on phone" button. A screenshot of the web demo at 390x844,
  2x (780x1688). Take it with `scripts/drive-demo.cjs`:

  ```
  node scripts/drive-demo.cjs <out-dir> "✕" "Prepare" wait:1500 "View on phone" wait:4000 shot:mobile-report
  ```

  The demo's 90 days end today, not on the PDF's anchor, so its figures can
  differ by a day or two from the page beside it.

Render PDF pages with pypdfium2 (`pip install pypdfium2 pillow`):

```
python -c "import pypdfium2 as p; pg=p.PdfDocument('../symetric-marketing/public/symetric-sample-report-basic.pdf')[0]; pg.render(scale=960/pg.get_size()[0]).to_pil().convert('RGB').save('../symetric-marketing/public/report/basic-page-01.webp', 'WEBP', quality=88)"
```

The other four pages of the summary PDF (`basic-page-02.webp` to `basic-page-05.webp`,
used by the report page) are made the same way.
