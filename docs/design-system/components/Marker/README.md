# Marker

A numbered badge marking a moment on a chart: a medication change, a life event, a therapy starting. Markers mark time, not a measurement, so they never take a data colour or `brand`.

A 24px ring in `ink-muted` with the number in `ink`, sitting above the chart on a dashed `line-strong` drop line, with a key underneath giving the date and her own label. Numbers run in date order and match the report. The label is whatever she typed; the app adds no medical wording to it. A marker never says what it did: “Anxiety fell after marker 1” is not a sentence the app writes.

Cycle context is plain text only, “Day 13”, in `caption` style: a count of days since the last Day 1 she logged, with no colour, no phase and no prediction. The consumer provides the dates and labels.
