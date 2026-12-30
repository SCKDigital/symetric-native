symetric is a quiet symptom tracker: twenty-second check-ins a few times a day, turned into a record and a PDF report someone can hand their clinician. It is built for sharp, capable people (mostly young Australian women) managing conditions that fluctuate and are often dismissed. Many of them have quit other trackers over streaks and blame, and many find bright screens hard, especially at night. Everything below follows from that.

The look is **Ribbons**: bold, warm and expressive, one question at a time, with the person's own data drawn as woven ribbons. It runs in three themes: **Tidepool** (default, deep teal water with pale lemon), **Comfort mode** (the same, through a warm mineral filter) and **Shoreline** (light: pale paper with Tidepool's teal as the ink).

## Purpose, vision and mission

**Purpose: Your experience is evidence.** The reason the brand exists. It doesn't change, and it is never finished.

**Vision:** Waiting for a diagnosis stops meaning waiting to be believed. Someone says something is wrong, and the response is “show me”.

**Mission:** Help people still waiting for answers turn what they live through, in mind and body, into a record they can trust and show.

**In three words: believing, whole, credible.**

- **Believing.** What someone reports is taken as real. Nothing asks for a reason, a diagnosis or a justification before an entry counts.
- **Whole.** Mind and body sit in one record, for people who don't fit one label.
- **Credible.** The record holds up when someone else reads it, because it describes and never overclaims.

Two more are conditions for being used and trusted at all. They hold on every screen and in every line of copy:

- **Undemanding.** A short check-in, one setup step at a time, and no penalty for a missed day.
- **Upfront.** The price, what happens to the data and what is sample data are said before anyone has to ask.

How to use them:

- **“Evidence” means evidence of what someone lived, never proof of a diagnosis.** The purpose line doesn't loosen “Never a verdict” below.
- **The first reader of the record is the person who made it.** A clinician, or anyone else, comes second and only by that person's choice.
- **Written around waiting for answers, not age.** Don't say “young people”.
- **Believing and credible pull against each other on purpose.** Take the person's side without telling them what they want to hear.

## The one rule

**Brand colour and data colour are separate systems, and neither borrows from the other.** A colour on a chart is a claim about which measurement you're looking at.

- A colour for a **measurement** comes from the `data-*` tokens. A colour for a **control, link, surface or headline** comes from the UI tokens (`brand`, `link`, `ink`, `surface`…).
- Never put a data colour on a button, chip, tab, headline, background or decoration. The one place a data colour appears in chrome is the small `sy-dot` that names a domain beside its label.
- An unrecognised measurement gets `unknown-factor`, never `brand`.
- A new colour on either side must clear ΔE 15 (CIE76) from every colour on the other side, in **every** theme.

## Content fundamentals

Calm, plain-spoken, low-hype. Write like a competent friend, not a wellness brand.

- **Plain.** Year 10 reading level, active voice, short sentences.
- **Warm.** Acknowledge that it's hard without pity. Written for someone capable, never fragile.
- **Precise.** Say what will happen: “Takes about 20 seconds” beats “a quick moment of reflection.”
- **Non-clinical.** Symptoms and observations only. No condition or diagnosis names anywhere in the app. The homepage's “Built for bodies that don't fit one label” section is the one deliberate exception, and it always says “symetric doesn't diagnose, and you don't need a diagnosis to start.”
- **Never a verdict.** A domain at baseline is “typical for you”, not “fine” or “good”. Never overclaim a finding: say what moved, over how many days, and print “Correlation is not causation” on every report page.
- **Never blame.** Missed check-ins are acknowledged neutrally or not at all. No streaks.
- Sentence case everywhere. No exclamation marks, no emoji, never the word “wellness”.
- **No dot separators.** Never put a middle dot (·) or bullet between terms or phrases, in the app, the report, the website or marketing. Write it as words instead: a comma (“3 check-ins, Day 3”), “to” for ranges (“5 to 18 Dec”), brackets (“Anxiety (mind)”), a full stop between sentences, or put each part on its own line. Bulleted lists are fine.
- Use: record, check-in, pattern, baseline, context, log. Avoid: streak, habit, goal, journey, “you missed”.

Real copy, in the voice:
- “Evening check-in, open until 8:16 pm”
- “How anxious do you feel right now?”
- “Low on energy? Answer just two and save.”
- “Skip this one”
- “Three months, in one picture.”
- “0. Streaks to break. A rough fortnight is still worth having.”

