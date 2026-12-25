# Store listing research, December 2026

What was found on 2026-12-26 about how the App Store and Google Play rank and show listings, the rules for a health app, and how competing trackers word theirs in Australia. It explains the choices in `app-store-listing.md` and `play-store-listing.md`.

Store pages and policies were read that day. Anything marked "not confirmed" comes from an ASO vendor, not from Apple or Google. Recheck before each launch: both stores changed a lot in 2026.

## What decides the wording

| | App Store | Google Play |
|---|---|---|
| Searched | Name, subtitle, keyword field, category | Title, short description, full description |
| Not searched | Description, promotional text, screenshots | |
| Limits | Name 30, subtitle 30, keywords 100, promotional text 170, description 4,000 | Title 30, short description 80, description 4,000 |
| Price in the listing | Banned in name, subtitle, screenshots and previews. Promotional text is the one place for it | Banned in title, icon and graphics. Keep offer wording out of all text |
| Shown in search results | Icon, name, subtitle, rating, price button, first three portrait screenshots | Icon, title, rating, screenshots vary |

So the App Store description is written only for readers, and the Play description does two jobs: it is read by people and by Google's search and AI answers.

## App Store

**How search works**

- Apple says ranking uses "text relevance (matches for your app's title, subtitle, keywords, and primary category)" plus downloads, ratings and reviews.
- Words combine across name, subtitle and keywords within one language. Repeating a word adds nothing, and Apple treats plurals as repeats.
- For Australia, Apple searches English (Australia) and English (U.K.). Words don't combine across the two (measured by ASOGauge in a small test), so each set has to hold whole phrases.
- Apple's own advice for a new app is to aim at less common terms first.
- Screenshot captions being searched is not confirmed, and is reported as denied by Apple. One controlled test found no effect.
- No evidence was found that a paid app ranks differently from a free one.

**New in 2025 and 2026**

- Custom product pages can now appear in ordinary search for chosen keywords. The limit is 70.
- iOS 27 (October 2026) added an optional page header and a search-results picture that takes the place of the three screenshots.
- Screenshots: only one size is required, 1206 x 2622 or 1179 x 2556. More than half must show the app in use. iPhone Duo sizes are required from April 2027 for apps built with the iOS 27.1 SDK.
- App Store Tags are United States only, so they don't matter here yet.
- Review summaries written by AI are live in Australia once there are enough reviews.
- Apps in Health & Fitness or Medical must declare medical device status, but only when sold in the US, UK or EU.
- Age ratings are now 4+, 9+, 13+, 16+ and 18+. An app whose terms say 18+ must override to 18+.

**Rules for copy** (guideline numbers from the 16 October 2026 guidelines)

- 2.3.7: no prices, competitor names or unverifiable claims in name, subtitle, keywords, screenshots or previews.
- 2.3.1: never state a wrong price, so the promotional text must change on 1 April 2027.
- 2.3.10: no mention of other phone platforms or stores.
- 2.3.9: screenshots show made-up data, not a real person's.
- 1.4.1: no accuracy claims without the method; remind people to check with a doctor.
- 5.1.3: health data can be used for research only with consent, and research needs ethics approval. This applies to the 2027 research plan.
- 5.1.1(ix): health apps should be submitted by a legal entity, not an individual.
- 5.6.1: only Apple's own rating prompt, at most three times a year. People who used a promo code can't rate.

**Launch**

- Pre-orders can run 2 to 180 days before release and appear in search.
- A featuring nomination ("App Launch") needs about three weeks' notice.
- Apple Ads in Australia: median US$1.15 a tap and US$2.19 an install in 2025 (AppTweak, mostly free apps). Untested for a paid app.

## Google Play

**How search works**

- Google publishes no list of searched fields. It says apps are "ranked based on a combination of ratings, reviews, downloads, and other factors".
- Its policy bans "repetitive or unrelated keywords" and "word blocks and vertical/horizontal word lists". No Google source supports a keyword density target.
- "Ask Play" and Gemini answers are written from the listing and reviews, and Google names "subscription models or offline capabilities" as details they pull out. Stating "no subscription" and "works offline" in plain sentences matters.
- Crashes above 1.09% or freezes above 0.47% of daily users reduce visibility. With few users, one tester's crash can cross the line.

**Rules for copy**

- Title, icon and developer name: no price or promotion words, no ranking claims, no emoji, no all-capitals.
- Description: no quotes from unnamed users, no comparison of apps or brands, no "best".
- Health apps must say they are "not a medical device and does not diagnose, treat, cure, or prevent any medical condition", and remind people to consult a healthcare professional.
- For featuring, at least four screenshots at 1080 x 1920 or larger.

