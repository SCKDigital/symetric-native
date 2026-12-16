# Sparklines

The working chart for short ranges: 14 days and under. One row per measurement, all on the same 1–10 scale, so rows can be compared and a value can be read.

- **Row:** the domain dot and name on the left, a line in the domain's data colour, and the latest value at the right in the display face.
- **Typical:** a dashed `line-strong` line at her baseline for that measurement. Before a baseline exists, leave it out.
- **Missed days:** the line stops and restarts; it never bridges a gap. A day with check-ins either side of gaps is a dot. A missed day is also a `raised` column running through every row, so it reads as “no check-in that day”.
- **The last day** carries a slightly larger dot.
- **Scale is fixed** at 1 to 10 for every row. Never auto-scale a row to its own range: a flat week must look flat.
- **Caption** in the `label` style: the window, “Sample data” where it applies, and the count of days with no check-in.

Used on Today (last 14 days), in History's week and fortnight views, and inside a finding's detail. The consumer provides daily values per measurement (null for a missed day), the baselines and the order, which never changes: Mood, Energy, Anxiety, Concentration, Irritability, Social depletion, Sensory overwhelm, Motivation, then Sleep and Body. Draw in once over `duration-draw`; still under reduced motion. Provide a written summary for screen readers.
