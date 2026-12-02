/*
  Let a skipped night be saved.

  "Skip for today" on the sleep card writes { score: null, skipped: true }.
  Production's sleep_logs.score is NOT NULL — the table predates
  20260220231844, whose CREATE TABLE IF NOT EXISTS declared score nullable but
  never ran against the existing table — so every skip has been rejected and
  the card silently stayed open. On 2026-11-14 all 306 rows were skipped = false.

  The range check (score between 1 and 5) still passes for NULL, so only the
  NOT NULL goes. Every reader already treats a null score as "no score":
  day-scores, detection and the report all check score != null / !skipped.
*/

ALTER TABLE sleep_logs ALTER COLUMN score DROP NOT NULL;
