# App Store listing

Written 2026-12-26 for 2.0.0, Australia only. The reasons behind each choice are in `listing-research.md`. Not yet in App Store Connect: copy fields across by hand.

Each field below sits in a code block so it can be counted and pasted exactly. Run `node store/check-listing.mjs` after any edit.

## What the listing is built on

Four things symetric does that the big free trackers don't, in this order:

1. Three check-ins a day, so it can show what changes within a day.
2. Twenty seconds, on a short list you chose.
3. Findings that show their count, calculated on the phone, with no AI.
4. A report written for the doctor who reads it.

Then one reassurance beside the price button: pay once.

## Fields, English (Australia)

This is the text Australians see. Name, subtitle and keywords are the only fields Apple searches.

**Name** (limit 30)

```name-au
Symetric: Mind & Body Tracker
```

**Subtitle** (limit 30)

```subtitle-au
Mental health & symptom diary
```

The name says what the app is in its own words, chosen by the founder on 2026-12-26 over "Symptom & Mood Diary": "symptom" alone read as vague and "mood" as wrong. The doctor moves to the keywords and the second screenshot.

**Keywords** (limit 100, not shown to anyone; no word repeats the name or subtitle)

```keywords-au
chronic,illness,pain,anxiety,journal,mood,doctor,report,pots,adhd,fatigue,energy,brain,fog,log,cfs
```

Together these cover: mental health tracker, mental health diary, symptom tracker, symptom diary, health tracker, health diary, health journal, mood tracker, mood diary, chronic illness tracker, pain diary, pain tracker, anxiety tracker, pots tracker, adhd tracker, brain fog tracker, energy tracker, doctor report.

**Promotional text** (limit 170; the only field that can carry the price, and it can change without a new build)

```promo-au
Three short check-ins a day, and a report your GP can read in two minutes. Launch price AU$9.99 until 31 March 2027, then AU$19.99. Pay once, no subscription.
```

On 1 April 2027, replace it with:

```promo-au-april
Three short check-ins a day, mind and body on one record, and a report your GP can read in two minutes. Pay once. No subscription, no ads, nothing locked.
```

