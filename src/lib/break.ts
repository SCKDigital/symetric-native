import { saveProfile } from '@/lib/offline/queued-writes';
import { supabase } from '@/lib/supabase';

/**
 * Take a break (the design system's Break component and Reminders guide).
 *
 * Pausing stops every reminder and counts against nothing: while a break is
 * on, no mind check-ins are scheduled (here and in the schedule-daily-checkins
 * function) and no reminder is sent (send-notifications), so nothing is missed
 * and the report's completion count is unaffected. Reminders restart on their
 * own when it ends, with no "welcome back" push.
 *
 * The state lives on the profile (20261219000001_take_a_break.sql), so the
 * server sees it and it follows her to another phone.
 */

export interface BreakSpan {
  /** ISO instants. */
  from: string;
  to: string;
}

/** The profile fields a break is made of. Optional, because a profile read
 *  before the migration is applied has none of them. */
export interface BreakFields {
  break_started_at?: string | null;
  break_until?: string | null;
  break_log?: BreakSpan[] | null;
}

/** Days to pause for; null is "Until I say". */
export type BreakLength = 3 | 7 | 14 | null;

export const BREAK_CHOICES: { length: BreakLength; label: string }[] = [
  { length: 3, label: '3 days' },
  { length: 7, label: '7 days' },
  { length: 14, label: '14 days' },
  { length: null, label: 'Until I say' },
];

/** Whether a break is on at `now`. */
export function isOnBreak(profile: BreakFields | null | undefined, now = Date.now()): boolean {
  const started = profile?.break_started_at ? new Date(profile.break_started_at).getTime() : NaN;
  if (Number.isNaN(started) || started > now) return false;
  if (!profile?.break_until) return true;
  const until = new Date(profile.break_until).getTime();
  return !Number.isNaN(until) && now < until;
}

/** Every break on record, past and current, oldest first. A break still
 *  running, or with no end set, runs to the far future. */
export function breakSpans(profile: BreakFields | null | undefined): BreakSpan[] {
  const spans = Array.isArray(profile?.break_log) ? [...profile.break_log] : [];
  if (profile?.break_started_at) {
    spans.push({ from: profile.break_started_at, to: profile.break_until ?? '9999-12-31T00:00:00.000Z' });
  }
  return spans.filter(s => s && s.from && s.to);
}

/** Whether a local calendar day ('YYYY-MM-DD') falls in a break. */
export function dayInBreak(date: string, spans: BreakSpan[]): boolean {
  const [y, m, d] = date.split('-').map(Number);
  const dayStart = new Date(y, m - 1, d).getTime();
  const dayEnd = new Date(y, m - 1, d + 1).getTime();
  return spans.some(s => new Date(s.from).getTime() < dayEnd && new Date(s.to).getTime() > dayStart);
}

/** The break just finished or replaced, ready to go into the log. */
function finishedSpan(profile: BreakFields | null | undefined, endedAt: Date): BreakSpan | null {
  if (!profile?.break_started_at) return null;
  const until = profile.break_until ? new Date(profile.break_until) : null;
  const to = until && until.getTime() < endedAt.getTime() ? until : endedAt;
  return { from: profile.break_started_at, to: to.toISOString() };
}

const logWith = (profile: BreakFields | null | undefined, span: BreakSpan | null): BreakSpan[] => {
  const log = Array.isArray(profile?.break_log) ? profile.break_log : [];
  // The last fifty are plenty for History, and keep the row small.
  return (span ? [...log, span] : log).slice(-50);
};

/**
 * Starts a break. A timed one ends at the start of the local day `length`
 * days from today, so reminders pick up again that morning.
 */
export async function startBreak(userId: string, profile: BreakFields | null | undefined, length: BreakLength): Promise<{ error: string | null }> {
  const now = new Date();
  let until: Date | null = null;
  if (length !== null) {
    until = new Date(now);
    until.setHours(0, 0, 0, 0);
    until.setDate(until.getDate() + length);
  }
  const { error } = await saveProfile(userId, {
    break_started_at: now.toISOString(),
    break_until: until ? until.toISOString() : null,
    // A break that was already on record is folded into the log first.
    break_log: logWith(profile, finishedSpan(profile, now)),
  });
  if (error) return { error: 'That didn’t save. Try again.' };

  // Today's check-ins that are still open would otherwise sit there and
  // expire as missed. A break counts against nothing, so they are removed.
  // Best effort: offline this does nothing, and the server stops reminding
  // either way.
  try {
    // Supabase hands a failure back rather than throwing, so check it too.
    const { error: deleteError } = await supabase.from('check_ins').delete()
      .eq('user_id', userId).eq('status', 'pending').gt('expires_at', now.toISOString());
    if (deleteError) console.warn('[break] open check-ins left in place:', deleteError.message);
  } catch {
    // Left in place; see above.
  }
  return { error: null };
}

/** Ends the break now. Today's check-ins are scheduled again on the next
 *  load; if the break began today, the scheduler tops the day back up. */
export async function endBreak(userId: string, profile: BreakFields | null | undefined): Promise<{ error: string | null }> {
  const { error } = await saveProfile(userId, {
    break_started_at: null,
    break_until: null,
    break_log: logWith(profile, finishedSpan(profile, new Date())),
  });
  return { error: error ? 'That didn’t save. Try again.' : null };
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Reminders start again on Tuesday 22 December." or the open-ended line. */
export function breakEndSentence(profile: BreakFields | null | undefined): string {
  if (!profile?.break_until) return 'Reminders are paused until you say.';
  const d = new Date(profile.break_until);
  return `Reminders start again on ${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}.`;
}