## Themes: Tidepool, Comfort mode and Shoreline

The token set has three themes. Build every screen against tokens and all three work.

- **Tidepool** is the default: `ground` deep teal water, pale lemon `brand`, full-strength data colours.
- **Comfort mode** is the setting for evenings, flare days and sensitive eyes. It does four things at once:
  1. **Warm slate chrome.** `ground`, `surface` and `raised` turn warm, and the brown-yellow cast says Comfort mode is on at a glance.
  2. **Softer text.** `ink` drops from 16.2:1 to 13.5:1 on `ground`, to cut halation for people with astigmatism. Never brighter than that.
  3. **Filtered data.** Every data colour goes through one filter: chroma ×0.70, a warm shift of a+4, b+6 in CIELab, and lightness pulled 15% toward L68. Each domain stays within 15° of its Tidepool hue, so **a colour means the same measurement in both themes**. The filter is a function in code, not ten hand-picked colours.
  4. **Bigger type.** Every size ×1.15 (`comfort-type-scale`).
- **Shoreline** is the light theme, for daylight, bright sun and people who read dark text on a pale ground more easily (many people with astigmatism do). It keeps Tidepool's two colours and swaps their jobs:
  1. **Pale paper, teal ink.** `ground` is pale paper with a faint sea-glass cast, not cream. `ink` is Tidepool's deep teal, 14.9:1 on `ground`.
  2. **Brand flips.** Pale lemon can't fill a button on a pale ground (about 1.1:1), so `brand` is deep teal and lemon becomes `on-brand`, the button label. The focus ring follows `brand`.
  3. **Filtered data.** One function: keep each Tidepool hue, scale chroma ×0.80, and map lightness L62–79 onto L24–46 (clamped at both ends). Every domain stays within 1° of its Tidepool hue. The colours are darker and heavier than Tidepool's because they must reach 4.5:1 on a pale ground.
  4. **Links are always underlined.** `link` is only ΔE 21.4 from `ink`, so the underline carries it.
  5. **Type is not enlarged.** Shoreline is about light, not size; Comfort mode remains the larger-type setting.
- **The person chooses; the app never switches on its own.** Tidepool is the default for everyone, and Shoreline applies only when someone picks it in Settings. The app ignores the phone's light/dark setting, so the screen never brightens at night unasked.
- **Comfort mode is always Mineral.** It is a state, not a third look to pick: a standing preference, or a window armed for a rough day. While it is on it replaces whichever theme was chosen, Shoreline included, and the chosen theme returns when it ends.
- The PDF report, the app icon, store screenshots and all marketing use Tidepool only.
- Switch themes over `duration-settle` with `ease-out`.

## Colour

UI tokens, per theme (exact values in Tokens):

- `ground` is the background. `surface` is cards. `raised` is unselected chips and anything on a card. `glass` is the floating tab bar only.
- `ink` is body text and headings. `ink-muted` is secondary text and anchors, never fainter than 6:1 on a card. Nothing that people read sits below `ink-muted`.
- `brand` (pale lemon; bone-lemon in Comfort mode; deep teal in Shoreline, with lemon as `on-brand`) is for the primary button, the selected chip and the focus ring, with `on-brand` for text on it. It is chrome only.
- `link` is for links and text actions.
- `danger` (reef coral) is for error text and destructive actions, with `on-danger` for text on it. It is the only red in the system and never a measurement. Warnings and status notes don't get a colour of their own: write them in `ink` or `ink-muted`.
- `line` is decorative hairlines. `line-strong` is any border that defines a control (at least 3:1 on every surface).
- **Fills are flat.** Nothing in the brand is a gradient, the logo included.
- Use colour by role, not proportion. Most of any screen is `ground` and `surface`, with one `brand` action and the person's data as the only colour.

## Data colour

Ten measurement colours: eight mind domains, plus Sleep, plus one colour shared by every body domain.

