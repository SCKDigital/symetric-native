/*
  Mind scores run 0 to 10, the same as body scores.

  Until now each mind column on check_ins was limited to 1 to 10 (constraints
  that exist in production but in no earlier migration file). The owner
  decided on 2026-12-23 that mind and body share one scale, so the floor
  moves from 1 to 0.

  Widening only: every stored value already passes the new check, and no
  data is changed. Entries made before this date never hold a 0, because the
  app offered none.

  Apply this BEFORE shipping an app build that offers 0 for a mind measure.
  Without it, a check-in holding a 0 is rejected by the database.

  Sleep (1 to 5) is not touched.
*/

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_mood_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_mood_check CHECK (mood >= 0 AND mood <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_energy_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_energy_check CHECK (energy >= 0 AND energy <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_anxiety_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_anxiety_check CHECK (anxiety >= 0 AND anxiety <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_concentration_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_concentration_check CHECK (concentration >= 0 AND concentration <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_irritability_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_irritability_check CHECK (irritability >= 0 AND irritability <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_social_battery_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_social_battery_check CHECK (social_battery >= 0 AND social_battery <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_sensory_sensitivity_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_sensory_sensitivity_check CHECK (sensory_sensitivity >= 0 AND sensory_sensitivity <= 10);

ALTER TABLE public.check_ins DROP CONSTRAINT IF EXISTS check_ins_motivation_check;
ALTER TABLE public.check_ins ADD CONSTRAINT check_ins_motivation_check CHECK (motivation >= 0 AND motivation <= 10);
