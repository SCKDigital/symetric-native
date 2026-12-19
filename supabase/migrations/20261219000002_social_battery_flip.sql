-- social_battery becomes a battery again: 1 = completely flat, 10 = fully charged.
--
-- History of the scale, read from the stored scores themselves:
--   * before 2026-03-31 the slider had no end labels, and people used it as a
--     battery: scores rise with mood and energy (r ~ +0.5). Left as they are.
--   * from 2026-03-31 (web app commit 90c1601, "add slider labels") to
--     2026-12-19 it ran 1 = "Fully recharged" to 10 = "Completely depleted":
--     scores fall with mood (r -0.86). These are turned over, x -> 11 - x.
-- Derived rows follow the same split. Correlations whose window spans the
-- change mix the two scales and can't be corrected, so they are removed; the
-- detectors recompute what's still in range. Pairs with the 2.0.0 app, where
-- domain-polarity.ts no longer lists social_battery as higher-is-worse.
-- Running this twice would undo it.

begin;

update public.check_ins
   set social_battery = 11 - social_battery
 where social_battery is not null
   and coalesce(scheduled_date, completed_at::date, created_at::date) >= date '2026-03-31';

-- Rolling medians (all written 2026-06-22, from labelled-era scores).
-- Onboarding placeholders are a neutral 5 and stay.
update public.baselines
   set baseline_score = 11 - baseline_score
 where domain = 'social_battery'
   and source = 'rolling_median';

delete from public.domain_connections
 where (domain_a = 'social_battery') <> (domain_b = 'social_battery')
   and window_start < date '2026-03-31';

update public.domain_connections
   set moves_together = not moves_together
 where (domain_a = 'social_battery') <> (domain_b = 'social_battery')
   and window_start >= date '2026-03-31';

update public.detected_clusters
   set direction = case direction when 'elevated' then 'depressed'
                                  when 'depressed' then 'elevated'
                                  else direction end
 where domains_involved = array['social_battery']::public.domain_type[]
   and direction in ('elevated', 'depressed')
   and start_date >= date '2026-03-31';

commit;
