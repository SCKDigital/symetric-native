# Ribbons

The brand's picture: every measurement stacked into one band of woven ribbons. It is something to look at, not something to read values from, because the total of unlike things (Mood plus Anxiety) means nothing and only the top band keeps its true shape.

**Where it's used**
- The **Together** view of the long-range chart (see RibbonLanes), behind a toggle, never the default.
- Marketing: the homepage hero, films and store art.
- The logo, as five flat bands in an S.

**Rules**
- **No numbers, no axis values, no totals.** A key with the domain names, always.
- **Tapping a band or a name** goes to the lanes view with that measurement picked out.
- **Colour names a measurement.** Each band takes its `data-*` token and nothing else does.
- **Order is fixed:** Mood, Energy, Anxiety, Concentration, Irritability, Social depletion, Sensory overwhelm, Motivation, then Sleep and Body, drawing only what the person tracks.
- **A missed day is a gap, never a guess.** The bands break and the day is a `raised` column. In a smoothed marketing view (a 7-day average over 90 days), the caption states how many days had no check-in.
- **Edges** are a 0.9px stroke in the surface colour behind the chart.
- **Caption** in the `label` style: the window, “Sample data” wherever the data is Aisha's, and the counts.
- Draw in once over `duration-draw` with `ease-out`. Never loop, never bounce; still under reduced motion.

For any chart she reads, use Sparklines (14 days and under) or RibbonLanes (30 days and over). Never draw a band in `brand`, never put a lemon control on a Sensory band, and never colour a headline or background with a data colour.
