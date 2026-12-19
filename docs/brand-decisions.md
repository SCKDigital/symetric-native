# Brand decisions: what was chosen, what was turned down, and why

Written 19 December 2026, covering the brand overhaul of 16 December 2026.

The rules themselves are in `docs/design-system/` (start with its `README.md`).
This file is the record behind them: the options that lost, the reasons, how
the colours were checked, and which numbers are judgement. Read it before
proposing a new palette, accent, logo or chart, so the same ground is not
covered twice.

**Do not re-propose anything listed as turned down without a new reason.**

---

## The brief

Everything could change, because the app had not gone live. Three things were
fixed from the start:

- Aisha's rules: dark by default, no condition names in the app, no streaks,
  no red-and-green verdicts.
- Brand colour and data colour stay separate systems.
- The person's data is the picture, in the app and in marketing.

One instruction arrived part-way through and shaped the palette work: **no
Tailwind defaults.** The old domain colours were Tailwind's 400 shades exactly,
and the accents were Tailwind slate.

---

## Direction

**Chosen: Ribbons.** Bold and expressive, one question at a time, data drawn as
ribbons. It leans on Google's Material 3 Expressive research (46 studies, over
18,000 people), in which the 18 to 24 group preferred expressive designs most.

Turned down:

| Direction | What it was | Why not |
|---|---|---|
| Instrument | Graphite and ink chrome, no accent, a 90-day stripe chart | Closest to the "dark screen with text" look already rejected for marketing. Can feel cold. |
| The Page | Report first: the app as a ledger, the site as a report on a desk | Reads as old-fashioned, and sits close to the rejected "report on a desk" photo idea. |

Ribbons carries one known risk: playful design can make someone's health look
trivial. That is why motion never bounces and nothing celebrates.

---

## Colour

### The old palette failed its own floors

Measured with the checks it was supposed to pass:

- Social depletion and Motivation were ΔE 10.9 apart, against a floor of 15.
- Secondary text `#8892a4` read 5.7:1 on cards, under the 6:1 floor.

### Six palettes were tried

All six passed the floors. They were chosen between on character and on
simulated colour blindness.

| Palette | What it was | Outcome |
|---|---|---|
| **Tidepool** | Deep teal ground, rock-pool data colours | **Chosen.** The widest gap between its closest data colours (ΔE 26.2), and a coloured ground no competitor uses. |
| Mineral | Ground pigments on warm slate, bone chrome | Its colours were not used. Its treatment became Comfort mode (see below). |
| Riso | Fluorescent print inks on warm charcoal | Best for colour blindness of the six, but too loud for someone sensitive to bright screens. |
| Even Spectrum | Ten hues at one lightness on true black | Removes lightness, the cue colour-blind people rely on. Mood and Social depletion nearly merged (ΔE 1.5 under deuteranopia). |
| Aurora | Pastels on navy | Worst for colour blindness: Concentration and Motivation were ΔE 0.4 apart under deuteranopia. Looks like a meditation app. |
| Velvet | Jewel tones on plum | The plum ground sits close to the three violet domains. |

### The accent

**Chosen: pale lemon `#F4EDB8`.** It has the strongest label contrast of
anything tried (15.6:1) and needed no data colour to move.

Turned down:

