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

## Left from the 30 December 2026 bug sweep

Found by reading the code. What was fixed or decided that day is in the two
commits for it; these are what remain.

- **The old web-push cron job (job 1) is a duplicate.** `send-notifications`
  already sends web push, with breaks and quiet hours respected. Job 1 sends
  a second one that respects neither, to the two web subscriptions left
  (accounts last active in April and August 2026, neither on the native
  app). Unscheduling it needs the owner's yes; see `supabase/CRON.md`.
- **The report's own sleep comparison never runs** for someone with no saved
  weekly results (`computeSleepConnections` waits for a 'sleep' domain that
  does not exist). Its thresholds differ from the weekly detector's, so it
  was left off, not switched on.
- **"Biggest changes" labels every row with the mind window**, though body
  rows use a shorter one when body tracking started later.
- **iPhone date wheel:** Done without moving the wheel may leave "Choose a
  date" (delete a date range, and the age gate for 1 January 2000). Needs a
  phone.
- **The time zone follows the phone only when the app starts or signs in.**
  A phone that keeps the app in memory through a flight changes over at the
  next launch.
- **Server, later:** the scheduler reads every profile in one request (past
  1,000 users), and is an hour out on daylight-saving change days in the
  Americas.
- **Phone testing for that day's work:** "Forgot PIN?" end to end, the Today
  cards across midnight, the time-zone line, and the export's extra files.

## Recurring checks

- **Helpline numbers** every three months. Last verified 16 December 2026 in
  the app (`src/lib/support-lines.ts`) and 19 December on the website's
  `/urgent-help`. Next due mid-March 2027.
- **The launch price ends 31 March 2027.** Apple's promotional text is the
  one place in a store listing that states it and must change on 1 April.

## Left over from the old colour system

Kept only because scripts still parse them. No screen reads them
(`brand.md`, "Left over from the old system"). The data films no longer read them (26 December
2026). Removing them still means moving the old store-screenshot scripts,
`make-icons.mjs` and `check-accents.mjs` to the theme tokens first. Also left
from the films: the `Paper` film draws the pre-December report page.
