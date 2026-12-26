import { useCallback, useEffect, useState } from 'react';

import { useAuth } from '@/contexts/auth-context';
import { BODY_DOMAINS, CHECKIN_BODY_DOMAIN_ORDER } from '@/lib/body/constants';
import { addDays, dateToString, todayDateString } from '@/lib/date-utils';
import { DOMAIN_COPY, DOMAIN_ORDER, resolveActiveDomains } from '@/lib/domains';
import { saveCheckInSettings, saveProfile } from '@/lib/offline/queued-writes';
import {
  loadKept, pickStopCandidate, saveKept, STREAK_DAYS,
  type Reading, type StopCandidate,
} from '@/lib/stop-tracking';
import { MIN_DOMAINS } from '@/lib/settings-domains';
import { IS_DEMO, supabase, type BodyDomainType, type DomainType } from '@/lib/supabase';
import { useAppOpenId } from '@/lib/tips/app-open';

export interface StopTrackingPrompt {
  /** The measure to ask about this open, or null. */
  candidate: StopCandidate | null;
  /** Its name as the app shows it elsewhere. */
  label: string | null;
  /** "Yes": turns the measure off. False when the change did not save. */
  stop: () => Promise<boolean>;
  /** "Keep tracking": closes, and is not asked again for another 14 days of 0s. */
  keep: () => void;
}

/**
 * Whether Today should ask "stop tracking X?" this open. Rules in
 * lib/stop-tracking.ts. Read once per open; a read that fails means no
 * question this open, never a guess.
 */
export function useStopTrackingPrompt(suppressed: boolean): StopTrackingPrompt {
  const { user, profile, refreshProfile } = useAuth();
  const openId = useAppOpenId();
  const [found, setFound] = useState<{ openId: number; candidate: StopCandidate; activeMind: DomainType[] } | null>(null);
  const [answeredOpen, setAnsweredOpen] = useState<number | null>(null);

  const userId = user?.id;
  const bodyOn = !!profile?.body_tracking_enabled && !!profile?.body_setup_complete;
  const bodyActiveKey = (profile?.body_domains_active ?? []).join(',');

  useEffect(() => {
    if (IS_DEMO || !userId || !profile) return;
    let cancelled = false;
    (async () => {
      try {
        const today = todayDateString();
        const from = addDays(today, -(STREAK_DAYS - 1));
        // A day early in UTC terms, so no local day at the window's start is cut off.
        const since = new Date(`${addDays(from, -1)}T00:00:00Z`).toISOString();
        const [settingsRes, checkInsRes, bodyRes, kept] = await Promise.all([
          supabase.from('check_in_settings').select('active_domains, quick_checkin_domains').eq('user_id', userId).maybeSingle(),
          supabase.from('check_ins').select(['completed_at', ...DOMAIN_ORDER].join(', ')).eq('user_id', userId).eq('status', 'completed').gte('completed_at', since),
          bodyOn
            ? supabase.from('body_checkins').select('*').eq('user_id', userId).gte('entry_date', from)
            : Promise.resolve({ data: [], error: null }),
          loadKept(userId),
        ]);
        if (cancelled || settingsRes.error || checkInsRes.error || bodyRes.error) return;

        const activeMind = resolveActiveDomains(settingsRes.data as never);
        const mind: Partial<Record<DomainType, Reading[]>> = {};
        for (const row of (checkInsRes.data ?? []) as unknown as Record<string, unknown>[]) {
          if (typeof row.completed_at !== 'string') continue;
          const date = dateToString(new Date(row.completed_at));
          for (const d of activeMind) {
            const v = row[d];
            if (typeof v === 'number') (mind[d] ??= []).push({ date, value: v });
          }
        }

        const activeBody = bodyOn
          ? CHECKIN_BODY_DOMAIN_ORDER.filter(d => bodyActiveKey.split(',').includes(d))
          : [];
        const body: Partial<Record<BodyDomainType, Reading[]>> = {};
        for (const row of (bodyRes.data ?? []) as Record<string, unknown>[]) {
          if (typeof row.entry_date !== 'string') continue;
          for (const d of activeBody) {
            // The evening answer and, where there is one, the answer on waking.
            for (const v of [row[d], row[`morning_${d}`]]) {
              if (typeof v === 'number') (body[d] ??= []).push({ date: row.entry_date, value: v });
            }
          }
        }

        const candidate = pickStopCandidate({ today, activeMind, activeBody, mind, body, kept });
        if (!cancelled && candidate) setFound({ openId, candidate, activeMind });
      } catch {
        // Offline or a failed read: no question this open.
      }
    })();
    return () => { cancelled = true; };
    // Decided once per open, like the tips: it mustn't appear mid-visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, openId, !!profile]);

  const current = found && found.openId === openId && answeredOpen !== openId && !suppressed ? found : null;
  const candidate = current?.candidate ?? null;
  const label = !candidate ? null
    : candidate.kind === 'mind' ? DOMAIN_COPY[candidate.domain].label
    : BODY_DOMAINS[candidate.domain].label;

  const stop = useCallback(async () => {
    if (!userId || !current) return false;
    const { candidate: c } = current;
    let error: unknown = null;
    if (c.kind === 'mind') {
      // Read the list again: the one found when the app opened may be old by
      // the time this is answered (a measure added or removed in Settings
      // while the question was held back), and saving it would undo that.
      const fresh = await supabase.from('check_in_settings').select('active_domains, quick_checkin_domains').eq('user_id', userId).maybeSingle();
      if (fresh.error) return false;
      const activeNow = resolveActiveDomains(fresh.data as never);
      if (activeNow.includes(c.domain)) {
        if (activeNow.length <= MIN_DOMAINS) return false;
        ({ error } = await saveCheckInSettings(userId, {
          active_domains: activeNow.filter(d => d !== c.domain),
          updated_at: new Date().toISOString(),
        }));
      }
    } else {
      // An empty list reads as "not set, ask about everything", so the
      // measures every body check-in needs stay in it.
      const remaining = (profile?.body_domains_active ?? []).filter(d => d !== c.domain);
      const required = CHECKIN_BODY_DOMAIN_ORDER.filter(d => BODY_DOMAINS[d].required && !remaining.includes(d));
      ({ error } = await saveProfile(userId, { body_domains_active: [...remaining, ...required] }));
    }
    if (error) return false;
    if (c.kind === 'body') await refreshProfile();
    setAnsweredOpen(openId);
    return true;
  }, [userId, current, profile?.body_domains_active, refreshProfile, openId]);

  const keep = useCallback(() => {
    if (!userId || !candidate) return;
    setAnsweredOpen(openId);
    loadKept(userId).then(kept => saveKept(userId, { ...kept, [candidate.domain]: todayDateString() }));
  }, [userId, candidate, openId]);

  return { candidate, label, stop, keep };
}
