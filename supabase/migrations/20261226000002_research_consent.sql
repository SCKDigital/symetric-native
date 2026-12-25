/*
  # Research opt-in

  A person can agree to their record being used in health research, with
  their name, email address and date of birth removed. It is a switch in
  Settings, off for everyone, and one card on Today after they have checked in
  on seven days. Nothing is shared with anyone yet: no research partner has
  been chosen. This records the answer only.

  profiles.research_consent           the current answer. Off unless they said yes.
  profiles.research_consent_wording   which wording they were shown when they
                                      last changed it (the app's
                                      RESEARCH_WORDING), so a later reader can
                                      tell what was agreed to.
  profiles.research_consent_changed_at  stamped here, by the server's clock.
  profiles.research_asked_at          when the Today card was first shown. The
                                      card is shown once, so this is what stops
                                      it coming back on a second phone or after
                                      a reinstall.

  research_consent_log keeps every change, on and off, because "is it on now"
  cannot answer "was it on when that study took its copy". The app never
  writes to it: the trigger does, so the times are the server's and a client
  cannot rewrite the history. A person can read their own rows.

  Deleting the account removes the log with everything else.
*/

ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS research_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS research_consent_wording text,
  ADD COLUMN IF NOT EXISTS research_consent_changed_at timestamptz,
  ADD COLUMN IF NOT EXISTS research_asked_at timestamptz;

COMMENT ON COLUMN profiles.research_consent IS
  'Opt-in to de-identified research use. Off by default; only the person turns it on (Settings, or the one-time Today card). Never a condition of using the app. Every change is copied to research_consent_log by trigger.';
COMMENT ON COLUMN profiles.research_consent_wording IS
  'Version of the consent wording shown when research_consent was last changed. Set by the app (RESEARCH_WORDING in src/lib/research-consent.ts).';
COMMENT ON COLUMN profiles.research_consent_changed_at IS
  'Server time research_consent last changed. Set by trigger, not by the app.';
COMMENT ON COLUMN profiles.research_asked_at IS
  'When the one-time research card was first shown on Today. Non-null means never show it again.';

CREATE TABLE IF NOT EXISTS research_consent_log (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  consented  boolean NOT NULL,
  wording    text,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS research_consent_log_user_idx
  ON research_consent_log (user_id, changed_at);

ALTER TABLE research_consent_log ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Read own research consent history" ON research_consent_log;
CREATE POLICY "Read own research consent history"
  ON research_consent_log FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- No insert, update or delete policy: only the trigger below writes here.

CREATE OR REPLACE FUNCTION log_research_consent_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.research_consent IS DISTINCT FROM OLD.research_consent THEN
    NEW.research_consent_changed_at := now();
    INSERT INTO research_consent_log (user_id, consented, wording)
    VALUES (NEW.id, NEW.research_consent, NEW.research_consent_wording);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS research_consent_change ON profiles;
CREATE TRIGGER research_consent_change
  BEFORE UPDATE OF research_consent ON profiles
  FOR EACH ROW EXECUTE FUNCTION log_research_consent_change();
