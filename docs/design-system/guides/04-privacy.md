# Privacy in the app

The website explains where her entries go. The app has to say the same thing, briefly, at the moments she'd wonder. Trust research on health apps finds one gap above all: people aren't told plainly what happens to their data.

## The notes, and where each appears

Each uses the PrivacyNote component, once, the first time.

| Moment | The note |
|---|---|
| First check-in | “Stored in your own encrypted account. Patterns are calculated on this phone, and no AI reads your record.” |
| First note | “Notes go in the full report only if you choose to include them.” |
| First export (CSV or JSON) | “This file isn't encrypted once it leaves the app. Keep it somewhere safe.” |
| First report shared | “You choose what's in it. Body check-ins and cycle dates can be left out.” |
| Adding a contact to Get support now | “Stored only on this phone.” Use this sentence only if that is how it's built. |
| Turning on reminders | “Reminders only ever say ‘Check-in ready.’” |

## Rules

- **One wording, three places.** Each sentence must match the website's “Where your entries go” and the privacy policy word for word in meaning. If the product changes, change all three together. Never write a privacy sentence that hasn't been checked against how the app works.
- **Settings › Your data** is the full version: what's stored, where, who can open it and why, how to export, how to delete a date range or everything. It mirrors the website section.
- **Layered, not long.** A sentence in the moment, the full page one tap away. No wall of text before the first check-in.
- **No padlock icons, no “we take your privacy seriously”.** Say what happens.
- **PIN lock.** Offered once in setup, as a choice among others, and in Settings. A four-digit pad of 48px round keys in `raised`, on `ground`. A wrong PIN gets a plain sentence, no shake and no red. Forgotten-PIN recovery says exactly what it will do before it does it.
- **Nothing private outside the app.** Notifications, the widget and the app-switcher preview show no scores, domains, notes or dates. Blur the app-switcher preview when the PIN is on.
- **Analytics are usage only,** never entries, and the Your data page says so.
- **Deleting is as easy as adding.** Delete account and export are on the same screen, and both say what happens next and how long it takes.
