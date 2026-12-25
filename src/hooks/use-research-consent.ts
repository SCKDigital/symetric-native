import { useCallback, useRef, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { saveProfile } from '@/lib/offline/queued-writes';
import { researchAnswer } from '@/lib/research-consent';

export interface ResearchConsent {
  /** The current answer. Off unless they have said yes. */
  on: boolean;
  /** Resolves true when the answer was saved (or queued while offline). */
  set: (on: boolean) => Promise<boolean>;
  /** Set when the last write failed; the switch has gone back. */
  error: string | null;
}

/**
 * The research opt-in, for the Settings switch and the Today card. Rules in
 * lib/research-consent.ts.
 *
 * Written through the outbox like every other profile change, so it works
 * offline; the server stamps the time and keeps the history when it lands.
 */
export function useResearchConsent(): ResearchConsent {
  const { user, profile, refreshProfile } = useAuth();
  const [override, setOverride] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  // So a slow round trip can't undo a later tap. Same idea as use-comfort.ts.
  const seqRef = useRef(0);

  const set = useCallback(async (on: boolean) => {
    if (!user) return false;
    const seq = ++seqRef.current;
    setError(null);
    setOverride(on);
    const { error: writeError } = await saveProfile(user.id, researchAnswer(on));
    const isLatest = () => seq === seqRef.current;
    if (writeError) {
      if (isLatest()) {
        setOverride(null);
        setError('That didn’t save, so your answer hasn’t changed. Try again.');
      }
      return false;
    }
    await refreshProfile();
    if (isLatest()) setOverride(null);
    return true;
  }, [user, refreshProfile]);

  return { on: override ?? profile?.research_consent ?? false, set, error };
}
