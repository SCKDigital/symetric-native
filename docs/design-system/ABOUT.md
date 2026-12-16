# About this folder

A snapshot of the Symetric design system, refreshed 16 December 2026 from
https://claude.ai/artifact/BKG67oNQqoqpjxte4k1r5Y (version 1797406551-4934).

The artifact is the working copy; this folder is the record in git. `README.md`
is the brand book, `tokens.json` holds every colour, type and size token for
the three themes (Tidepool, Comfort mode, Shoreline), `guides/` holds the
behaviour rules, `components/` holds each component's guidance and HTML
preview, and `assets/Logos/` holds the Ribbon S.

The app is built on it. Tokens reach the code through
`scripts/build-theme.mjs`, and `npm run check:theme` fails if the two drift.
`docs/brand.md` lists what the app has not caught up with yet.

When the artifact changes, copy the changed files here in the same commit as
any code that follows them. The component previews (`preview.html`) other than
Ribbons, RibbonLanes and Sparklines were not re-fetched in this refresh.