| Domain | Tidepool | Comfort mode | Shoreline | Name |
|---|---|---|---|---|
| Mood | `#A090FF` | `#B392D8` | `#3E3986` | nudibranch violet |
| Energy | `#A2D66E` | `#B6CA7A` | `#51782C` | kelp lime |
| Anxiety | `#F5A23A` | `#ECA255` | `#834F01` | starfish orange |
| Concentration | `#62D4CB` | `#94C8B9` | `#187872` | sea-glass |
| Irritability | `#F47CBC` | `#E887AB` | `#7F275A` | anemone pink |
| Social battery | `#CDB0F5` | `#D2ADD6` | `#705C8D` | sea lavender |
| Sensory overwhelm | `#EAC65C` | `#E7BF6E` | `#826B1A` | sand gold |
| Motivation | `#5BE4A3` | `#92D69F` | `#027D50` | sea-lettuce green |
| Sleep | `#74A8E6` | `#99A4C8` | `#1C4C77` | deep-water blue |
| Body (all) | `#B07E57` | `#B38360` | `#523216` | shell tan |

- **Anxiety is orange, not red.** No data colour is red, and no pair reads as a traffic light. A high score is never painted as alarming.
- **Separation floors, every theme:** every pair at least ΔE 15 (Tidepool's closest is 24.0, Comfort mode's 17.5, Shoreline's 18.0); every data colour at least 4.5:1 on `ground` (Shoreline's faintest is Energy at 4.6:1); every data colour at least ΔE 15 from `brand`, `link` and `unknown-factor`.
- **Colour is never the only signal.** Every chart has a key with names. Under simulated colour blindness (Machado 2009, full severity, CIE76) the closest pairs are ΔE 6.2 (deuteranopia) and 6.5 (protanopia) in Tidepool, 5.8 and 5.0 in Comfort mode, and 7.0 and 6.9 in Shoreline. That is distinguishable but not comfortable, so labels carry identity.
- **Watch Sensory overwhelm next to brand.** Sand gold is the nearest data colour to pale lemon (ΔE 19.3). It passes, but never put a lemon control on a Sensory ribbon. In Shoreline brand is teal and this doesn't arise.
- **Adding a domain:** check it in all three themes, using CIE76, against every data colour, `brand`, `link` and `unknown-factor`. Prefer an empty hue band. Saturated pinks and purples look closer than CIE76 says they are, so trust your eye there.

## Typography

Two families, both on Google Fonts. The app bundles them as files.

