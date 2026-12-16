# Findings, markers and history

Insights and History are where wording or colour could most easily read as a diagnosis or a verdict. These rules keep them descriptive.

## Findings

- Every finding uses the FindingCard, in its fixed order: what moved, the evidence, a confidence word with a shape, the limit, one optional action.
- **Describe, never explain.** Use: moved together, followed, was higher on, tended to. Never: causes, because of, triggers, leads to, “you should”, or any condition name.
- **Every number has its count and window** beside it: “13 of 13 weeks · 90 days, 176 check-ins”. Numbers are computed, never typed.
- **Confidence is three words:** Clear, Likely, Early, each with one to three filled dots. Never a colour, never a percentage.
- **Every finding states its limit:** “This shows when it was higher, not why.” The report prints “Correlation is not causation” on every page.
- **Order findings by how much data they rest on,** strongest first. No “top insight” badge, no congratulation.
- **Baseline language:** “typical for you”, “higher than typical”, “lower than typical”. Never “normal”, “good”, “bad”, “improved” or “worse” in the app. Higher is not painted as alarming and lower is not painted as a win.
- A finding she flags goes to Prepare as a question in her words, not ours.

## Markers

- Medication changes, life events and therapy use the Marker: a numbered ring in `ink-muted`, never a data colour and never `brand`.
- The label is her own text. The app adds no medical wording and never writes a sentence linking a marker to a change.
- Numbers run in date order and match the report's.

## Cycle

- “Day 13” as plain `caption` text. A count of days since the last Day 1 she logged.
- No colour, no ring, no phase name, no prediction, no “due in”.

## Body

- Every body domain uses `data-body`. On the body map, strength of that one colour shows how often a place was marked, with a key in words (“marked on 6 days”).
- Events (a joint going out, nearly fainting, a migraine starting) are small `data-body` ticks on the timeline with a text label, never a warning symbol.

## Charts

- 14 days and under use Sparklines; 30 days and over use RibbonLanes, with the Separate / Together toggle. See those components.
- Every chart shows typical as a dashed line or outline once a baseline exists, and never colours a value as good or bad.
- A missed day is a break plus a `raised` column through every row. A break she took is a labelled band.
- Stacked Ribbons carry no numbers.
- Every chart has a written summary for screen readers, made from the same numbers.

## History

- A day with no check-in is a gap. A break is a labelled band. Neither is counted aloud.
- Quick check-ins are shown as such, in words.
- Sleep keeps its own row in `data-sleep`; it is never merged into a mood score.
