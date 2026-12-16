import AsyncStorage from '@react-native-async-storage/async-storage';

import { todayDateString } from '@/lib/date-utils';

/**
 * The two things setup offers after the first check-in: body tracking and
 * cycle Day 1.
 *
 * They used to be asked on a consent screen before the app opened. The
 * first-run guide (docs/design-system/guides/06-first-run.md) moves them to
 * cards on Today, one at a time, each with "Not now" and "I don't want to
 * track this", and none coming back more than once.
 *
 * ── Why this is kept on the phone ──────────────────────────────────────────
 *
 * Only someone who came through the new consent screens was never asked.
 * Everyone who signed up before answered yes or no there, and asking them
 * again would be a nag. The record is written when the new consent finishes,
 * so an account with no record is never offered anything. A reinstall loses
 * it, which means at worst the offers are not made; both switches are in
 * Settings either way.
 */

export type OfferKind = 'body' | 'cycle';

/** `pending`: not yet answered. `later`: "Not now" once, comes back on a later
 *  day. `closed`: accepted, declined, or "Not now" twice. */
type OfferStatus = 'pending' | 'later' | 'closed';

export interface OfferState {
  body: OfferStatus;
  cycle: OfferStatus;
  /** The local day "Not now" was last pressed, per offer. */
  laterOn: Partial<Record<OfferKind, string>>;
}

const key = (userId: string) => `symetric.setupOffers.v1.${userId}`;

export async function loadOffers(userId: string): Promise<OfferState | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<OfferState>;
    return { body: saved.body ?? 'closed', cycle: saved.cycle ?? 'closed', laterOn: saved.laterOn ?? {} };
  } catch {
    return null;
  }
}

async function save(userId: string, state: OfferState): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(state));
  } catch (e) {
    console.warn('[setup-offers] save failed:', e);
  }
}

/** Called once, when the consent screens finish for a new account. */
export async function startOffers(userId: string): Promise<void> {
  if (await loadOffers(userId)) return;
  await save(userId, { body: 'pending', cycle: 'pending', laterOn: {} });
}

/** Whether an offer should be on screen today. */
export function offerDue(state: OfferState | null, kind: OfferKind, today = todayDateString()): boolean {
  if (!state) return false;
  if (state[kind] === 'pending') return true;
  if (state[kind] === 'later') return (state.laterOn[kind] ?? today) < today;
  return false;
}

/** "Not now": once more on a later day, then never. */
export async function deferOffer(userId: string, kind: OfferKind): Promise<OfferState | null> {
  const state = await loadOffers(userId);
  if (!state) return null;
  const next: OfferState = state[kind] === 'pending'
    ? { ...state, [kind]: 'later', laterOn: { ...state.laterOn, [kind]: todayDateString() } }
    : { ...state, [kind]: 'closed' };
  await save(userId, next);
  return next;
}

/** Set up, or "I don't want to track this". Either way it is not asked again. */
export async function closeOffer(userId: string, kind: OfferKind): Promise<OfferState | null> {
  const state = await loadOffers(userId);
  if (!state) return null;
  const next: OfferState = { ...state, [kind]: 'closed' };
  await save(userId, next);
  return next;
}
