# ScaleChips

The 0–10 answer to a check-in question: ten tappable chips in two rows of five, with a 0 chip above them that carries the low anchor's word. Mind and body use the same scale.

- Unselected: `raised` fill, `ink` number in the `chip` style, `radius-chip` corners, `size-control` (48px) tall with a `size-gap` (8px) between chips, big enough for a shaky or tired hand.
- Selected: `brand` fill, `on-brand` number, and the corners round to `radius-chip-on`. Selection changes shape as well as colour, so it never relies on colour alone. Expose it with `aria-pressed`.
- Typical: the person's baseline chip carries a small `ink-muted` dot underneath (`is-typical`), which stays after she picks another number. The scale opens with that chip selected.
- Anchors sit under the chips in `ink-muted`: the domain's own low and high words (“Calm” … “Extremely tense”, “Completely drained” … “Fully energised”).

The consumer provides the domain's anchors, the baseline, the current value and the change handler. Chips are never tinted by the domain's data colour, and the scale never fades or brightens with the value: a higher number is not a verdict. In Comfort mode, chips grow to 52px with 17.75px figures.
