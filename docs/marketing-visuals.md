# Marketing visuals: where we got to, and how to pick it up

Written 14 November 2026, status brought up to date 26 December 2026. This
is the record of the marketing-visual work: what was decided, what was turned
down, what exists, and what is still open. Read it before making any new
marketing image or video.

**Status in one line:** the direction is *the data is the picture*. The film
project is committed (`scripts/data-film/`, see its README for every film).
Nothing has been posted to a social account.

**The films predate the brand overhaul of 16 December 2026.** They take their
colours from the old palette in `src/lib/domains.ts` and set headlines in DM
Sans, with Inter for text (`scripts/data-film/src/kit.tsx`). The brand is now
Ribbons: Tidepool colours, Figtree and Bricolage Grotesque
(`docs/design-system/`). Before a film is posted, move it to the theme tokens
and the brand typefaces, or decide on purpose that it stays as it is. Where
this file says DM Sans or "the app's own colour file", that is what the films
do today, not the brand rule.

---

## The split that started this

- **App Store screenshots must be true screens.** They live in
  `store/app-store-screenshots/` and are rebuilt by `build-artboards.mjs`.
  Leave them alone when doing marketing work.
- **Marketing can stylise**, but only shows findings the app really produces,
  from the sample dataset, with their counts.

The framing throughout is **report first**: the product's payoff is the PDF
someone hands a clinician, and the check-ins are how you get there.

---

## What was decided

| Question | Decision |
|---|---|
| Main marketing image | **Data drawn as colour**: a person's check-ins as stripes, ribbons, weekday bars. Vivid, but each colour still names a measurement, so the one rule in `docs/brand.md` holds. |
| How it is made | **In code, from the app's own files.** Never drawn by hand in a design tool, so it cannot drift from the palette or invent shapes the data lacks. |
| Secondary directions | **Paper and pen** (the report as a physical page, highlighter, handwritten questions) for the report-first story. **Clay / 3D data objects** for a launch campaign if there is budget. |
| Brand guide | The 10-board mock-up was approved as a direction in November. It was replaced in December by the design system (`docs/design-system/`), which is now the brand book. Its DM Sans + Inter proposal was not adopted. |

## What was turned down, and why

Do not re-propose these without a new reason.

- **A dark screen with text and a phone.** The user's words: marketing needs
  "something that isn't just black screen with text". This is what the first
  six marketing boards mostly were.
- **Photos of people**, in all three forms tried: people blurred in the
  background, empty places with the report in shot, and real users talking to
  camera. "Not convinced by these."
- **Hands-only photography** and **drawings/illustration**: the user has
  reservations about both.
- Already ruled out earlier: gradient backgrounds, whole headlines in a
  symptom colour, stock wellness imagery, medical props, invented quotes.

---

## What exists

### Canvases (private until shared from the page's Share menu)

- **Marketing options**: six 1290 × 2796 boards built from the Insights
  screen (A Wednesdays chart, B notes, C pairs, D month calendar, E "+2.1"
  poster, F the report on a desk).
  https://claude.ai/artifact/MxZquZNHPUwRXFk4UjC5JL
- **Brand guide mock-up**, three pages:
  https://claude.ai/artifact/FfuYFx2N59FN5CMTJfqG53
  - *Brand guide*: 10 boards (idea, logo, colour, type, app, voice,
    marketing system, imagery).
  - *Imagery options*: the three photo approaches that were turned down.
  - *Visual directions*: 1 data as picture (chosen), 2 paper and pen,
    3 data you could hold.

None of the canvas boards were rendered and checked; expect a few text wraps.
Both canvases are November work in the old look and are kept as a record;
the brand book is the design system.

### The film project: `scripts/data-film/`

A small Remotion project with its own `package.json`, so Remotion never
enters the app's dependencies. The root `tsconfig.json` already excludes
`scripts`; `eslint.config.js` ignores this folder; `.gitignore` ignores its
`out/` and the generated data file.

```
cd scripts/data-film
npm install
npm run studio    # preview and scrub in the browser
npm run render    # out/ninety-days.mp4
```

| File | Job |
|---|---|
| `prepare-data.mjs` | Parses colours from `src/lib/domains.ts`, the mark from `src/components/symetric-logo.tsx`, and the rows from `src/lib/demo/aisha-tables.json`. Computes every number a film shows. Writes `src/data.generated.json`. |
| `src/NinetyDays.tsx` | The film. Timeline and layout constants are at the top. |
| `src/Root.tsx` | Registers compositions (size, length, frame rate). |

**`NinetyDays`** (1080 × 1920, 11 s): stripes fill in day by day → every row
but Sensory overwhelm fades → Wednesdays stay lit → weekday bars rise →
"+1.8" lands → the finding in the app's sentence shape → logo.

Six more films followed the same day, one per board on the Marketing options
canvas (`Wednesdays`, `Notes`, `Pairs`, `Month`, `Number`, `Paper`); see
`scripts/data-film/README.md`. Where a board's claim was not in the sample
data, the film follows the data: the "Dizziness and Anxiety move together"
pair is not in the current sample tables, so the films use pairs the
detector found (Concentration with Energy; Brain fog against Concentration),
and the month film's "N days missed" headline is whatever the count is (six, after
missed days were added to the sample data: `MISSED_DAYS` in `aisha-data.ts`).

**Board films.** `BoardFilm` turns any artboard on the App Store canvas into
an 8-second video by revealing its blocks in order; it changes no copy and no
number. All 35 boards on the canvas's page 4 ("Aisha variants") were rendered
this way to `scripts/data-film/out/boards/`. This is the quick route: a film
per board with generic motion. A hand-built film (like `NinetyDays`) is still
the way to make the data itself move.

