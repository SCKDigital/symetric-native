# TextField

A labelled multi-line box for short free text: the check-in note, a question for the next appointment.

The label sits above the box in `ink`, never only as placeholder text, which disappears the moment she starts typing. The box is `surface` with a 1.5px `line-strong` edge (at least 3:1 in every theme), `radius-field`, at least 52px tall, and grows with the text. A character count appears under it only once she's typing, in `ink-muted`, and never turns red near the limit. Keep whatever she's typed if she leaves the screen or the app closes. The consumer provides the label, the limit and the value.
