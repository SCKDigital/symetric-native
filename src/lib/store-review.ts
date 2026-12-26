import { Platform } from 'react-native';

import { readSeen, writeSeen } from '@/lib/seen-once';
import { IS_DEMO, supabase } from '@/lib/supabase';

// The stores' own rating card, shown at two moments when the app has just been
// of use: after a report is made, and once patterns have been read a few times.
//
// Rules this keeps, from both stores (store/listing-research.md):
// - Only the system card, never a screen of our own asking "enjoying the app?"
//   first. Apple disallows custom prompts (5.6.1) and Google forbids a question
//   before the card.
// - Never behind a button: the system may decide to show nothing, and a button
//   that does nothing reads as broken.
// - Rarely. Apple shows it at most three times a year and Google goes quiet if
//   asked more than about monthly, so each moment asks once, and never within
//   120 days of the last ask.
//
// And two of our own (docs/design-system/guides/02-reminders.md):
// - Never in comfort mode. A bad day is not the day to be asked for anything
//   (callers pass `quiet`).
// - Not until 21 days after the first check-in. Before that the app has not
//   paid off yet, and a report made on day two is not the moment.

export type ReviewMoment = 'report' | 'patterns';

const MIN_GAP_DAYS = 120;
const MIN_DAYS_SINCE_FIRST_CHECK_IN = 21;
const DAY_MS = 86_400_000;
/** Insights opened with something to show this many times before asking: the
 *  first visits are for reading the patterns, not for a question about them. */
const PATTERN_VISITS_BEFORE_ASKING = 3;

const askedKey = (moment: ReviewMoment) => `storeReview.asked.${moment}`;
const LAST_ASKED = 'storeReview.lastAskedAt';
const PATTERN_VISITS = 'storeReview.patternVisits';
const FIRST_CHECK_IN = 'storeReview.firstCheckInAt';

/** Pure, so the timing can be tested without a phone. */
export function shouldAsk(opts: {
  alreadyAskedForMoment: boolean;
  lastAskedAt: number | null;
  /** When the first check-in was completed. Null means unknown (none yet, or
   *  it couldn't be read), and unknown means don't ask. */
  firstCheckInAt: number | null;
  now: number;
  quiet: boolean;
}): boolean {
  if (opts.quiet || opts.alreadyAskedForMoment) return false;
  if (opts.firstCheckInAt == null) return false;
  if (opts.now - opts.firstCheckInAt < MIN_DAYS_SINCE_FIRST_CHECK_IN * DAY_MS) return false;
  if (opts.lastAskedAt != null && opts.now - opts.lastAskedAt < MIN_GAP_DAYS * DAY_MS) return false;
  return true;
}

/** When this account's first check-in was completed, in ms. Read from the
 *  server once and then kept on the phone, since it never changes. Null when
 *  there is none yet, there's no connection, or nobody is signed in. */
async function firstCheckInAt(): Promise<number | null> {
  const { data: { session } } = await supabase.auth.getSession();
  const userId = session?.user?.id;
  if (!userId) return null;
  // Keyed by account: two people can sign in on one phone.
  const cacheKey = `${FIRST_CHECK_IN}.${userId}`;
  const cached = await readSeen(cacheKey);
  if (cached) return Number(cached);

  const { data, error } = await supabase
    .from('check_ins')
    .select('completed_at')
    .eq('user_id', userId)
    .eq('status', 'completed')
    .not('completed_at', 'is', null)
    .order('completed_at', { ascending: true })
    .limit(1);
  if (error || !data || data.length === 0) return null;
  const at = new Date(data[0].completed_at as string).getTime();
  if (Number.isNaN(at)) return null;
  await writeSeen(cacheKey, String(at));
  return at;
}

export async function maybeAskForReview(moment: ReviewMoment, opts: { quiet: boolean }): Promise<void> {
  // The website demo has no store behind it.
  if (IS_DEMO || Platform.OS === 'web') return;
  try {
    const [asked, last] = await Promise.all([readSeen(askedKey(moment)), readSeen(LAST_ASKED)]);
    const lastAskedAt = last ? Number(last) : null;
    // The cheap checks first, so the server is only asked when the answer
    // could still be yes.
    if (opts.quiet || asked !== null) return;
    const first = await firstCheckInAt();
    if (!shouldAsk({ alreadyAskedForMoment: false, lastAskedAt, firstCheckInAt: first, now: Date.now(), quiet: opts.quiet })) return;

    // Loaded here, not at the top of the file, so a problem with the native
    // module can only ever cost the prompt, never the screen that asked.
    const StoreReview = await import('expo-store-review');
    if (!(await StoreReview.isAvailableAsync())) return;
    await writeSeen(askedKey(moment));
    await writeSeen(LAST_ASKED, String(Date.now()));
    await StoreReview.requestReview();
  } catch (e) {
    console.error('[store-review]', e);
  }
}

/** Call when Insights has loaded with at least one finding. Asks on the third
 *  such visit. */
export async function notePatternsSeen(opts: { quiet: boolean }): Promise<void> {
  if (IS_DEMO || Platform.OS === 'web') return;
  const visits = Number((await readSeen(PATTERN_VISITS)) ?? '0') + 1;
  await writeSeen(PATTERN_VISITS, String(visits));
  if (visits >= PATTERN_VISITS_BEFORE_ASKING) await maybeAskForReview('patterns', opts);
}