**Things that affect the launch itself**

- Google requires health apps to register as an organisation. Whether a symptom tracker counts was not settled. Check the account type.
- A personal account shows a full address on a paid app's listing and needs 12 testers for 14 days before production.
- An app must be paid from its first release; a free app can't later be made paid.
- Australia's fee changed on 30 September 2026 to a 10% service fee plus a billing fee. Plan on about 15% in total; the Australian billing fee was not confirmed on a Google page.
- New apps must target Android 16 (API level 36).

## Australian rules

- **Consumer law (ACCC) applies in full.** A launch price that rises is fine if it's stated as "AU$9.99 until 31 March 2027, then AU$19.99". Never write "was AU$19.99", because it has never sold at that price. Raise the price on the stated date. "Pay once" and "no subscription" must stay true for anyone who bought on that promise.
- **TGA medical device rules apply only if the wording gives the app a medical purpose.** Keep clear of: monitor, detect, predict, early warning, diagnose, treat, manage a named condition, and any claim that the report helps a doctor diagnose. Describe patterns as descriptions of the person's own entries, and the report as a record to bring to an appointment.
- Two grey areas are worth an hour of legal advice before launch: the pattern statistics (the TGA's patient-survey exclusion stops where software "further analys[es]" responses), and listing named conditions under "who uses it".
- The TGA advertising code and AHPRA's testimonial ban don't reach a non-device app. The brand's own no-testimonials rule still stands.

## The competing listings in Australia

**Who ranks**

- No top result for any core search is paid up front. Paid trackers exist only far down the results, at AU$4.99 to $9.99, mostly abandoned. One new paid tracker launched at AU$9.99 in 2026.
- Subscriptions run AU$7.49 to $16.49 a month, or $39.99 to $149.99 a year.
- Ratings counts in Australia are small: Bearable 485, Visible 357, Human Health 58. Daylio has 7,067.

**Crowded**

- "Tracker" is in 17 of 24 names for "symptom tracker". "Symptom", "mood", "chronic illness", "journal", "pain" and "meds" are close behind.
- First screenshots are mostly user counts, star ratings and press logos, which symetric can't and won't use.
- "Find your triggers" is claimed by five apps.

**Open**

- No competitor uses "record", "evidence", "report for your GP", "no AI" or "statistics" in a name or subtitle. Only two lead with reports at all.
- "Doctor report", "fatigue", "energy tracker", "health diary", "anxiety tracker", "symptom journal", "mental health tracker" and "brain fog" have few rated, on-topic apps. Some of that is low demand: "doctor report" and "fatigue tracker" don't appear in Apple's autocomplete.

**What Australians type** (Apple's autocomplete, 26 December 2026)

Symptom tracker, symptom diary, mood tracker, health tracker, mental health tracker, chronic illness tracker, pain diary, anxiety tracker, pots tracker, adhd tracker, migraine tracker, brain fog tracker. No published search volumes for Australia were found. Real numbers come from Apple Ads' keyword view (free with an account) and Play Console once the app is live.

## Why the listings read as they do

- **Name:** "Mind & Body Tracker", the founder's choice on 2026-12-26. It says what the app is; "mind" and "body" are not common searches, so the subtitle and keywords carry the search phrases.
- **Subtitle:** "Mental health & symptom diary". "Mental health tracker" is the first thing Apple suggests to Australians typing "mental health", and no single app owns it.
- **Keywords:** conditions and symptoms people type, none repeating the name or subtitle.
- **First three screenshots:** the within-the-day finding, the report, and the twenty-second check-in with "Pay once" beside it, because the price button is the first thing a paid app shows.
- **No competitor is named anywhere.** Both stores ban it.

## Sources

- Apple: developer.apple.com/app-store/search, /app-store/review/guidelines (16 Oct 2026), /help/app-store-connect/reference/screenshot-specifications, /help/app-store-connect/reference/app-store-localizations, /app-store/custom-product-pages, /app-store/categories, /news/?id=nyqbfz1y, /news/?id=ljpl7kyn
- Google: support.google.com/googleplay/android-developer/answer/9898842 (metadata), /answer/16679511 (health), /answer/9866151 (graphics), /answer/4448378 (discovery), /answer/14151465 (testing), /answer/13628312 (public identity), /answer/16954621 (fees), developer.android.com/google/play/vitals, android-developers.googleblog.com (May and October 2026)
- Australia: tga.gov.au software exclusion guidance (2024, 2026), accc.gov.au false or misleading claims and price displays
- Vendors, used with caution: AppTweak, ASOGauge, Appfigures, Phiture, FunnelHound
