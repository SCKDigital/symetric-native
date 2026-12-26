# Store screenshots, 2.0

The scripts and pictures behind the seven store screenshot cards (layout A,
wording B, decided 2026-12-26). The cards themselves live on a design canvas:
https://claude.ai/artifact/Ki8EGhJgfauZjgZYQ72rat

The screens show a made-up record built only for the store, not the Aisha
sample: brain fog worse in the mornings (58 of 60 days), one fully missed
week, three everyday life events, no cycle tracking, no medicine or condition
names. Nothing here changes the app, the sample report or the web demo.

## Steps

All commands run from this folder. Chrome and the app's `npm install` are
needed; puppeteer comes from `scripts/data-film/node_modules` (set
`NODE_PATH` to it).

1. `node record/make.cjs` then `node record/build.mjs` builds the record
   from the app's own sample generator and detectors, into
   `record/store-tables.json`. A rebuild changes only created/updated
   timestamps unless the generator or detectors have changed.
2. `npm run build:demo` (repo root), then `node inject.cjs` copies the web
   demo into `demo-store/` with the store record swapped in.
3. `node serve.cjs demo-store 8101`, then `cap.cjs` takes phone screenshots
   from it into `sshots/` (see the top of `cap.cjs` for its steps).
4. `node report/build2.mjs` prints the report from the same record. Page 1,
   saved as `assets/report-page-store2.webp`, is the paper on card 1.
5. `node variations.cjs` writes the cards to `canvas/project/` and a local
   `preview-var.html`; `node shotv.cjs` renders that preview to PNG rows.
   The canvas uses uploaded copies of the pictures (the BLOB ids at the top
   of `variations.cjs`), so a changed picture has to be uploaded again.

`build-canvas.cjs` is the earlier eight-card set and the Play feature
graphic, kept on the canvas for comparison.

## Not done yet

- Final PNG export at 1206 x 2622.
- The background ribbon band is still drawn from the Aisha sample.
- The feature graphic has not been redone for this set.
