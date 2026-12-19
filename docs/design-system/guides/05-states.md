# Empty, loading, offline and error

The in-between states are where an app shows whether it respects her. Each one answers three questions: what's happening, why, and what she can do now. See the EmptyState component.

## Empty

- A title, one or two sentences, at most one action. Never a blank screen, never a cartoon, never a sad face.
- An empty screen is never her fault and never a problem. Say when something will appear.
- The fixed lines:
  - Insights, weeks 1 to 5: “Nothing to read yet, and nothing's wrong.” Then when the first patterns usually appear and which week she's in.
  - History, day 1: “Your record starts with your first check-in.”
  - Prepare, no appointment: “Add an appointment when you have one. Questions you write down will wait here.”
  - Today, nothing due: “Nothing due right now.” With the next check-in time, and “Check in now” as a text action.
  - All done: “All done for today.”

## Loading

- `sy-skeleton` bars in the shape of what's coming, with a slow pulse. No spinner on a whole screen.
- Under a second, show nothing. Past ten seconds, say what's happening in a sentence.

## Offline

- Checking in, sleep, body and notes all work offline and say so once: “Saved on this phone. It will sync when you're back online.”
- Things that need the server (first load of today's schedule, generating a shared link) say what's unavailable and what still works.
- Never a red banner, never “No connection!”.

## Errors

- Three parts: what happened, that her answers are safe, one way forward. “That didn't save. Your answers are still here. Try again.”
- `raised` fill, error text in `danger`, `role="alert"`. Said calmly and never her fault: the colour marks it as an error, the words do the rest. No warning icon, no error code without a sentence, no “Oops”.
- Never clear a field after an error. Never blame: not “invalid”, not “you entered”.
- If the same thing fails twice, offer a way to tell us, with the detail already filled in.

## Success

- “Logged”, with how many are done today (“2 of 3 done today”), for a second and a half. No confetti, no praise, no “Great job”.
- Saving never blocks the screen.
