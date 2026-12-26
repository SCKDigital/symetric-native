# Console answers

What to enter in the App Store Connect and Play Console forms that aren't
listing text. The listing text is in `app-store-listing.md` and
`play-store-listing.md`.

Every answer here was checked on 2026-12-26 against the app's code
(`src/lib/analytics.ts`, `record-consent`, `data-export.ts`) and the live
privacy policy (symetric.app/privacy §3, §6, §14). If the app starts
collecting something new, or adds a service, change the policy, this file
and both consoles together.

## The facts both forms are built on

| What | Collected | Why | Linked to the account | Optional |
|---|---|---|---|---|
| Email address | Yes | Sign-in | Yes | No |
| Date of birth | Yes | Confirming 18+ | Yes | No |
| Health entries: mind, body, sleep scores, cycle Day 1, medication and life events | Yes | The app itself | Yes | Each kind is the person's choice |
| Free text: notes, appointment questions, event labels | Yes | The app itself | Yes | Yes |
| Patterns the app calculates | Yes | The app itself | Yes | No |
| Push token | Yes | Reminders | Yes | Yes (only if notifications are on) |
| Account ID, in analytics | Yes | Analytics | Yes | Yes (Settings opt-out) |
| Screens opened, features used, counts, timings | Yes | Analytics | Yes | Yes (Settings opt-out) |
| IP address with the consent record | Yes | Showing consent was given | Yes | No |
| Location | No. PostHog's IP-to-city lookup is off | | | |
| Crash logs, diagnostics | No. There's no crash reporter | | | |
| Contacts, photos, camera, microphone, Health/Fit | No | | | |

- **Nothing is sold, used for advertising or used to track people across apps.**
- **Nothing is shared** in either store's sense. Supabase, Expo, Apple/Google push, PostHog and Resend are service providers acting for us, and both stores say that isn't sharing.
- **Everything travels over HTTPS.**
- **Deletion:** in the app (Settings › Account) and on the web (see below).

## App Store Connect › App Privacy

**Do you or your third-party partners collect data from this app?** Yes.

Data types to tick. For each one: **Linked to the user: Yes. Used for tracking: No.**

| Apple category | Data type | Purposes to tick |
|---|---|---|
| Contact Info | Email Address | App Functionality |
| Health & Fitness | Health | App Functionality |
| User Content | Other User Content | App Functionality |
| Identifiers | User ID | App Functionality, Analytics |
| Usage Data | Product Interaction | Analytics |
| Other Data | Other Data Types (date of birth) | App Functionality |

Leave everything else unticked: Location, Financial Info, Contacts, Browsing and Search History, Diagnostics, Sensitive Info, Purchases, Device ID.

- **Cycle Day 1 belongs under Health,** not Sensitive Info.
- **The push token isn't a Device ID** in Apple's sense. Apple means advertising or device-level identifiers.

The privacy labels shown on the store will then read: no "Data Used to Track You"; under "Data Linked to You": Contact Info, Health & Fitness, User Content, Identifiers, Usage Data, Other Data.

**Privacy policy URL:** https://symetric.app/privacy

## App Store Connect › Age rating

Answer **None / No** to every content question: violence, sexual content, profanity, drugs, gambling, horror, mature themes, contests, unrestricted web access, user-generated content shared with others, messaging.

- **If asked about health or wellness topics, or medical or treatment information:** the app records what the person enters and calculates patterns from it. It gives no medical advice or treatment information. Tick health/wellness topics if the question exists. Answer **None** to medical or treatment information.
- **Then override the result to 18+.** The terms require users to be 18 or over, and the app checks at sign-up.

## App Store Connect › App Review Information

- **Sign-in required:** Yes
- **User name:** `review+ios@symetric.app`
- **Password:** from `.env.review`
- **Contact:** your name, phone, hello@symetric.app

**Notes:**

> Symetric is a symptom diary for adults (18+). People record how they feel a few times a day, across mind and body measures they choose, and the app calculates patterns from their own entries and makes a PDF report to take to their doctor. It does not diagnose, give medical advice or use AI.
>
> To sign in: tap "Continue with email", then "Sign in with a password" (small link at the bottom), and use the account above. Ordinary users sign in with a one-time email link; the password path exists only for review.
>
> The review account holds 90 days of made-up sample data, so History, Insights, Prepare and the report (Prepare › Report) have something to show. Its consent screens have already been answered; a new account sees an 18+ check and a consent screen first.
>
> Account deletion: Settings › Account › Delete all data and account. It is real and permanent, so please only use it at the end of review.
>
> The app is a one-off paid download with no in-app purchases, subscriptions or ads.

## Play Console › App content

### Privacy policy
https://symetric.app/privacy

### App access
**All or some functionality is restricted.** Add one set of instructions:

- **Name:** Review account
- **Username:** `review+google@symetric.app`
- **Password:** from `.env.review`
- **Any other information:** use the Apple notes above. Swap the first sign-in step for: "On the sign-in screen, tap Continue with email, then 'Sign in with a password'."

### Ads
No, the app has no ads.

### Content rating (IARC questionnaire)
- **Category:** "Utility, Productivity, Communication, or Other"
- **Answers:** No to everything. That covers violence, sexuality, language, controlled substances, gambling, and users interacting with or sharing content with each other. It also covers sharing the user's location and digital purchases: the app is a paid download with no in-app purchases.
- **Result:** IARC will probably give a low rating. That's expected; the 18+ restriction is set under Target audience.

### Target audience and content
- **Target age group:** 18 and over only
- **Appeals to children:** No

### Data safety

| Question | Answer |
|---|---|
| Does your app collect or share any of the required user data types? | Yes |
| Is all of the user data collected by your app encrypted in transit? | Yes |
| Which of the following methods of account creation does your app support? | Username and other authentication (email link) |
| Do you provide a way for users to request that their data is deleted? | Yes |
| Delete account URL | https://symetric.app/how-to-delete-your-account |
| Can users request that some data is deleted without deleting their account? | Yes: date-range delete in the app (symetric.app/how-to-delete-a-date-range) |

Data types. For each one: **Collected: Yes. Shared: No. Processed ephemerally: No.**

| Google category | Data type | Required or optional | Purposes |
|---|---|---|---|
| Personal info | Email address | Required | App functionality, Account management |
| Personal info | Other info (date of birth) | Required | App functionality, Account management |
| Health and fitness | Health info | Required | App functionality |
| App activity | App interactions | Optional | Analytics |
| App activity | Other user-generated content | Optional | App functionality |
| Device or other IDs | Device or other IDs (push token, account ID) | Optional | App functionality, Analytics |

Leave unticked: Location, Financial info, Messages, Photos and videos, Audio, Files and docs, Calendar, Contacts, Web browsing, App info and performance (no crash logs or diagnostics).

### Health apps declaration
Tick what the app does, and nothing broader. It records symptoms and mood that the person enters, and makes a report for their doctor. It doesn't connect to devices, isn't for clinicians, and doesn't give treatment.

The developer account is an organisation account with a D-U-N-S number, which Google requires for health apps.

### Other declarations
- **Government app:** No
- **Financial features:** None
- **News app:** No
- **Data deletion:** as in Data safety above
- **Permissions:** if Play asks about exact alarms or foreground services, say so before answering. The app schedules reminders through push notifications from the server, so neither should be needed.

## The deletion page

symetric.app/how-to-delete-your-account has a "No longer have the app?" section (added 2026-12-26), because Google requires the deletion link to work without the app: email privacy@symetric.app from the sign-in address, and the account is deleted within 7 days.
