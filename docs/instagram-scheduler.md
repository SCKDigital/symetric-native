# Instagram scheduler

Written 14 November 2026. Posts the data films (`scripts/data-film`) to
Instagram as Reels on a schedule.

**Status:** built, not live. The migration is not applied, the function is
not deployed, no cron job exists, no account is connected, and nothing has
been posted. The function has never run against Instagram.

## How it fits together

| Piece | Job |
|---|---|
| `scripts/instagram/posts.json` | The posts: which film, its caption, and the cadence (days, time, time zone). |
| `scripts/instagram/queue.mjs` | Run by hand. Uploads films to the public `marketing` storage bucket and writes rows to `instagram_posts` as drafts. Also approves, holds and lists. |
| `instagram_posts`, `instagram_account` | The queue and the token (`supabase/migrations/20261114000004_instagram_posts.sql`). Service role only. |
| `supabase/functions/instagram-publish` | Run by cron. Publishes one approved, due post per run and keeps the token refreshed. |

A post moves `draft → approved → publishing → published`. Only `approve`
moves it out of draft, so nothing is posted that a person has not read.

## Rules

- **Captions follow `docs/marketing-visuals.md`:** calm, no emoji, no
  exclamation marks, no condition names, and "Sample data" in every caption
  that sits under sample data.
- **Figures in captions are placeholders**, such as `{{finding.gap}}`, filled
  from `data.generated.json`, the same file the films read. Do not type a
  number into a caption.
- **Failures stay failed.** A `failed` or `missed` post is never retried
  automatically. To send one again, check Instagram first to see whether it
  went out, then set the row back to `approved` with a new `publish_at`.
- **A post more than 12 hours overdue is marked `missed`**, not published, so
  an outage cannot end in a run of old posts.

## Day to day

```
cd scripts/data-film && npm run render:all     # if the films changed
node scripts/instagram/queue.mjs plan          # read what would be queued
node scripts/instagram/queue.mjs push          # upload, write drafts
node scripts/instagram/queue.mjs approve ninety-days wednesdays
node scripts/instagram/queue.mjs list
```

To add a post, add an entry to `posts.json` and `push`. It takes the next
free slot in the cadence, at least a day ahead, unless the entry sets its own
`publish_at`. Posts that are already approved or published are left alone.
`hold <slug>` takes an approved post back to draft.

## Going live

In order. Steps 1, 2 and 5 can only be done by the account owner.

1. **Instagram:** the account must be a professional one (Business or
   Creator). Settings → Account type and tools.
2. **Meta:** at developers.facebook.com create an app, add the Instagram
   product ("API setup with Instagram login"), add the account, and generate
   an access token with `instagram_business_basic` and
   `instagram_business_content_publish`.
3. **Database:** apply the migration (`supabase db push`, after checking it
   is the only pending one).
4. **Local key:** create `scripts/instagram/.env` (gitignored) with
   `SUPABASE_SERVICE_ROLE_KEY=…` and `INSTAGRAM_TOKEN=…`, then
   `node scripts/instagram/queue.mjs connect`. Delete the token line after.
5. **Function:** `supabase functions deploy instagram-publish`.
6. **Cron:** register the job below, then add it to `supabase/CRON.md`. It
   copies the secret from a working job, as that file describes.
7. **First post:** `push`, approve one post, and watch it go out before
   approving the rest. Check the film plays, since the films have no sound
   and a silent Reel has not been tried.

```sql
DO $$
DECLARE good_token text;
BEGIN
  SELECT substring(command from 'Bearer ([^'']+)') INTO good_token
  FROM cron.job WHERE jobname = 'schedule-daily-checkins';

  IF good_token IS NULL THEN
    RAISE EXCEPTION 'Could not read the working token';
  END IF;

  PERFORM cron.schedule('instagram-publish', '*/10 * * * *', format($cmd$
    SELECT net.http_post(
      url := 'https://ovfnewvetuimfqitswdk.supabase.co/functions/v1/instagram-publish',
      headers := jsonb_build_object('Authorization', 'Bearer %s', 'Content-Type', 'application/json'),
      body := '{}'::jsonb
    );
  $cmd$, good_token));
END $$;
```

Compare the `net.http_post` call with an existing job's command before
running this; the existing jobs are the reference for its exact shape.

## Checking it

`queue.mjs list` shows each post's status, its link once published, or its
error. The function's replies (`nothing due`, `published`, `waiting`,
`failed`) are in `net._http_response`, as for the other jobs.

## Limits

- Reels only. Carousels and Stories would need a `media_type` column.
- One Instagram account.
- The token lasts 60 days and is refreshed two weeks before it expires. If
  the job is off for longer than that, generate a new token and `connect`
  again.
- Instagram allows 100 API posts a day; at one per ten minutes this cannot
  be reached.
