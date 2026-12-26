# Google Play listing

Written 2026-12-26 for 2.0.0, Australia only. The reasons behind each choice are in `listing-research.md`. Not yet in Play Console: copy fields across by hand.

Each field below sits in a code block so it can be counted and pasted exactly. Run `node store/check-listing.mjs` after any edit.

Google searches the title, the short description and the full description, and its AI answers ("Ask Play") are written from the description. So this description states plain facts in full sentences, uses each search phrase once where it reads naturally, and never lists keywords.

## Fields, English (Australia)

**App name** (limit 30; no price, promotion or ranking words allowed)

```title
Symetric: Mind & Body Tracker
```

**Short description** (limit 80; no emoji or symbols)

```short
Mind and body check-ins in 20 seconds, and a symptom report for your doctor
```

**Full description** (limit 4,000)

```description
symetric is a symptom tracker and mood tracker for people still waiting for answers. It keeps a record between appointments: how your mind and body are going, a few times a day, about twenty seconds at a time. Then it turns that record into a report your doctor can read in two minutes.

You don't need a diagnosis to start.

THREE TIMES A DAY, NOT ONCE
One check-in a day can't show that mornings are harder than evenings. symetric asks three times a day (or two, or four), inside hours you set, so your symptom diary shows what changes within a day.

TWENTY SECONDS, ONE QUESTION AT A TIME
You choose a short list, once: 2 to 8 mind measures, such as mood, anxiety, energy, concentration and sensory overwhelm, and as many body symptoms as you need, such as pain, fatigue, dizziness and brain fog, or none. If you don't experience it, it's never asked.

There are no streaks. A missed day stays blank, and nothing nags you to catch up. On a bad day, comfort mode lets you answer with one tap. Take a break whenever you need one.

FINDINGS YOU CAN CHECK
After about two weeks, symetric knows what's typical for you. The first patterns usually show up after about a month: what moves together, which time of day is hardest, what follows a poor night.

Each finding shows how many days it rests on and how sure it is: Early, Likely or Clear. It's ordinary statistics, calculated on your phone, compared with you and not an average person. It says what it noticed, never why.

A REPORT WRITTEN FOR YOUR DOCTOR
Make a PDF on your phone, then print it or send it to your GP. Page 1 has the clearest findings and your own questions, for a short appointment. A longer version has everything. Mark medication changes and therapy sessions on the same timeline.

WHO USES IT
People living with chronic illness, anxiety, low mood, ADHD, POTS, hypermobility or ME/CFS, and people with no diagnosis yet. It works as a health diary for the mind, the body, or both on one record.

WHAT SYMETRIC WON'T DO
symetric is not a medical device and does not diagnose, treat, cure, or prevent any medical condition. Consult a healthcare professional for medical advice, diagnosis, or treatment. It doesn't connect to a watch or to Health Connect: everything on your record is something you entered.

YOUR RECORD STAYS YOURS
- Kept in your own encrypted account in Sydney, under Australian law
- No AI summaries, no AI chatbot, and no AI reading your record
- Never sold, and no ads
- Used for research only if you opt in
- Export or delete everything, any time
- Check-ins work offline

PAY ONCE
symetric is a one-off purchase with every feature included. There is no subscription, there are no in-app purchases, and nothing is locked.

THE GUARANTEE
Check in at least twice a day on any 28 of your first 90 days. The days don't have to be in a row, and a one-tap check-in on a bad day counts. If symetric is no use to you after that, contact us at symetric.app/support and we refund the full price. You have six months from the day you buy to ask. We check the 28 days from your check-in record, and ask nothing else.

This guarantee adds to your rights under the Australian Consumer Law. It does not replace them. The guarantee in full is at symetric.app/guarantee.

For adults 18 and over. Australia only for now. Built by one person in Melbourne.

Try it first on sample data, with no sign-up: symetric.app/demo
```

## Settings

- **Category:** Health & Fitness. Google's Medical category is for clinicians' tools.
- **Tags:** up to five, chosen from the list Play Console offers. Pick the ones nearest to symptom tracking, mood and mental health.
- **Price:** set as paid before first release. An app that has ever been free can't be made paid later.
- **Health apps declaration:** required for every app. See the first warning below before filling it in.
- **Data safety form:** must match the privacy policy and the claims above, line for line.

## Before anything is published

Things from the research that affect more than wording:

1. **The developer account is an organisation account** (confirmed 2026-12-26, D-U-N-S in place). Google requires one for health apps. It also avoids the home address shown on paid apps from personal accounts, and the 12-tester, 14-day closed test.
2. **The disclaimer sentence is compulsory.** "not a medical device and does not diagnose, treat, cure, or prevent any medical condition" is Google's required wording, and so is the line about consulting a healthcare professional. Don't reword either.

## Graphics

- **Screenshots:** at least four, 1080 x 1920 or larger, portrait. Use the same eight as the App Store, with the same captions, minus anything Apple-specific. Each needs its own alt text.
- **Feature graphic:** 1024 x 500. The wordmark and one line: "Three check-ins a day show what one can't." No price or offer wording.
- **Icon:** no badges or text.
- No price, "launch price" or end date in any graphic. The launch price is shown by the store itself.

## Rules this copy follows

- No price or promotion words in the title, icon or graphics.
- No "best", "#1" or other ranking claims.
- No comparison with a named app, which Google lists as a violation.
- No quotes from users.
- No keyword lists or repeated phrases.

## Later

- **Ratings.** Use Google's in-app review card, shown without any question before it, after someone's first report or first pattern. Reviews from testers don't appear on the public listing.
- **Custom store listing by search term.** Play Console offers this once it has search data for the app.
