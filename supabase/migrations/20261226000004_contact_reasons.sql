-- The website's contact form (/support) had two reasons, "General enquiry"
-- and "App support", while five pages send people to it for other things:
-- refunds under the guarantee, clinicians asking for method detail,
-- accessibility problems, privacy questions, and people who can't sign in.
-- This widens the list to match (contact-forms audit, 2026-12-26).
--
-- `practice` is the optional "Where you practise or work" answer, shown on
-- the form for the clinician reason. Free text, at most 200 characters (the
-- site-forms function trims it).
--
-- `notify_error` holds what Resend said when the email to support@ failed.
-- The one message stored before this migration was never emailed, and the
-- reason was only ever in the function's logs, which nobody reads. With it
-- here, "notified = false" comes with its why.

alter table public.contact_messages
  drop constraint if exists contact_messages_reason_check;

alter table public.contact_messages
  add constraint contact_messages_reason_check
  check (reason in ('general', 'support', 'signin', 'access', 'refund', 'privacy', 'clinician'));

alter table public.contact_messages
  add column if not exists practice text check (char_length(practice) <= 200);

alter table public.contact_messages
  add column if not exists notify_error text;