- **Bricolage Grotesque** (`display`, weight 800) is for the `hero`, `screen-title`, `question` and `stat` styles, and nothing else. It is the brand's voice at full volume, so use it once or twice per screen.
- **Figtree** (`sans`) is for everything people read or press: `section`, `body`, `button`, `chip`, `caption`, `label`. Button labels are Figtree 700, never the display face.
- Sentence case. `label` is the only uppercase style, with 0.06em tracking, for chart captions and the Sample data tag.
- Use tabular figures wherever numbers line up (scale chips, answered pills, report tables).
- In Comfort mode, multiply every size by `comfort-type-scale`.
- **The PDF report keeps its own stack** (`report`: Roboto first, so Android's substitution is deliberate). Don't move the report to Figtree until it has been rendered through `scripts/report-layout` under both platforms' fonts: every page budget is fitted to the wider rendering.

## Shape and space

- Radii are big and soft: `radius-chip` (15px) for an unselected scale chip, `radius-chip-on` (21px) for the selected one, `radius-tile` (22px) for marketing tiles and, in the app, list items and grouped rows (History days, Settings groups, symptom rows), `radius-card` (30px) for the question card and other standalone cards (Today's cards, sheets), and `radius-pill` for buttons, answered pills and the tab bar.
- **Shape carries state.** A selected chip rounds further as well as filling with `brand`, so selection never depends on colour alone.
- Space on a 4px base. Screens take a `space-5` (20px) gutter, and cards sit on it, so a card's edge lines up with the screen title. Card padding is `space-4`. `space-3` is the gap between rows inside a card, and sections are separated by `space-6`.
- Separate things with surface steps (`ground` → `surface` → `raised`), not borders or shadows. No coloured left-border cards.

## Controls and boxes

Built for a hand that may be tired, sore or shaking, and a head that may be foggy.

- **Nothing tappable is under 44px** (`size-target`), with at least 8px (`size-gap`) between separate targets. Buttons and chips are 48px (`size-control`); the one primary action at the bottom of a check-in is 56px (`size-control-lg`). Comfort mode grows them with the type.
- **One primary per screen, at the bottom, within thumb reach.** Words, not icons, except Close and Back.
- **Every state shows in shape as well as colour.** Selected chips round further; pressed buttons square off to `radius-field` and step to `brand-press`; the current tab sits in a pill; disabled is `raised` with `ink-muted`.
- **Cards stand off the ground by being lighter** in Tidepool and Comfort mode, with no border or shadow. In Shoreline, surface on ground is only 1.09:1, so every card and tile takes `card-lift` (a hairline and a soft shadow). Use `card-lift` on every card; it is `none` in the dark themes.
- **Concentric corners.** Anything inside a card takes the card's radius minus the card's padding, so corners nest the way iOS 26 draws them.
- **Predictable over clever.** The tab bar never hides on scroll, nothing needs a swipe or long-press to reach, and the same thing is always in the same place.
- **Never lose her work.** A half-done check-in or note survives the app closing; saving never blocks the screen.

## Motion

- One curve, `ease-out`. No springs, no overshoot, no bounce.
- `duration-quick` (160ms) for chip and button feedback, `duration-settle` (280ms) between check-in cards and between themes, `duration-draw` (900ms) for ribbons drawing in once.
- Nothing loops except a loading pulse. Under reduced motion, everything is instant.

## Data as the picture

Marketing shows the person's data, not people, products or stock imagery.

- The hero is **Ribbons**, the stacked picture, of real check-ins from the sample dataset (see the Ribbons component). In the app, the charts she reads are Sparklines and RibbonLanes (see Charts). Data is drawn in code from the app's own colour tokens, never by hand.
- Every number is computed and shown with its count (“90 days, 176 check-ins, 16 days with none”, “higher in 13 of 13 weeks”).
- **“Sample data” stays on screen** for as long as Aisha's data does. Aisha is a design persona and is never presented as a real person. No testimonials. Australia restricts them in health advertising.
- Headlines are `ink` on `ground` in `hero`. Never put a data colour in a headline, background or decoration.
- The primary call to action is always “Read the sample report”. It's downloadable with no email.
- Not used: photos of people, hands-only photography, illustration, gradient backgrounds, medical props, or a dark screen with nothing but text and a phone.

## Iconography

Words over icons. The tab bar uses text labels, and actions are verbs. No emoji anywhere, including notifications. Where a platform draws its own controls (the iOS 26 tab bar, system sheets), let it, coloured with these tokens.

## Logo

The mark is the **Ribbon S**: an S cut from five flat ribbons, with small gaps between them, on a Tidepool tile (see Logos). It's the brand's signature picture, the person's record as stacked ribbons, in a single letter. The ribbons are flat and hard-edged, so no in-between colour appears that isn't a measurement.

- **Five ribbons, top to bottom:** Mood, Energy, Anxiety, Concentration, Sensory overwhelm, in Tidepool's data colours. Never re-order, recolour, add a gradient or add bands. The mark is a picture of ribbons, not a key, so it doesn't change with the domains a person tracks.
- **Pick the version by size and ground:**
  - App icon, store listing, anything 40px or larger: `symetric-mark.svg` (ribbons on the tile).
  - Under 40px (favicons, 29px Settings, notification badges): `symetric-mark-small.svg`, a plain lemon S on the tile. At those sizes five bands turn to noise.
  - On Tidepool `ground` with the name beside it (website header, report cover): `symetric-lockup.svg`, or `symetric-symbol.svg` alone.
  - On a light ground (Shoreline, print, partner pages): use the tile mark, which carries its own ground. The bare ribbons are too pale on paper: 1.5 to 2.4:1 on Shoreline's ground.
  - One-ink places (iOS tinted and clear icons, Android themed icons, embossing, watermarks): `symetric-symbol-mono.svg`, the same banded S in a single ink. The gaps keep it recognisable. For Android notification icons, use a solid single-ink S.
- **Clear space:** two ribbon heights (40% of the S's height) on every side. **Minimum:** the ribbon mark 40px; the lockup 120px wide.
- The launcher icon, splash and store art always use the Tidepool version, whatever theme the person has on.
- The wordmark is “symetric” in Bricolage Grotesque 800, lowercase, `ink` on `ground`. Outline it before production use. In running text, write “symetric” too, lowercase even at the start of a sentence. The app's name on the home screen and in the stores stays “Symetric”.

## Charts

One chart, which changes with the range.

- **14 days and under: Sparklines.** One line per measurement on a fixed 0–10 scale, with a dashed line for typical and the latest value at the end. Short ranges are where exact values matter.
- **30 days and over: RibbonLanes.** One ribbon per measurement, thicker when higher, with a dashed outline for typical. Long ranges are about shape.
- **Separate / Together** on the long-range chart only. Separate (lanes) is the default; Together is the stacked Ribbons picture, with no numbers. Tapping a band there picks that measurement out in the lanes.
- **Missed days look the same everywhere:** the line or ribbon breaks, and a `raised` column runs through every row. Nothing is ever bridged or filled in.
- **Stacked Ribbons are a picture, not a chart.** Use them for the Together view, marketing and the logo, never as the default thing she reads.
- Rows, labels, colours and order are identical across the three, so changing range reads as zooming out.

## How it behaves

How symetric acts around her matters as much as how it looks. Each line has a guide with the full rules.

- **Help is always one tap away, and never triggered by a score.** “Get support now” sits in Settings, at the foot of every mind check-in (not the body check-ins) and on the “Logged” screen (Get support now guide, SupportNow component).
- **One quiet reminder, never a follow-up.** The lock screen only ever says “Check-in ready.” (Reminders guide, Reminder component).
- **A bad day has a one-tap route:** “Typical, save” from the notification or the home-screen widget.
- **Stepping away is allowed.** “Take a break” pauses reminders; coming back is greeted, not audited (Break component).
- **No streaks anywhere, the guarantee included.** Its progress is a count she asks for (GuaranteeProgress component).
- **Findings describe, never explain or diagnose** (Findings guide, FindingCard and Marker components).
- **Privacy is said in a sentence at the moment it matters** (Privacy guide, PrivacyNote component).
- **Nothing-yet, loading, offline and error states are designed, calm and never her fault** (States guide, EmptyState component).
- **Setup gets her to a first check-in fast and explains the rest later** (First run guide).
- **Ratings are asked for only after a report, never on a hard day** (Reminders guide).
- **The bets are tested with real people before launch** (Testing guide).

## Red flags we never ship

The signs of a product that came out of a template. Check every screen of the app, the report, the website and the demo against them before it ships.

- **Glow on everything.** No glows, coloured shadows or gradients, and only one `brand` action per screen. When everything shines, nothing leads. Depth comes from `ground` → `surface` → `raised`; `card-lift` is Shoreline's only shadow and `glass-lift` belongs to the tab bar alone.
- **Random corner radii.** Every corner comes from a role: `radius-chip`, `radius-chip-on`, `radius-field`, `radius-tile`, `radius-card` or `radius-pill`, with anything inside a card concentric with it. A radius that matches no role is a bug.
- **Flat typography.** Three greys at one weight means nothing leads the eye. Each screen and report page has one hero: the key number in `stat` or the headline sentence, then `section`, `body` and `caption` beneath it.
- **Copy-paste sections.** A pill, a centred title and a grey subtitle repeated down the page is a template, not a design. Let the content shape each section: a figure, a chart, a list or a single sentence.
- **Only the happy path.** Every screen, chart, sheet and report page has designed empty, loading, error and offline states (States guide), and works with zero, one or a few days of data, not just Aisha's ninety.

## Accessibility

- Body text at least 4.5:1, secondary text at least 6:1 on cards, control borders and focus rings at least 3:1, on every surface in every theme. The figures are in each token's note.
- Keyboard focus is `focus-ring`: a 2px `ground` gap, then 2px of solid `brand`.
- State is never colour alone: selected chips change shape, charts have keys, findings carry a confidence word.
- Respect reduced motion and the platform's text size, on top of Comfort mode's ×1.15.
- **Large text:** support the system text size up to at least the third accessibility size. Layouts reflow and nothing is cut off: the ten scale chips wrap to rows of four or three, buttons grow taller, and two-column rows stack.
- **Screen readers:** every chart has a written summary made from the same numbers (“Anxiety, last 14 days: higher than typical on 3 days, 2 days with no check-in”), and an audio graph on iOS where the platform offers one. Chips announce their number, whether they're selected and whether they're typical. Confidence is read as a word.
- **Haptics:** one soft tick when a chip is selected. Nothing on save, nothing celebratory, and never the only signal.
- **Sound:** none of our own. Notifications use the phone's default and can be silent.
- **No gestures required:** nothing needs a swipe, long-press or drag to reach; sliders are optional and Numbers does the same job by tapping.
- Test with VoiceOver and TalkBack on the check-in, Insights and Get support now before every release.
