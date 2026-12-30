# Scheduled jobs

**The migrations are not the source of truth for cron. This file is.**

Production runs two `pg_cron` jobs that do the app's work (`recalculate-rolling-baselines`
was removed 2026-12-21 and `send-checkin-notifications` 2026-12-30, see below)
plus two housekeeping jobs. One is described by a migration that carries
an unsubstituted placeholder, one has its migration commented out entirely, and
two appear nowhere in this repo at all. Anyone reading `supabase/migrations/`
will conclude that scheduling is broken when it isn't — that exact mistake was
made on 2026-09-15, and acting on it would have overwritten three working jobs.

Everything below was read from production on 2026-09-15.

---

## The jobs

| jobid | name | schedule | calls | what it does |
|---|---|---|---|---|
| 12 | `schedule-daily-checkins` | `0 * * * *` | `schedule-daily-checkins` | Generates each user's check-ins for their local day. Idempotent; skips users already scheduled. |
| 13 | `send-push-notifications` | `*/2 * * * *` | `send-notifications` | Notification fan-out. Returns `{"sent":0}` when there is nothing queued. |
| 15 | `purge-cron-history` | `30 16 * * *` | — | Plain SQL. Deletes `cron.job_run_details` rows older than 7 days. 03:30 Melbourne (cron.timezone is GMT). |
| 16 | `vacuum-pg-net-responses` | `45 * * * *` | — | `VACUUM net._http_response`. Autovacuum had stopped visiting this table. |

**Job 13 is named for the wrong function.** `send-push-notifications` calls
`send-notifications`, not `send-push`. It works. Don't "fix" the name without
re-reading the command.

**Removed 2026-12-30: job 1, `send-checkin-notifications`** (`*/5 * * * *`,
called `send-push`). It was a duplicate: `send-notifications` (job 13) also
sends web push to `push_subscriptions`, and respects breaks, quiet hours and
comfort mode, where job 1 sent a second push ("Time for a check-in") that
respected none of them. Two web subscriptions remained, from accounts last
active in April and August 2026. Unscheduled with the owner's yes. The
`send-push` function is still deployed; nothing calls it on a schedule.

## The secret

Both HTTP jobs (12 and 13) send `Authorization: Bearer <CRON_SECRET>`, matched against
the `CRON_SECRET` Edge Function secret. It is not in this repo and must not be.

### Rotating it

Rotating `CRON_SECRET` means updating **every** job that carries it, in the same
sitting. On 2026-09-15 the secret was rotated and only two of the three jobs were
updated. The third kept the old token, so every push it sent came back 401 — and
nothing surfaced that, because `cron.job_run_details` records the job as
`succeeded` whether the request was accepted or rejected.

To update a job without the secret ever appearing on screen, copy it from a job
that is known to be working:

```sql
DO $$
DECLARE good_token text;
BEGIN
  SELECT substring(command from 'Bearer ([^'']+)') INTO good_token
  FROM cron.job WHERE jobname = 'schedule-daily-checkins';

  IF good_token IS NULL THEN
    RAISE EXCEPTION 'Could not read the working token';
  END IF;

  PERFORM cron.schedule('<job name>', '<schedule>', format($cmd$
    <command, with %s where the token goes>
  $cmd$, good_token));
END $$;
```

`cron.schedule` upserts by job name, so there is no unschedule step that could
leave you with no job at all if something fails partway.

Last rotated 2026-12-30 (it had been printed into a work session's output by
a query that selected `cron.job.command`; never select that column). A script
made the new value, set it with `supabase secrets set --yes`, and rewrote
both jobs in one statement with `cron.alter_job` and `regexp_replace`, so the
value was never shown. One call came back 401 in the seconds between the two
steps; the next was 200. The functions took the new secret without a deploy.

---

## Checking that it works

### Are the jobs registered, and do their tokens agree?

```sql
SELECT jobid, jobname, schedule, active,
       substring(command from 'functions/v1/([a-z-]+)')  AS calls,
       md5(substring(command from 'Bearer ([^''"]+)'))   AS token_fingerprint
FROM cron.job
ORDER BY jobid;
```

Every HTTP job must show the **same** `token_fingerprint`. A job that differs is
401ing silently. Jobs 15 and 16 show null — they make no request.

### Is anything actually succeeding?

```sql
SELECT status_code, count(*) AS n, left(content, 60) AS body, max(created) AS most_recent
FROM net._http_response
WHERE created > now() - interval '2 hours'
GROUP BY status_code, left(content, 60)
ORDER BY n DESC;
```

Expect roughly 60 rows from the 2-minute job and 2 from the hourly one.

**Do not check `cron.job_run_details` alone.** It reports `succeeded` for a
request that was *sent*, including one that came back 401. That is why this went
unnoticed for months, twice.

