# Symetric glossary

Terms a reader new to the code might take for bugs or dead code. Don't fix or
remove any of these without knowing what it is.

Rewritten 26 December 2026 for this app. Every file named below was checked
to exist that day. The earlier version described the old web app.

## Database fields

| Term | Where | What it is | What it is not |
|---|---|---|---|
| `sort_weight` | `detected_clusters` | The order findings are shown in, from `calculateSortWeight()` in `src/lib/priority-scoring.ts`. See `methodology.md` section 7. | Never shown. Not a severity label. |
| `severity_score` | `detected_clusters` | A size value used for sorting. For `baseline_shift` it is the size of the shift in the person's own points, and is shown as that. | For every other type it stays internal. |
| `strength` | `domain_connections` | Pearson r. Stored to check a connection holds from one window to the next. | Never shown. Not a quality rating. |
| `moves_together` | `domain_connections` | `true` when two measures rise and fall together, `false` when one rises as the other falls. The only direction the screens use. | Not a claim that one causes the other. |
| `high_despite_poor_sleep`, `improved_with_sleep` | `detected_clusters` | Flags set by detection and used in sorting. | Never shown as stored. |
| `is_current` | `baselines` | Marks the one baseline row per person and measure that detection uses. Older rows are kept as history. | Not a status. Reading every row as current is a bug. |
| `scheduled_date` | `check_ins` | The person's **local date** for a check-in. Use it for grouping, History and gaps. | Not a UTC date. |
| `scheduled_at` | `check_ins` | The UTC time the reminder is due. Used for push. | Not safe for grouping by day. |
| `marker_type = 'cycle_phase'` | `intervention_markers` | A cycle **Day 1** marker. Day 1 is the only cycle entry that exists. | Not a phase. No phases are stored or predicted. |
| `symptom_summary_enabled`, `simplified_colors` | `profiles` | Columns left from the web app. They are in the type and the demo seed, and no screen reads them. | Not live settings. Leave the columns alone; dropping one needs a search of `supabase/functions` first. |
| `comfort_mode` | `profiles` | Comfort mode: the Tidepool theme through a warm filter, larger type and a one-tap check-in (`src/hooks/use-comfort.ts`). | Not a separate theme the person builds. |

## Kinds of finding (`detected_clusters.cluster_type`)

| Value | Meaning |
|---|---|
| `sustained_deviation` | A measure has sat above or below the person's usual for three or more days |
| `intraday_volatility` | A measure swung four or more points within one day |
| `rapid_cycling` | Mood changed direction three or more times in a week |
| `baseline_shift` | The person's usual itself has moved |
| `expiry_correlated` | In the type only. Nothing in this app writes it. |

Other findings (time of day, day of week, sleep, connections, cycle Day 1,
events) are computed by the files in `src/lib/detection/` and are not rows of
this table. `methodology.md` has the threshold for each.

## Other terms

| Term | Meaning |
|---|---|
| **Domain** | One thing a person tracks. Eight mind domains (`DOMAIN_ORDER` in `src/lib/domains.ts`) and the body domains. All are scored 0 to 10. |
| **Social battery** | Scored as a battery: 10 is fully charged, so high is good. Entries from 31 March to 19 December 2026 were recorded the other way round and were turned over by `20261219000002_social_battery_flip.sql`; earlier ones were already this way and were left. |
| **Marker** | An event on the record: a medication change, therapy, a life event or cycle Day 1 (`intervention_markers`, `src/components/marker-modal.tsx`). A label and a date. No dose fields, no reminders, no drug list. |
| **Baseline** | The person's usual: the median of their own scores for a measure over the last 30 days. Never a population figure. |
| **One-tap check-in** | A check-in saved in one tap at the person's typical values. It cannot carry a finding on its own (`methodology.md` section 5). |
| **Bonus check-in** | An extra check-in the person starts themselves, outside the scheduled ones. |
| **Take a break** | Check-ins paused from Settings. Nothing is lost and no reminders go out. |
| **Quiet hours** | The `dnd_*` columns on `profiles`. No push goes out inside them. |
| **Outbox** | Entries made offline, waiting to be sent (`src/lib/offline/`, `offline-mode.md`). |
| **The sample** | Ninety days of made-up check-ins for a persona called Aisha (`demo-profile-aisha.md`). Public copy says "the sample", never her name. |

## Gone, in case an old doc mentions them

Pinned connections, the connection explorer, gap recovery, adaptive
scheduling, the WP1 to WP4 labels, the luteal and phase detectors, the Cycle
tab, and `src/content/copy.ts` (copy now lives beside the screen that shows
it). All belonged to the web app in `archive/`.
