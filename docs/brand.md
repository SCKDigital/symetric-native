# Symetric brand guide

Last updated 19 December 2026.

**The brand book is the design system**, not this file. It lives in
[`docs/design-system/`](design-system/README.md), which is a snapshot of the
working copy at https://claude.ai/artifact/BKG67oNQqoqpjxte4k1r5Y. This page
says where things are and keeps the one rule that other files point here for.

Until December 2026 this file described the previous system: three accents the
person chose between (porcelain, teal, plum), Tailwind data colours, a gradient
logo, 8pt controls and no brand typeface. All of that is gone. The generated
PDF of it (`docs/symetric-brand-guide.pdf`) and its generator were removed with
it, because they printed the old hex values.

## The one rule

**Brand colour and data colour are separate systems, and neither borrows from
the other.** A colour on a chart is a claim about which measurement you are
looking at.

- A colour for a **measurement** comes from the theme's data colours:
  `th.data.*` or `th.dataColor(domain)` in the app.
- A colour for a **control, link, surface or headline** comes from
  `th.colors.*` (`brand`, `link`, `ink`, `surface`...).
- The one place a data colour appears in chrome is the small dot that names a
  measurement beside its label. Never a button, chip, tab, headline, card edge
  or background.
- An unrecognised measurement gets `unknownFactor`, never `brand`.

It has gone wrong before: until v1.4.0 the accent and the Mood colour were the
same hex, in 71 places.

## Where things are

| What | Where |
|---|---|
| Purpose, vision, mission and the three brand words | [`design-system/README.md`](design-system/README.md), first section. The record of what was turned down is in [`brand-decisions.md`](brand-decisions.md). |
| The look, voice, colour, type, shape, logo, accessibility | [`design-system/README.md`](design-system/README.md) |
| Every token, all three themes | [`design-system/tokens.json`](design-system/tokens.json) |
| Behaviour rules (support, reminders, findings, privacy, states, first run, testing) | [`design-system/guides/`](design-system/guides/) |
| Components | [`design-system/components/`](design-system/components/) |
| The logo files | `design-system/assets/Logos/` |
| Tokens as code | `src/theme/tokens.generated.ts`, written by `npm run build:theme`. Never edit it by hand. |
| The three themes and which one is on | `src/theme/theme.ts` |
| Typefaces | `src/theme/fonts.ts` (Figtree, and Bricolage Grotesque for display) |
| Style sheets that follow the theme | `makeThemeStyles` in `src/lib/accent-styles.ts` |
| Marketing visuals | [`marketing-visuals.md`](marketing-visuals.md) |

## Checking you haven't broken it

- `npm run check:theme`: every contrast and separation floor in all three
  themes, including colour blindness, and that the generated tokens match
  `tokens.json`.
- `npx tsc --noEmit` and `npx expo lint`.
- `node scripts/make-icons.mjs`: regenerates the icons from the mark.
- `scripts/report-layout/`: renders the report and fails if a page overflows.

## Left over from the old system

Kept only because scripts still parse them (the data films, the store
screenshots, `make-icons.mjs`, `check-accents.mjs`). No screen reads them:

- `src/constants/accents.ts`, `src/constants/brand.ts`, `src/constants/theme.ts`
- `DOMAIN_COLORS`, `BODY_COLOR` and `UNKNOWN_FACTOR_COLOR` in `src/lib/domains.ts`
- `markerColors` in `src/lib/marker-colors.ts`
- `scripts/check-accents.mjs`, which checks the old accent palette and says
  nothing about the themes

## Where the app and the design system still differ

Found in the December 2026 review and not yet built or decided:

- **Deferred until after launch:** "Typical, save" and "Skip" on the
  notification (writes data with the app closed, needs phones to test), and
  the rating prompt (needs a native module; the rules only allow asking 21
  days in).
- **Not built:** "Answer just two" for three days after a return; a break
  started from a reminder; the plain "Rate Symetric" link in Settings (waits
  for the store listing).
- **The charts are on Insights only.** Sparklines (14 days and under) and
  RibbonLanes with Separate / Together (30 and over) are
  `components/insights/record-chart.tsx`, for mind measurements. The design
  system also names Today and History's week and month views; History is a
  day list with no such views, and sleep and body are not drawn yet.
- **Take a break needs the server.** The migration
  (`20261219000001_take_a_break.sql`) must be applied before
  `schedule-daily-checkins` and `send-notifications` are deployed.
- **One privacy note is held back.** "Notes go in the full report only if you
  choose to include them" is not shown, because the report has no such choice.
  The notes at the first check-in, first export and first report are in.
- **The tab bar's labels** are 12.5px, sized to fit four words in the capsule.
  Everything else people read is 13px or more, and uppercase labels are 11px
  (`scripts/theme-migration/small-text.mjs`).
- **The on-device report view** keeps its own sizes until the report work
  settles.