**The check-in film** (24 Nov). `CheckIn` is a recording of the app doing one
check-in, start to finish, with a phone frame, a finger dot and three
captions added. It is made by `record-checkin.mjs` driving the web demo, so
it needs `npm run build:demo` first; see the README.

The films show **+1.8, 13 of 13 weeks** (the full 90 days, matching the
sample report). The canvases show **+2.1, 4 of 4 weeks** (the app's 30-day
Insights figure). Both are true for their window; pick one per piece and do
not mix them inside it.

---

## Rules every marketing visual keeps

1. **A colour names a measurement.** Take hues from `data.generated.json`
   (that is, from `domains.ts`). Never use a symptom colour for a headline,
   background or decoration.
2. **Every number is computed and shown with its count** (days, weeks,
   check-ins). No figure is typed in.
3. **"Sample data" stays on screen** for as long as data does. Aisha is a
   design persona and is never presented as a real person.
4. **No condition names, no verdicts, no streaks.** Symptoms and observations
   only.
5. **Motion eases out and never bounces.** Use real-time pacing where speed
   is the claim (the twenty-second check-in).
6. **Voice:** calm, plain, no exclamation marks, no emoji. Headlines in two
   tones: a grey set-up line, a white payoff, DM Sans 700.

---

## How to add the next film

1. If it needs a new number, compute it in `prepare-data.mjs` and add it to
   the output. Do not calculate inside the component from memory.
2. Copy `NinetyDays.tsx`, keep the constants-at-the-top shape, and register
   it in `Root.tsx`.
3. Add a `render` script for it in `package.json`.
4. Render three or four stills (`npx remotion still … --frame=N`) and look at
   them before rendering the whole video.

For other sizes, add another `<Composition>` with a different width and
height (feed is 1080 × 1350, square 1080 × 1080) and make the layout
constants depend on it.

## Still open

The live list is `docs/open-decisions.md`. From this work:

- Move the films to the December brand (theme tokens, Figtree and Bricolage
  Grotesque), or decide they stay as they are.
- Feed (1080 × 1350) and square cuts of `NinetyDays`.
- A second hand-built film: "three months as ribbons", with the week where
  four things moved at once.
- Later ideas, none started: letting people export their own data portrait; a
  paper-and-pen shoot; clay or Blender-rendered data objects.

Done or overtaken since November: the project and this file are committed;
the website draws the sample's 90 days as ribbons from the same data
(its `scripts/ninety-days.mjs`); the brand
typeface question was settled by the overhaul; the mock-up's board 10 no
longer needs rewriting, because the mock-up was replaced.

## Tools considered

| Tool | For | Note |
|---|---|---|
| **Remotion** | Video from React code | In use. Free for individuals and companies of up to three people; check the licence if the team grows. |
| **D3** (`d3-scale`, `d3-shape`) | Turning numbers into shapes | Not needed yet; bring in for ribbons and curves. |
| Headless Chrome | Static PNGs | Already used by the screenshot script. |
| Motion Canvas | Alternative to Remotion | Only if timing needs finer control. |
| three.js | 3D data forms on the web | For a woven-ribbon hero. |
| Blender + Python | Photo-real clay data objects | Keeps heights true to the data. |
| Rive / Lottie | Animated charts inside the app and site | If the same animation should run in-app. |
| GSAP | Scroll-driven animation on symetric.app | With the film's components in an Astro island. |

---

## What the research said

Mostly agency commentary, not controlled studies. Treat as direction.

- Under-35s treat wellness claims as doubtful until shown, and read
  authenticity as consistency rather than polish
  ([Personal Care Insights](https://www.personalcareinsights.com/news/gen-z-skin-wellness-trends.html),
  [Minding Her Own Business](https://mindingherownbusiness.beehiiv.com/p/why-gen-z-doesn-t-trust-your-marketing)).
- Brands in this space mostly lead with colour, objects and craft, not
  people. How We Feel made colour the emotion itself
  ([Yale](https://medicine.yale.edu/news-article/the-how-we-feel-app-helping-emotions-work-for-us-not-against-us/));
  Headspace rebuilt around illustration and a custom typeface
  ([It's Nice That](https://itsnicethat.com/articles/italic-studio-headspace-graphic-design-project-250424));
  Leva aimed for "not too soft, not too clinical"
  ([Creative Boom](https://www.creativeboom.com/news/leva-rebrand/)).
- Handmade-looking work (stop-motion, clay, collage) is rising because it
  reads as human next to AI imagery
  ([Hashtag Paid](https://hashtagpaid.com/banknotes/gen-z-visual-strategy-2026-why-design-is-now-a-performance-channel)).
- Data visualisation and motion are listed health-design trends
  ([Designity](https://www.designity.com/blog/healthcare-design-what-you-need-to-know-about-the-latest-trends)).
- Chronic-condition users worried gamification trivialises their health
  ([JMIR 2026](https://www.jmir.org/2026/1/e94017)); doctor-ready PDFs are a
  selling point other trackers lead with.
- Most top mental-health apps' privacy policies need college-level reading
  ([Mozilla](https://aidatabase.mozilla.org/ai-intersections-database/mental-health-app-developers-are-dishonest-about-their-failure-to-protect-users-privacy/)),
  hence a one-line privacy statement.
- Australia restricts testimonials in health advertising. Check before any
  paid post that features a real user.

## Related

- `docs/brand.md`: where the brand rules are, and the one rule about colour.
- `docs/demo-profile-aisha.md`: what the sample dataset is designed to show.
- `docs/web-demo.md`: the website demo runs on the same sample tables.
- `store/app-store-screenshots/`: the true-screen store set.
