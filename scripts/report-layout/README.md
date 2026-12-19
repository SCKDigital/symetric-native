# Report layout check

The PDF report is HTML handed to `expo-print`, which renders it with the
platform's print WebView — WebKit on iOS, Chromium on Android. Neither is
runnable from a build machine, so every page budget in the report used to be
arithmetic: a sparkline row is about so many points, the page holds so many,
therefore six rows fit. Nothing checked whether that was true.

It was not. The first run of this check found four logical pages overflowing
onto a second physical sheet — which carries no header, no footer and no page
number, while the "Page 3 of 10" printed above it goes on claiming otherwise.

## What it does

Builds a deliberately maximal report (every list saturated, 8 mind and 9 body
domains, 90 days) and measures each logical page in a real browser, against
the printable area the report is laid out for: A4 portrait, 595x842pt less
this report's own margins, so 487x734pt. The numbers are read from
`src/lib/report/page-geometry.ts`, the same file the report uses, so the
check cannot drift from it.

Chromium is the engine family Android's print WebView belongs to, so this is
both a regression check and a reasonable proxy for the Android PDF.

## Running it

```
npx esbuild scripts/report-layout/fixture-report.ts --bundle --platform=node \
  --format=cjs --alias:@=./src --outfile=.tmp-fixture.js
node .tmp-fixture.js .tmp-report.html
node scripts/report-layout/measure-report.mjs .tmp-report.html
```

Exits non-zero if any page overflows.

## The sparse fixture

`fixture-sparse.ts` is the other end: a first report after three days, a
period with nothing scheduled, and ten days with body scores but no events and
sleep timed but never rated, cycle tracking on with no Day 1, and a short
report whose two measures both moved. It is built and measured the same way, and also
scans the visible text for what an undesigned empty page prints instead of a
sentence (NaN, undefined, "0 of 0", a lone dash), exiting non-zero if it finds
any. Run it after changing any page's empty or low-data state.

## Which pages go in

Both fixtures decide which pages to build with `decidePageInclusion` in
`src/lib/report/page-inclusion.ts`, the same function `generate-report.ts`
calls. Change a page's inclusion rule there, not in a fixture.

## Embedded fonts

The report carries its own typefaces (Figtree and Bricolage Grotesque, as
base64 `@font-face` rules; see `src/lib/report/report-fonts.ts`), so a phone
sets the same glyphs on both platforms. The fixture embeds them by default,
reading the files from `assets/fonts`. Run from the app's root.

If the fonts cannot be read on a device the report falls back to the system
fonts, so the fallback has to fit too. Build it with `--no-fonts` and run the
two font checks below against that file:

```
node .tmp-fixture.js .tmp-report-nf.html --no-fonts
```

## The fallback font, and why that check runs twice

Android has no Helvetica and no Arial. It substitutes Roboto, whose metrics
are not Helvetica's, so the same document paginates differently on the two
platforms. Measured on this report: five of eleven pages overflowed under an
Android-like font while all eleven fitted under Helvetica.

Every budget is therefore fitted to the WIDER rendering, so the narrower one
always has room. Check both before changing any page:

```
node scripts/report-layout/measure-report.mjs .tmp-report.html --font "Noto Sans, sans-serif"   # Android-ish
node scripts/report-layout/measure-report.mjs .tmp-report.html --font "Arial, sans-serif"       # iOS-ish
```

Noto Sans stands in for Roboto because it is present on most build machines
and is slightly wider, which makes it the conservative choice. The report
embeds its own fonts now (above), so this is the check for the fallback, when
a device cannot read them.

## The basic report's five sheets

The basic report is promised as at most five sheets: one of summary, two of
mind, two of body. `fitPages` in `basic-report.ts` trims to that, but the
summary's findings and questions are never trimmed, so a tight summary can
spill onto a sixth. Neither fixture fails on that. After changing anything on
the basic summary, build the basic sample report
(`scripts/sample-report/README.md`) and check it is still five pages.

## When a page overflows

Lists are never capped: a report shows everything in the period the patient
chose. Instead every list-bearing page is built from `FlowSection`s and laid
out by `src/lib/report/flow-pages.ts`, which starts a numbered continuation
page when the next row would not fit. If a flowed page overflows, its row
height estimates are too low (or `PAGE_BODY_BUDGET_PT` too high) — fix the
estimate, don't add a cap. For fixed pages, prefer moving a section to its own
page, then tightening padding. Shrinking type is the last resort — a clinician
reads this on paper.

The fixture saturates every list well past a sheet, so continuation pages are
exercised on every run.
