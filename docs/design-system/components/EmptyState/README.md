# EmptyState

What a screen shows when there's nothing to show yet, plus the loading, offline and error patterns. The rules are in the States guide.

- **Empty** (`sy-empty`): a title in the display face, one or two sentences answering what's happening, why, and what happens next, and at most one action. Week 1 of Insights uses the homepage's line: “Nothing to read yet, and nothing's wrong.”
- **Loading** (`sy-skeleton`): quiet bars in `raised` with a slow pulse, the only looping motion in the brand. Still under reduced motion.
- **Offline and saved locally** (`sy-notice`, `role="status"`): “Saved on this phone. It will sync when you're back online.”
- **Error** (`sy-notice`, `role="alert"`): what happened, that her answers are safe, and one way forward. `raised` fill, error text in `danger` (said calmly, never her fault), no icon, no apology spiral.

The consumer provides the words and the retry handler. Never blame her, never show a code without a sentence, and never clear what she typed.
