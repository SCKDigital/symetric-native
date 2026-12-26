# Symetric

The Symetric app for iPhone and Android, its backend, its store listings, and
the copy of the app that runs on the website as a demo.

Symetric is a symptom tracker. A few twenty-second check-ins a day, for mind
and body, become a record and a PDF report someone can hand their doctor. It
does not diagnose, and nothing in it uses AI: every pattern is calculated on
the phone from the person's own entries.

Built with Expo (SDK 57) and React Native, on Supabase.

## What is where

| Folder | What it holds |
|---|---|
| `src/` | The app. Screens are in `src/app/`, detection in `src/lib/` and `src/lib/detection/`, the report in `src/lib/report/`, the theme in `src/theme/`. |
| `supabase/` | The backend: `migrations/`, edge `functions/`, and `CRON.md` for the scheduled jobs. |
| `store/` | App Store and Google Play listings, the answers for both consoles, and the screenshot builder. |
| `docs/` | How things work and why. Start with the table below. |
| `scripts/` | Builders and checks: the sample report, the theme, the web demo, the data films, the Instagram queue. |

`AGENTS.md` has the rules for anyone, or any agent, changing the code.

## Running it

```
npm install
npx expo start          # development, needs a development build on the phone
npm run build:demo      # the website demo, into dist/demo
```

Keys are in `.env`, which is never committed.

## Checks before committing

```
npx tsc --noEmit
npx expo lint
npm run check:theme     # colour contrast and that the tokens match
```

`npm run build:theme` rewrites `src/theme/tokens.generated.ts` from
`docs/design-system/tokens.json`. Don't edit the generated file by hand.

## How each part goes live

Committing ships nothing by itself.

- **The app:** an EAS build (`npx eas build`), then `npx eas submit`, then
  store review. `scripts/check-autolinking.mjs` runs before every EAS build.
- **A database change:** write a migration in `supabase/migrations/`, then
  `supabase db push`.
- **A server function:** `supabase functions deploy <name>`.
- **The website demo:** `git push origin main:web-demo`. See
  `docs/web-demo.md`.

## Docs

| To learn about | Read |
|---|---|
| The brand, the look and the behaviour rules | `docs/brand.md`, then `docs/design-system/` |
| Why the brand is the way it is, and what was turned down | `docs/brand-decisions.md` |
| How patterns are detected, with every threshold | `docs/methodology.md` |
| Terms that look like bugs and aren't | `docs/glossary.md` |
| Offline entries and the outbox | `docs/offline-mode.md` |
| The website demo and screenshots without a phone | `docs/web-demo.md` |
| The sample data (Aisha's 90 days) | `docs/demo-profile-aisha.md`, `scripts/sample-report/README.md` |
| Marketing films and images | `docs/marketing-visuals.md`, `scripts/data-film/README.md` |
| The Instagram queue (built, not live) | `docs/instagram-scheduler.md` |
| Scheduled jobs on the server | `supabase/CRON.md` |
| What is undecided or not built yet | `docs/open-decisions.md` |
| Reviewing a set of screens | `docs/screen-review-prompt.md` |
| Old web-app records, kept for history | `docs/history/` |

The website is a separate repo, `symetric-marketing`.
