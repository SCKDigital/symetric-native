-- The website's waitlist form can ask one optional question, "Where did you
-- hear about symetric?", so we can tell which community is sending people
-- (symetric-marketing docs/market-lessons.md). This is where the answer goes.
--
-- Free text, at most 120 characters (the site-forms function trims it), and
-- nothing about health. The question stays switched off on the site
-- (ASK_HEARD in WaitlistForm.astro) until this column exists in production
-- and the privacy policy says the answer is collected.

alter table public.waitlist add column if not exists heard text;
