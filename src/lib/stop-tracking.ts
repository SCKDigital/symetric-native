import AsyncStorage from '@react-native-async-storage/async-storage';

import { BODY_DOMAINS, CHECKIN_BODY_DOMAIN_ORDER } from '@/lib/body/constants';
import { addDays } from '@/lib/date-utils';
import { higherIsWorse } from '@/lib/domain-polarity';
import { DOMAIN_ORDER } from '@/lib/domains';
import { MIN_DOMAINS } from '@/lib/settings-domains';
import type { BodyDomainType, DomainType } from '@/lib/supabase';

/**
 * "You've recorded 0 for X at every check-in for 14 days. Stop tracking it?"
 *
 * Asked on Today, one measure at a time, for mind and body measures alike
 * (owner's request, 2026-12-23). The rules, all in this file:
 *
 * - Every answer in the last 14 days was 0, there were answers on at least
 *   10 of those days, and one of them falls in the window's first three days.
 *   So a measure added last week, or one barely answered, is never asked about.
 * - Only measures where 0 means "none of it": every body measure, and the
 *   mind measures that count a burden (anxiety, irritability, sensory
 *   overwhelm). For mood, energy, concentration, motivation and social
 *   battery a 0 is the worst that measure gets. Fourteen days of that is a
 *   reason for support, not a reason to stop asking, so those are never
 *   offered here.
 * - Never a measure that can't be turned off: end of day exhaustion, or a
 *   mind measure when only the minimum two are tracked.
 * - "Keep tracking" is remembered on the phone. The measure is not asked
 *   about again until a fresh 14 days of 0s has built up after that day.
 */
export const STREAK_DAYS = 14;
export const MIN_DAYS_ANSWERED = 10;
const START_SLACK_DAYS = 2;

/** One answer, on the local date it was given. */
export interface Reading { date: string; value: number }

export type StopCandidate =
  | { kind: 'mind'; domain: DomainType }
  | { kind: 'body'; domain: BodyDomainType };

/** True when the measure has been 0 at every answer across the last 14 days. */
export function zeroForStreak(readings: Reading[], today: string): boolean {
  const from = addDays(today, -(STREAK_DAYS - 1));
  const inWindow = readings.filter(r => r.date >= from && r.date <= today);
  if (inWindow.length === 0 || inWindow.some(r => r.value !== 0)) return false;
  const days = new Set(inWindow.map(r => r.date));
  if (days.size < MIN_DAYS_ANSWERED) return false;
  const startBy = addDays(from, START_SLACK_DAYS);
  return [...days].some(d => d <= startBy);
}

/** A measure kept on within the window is left alone until 14 days have passed. */
function recentlyKept(keptOn: string | undefined, today: string): boolean {
  return !!keptOn && keptOn > addDays(today, -STREAK_DAYS);
}

export function pickStopCandidate(input: {
  today: string;
  activeMind: DomainType[];
  activeBody: BodyDomainType[];
  mind: Partial<Record<DomainType, Reading[]>>;
  body: Partial<Record<BodyDomainType, Reading[]>>;
  /** Measure → the local date "Keep tracking" was last chosen for it. */
  kept: Record<string, string>;
}): StopCandidate | null {
  const { today, activeMind, activeBody, mind, body, kept } = input;

  if (activeMind.length > MIN_DOMAINS) {
    for (const domain of DOMAIN_ORDER) {
      if (!activeMind.includes(domain) || !higherIsWorse(domain)) continue;
      if (recentlyKept(kept[domain], today)) continue;
      if (zeroForStreak(mind[domain] ?? [], today)) return { kind: 'mind', domain };
    }
  }
  for (const domain of CHECKIN_BODY_DOMAIN_ORDER) {
    if (!activeBody.includes(domain) || BODY_DOMAINS[domain].required) continue;
    if (recentlyKept(kept[domain], today)) continue;
    if (zeroForStreak(body[domain] ?? [], today)) return { kind: 'body', domain };
  }
  return null;
}

const key = (userId: string) => `symetric.stop-tracking.kept.${userId}`;

export async function loadKept(userId: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export async function saveKept(userId: string, kept: Record<string, string>): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(kept));
  } catch {
    // Not remembered this time: the worst case is being asked again sooner.
  }
}
