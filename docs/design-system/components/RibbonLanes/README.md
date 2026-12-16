# RibbonLanes

The working chart for long ranges: 30 days and over. Each measurement gets its own lane and its own ribbon, thicker when the value is higher. Over a month or more the ribbon reads as a shape, a rough fortnight or a slow change, where a line would turn to jitter.

- **Lane:** the domain dot and name on the left, a centred ribbon in the domain's data colour, the latest value on the right. Thickness runs from 1 to 10 on the same scale in every lane.
- **Typical:** a dashed outline at the thickness of her baseline, drawn over the ribbon. A ribbon swelling past it was a higher-than-typical stretch; one sitting inside it was lower. Leave it out until a baseline exists.
- **Missed days:** the ribbon breaks, and a `raised` column runs through every lane. A single day between gaps is a short bar.
- **Separate / Together.** A two-way `sy-seg` toggle above the chart. **Separate** (lanes) is the default. **Together** is the stacked picture (see Ribbons). The choice is remembered on the device.
- **Picking one out.** Tapping a band or a name in Together returns to Separate with that measurement at full strength and the others at 22%. “Show all” clears it.
- **No toggle under 30 days:** short ranges use Sparklines. The row layout, labels, colours and missed-day columns match, so changing range reads as one chart zooming out.

Used in History's month and three-month views and on Insights. The consumer provides daily values (null for a missed day), baselines, the fixed measurement order and the remembered view. Draw in once over `duration-draw`; still under reduced motion. Provide a written summary for screen readers.