**Description** (limit 4,000; not searched, so it's written for the reader; no dollar figure, as Apple advises)

```description-au
Your appointment is ten minutes. The last three months don't fit in it.

symetric keeps a record between visits: how your mind and body are going, a few times a day, about twenty seconds at a time. Then it turns that record into a report your doctor can read in two minutes.

You don't need a diagnosis to start.

THREE TIMES A DAY, NOT ONCE
One check-in a day can't show that mornings are harder than evenings. symetric asks three times a day (or two, or four), inside hours you set, so your record shows what changes within a day.

TWENTY SECONDS, ONE QUESTION AT A TIME
You choose a short list, once: 2 to 8 mind measures, such as mood, anxiety, energy and concentration, and as many body symptoms as you need, or none. If you don't experience it, it's never asked.

No streaks. A missed day stays blank, and nothing nags you to catch up. On a bad day, comfort mode lets you answer with one tap. Take a break whenever you need one.

FINDINGS YOU CAN CHECK
After about two weeks, symetric knows what's typical for you. The first patterns usually show up after about a month: what moves together, which time of day is hardest, what follows a poor night.

Each finding shows how many days it rests on and how sure it is: Early, Likely or Clear. It's ordinary statistics, calculated on your phone, compared with you and not an average person. It says what it noticed, never why.

A REPORT WRITTEN FOR YOUR DOCTOR
Make a PDF on your phone, then print it or send it. Page 1 has the clearest findings and your own questions, for a short appointment. A longer version has everything. Mark medication changes and therapy sessions on the same timeline.

WHAT SYMETRIC WON'T DO
It doesn't diagnose, treat or give advice. It doesn't connect to a watch or to Apple Health: everything on your record is something you entered. It's a record to bring to an appointment, not a replacement for one. Check with your doctor before making any medical decision.

YOUR RECORD STAYS YOURS
- Kept in your own encrypted account in Sydney, under Australian law
- No AI summaries, no AI chatbot, and no AI reading your record
- Never sold, and no ads
- Used for research only if you opt in
- Export or delete everything, any time
- Check-ins work offline

PAY ONCE
One purchase, with every feature included. No subscription, no in-app purchases, nothing locked.

THE GUARANTEE
Check in at least twice a day on any 28 of your first 90 days. The days don't have to be in a row, and a one-tap check-in on a bad day counts. If symetric is no use to you after that, you get your money back. You have six months from the day you buy to ask.

Apple handles refunds for App Store purchases, so ask Apple first, at reportaproblem.apple.com. If Apple says no, contact us at symetric.app/support and we'll pay you back ourselves. We check the 28 days from your check-in record, and ask nothing else.

This adds to your rights under the Australian Consumer Law. It doesn't replace them. The guarantee in full: symetric.app/guarantee

For adults 18 and over. Australia only for now. Built by one person in Melbourne.

Try it first on sample data, with no sign-up: symetric.app/demo
```

## Fields, English (U.K.), optional

Apple also searches the English (U.K.) text for people in Australia, though they never see it. Words don't combine across the two languages, so this set is complete by itself and reaches phrases the Australian set can't hold. It has to read sensibly, because App Review reads it.

```name-gb
Symetric: Chronic Illness Log
```

```subtitle-gb
Mental health & pain tracker
```

```keywords-gb
symptom,mood,anxiety,diary,journal,fatigue,migraine,bipolar,endometriosis,doctor,report,pots,adhd
```

Use the Australian promotional text and description for this language too.

## Settings

- **Primary category:** Health & Fitness (decided 2026-12-26). **Secondary:** Medical, whose definition includes "medical record-keeping" and "health tracking". Both are searched.
- **Age rating:** override to 18+, because the terms require it.
- **Price:** AU$9.99 at launch, AU$19.99 from 1 April 2027. Paid download, no in-app purchases.
- **Medical device declaration:** not asked for an Australia-only app. It will be the day the US, UK or EU is added.
- **Accessibility labels:** fill them in. Editors look at them when choosing what to feature.
- **Featuring nomination:** submit an "App Launch" nomination at least three weeks before release.

## Screenshots

Portrait, so three show in search results. The required size is 1206 x 2622 or 1179 x 2556. Each is a real screen on the sample, with "Sample data" visible. Captions are written for people: Apple doesn't search them.

Each has a headline and one small line.

| | Headline | Small line | Screen |
|---|---|---|---|
| 1 | Three check-ins a day show what one can't. | Dizziness, higher first thing than by evening. | Insights, the time-of-day finding with its count |
| 2 | A page your GP can read in two minutes. | Every finding shows its count. | Report, page 1 |
| 3 | Twenty seconds. One question at a time. | Pay once. No subscription. | A check-in, mid-question |
| 4 | Only what you experience. | No diagnosis needed to start. | Choosing mind and body measures |
| 5 | Early, Likely or Clear. | How sure each finding is, in a word. | A finding with its confidence word |
| 6 | Bad day? One tap still counts. | No streaks. A missed day stays blank. | Comfort mode on Today |
| 7 | No AI summaries. No AI chatbot. No AI reading your record. | Calculated on your phone. | Settings, your data |
| 8 | Export or delete everything, any time. | Kept in Sydney, under Australian law. | Export and delete in Settings |

Rules that apply:

- No dollar figure, "launch price" or end date on any screenshot. "Pay once" states a fact and carries a low risk; a price is a rejection risk.
- No mention of other phones or stores.
- The screenshot 1 finding must be one the app can show at the stage the caption implies.

## Later

- **Search visual and page header.** New with iOS 27: an optional picture that takes the place of the three screenshots in search results. Worth making once the screenshots are settled.
- **Custom product pages.** A separate page can be shown for chosen search terms, for example the report-led screenshots first for "doctor report". Needs the app to be live.
- **Ratings.** Only people who bought the app can rate it; promo codes can't. Ask with Apple's own prompt, after someone's first report or first pattern, and never with a custom "enjoying the app?" screen.
