# Palette research

The scripts that chose the brand's colours on 16 December 2026. They are a
record of method, kept so the same searches can be re-run if a domain or an
accent is ever added. The app does not use them, and they are excluded from
lint.

For checking the colours the app ships, use `scripts/check-theme.mjs`. That is
the gate. These are the searches behind it.

All four use the same maths as the gate: CIE76 for colour distance, WCAG for
contrast, and Machado 2009 at full severity for simulated colour blindness.

| Script | What it answers | Run |
|---|---|---|
| `validate-palettes.cjs` | Do the six candidate palettes (and the old Tailwind one) pass the floors? Writes `out/palettes.json`. | `node validate-palettes.cjs` |
| `coral-accent-check.cjs` | Which of 20 corals can be a button next to Tidepool's data colours? Needs `out/palettes.json`. | `node coral-accent-check.cjs` |
| `motivation-search.cjs` | Where can Motivation go so it is not mistaken for Irritability? Searches CIELab for the best free hue band. | `node motivation-search.cjs` |
| `comfort-filter-search.cjs` | What is the strongest warm filter that keeps every domain within 15° of its hue and still passes? Reads `tidepool-lemon.json`. Takes a minute or two. | `node comfort-filter-search.cjs` |

Run `validate-palettes.cjs` first. Output goes to `out/`, which is not
committed.

What each one found is in `docs/brand-decisions.md`.

Two things to know before reusing them:

- The palettes inside are the candidates as they stood that day. The shipped
  values are in `docs/design-system/tokens.json`. Tidepool's Anxiety and
  Motivation both changed after `validate-palettes.cjs` was written.
- `motivation-search.cjs` still calls Comfort mode "quiet", its name at the
  time, and uses an earlier, greyer version of the filter.
