/*
  # How many times a body event happened in a day

  The first body migration allowed several rows per day per event type, but
  the app has only ever written one: the check-in is a tick box per event. A
  joint that went out twice could not be recorded as twice.

  This adds the count to the row the app already writes, rather than moving
  to a row per occurrence: the places and the "what did it feel like" words
  hang off that one row, and nobody remembers at 9pm whether it was four
  times or five.

    1 = once (the default, and what every existing row means)
    2 = twice
    3 = three or more

  The app asks only for events that repeat within a day (a joint went out,
  nearly fainted, reaction, palpitations). Pattern detection keeps counting
  days with the event, not occurrences, so "on 6 days" stays true.
*/

ALTER TABLE body_events
  ADD COLUMN IF NOT EXISTS times smallint NOT NULL DEFAULT 1 CHECK (times BETWEEN 1 AND 3);

COMMENT ON COLUMN body_events.times IS '1 = once, 2 = twice, 3 = three or more. One row per event type per day.';
