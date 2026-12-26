# Open decisions and unbuilt things

The one list for this repo. If something is undecided, unbuilt on purpose or
waiting on someone, it goes here and nowhere else; other docs point here.
Take an item out when it is done, and say where the answer now lives.

Gathered 26 December 2026 from `brand.md`, `brand-decisions.md`,
`marketing-visuals.md`, `instagram-scheduler.md`, `supabase/CRON.md`, the
`store/` files and the root README. Items are as those files stated them;
only the ones marked "checked" were re-checked against the code that day.

The website's list is `symetric-marketing/docs/open-questions.md`. Price,
guarantee and go-to-market questions live there, not here.

## Needs the owner's decision

- **Legal advice on two TGA grey areas** before launch: the pattern
  statistics, and naming conditions in store copy
  (`store/listing-research.md`, "Australia").
- **Renaming "the 28-day guarantee".** It reads as 28 days to claim. Old
  screenshot captions still say "28 days to decide".
- **The films and the December brand.** Move the data films to the theme
  tokens and brand typefaces, or keep them as they are
  (`marketing-visuals.md`).
- **Card or tile radius** for in-app cards, and the 12px or 20px card inset.
  Both are noted as open in `screen-review-prompt.md`.
- **Instagram.** Built, not live. Going live needs a professional account, a
  Meta app and token, and a go-ahead to apply the migration and deploy
  (`instagram-scheduler.md`, "Going live").
- **The demo's Vercel branch.** The `symetric-demo` project still builds
  `web-demo`. Switch it to `main` and the extra branch can go (`web-demo.md`).

## Waiting on something else

- **Store listings are written and not yet in either console**
  (`store/app-store-listing.md`, `store/play-store-listing.md`).
- **Screenshot captions.** `store/app-store-screenshots/build-artboards.mjs`
  still carries August captions; they need redoing to match the screenshot
  table in the new listings.
- **The plain "Rate Symetric" link in Settings** waits for the store listing.
- **Phone testing.** The web demo cannot show fonts from the bundle, the
  keyboard, system alerts, notifications, haptics or PDF printing. Work that
  touched those since the last tested build needs a phone.

## In the design system, not built

Found in the December 2026 review of the app against `design-system/`.

- **Deferred until after launch:** "Typical, save" and "Skip" on the
  notification (writes data with the app closed, needs phones to test).
- **The rating prompt keeps some of the guide's rules and not others**
  (`src/lib/store-review.ts`, `design-system/guides/02-reminders.md`). In: the
  stores' own card only, never in Comfort mode, and from 26 December not
  before day 21 after the first check-in. Different: the guide says only
  straight after a report, and the app also asks on the third visit to
  Insights with findings; the guide says once per app version, and the app
  waits 120 days. Not in the app: skipping a day with a score below typical,
  a break, and the three days after one. Decide which side moves.
- **The charts are on Insights only.** Sparklines (14 days and under) and
  RibbonLanes with Separate / Together (30 and over) are
  `components/insights/record-chart.tsx`, for mind measurements. The design
  system also names Today and History's week and month views; History is a
  day list with no such views, and sleep and body are not drawn yet.
- **One privacy note is held back.** "Notes go in the full report only if you
  choose to include them" is not shown, because the report has no such
  choice. The notes at the first check-in, first export and first report are
  in.
- **The tab bar's labels** are 12.5px, sized to fit four words in the
  capsule. Everything else people read is 13px or more, and uppercase labels
  are 11px (`scripts/theme-migration/small-text.mjs`).
- **The on-device report view** keeps its own sizes until the report work
  settles.

## Design system gaps

- The design-system previews were never checked by eye when they were
  written.
- The Support guide says what to show outside Australia only in outline.
- Testing with real people has not been done. The guide needs outside advice
  on payment, trauma-informed interviewing and ethics review.

## Server

- **A deferred Expo receipt check.** Slow push receipts are never read.
  What the job would need is in `supabase/CRON.md`, "Not scheduled".
- **A from-zero database rebuild fails** at the two February 2026 migrations,
  which alter tables created in March. Production is unaffected.

## Recurring checks

- **Helpline numbers** every three months. Last verified 16 December 2026 in
  the app (`src/lib/support-lines.ts`) and 19 December on the website's
  `/urgent-help`. Next due mid-March 2027.
- **The launch price ends 31 March 2027.** Apple's promotional text is the
  one place in a store listing that states it and must change on 1 April.

## Left over from the old colour system

Kept only because scripts still parse them. No screen reads them
(`brand.md`, "Left over from the old system"). Removing them means moving the
data films, the store screenshots and `make-icons.mjs` to the theme tokens
first.
