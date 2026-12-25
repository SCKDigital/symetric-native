import { supabase } from '@/lib/supabase';

/**
 * The research opt-in: whether someone's record may be used in health
 * research with their name, email address and date of birth removed.
 *
 * Decided 2026-12-26:
 *
 * - A switch in Settings, under Your data, there from the first day and off.
 * - One card on Today, once, after they have checked in on seven separate
 *   days. Not a setup step, and never a condition of using the app.
 * - Yes on the card turns the Settings switch on. "No thanks" and "Not now"
 *   leave it off, and the card does not come back.
 * - Someone who already turned the switch on never sees the card.
 *
 * Nothing is shared yet: no research partner has been chosen. This records
 * the answer only. The server keeps every change (research_consent_log, see
 * 20261226000002_research_consent.sql).
 *
 * The wording on the card, the Settings row and the sheet must stay in step
 * with the privacy policy's research section on the website. Change them
 * together, and bump RESEARCH_WORDING when what is being agreed to changes.
 */

/** Which wording a person was shown when they answered. Stored with the answer. */
export const RESEARCH_WORDING = '2026-12';

/** Check-ins on this many separate days before the Today card is offered. */
export const RESEARCH_CARD_AFTER_DAYS = 7;

/** The privacy policy's section on research. The anchor is the heading's
 *  slug, so renaming that heading on the website breaks this link. */
export const RESEARCH_POLICY_URL = 'https://symetric.app/privacy#research-from-2027';

/** The profile columns that carry an answer. */
export function researchAnswer(on: boolean): Record<string, unknown> {
  return { research_consent: on, research_consent_wording: RESEARCH_WORDING };
}

function localDay(iso: string): string | null {
  // Local date parts, not a formatted-and-reparsed string: that round trip is
  // where Hermes and V8 have disagreed before.
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * Whether this person has checked in on at least `needed` separate days, mind
 * or body. The days need not be in a row.
 *
 * Null when either read fails: unknown is not "no", and it is certainly not
 * "yes". The caller waits for the next open.
 */
export async function hasCheckedInOnDays(userId: string, needed: number): Promise<boolean | null> {
  try {
    // The earliest entries are enough: nobody logs so often that their first
    // `needed` days fall outside the first few hundred rows.
    const [mind, body] = await Promise.all([
      supabase.from('check_ins').select('completed_at')
        .eq('user_id', userId).eq('status', 'completed')
        .order('completed_at', { ascending: true }).limit(300),
      supabase.from('body_checkins').select('entry_date')
        .eq('user_id', userId)
        .order('entry_date', { ascending: true }).limit(60),
    ]);
    if (mind.error || body.error) return null;

    const days = new Set<string>();
    for (const row of (mind.data ?? []) as { completed_at: string | null }[]) {
      const day = row.completed_at ? localDay(row.completed_at) : null;
      if (day) days.add(day);
    }
    for (const row of (body.data ?? []) as { entry_date: string | null }[]) {
      // 'YYYY-MM-DD' already, in the person's own day. Normalised to the same
      // unpadded shape as localDay so the two sets of days merge.
      const [y, m, d] = (row.entry_date ?? '').split('-').map(Number);
      if (y && m && d) days.add(`${y}-${m}-${d}`);
    }
    return days.size >= needed;
  } catch {
    return null;
  }
}
