// A half-done evening body check-in, kept on the phone so it survives the
// form or the app closing ("Never lose her work", design system).
//
// The body check-in is the longest form in the app: up to ten ratings, a body
// map, seven events, a note. Before this, closing it part-way threw all of it
// away.
//
// One draft per person per day. It is written as the form changes, read back
// when the form opens on that day, and removed when the entry is saved or the
// person chooses to start over. It never leaves the phone and is not an
// entry: nothing reads it except the form.

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { BodyDomainType, BodyEventType } from '@/lib/supabase';

export interface BodyCheckInDraft {
  values: Partial<Record<BodyDomainType, number>>;
  painDiffuse: boolean;
  painSites: { region: string; side: string | null; aspect: string }[];
  painCharacter: string[];
  breathlessnessCharacter: string[];
  note: string;
  tickedEvents: BodyEventType[];
  eventSites: Partial<Record<BodyEventType, { region: string; side: string | null }[]>>;
  eventCharacter: Partial<Record<BodyEventType, string[]>>;
  /** Absent in a draft written before the count existed. */
  eventTimes?: Partial<Record<BodyEventType, number>>;
}

const key = (userId: string, date: string) => `symetric:bodyCheckInDraft:${userId}:${date}`;

export async function readBodyDraft(userId: string, date: string): Promise<BodyCheckInDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(key(userId, date));
    if (!raw) return null;
    const draft = JSON.parse(raw) as BodyCheckInDraft;
    // A draft from a build with a different shape is not worth guessing at.
    return draft && typeof draft === 'object' && draft.values && Array.isArray(draft.tickedEvents) ? draft : null;
  } catch {
    return null;
  }
}

export function writeBodyDraft(userId: string, date: string, draft: BodyCheckInDraft) {
  AsyncStorage.setItem(key(userId, date), JSON.stringify(draft)).catch(() => {
    // Storage full or unavailable: the form still works, it just cannot be
    // picked up again later.
  });
}

export function clearBodyDraft(userId: string, date: string) {
  AsyncStorage.removeItem(key(userId, date)).catch(() => {});
}
