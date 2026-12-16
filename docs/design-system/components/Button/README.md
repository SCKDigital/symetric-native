# Button

A pill-shaped action labelled with a verb that says exactly what happens. Sized for tired, shaky or one-handed use: nothing anyone taps is under `size-target` (44px).

**Kinds**
- **Primary** (`sy-btn sy-btn-primary`): `brand` fill, `on-brand` label. One per screen: “Next”, “Save”, “Read the sample report”.
- **Secondary** (`sy-btn sy-btn-secondary`): no fill, a 1.5px `line-strong` edge, `ink` label. The alternative to the primary, never a second primary.
- **Text action** (`sy-text-action`): `link` colour, no edge, for low-stakes exits: “Skip this one”, “Answer just two”. It still gets a 44px tall hit area.
- **Icon button** (`sy-icon-btn`): a 44px circle on `raised`, for Close and Back only, always with an `aria-label`. Everything else is a word.

**Sizes**
- `sy-btn-lg`, 56px (`size-control-lg`): the one action at the bottom of a check-in or sheet. Put it full width (`sy-btn-block`) within thumb reach.
- Default, 48px (`size-control`): everywhere else.
- `sy-btn-compact`, 40px visible with a 44px hit area: small inline actions such as Edit. Never the primary.

**States**
- **Pressed:** the fill steps to `brand-press` and the pill squares off to `radius-field`, over `duration-quick`. Shape carries the state, as it does on the scale chips, so it never relies on colour alone.
- **Disabled:** `raised` fill, `ink-muted` label. Use `aria-disabled` rather than `disabled`, so it stays focusable and the screen can say why (“Answer at least one question to save”).
- **Saving:** keep the button, swap in a spinner and a present-tense label (“Saving”). Never a full-screen block. If the phone is offline, save locally and say so.
- **Focus:** `focus-ring`.

The consumer provides the label, the size and the handler. Keep 8px (`size-gap`) between two tappable things. Fills are flat: no gradient, no glow, no celebration on success.

Do: “Save”, “Skip this one”, “Read the sample report”.
Don't: “Submit”, “Continue your journey”, exclamation marks, icon-only actions other than Close and Back, a data colour on any button.
