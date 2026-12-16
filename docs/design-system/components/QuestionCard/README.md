# QuestionCard

One check-in question per card: the domain, the question, the 1–10 scale, Next, and a way out. This is the “Numbers” check-in; the other option, chosen in Settings › Check-ins, is every domain on one screen as sliders. Both save the same values.

Anatomy, top to bottom:
1. **Label**: a `sy-dot` in the domain's data colour (the one place a data colour appears in the check-in, because it names the measurement), then the domain and position in `ink-muted`: “Anxiety · 3 of 5”.
2. **Question** in the `question` style, `ink`. Grounded in the domain and in “right now”, never a vague “How do you feel?”.
3. **ScaleChips**, opening with the person's own baseline already selected and marked typical, so a typical moment is one tap on Next. Before a baseline exists, they open on 5 with no mark.
4. **A one-line note** in `caption` style: “Starts on 4, typical for you. Tap another number to change it.”
5. **Primary button**, `sy-btn-lg` full width: “Next”, or “Save” on the last question.
6. **Text action**: “Skip this one”. Skipping is always allowed and never commented on.

The card is `surface` with `card-lift` and `radius-card`, inset `space-3` from the screen edges; everything inside it follows the concentric rule (card radius minus padding). The consumer provides the domain, position, question, anchors, baseline, value and handlers. Move between cards over `duration-settle` with `ease-out`, never a bounce. Under the card, offer the low-energy route in `caption` style: “Low on energy? Answer just two and save.” Keep answers if the app closes mid-check-in.

Don't: tint the card, chips or button with the domain colour; show a progress bar that reads like a streak; say “Great job”.