---

## Housekeeping: why jobs 15 and 16 exist

Read from production on 2026-12-21. Every evening from about 13 Dec 2026, from
late afternoon until 22:00 Melbourne time, around 80% of cron runs failed with
`job startup timeout`, so evening reminders and check-in pushes never went out, and
the app was slow enough to look offline.

The cause was `net._http_response`, pg_net's table of HTTP replies (unlogged,
rows deleted after `pg_net.ttl`, 6 hours). Autovacuum had visited it once, on
2026-08-05, and it had grown to 113 MB of heap for about 190 live rows. pg_net
deletes expired rows every few seconds, and against that bloat the delete averaged
2.1 s (worst 995 s): 98% of all database time in `extensions.pg_stat_statements`.
`cron.job_run_details` had also reached 244 MB (288k rows since March), with no
purge.

Fixed the same day: `VACUUM FULL` on both tables (113 MB to 256 kB, 244 MB to
3.7 MB), history older than 7 days deleted, and jobs 15 and 16 added so neither
grows again. VACUUM can't run inside a transaction, which is why it is its own job
rather than part of the purge.

Also that day, jobs 1, 12 and 13 had `timeout_milliseconds := 30000` added to
their `net.http_post` call (edited in place with `cron.alter_job` and `replace()`
so the secret never left the database). The 5 s default was cutting off a few
function calls a day, recorded as timeouts with no reply.

To check it is holding:

```sql
SELECT pg_size_pretty(pg_total_relation_size('net._http_response')),
       pg_size_pretty(pg_total_relation_size('cron.job_run_details'));
SELECT to_char(start_time AT TIME ZONE 'Australia/Melbourne', 'MM-DD HH24') h,
       count(*) FILTER (WHERE status = 'failed') failed, count(*)
FROM cron.job_run_details WHERE start_time > now() - interval '2 days'
GROUP BY 1 HAVING count(*) FILTER (WHERE status = 'failed') > 0 ORDER BY 1;
```

## Removed: job 2, recalculate-rolling-baselines

Unscheduled 2026-12-21. Its SQL took one median per domain across **every**
user's completed check-ins (no grouping by `user_id`) and wrote that single value
into every row of `baselines` for the domain, current or not. Its last successful
run, 2026-06-22, set 123 rows across 6 people to the same values. Every run after
that failed with a NOT NULL violation (a domain nobody had logged in 30 days gives a
NULL median), which was the only thing stopping it.

The 41 rows from that run that were still `is_current` were set to
`is_current = false` the same day. Per-person baselines are recalculated by the
app (`src/lib/baseline/rolling-baseline-recalc.ts`, weekly, from the pattern
detection scheduler); nothing on the server needs to do it. Do not bring the job
back without grouping by user.

## Why the migrations look broken

- `20260318000001_schedule_daily_checkins_cron.sql` — registers
  `schedule-daily-checkins` with the literal `YOUR_SERVICE_ROLE_KEY`.
- `20260609000001_cron_secret_auth.sql` — supersedes it with the literal
  `YOUR_CRON_SECRET_HERE`.
- `20260317000001_push_subscriptions_and_cron.sql` — its `cron.schedule` call is
  commented out in full.

Production was fixed by hand instead, which is why those placeholders never
mattered — and why re-running any of them against production would break it.
Leave them alone; they are a record of how this started, not of how it is.

---

## Not scheduled: a deferred Expo receipt check

`send-notifications` reads Expo delivery receipts inside the run that sent the
messages, five seconds later. That is deliberately partial. Expo's docs
recommend reading receipts **fifteen minutes** after sending and guarantee
nothing sooner, so the in-run check catches only the errors that resolve
immediately — `InvalidCredentials`, `MismatchSenderId`, `DeviceNotRegistered` —
and treats anything still pending as delivered.

That is the right trade for a job that runs every two minutes, but it means a
receipt that resolves slowly is never read by anything. What is missing is a
job that reads them properly:

1. A table of tickets awaiting a verdict — receipt id, token, check-in id,
   sent-at — written by `send-notifications` as it sends.
2. A function on a 15-minute schedule that reads receipts for rows older than
   fifteen minutes and younger than 24 hours (Expo discards them after that),
   deletes `DeviceNotRegistered` tokens, clears `notified_at` where nothing
   was delivered, and deletes the rows it has resolved.
3. A fifth `pg_cron` job to call it, carrying the same `CRON_SECRET` as the
   others — see **Rotating it** above; a new job is one more place the secret
   has to be kept in step.

Until that exists, the honest statement of what the database knows is: a
`notified_at` timestamp means Expo accepted the message and did not
immediately reject it. A user-triggered Settings → "Send test notification" is
the only path that checks a specific device end to end.
