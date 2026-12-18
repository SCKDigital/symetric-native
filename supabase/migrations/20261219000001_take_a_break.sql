-- Take a break: pause every reminder for a while, with nothing counted against
-- the person (docs/design-system/guides/02-reminders.md, "Breaks and coming
-- back").
--
-- break_started_at  when the current (or most recent) break began; null if
--                   there has never been one, or after it is ended by hand.
-- break_until       when it ends. Null with break_started_at set means
--                   "until I say".
-- break_log         past breaks, [{ "from": iso, "to": iso }], so History can
--                   show a "Break" band on those days rather than a gap.
--
-- A break is on while break_started_at <= now and (break_until is null or
-- now < break_until). While it is on, schedule-daily-checkins creates no
-- check-ins for the person and send-notifications sends them nothing, so no
-- check-in is missed and the report's completion count is not affected.
--
-- APPLY THIS BEFORE DEPLOYING THE TWO FUNCTIONS. Both select these columns,
-- and a select that names a missing column fails for every user.

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS break_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS break_until timestamptz,
  ADD COLUMN IF NOT EXISTS break_log jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN profiles.break_started_at IS 'When the current or most recent break began. See 20261219000001.';
COMMENT ON COLUMN profiles.break_until IS 'When the break ends; null with break_started_at set means until the person ends it.';
COMMENT ON COLUMN profiles.break_log IS 'Past breaks as [{from, to}] ISO instants, for the History band.';
