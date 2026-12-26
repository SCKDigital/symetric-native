# History

Dated records of finished work. Nothing here describes the app as it is now;
don't use these files to answer a question about today's code. Moved here on
26 December 2026.

| File | What it was |
|---|---|
| `push-diagnosis-2026-04.md`, `push-phase2-audit-2026-04.md`, `push-reliability-fixes-2026-04.md` | April 2026: why Web Push reminders were unreliable in the old web app (then called Mosaic), and the fixes. This app sends reminders through Expo push, so the service worker, VAPID keys and `usePushNotifications.ts` they describe do not exist here. The server-side lessons that still apply are in `supabase/CRON.md`. |
| `reviewer-context.md` | July 2026: a brief for code reviewers of the old web app (React, Vite, Web Push, a five-page PDF). Its rules that still hold (no condition names, no red and green, no streaks, no AI, no raw statistics on screen, no dose tracking) are now in `docs/design-system/` and `docs/glossary.md`. |
