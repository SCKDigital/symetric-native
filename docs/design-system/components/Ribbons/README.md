# Ribbons

The brand's signature picture: a person's measurements stacked as smooth ribbons over time. The wider a band, the higher the score; its colour names the measurement.

Rules:
- **Colour names a measurement.** Each ribbon takes its `data-*` token and nothing else does. Always show a key with the domain names; colour is never the only signal.
- **Order is fixed:** Mood, Energy, Anxiety, Concentration, Irritability, Social depletion, Sensory overwhelm, Motivation, then Sleep and Body, drawing only the domains the person tracks. The order never changes between screens.
- **A missed day is a gap, never a guess.** Break the ribbons at a day with no check-in and mark it with a dashed `line-strong` tick labelled “no check-in”. In a smoothed long view (90 days, 7-day rolling mean), the caption states how many days had no check-in.
- **Edges** are a 0.9px stroke in `ground`, so neighbouring ribbons separate without a hairline colour.
- **Caption** in the `label` style: the window, “Sample data” wherever the data is Aisha's, and the counts (“90 days · 176 check-ins · 16 days with none”).
- Draw in once over `duration-draw` with `ease-out`. Never loop, never bounce; static under reduced motion.

The consumer provides daily values per domain (null for a missed day), the domains in order, and the caption. Never draw a ribbon in `brand`, never put a lemon control on top of a Sensory ribbon, and never colour a headline or background with a data colour.
