// How check-ins take an answer: by dragging a slider, or by tapping a number.
// In the numbers style every check-in is one question at a time (the design
// system's QuestionCard): the scheduled mind check-in, the bonus and first
// check-in on Today, and the body check-ins, all through the same
// QuestionCards component. Both styles save the same values, except that a
// skipped card saves nothing for that question.
//
// ── Why this is kept on the phone, not on the profile ──────────────────────
//
// A profile column would need a migration applied to production before the
// app could write it, and a write to a column that is not there fails the
// whole profile save. Keeping it in AsyncStorage means the choice can ship
// in a build without the database moving first. The cost is that it does not
// follow someone to a new phone; they pick it again in Settings.
//
// ── Sliders for existing accounts, Numbers for new ones ────────────────────
//
// Someone already checking in with sliders keeps them: the daily habit should
// not change into something else overnight, so the default for a phone with
// nothing stored stays sliders. A new account starts on Numbers (the
// first-run guide), which adoptNumbersForNewAccount records when the consent
// screens finish. Either can be changed in Settings.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type CheckInStyle = 'sliders' | 'numbers';

// The website demo has no account to be 'new', so it starts where a new
// account does: on Numbers, which is also what the homepage's check-in shows.
export const DEFAULT_CHECK_IN_STYLE: CheckInStyle = process.env.EXPO_PUBLIC_DEMO === '1' ? 'numbers' : 'sliders';

export const CHECK_IN_STYLE_LABELS: Record<CheckInStyle, string> = {
  sliders: 'Sliders',
  numbers: 'Numbers',
};

export const CHECK_IN_STYLE_DESCRIPTIONS: Record<CheckInStyle, string> = {
  sliders: 'Drag to answer',
  numbers: 'Tap a number to answer',
};

const KEY = 'symetric:checkInStyle';

// One value for the whole app, so the Today tab (which stays mounted) sees a
// change made in Settings without being told.
let current: CheckInStyle = DEFAULT_CHECK_IN_STYLE;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach(listener => listener());

AsyncStorage.getItem(KEY)
  .then(stored => {
    if (stored === 'sliders' || stored === 'numbers') {
      current = stored;
      emit();
    }
  })
  .catch(() => {
    // Unreadable storage leaves the default, which is a working check-in.
  });

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const read = () => current;

export function useCheckInStyle(): CheckInStyle {
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * Starts a brand-new account on Numbers. Only when nothing has been chosen on
 * this phone, so signing in again on a phone that already has a choice keeps it.
 */
export function adoptNumbersForNewAccount() {
  AsyncStorage.getItem(KEY)
    .then(stored => {
      if (stored !== 'sliders' && stored !== 'numbers') setCheckInStyle('numbers');
    })
    .catch(() => {});
}

export function setCheckInStyle(next: CheckInStyle) {
  if (next === current) return;
  current = next;
  emit();
  AsyncStorage.setItem(KEY, next).catch(() => {
    // The choice holds for this session and is asked for again next time.
  });
}
