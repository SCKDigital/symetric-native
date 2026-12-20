-- 2026-12-21 production review (see supabase/CRON.md, "Housekeeping").
--
-- 1. sleep_logs_backup_20260329 was a one-off copy of sleep_logs made by hand
--    on 2026-03-29, outside any migration. It had no foreign key to
--    auth.users, so deleting an account (delete-account relies entirely on
--    ON DELETE CASCADE) left that person's rows behind, against what the
--    privacy page promises. 29 rows from 6 people when dropped.
drop table if exists public.sleep_logs_backup_20260329;

-- 2. Columns that RLS or the app filter on with no index. Every policy is
--    `auth.uid() = user_id`, so each read scans the table without one.
--    Tables are small; plain CREATE INDEX is fine inside the migration.
create index if not exists idx_body_event_sites_user_id on public.body_event_sites (user_id);
create index if not exists idx_body_pain_sites_user_id on public.body_pain_sites (user_id);
create index if not exists idx_detected_clusters_user_id on public.detected_clusters (user_id);
create index if not exists idx_pinned_connections_user_id on public.pinned_connections (user_id);
create index if not exists idx_prepare_pattern_reviews_user_id on public.prepare_pattern_reviews (user_id);
create index if not exists idx_context_tags_cluster_id on public.context_tags (cluster_id);
create index if not exists idx_body_events_body_checkin_id on public.body_events (body_checkin_id);