| Accent | Why not |
|---|---|
| Coral sand `#FFD2BC` (Tidepool's first accent) | Passed every check, but peach-pink sits in the blush range most wellness brands use, and looked related to a coral data colour. |
| Living Coral `#FA7268` | Only works if no data colour is coral. Looked good, but lost to lemon on preference. Label contrast was the lowest tried (6.8:1). |
| Any saturated coral, while a data colour is coral | Living Coral was ΔE 3.8 from the old coral Anxiety, which looks identical. |
| Pearl `#E4EEEA` | Links were ΔE 13.4 from body text, so they read as prose. |
| Cyan or mint ("Biolume" `#C9F4EA`) | ΔE 10.3 from Concentration. Buttons would look like data. |
| Bleached shell, sea-foam white | Both passed. Not chosen, on preference. |

Lemon's one weak spot: Sensory overwhelm's sand gold is its nearest data colour
(ΔE 19.3). It passes, but a lemon control should never sit on a Sensory band.

### Two data colours moved on purpose

- **Anxiety is starfish orange `#F5A23A`, not coral or red.** It first moved to
  make room for a coral accent. When the accent became lemon, it stayed orange:
  a red-ish Anxiety line reads like a warning light, and orange measured better
  under protanopia (6.5 against 5.4).
- **Motivation is sea-lettuce green `#5BE4A3`, not magenta.** The numbers said
  magenta was fine (ΔE 32.9 from Irritability), but both read as pink. Four
  domains were crowded into violet-to-pink while the band between lime and
  sea-glass was empty. A search across that band picked this green. It also
  fixed the palette's worst colour-blind pair (2.2 to 6.2 under deuteranopia).

**Lesson: CIE76 overstates differences among saturated pinks and purples.** A
pair can pass the number and still look alike. Check hue as well as distance,
and trust the eye in that range.

### Comfort mode

It began as "Quiet" and was renamed in a later session.

**Chosen: Tidepool through one warm filter.** Chroma ×0.70, a shift of a+4, b+6
in CIELab, lightness pulled 15% toward L68. Warm slate ground and bone-lemon
chrome, taken from Mineral.

- The filter was found by search: the strongest warm cast that keeps every
  domain within 15° of its Tidepool hue and still passes every floor.
- A warm cast was chosen over plain muting because it shows at a glance that
  the mode is on, the way a night filter does.

Turned down:

| Option | Why not |
|---|---|
| Mineral's own data colours | Four domains change hue. Motivation would go from green to magenta (171°), so one colour would mean two measurements depending on the mode. |
| Plain grey muting of Tidepool | Passed, but looked faded rather than switched on, and measured slightly worse than the warm version (closest pair 16.7 against 17.5). |
| A muted colour that came out brighter | Two early searches for a quiet accent were wrong: one kept 73% of the chroma, the next went lighter. A quiet colour is capped on both chroma and lightness. |

This changed an older rule. `brand.md` used to say data colours never move.
They now soften in Comfort mode, though no hue changes meaning.

### Other colour decisions

- **The four user-selectable accents were removed** (slate, porcelain, teal,
  plum). One scheme, with Comfort mode and Shoreline as the alternatives.
- **Shoreline**, the light theme, was added in a separate session. Its first
  draft failed colour blindness badly (Concentration and Irritability ΔE 0.2
  under deuteranopia), which is why every new palette gets that check.
- **The app ignores the phone's light and dark setting.** Themes change only
  when picked in Settings.

---

## How to check a colour

`node scripts/check-theme.mjs` is the gate. The method behind it:

- **Distance:** CIE76, in CIELab. Under 15 is confusable at a glance.
- **Contrast:** WCAG 2. Body text 4.5:1, secondary text 6:1 on cards, control
  borders and focus rings 3:1.
- **Colour blindness:** Machado 2009 at full severity, then CIE76 on the
  simulated colours. No ten-colour palette is fully safe, so labels always
  carry identity. Use the figures to compare palettes, not as a pass mark.
- **Every pair, in every theme:** data against data, and data against brand,
  link and the unknown-factor neutral.

The searches that chose the colours are in `scripts/palette-research/`.

---

## Type

**Chosen: Bricolage Grotesque 800 for display, Figtree for everything else.**
This closed the "no brand typeface" gap in the old guide.

Considered with the other directions and not used: IBM Plex Sans and Mono
(Instrument), Source Serif 4 with Inter (The Page). DM Sans with Inter, from the
November marketing guide, was superseded.

---

## Logo

**Chosen: the Ribbon S.** The existing S shape, cut from five flat ribbons on
the Tidepool tile. It kept the S people may know from testing and dropped the
gradient, which made blended colours that were not any measurement.

Turned down:

| Concept | What it was | Why not |
|---|---|---|
| The Pair | Two crossing, mirrored lines | Abstract, and near DNA and infinity symbols. |
| Your Number | The 1 to 10 chips with one selected | Could read as a keypad. |
| The Wordmark | Type-led, a pill as the dot of the i | "A letter on a tile" is a crowded genre. |
| Tidepool | A circle cut by a wave | Waves in circles are common. |
| Weave | Ribbons across, lemon threads down | Too detailed at small sizes. |
| A dark S on a lemon tile | | Puts the controls' colour into the identity and drops the data. |

Lemon is kept out of the mark on purpose: it is the colour of controls.

---

## Check-in

- **Two answer styles, picked in Settings.** Numbers is one question per card.
  Sliders is every domain on one screen, the layout the app already had.
- **Both start on the person's baseline.** A typical moment needs one tap.
- **New users start on Numbers.** Tapping is easier than dragging on a bad day.

Turned down: a compact Numbers layout with ten small chips per domain on one
screen. The one-question card replaced it.

---

## Charts

**Chosen: one chart that changes with the range.**

- 14 days and under: sparklines, the app's existing chart in the new colours.
- 30 days and over: ribbon lanes, with a Separate / Together toggle.

Turned down as the main chart:

| Chart | Why not |
|---|---|
| Stacked ribbons | The total adds unlike things, such as Mood and Anxiety, so its height means nothing. Only the top band keeps its shape, and a missed day cuts every band. Kept as the Together view, the logo and marketing. |
| Sparklines at long ranges | Turn jittery past a month. |
| Ribbon lanes at short ranges | Too few points: lumpy, and thickness cannot be judged. |
| Day bars | The most honest about gaps, but busy, and dense at 90 days. |
| Bars above and below typical | Shows unusual days best, but hides the level and is empty until a baseline exists. |
| Stacked or lanes as a Settings option | One more decision for someone with little energy. A toggle on the chart does the same job. |

A missed day is always a break plus a shaded column through every row. Early
mockups carried values across missed days. That is now ruled out.

---

## Behaviour

Decided with the design system's guides. The reasons that are not obvious from
the guides:

- **Support is never triggered by a score.** A pop-up after a low score would
  be a verdict on the person.
- **Guarantee progress is a count, not a meter.** A bar or countdown would be
  the streak the brand exists to avoid.
- **A break is separate from Comfort mode.** Comfort mode is how the app looks.
  A break is about reminders. The old comfort window mixed the two.
- **"People I can call" stays on the phone.** It keeps other people's names and
  numbers off the server.
- **The home-screen widget waits until after launch.** The notification actions
  give the same one-tap check-in for far less work.

---

## Purpose, vision and mission

Chosen 19 December 2026. The wording is in the design system's README.

- **Purpose:** Your experience is evidence.
- **Vision:** Waiting for a diagnosis stops meaning waiting to be believed.
  Someone says something is wrong, and the response is "show me".
- **Mission:** Help people still waiting for answers turn what they live
  through, in mind and body, into a record they can trust and show.
- **Three words:** believing, whole, credible. Undemanding and upfront are kept
  as conditions, not as descriptions of the brand.

What the research changed: the first draft put the fight in the appointment.
The surveys and the Sydney interviews put most of it earlier. People doubt
themselves, fear "crying wolf", hold things back from doctors, give up on
booking, and ask AI or social media first. So the first reader of the record is
the person, and the clinician comes second.

Turned down:

- **An appointment-first vision** ("no one walks into an appointment with only
  their memory of the last three days"). It was a negative, it described the
  product, and it missed everything before the appointment.
- **A mission that listed features** (twenty seconds, a report, ownership). A
  mission says what the work is, not what the app contains.
- **"So that what you know about your own body counts."** It left out mind,
  never said who it counts to, assumed a confidence the person doesn't have,
  and was half a sentence.
- **"Young people" and "You're too young for that".** Aisha is 29 and would not
  call herself young. What defines her is waiting for answers. The finding was
  about being discounted, not about age.
- **"To help you trust what you notice, and be believed when you say it."** It
  was the closest runner-up. "Be believed" is an outcome the app cannot promise.
- **The words calm and empowering.** Calm is what every wellness app says.
  Empowering claims an outcome.
- **Honest, forgiving and yours as brand words.** Honest split into credible
  (to a reader) and upfront (to the person). Forgiving became undemanding,
  which also covers asking little in the first place. Ownership is proof of
  upfront, not a trait of its own.

Limits of the research: no forecast for 2027 was found. The Zocdoc and Aflac
figures are commercial US surveys. The Sydney study is 33 interviews, but it is
Australian and in the right age range.

---

## Numbers that are judgement, not research

Nobody should treat these as evidence-based. Tune them when real use says so.

| Number | Where |
|---|---|
| 7 days away before the return card shows | Break guide |
| 3 days of "Answer just two" after a return | Break guide |
| 21 days before a rating prompt | Reminders guide |
| 30 days as the changeover from sparklines to lanes | Charts |
| 22% opacity for the faded lanes | Ribbon lanes |
| 15° as the most a hue may shift in Comfort mode | Comfort filter |
| 44, 48 and 56px control sizes | The 44 and 48 come from Apple and Google. 56 is a choice. |

The research found nothing written specifically about designing for chronic
fatigue. Those choices are inferred from W3C guidance on physical and cognitive
disability.

---

## Still open

- The design-system previews were never checked by eye when they were written.
- The Support guide says what to show outside Australia only in outline.
- Testing with real people has not been done. The guide needs outside advice on
  payment, trauma-informed interviewing and ethics review.
- The helpline numbers were verified on 16 December 2026 and need re-checking
  every three months.

---

## The comparison pages

Each is a private Claude artifact, opened from the owner's account.

| Page | Link |
|---|---|
| The design system (the rules) | https://claude.ai/artifact/BKG67oNQqoqpjxte4k1r5Y |
| Three directions | https://claude.ai/artifact/65BMqPrAsfmo33aQoyMmtL |
| Six colour systems | https://claude.ai/artifact/Hu1LqqhEtzwZD6PiRDRw6P |
| Tidepool: coral or lemon | https://claude.ai/artifact/SS4TaxyW6XKVJQxuGqjLVY |
| Tidepool and the quiet modes | https://claude.ai/artifact/154sJ4zoQVC2zujZuAgoba |
| Shoreline comparison | https://claude.ai/artifact/LhLR59k5PoGWahuJTF2iXs |
| Homepage and check-in | https://claude.ai/artifact/5FsCW2uYd5hrBKqJggu9Hd |
| Six logo concepts | https://claude.ai/artifact/YWiT2MRz4YZFePvt6CHk5f |
| Chart options | https://claude.ai/artifact/FqZ7dfuTMDgADD6RkoDp7o |

---

## Sources

Most of the web sources are agency or vendor writing, not controlled studies.
Google's research is Google's own account. The peer-reviewed ones are marked.

**Colour and brand**
- [Vision Australia: accessible palettes and the 60-30-10 rule](https://visionaustralia.org/business-consulting/digital-access/Creating-accessible-digital-colour-palettes-60-30-10-design-rule)
- [Gladeform: brand colours for wellness](https://gladeform.pages.dev/blog/brand-colors-wellness)
- [Shopify: choosing brand colours](https://www.shopify.com/blog/choose-brand-colors)
- [Smashing Magazine: inclusive dark mode](https://smashingmagazine.com/2025/04/inclusive-dark-mode-designing-accessible-dark-themes/)

**Interface**
- [Google Design: Expressive Material Design research](https://design.google/library/expressive-material-design-google-research)
- [Apple: Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/323/)
- [Apple: managing notifications](https://developer.apple.com/design/human-interface-guidelines/managing-notifications)
- [Apple: Icon Composer](https://developer.apple.com/videos/play/wwdc2025/361)
- [Android: adaptive icons](https://developer.android.com/develop/ui/compose/system/icon_design_adaptive)
- [NN/g: touch target size](https://www.nngroup.com/articles/touch-target-size/)
- [NN/g: empty states](https://nngroup.com/articles/empty-state-interface-design)
- [Siteimprove: motor impairments and touch targets](https://www.siteimprove.com/blog/motor-impairments-and-mobile-ui-the-touch-target-problem)
- [W3C: physical disabilities](https://www.w3.org/WAI/people-use-web/abilities-barriers/physical)
- [W3C: cognitive accessibility](https://www.w3.org/TR/2020/WD-coga-usable-20201211/Overview.html)
- [Apple: audio graphs](https://developer.apple.com/documentation/accessibility/representing-chart-data-as-an-audio-graph)

**How people feel about health apps**
- [UCL and Loughborough, 2025: shame and demotivation in fitness apps](https://www.ucl.ac.uk/news/2025/oct/emotional-strain-fitness-and-calorie-counting-apps-revealed) (peer-reviewed)
- [JMIR 2026: gamification and chronic conditions](https://www.jmir.org/2026/1/e94017) (peer-reviewed)
- [JMIR: dropout in chronic-disease apps](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7556375/) (peer-reviewed)
- [Maudsley BRC: why we stop using health apps](https://www.maudsleybrc.nihr.ac.uk/news/why-do-we-stop-using-health-apps-and-is-that-always-a-problem/)
- [arXiv 2018: users who return after a gap](https://arxiv.org/html/1802.08972)
- [JMIR 2026: relapse and guilt in self-management](https://mhealth.jmir.org/2026/1/e94792)
- [JMIR 2018: notification timing trial](https://mhealth.jmir.org/2018/11/e10123/) (peer-reviewed)
- [Drink Less 2023: notifications and disengagement](https://pmc.ncbi.nlm.nih.gov/articles/PMC10337295) (peer-reviewed)
- [PoPETs 2026: sharing mental-health data](https://www.petsymposium.org/popets/2026/popets-2026-0019.pdf) (peer-reviewed)
- [OAIC: notice of collection (APP 5)](https://www.oaic.gov.au/_old/privacy/australian-privacy-principles-guidelines/chapter-5-app-5-notification-of-the-collection-of-personal-information)

**Findings and charts**
- [Schneider, CHI 2019: showing uncertainty in personal health data](https://www.mmi.ifi.lmu.de/pubdb/publications/pub/schneider2019chi/schneider2019chi.pdf) (peer-reviewed)
- [arXiv 2023: correlation and false causal suspicion in health apps](https://arxiv.org/pdf/2308.08556)

**Support and safety**
- [Mindframe](https://mindframe.org.au/)
- [AIHW: crisis helplines](https://www.aihw.gov.au/suicide-self-harm-monitoring/resources/crisis-helplines-support-services)
- [Healthdirect: mental health helplines](https://healthdirect.gov.au/mental-health-helplines)
- [Psychiatry Online: digital resources and suicidal ideation](https://focus.psychiatryonline.org/doi/10.1176/appi.focus.20220073) (peer-reviewed)

**Logo**
- [Creative Bloq: logo trends 2026](https://www.creativebloq.com/design/logos-icons/these-logo-design-trends-will-define-2026)
- [Frontify: logo usage guidelines](https://www.frontify.com/en/guide/logo-usage-guidelines)

**Testing**
- [JMIR 2026: lived experience in co-development](https://www.jmir.org/2026/1/e91371/PDF)
- [Mental Health Commission of Canada: app standards](https://mentalhealthcommission.ca/emh-content/usability-and-accessibility-standards/)

**Purpose, vision and mission**
- [Collins and Porras: vision framework](https://www.jimcollins.com/pdf/Vision_Framework.pdf)
- [University of Sydney 2026: age bias and chronic illness diagnosis](https://www.sydney.edu.au/news-opinion/news/2026/08/24/how_age-bias_against-youngdelayschronic-illness-diagnosis-.html)
- [Harper, Journal of Applied Youth Studies 2026: the paper behind it](https://link.springer.com/article/10.1007/s43151-026-00216-2) (peer-reviewed)
- [Zocdoc survey, December 2026: Gen Z and appointments](https://kesq.com/stacker-medical-care/2026/12/02/why-gen-z-is-giving-up-on-doctors-appointments-before-they-even-begin/)
- [Aflac survey, August 2026: AI before doctors](https://www.nasdaq.com/press-release/76-gen-z-and-63-millennials-turn-ai-first-line-primary-healthcare-2026-08-04)
- [YouGov: what Gen Z wants from brands](https://yougov.com/en-us/articles/53409-gen-z-wants-from-brands-values-ethics-authenticity)
- [Ogilvy: Gen Z Pulse](https://www.ogilvy.com/rv/ideas/gen-z-pulse-designed-contradiction)
- [JMIR 2020: clinicians on patient-generated data](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7442947/) (peer-reviewed)
- [JMIR 2018: patients on their own tracking data](https://pmc.ncbi.nlm.nih.gov/articles/PMC6231865) (peer-reviewed)
