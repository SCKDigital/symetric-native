-- Let detected_clusters hold body patterns.
--
-- domains_involved was domain_type[], an enum of the eight mind measures. The
-- body detectors (src/lib/body-cluster-detection.ts and the shared
-- detection/streak-cluster-helper.ts) write body measures such as 'fatigue'
-- or 'brain_fog' into it, and every one of those inserts has been rejected
-- ("invalid input value for enum domain_type"). The app only logs the error,
-- so no body pattern has ever been stored in production: on 2026-12-26 all
-- 213 rows were mind patterns. Found while seeding the store review accounts
-- from the sample data, which was built against a database without the enum.
--
-- text[] matches the other detection tables (domain_connections,
-- circadian_patterns, sleep_symptom_connections), which already store domains
-- as text. Existing values convert unchanged. Checked before writing: no
-- view, function, policy or index depends on this column.

alter table public.detected_clusters
  alter column domains_involved type text[] using domains_involved::text[];
