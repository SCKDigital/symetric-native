# Logos

The **Ribbon S**: the exact S path from `src/components/symetric-logo.tsx`, cut from five flat ribbons with 1.6-unit gaps (about 4px at 1024px). Top to bottom: Mood #A090FF, Energy #A2D66E, Anxiety #F5A23A, Concentration #62D4CB, Sensory overwhelm #EAC65C. Each ribbon edge is a gentle wave (amplitude 6 units, one shared phase step), so the stack reads as ribbons, not stripes. Every ribbon reads at least 7.0:1 on the tile. All files are full colour except the mono one, and none can be recoloured with CSS.

- `symetric-mark.svg`: the ribbon S on the Tidepool tile (#071518, corners at 22% of the side). The app icon and store mark, for 40px and up.
- `symetric-mark-small.svg`: a plain pale-lemon S (#F4EDB8, 15.6:1) on the same tile. For favicons and anything under 40px.
- `symetric-symbol.svg`: the ribbon S on a transparent ground, for Tidepool and Comfort mode grounds only. Not for light grounds.
- `symetric-symbol-mono.svg`: the banded S in one ink, white. The mono layer for iOS tinted and clear icons and Android themed icons; set its fill to whatever single ink a place needs.
- `symetric-lockup.svg`: the ribbon S with “symetric” in Bricolage Grotesque 800, `ink` #E7F2EF, for Tidepool `ground`. The wordmark is live text in this file; outline it before production use.

Regenerate the app's icons from the component (`scripts/make-icons.mjs`) once `symetric-logo.tsx` carries the ribbons; never redraw them by hand.
