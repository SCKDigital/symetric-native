# About this folder

A snapshot of the Symetric design system, taken 16 December 2026 from
https://claude.ai/artifact/BKG67oNQqoqpjxte4k1r5Y (version 1797388473-0ee0).

The artifact is the working copy; this folder is the record in git. `README.md`
is the brand book, `tokens.json` holds every colour, type and size token for
the three themes (Tidepool, Comfort mode, Shoreline), `guides/` holds the
behaviour rules, `components/` holds each component's guidance and HTML
preview, and `assets/Logos/` holds the Ribbon S.

None of this is in the app yet. `src/lib/domains.ts`, `src/constants/accents.ts`,
`src/components/symetric-logo.tsx` and `docs/brand.md` still describe the
previous system.

Added here and in the artifact later on 16 December: the `danger` and
`on-danger` tokens, and the rule that Comfort mode is always Mineral. The app
reads its tokens from this folder through `scripts/build-theme.mjs`.
