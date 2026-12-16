// How check-ins take an answer: by dragging a slider, or by tapping a number.
// The mind check-in's numbers style is one question at a time (the design
// system's QuestionCard); the body check-ins keep one screen and swap each
// slider for a row of number chips. Both styles save the same values.
//
// ── Why this is kept on the phone, not on the profile ──────────────────────
//
// A profile column would need a migration applied to production before the
// app could write it, and a write to a column that is not there fails the
// whole profile save. Keeping it in AsyncStorage means the choice can ship
// in a build without the database moving first. The cost is that it does not
// follow someone to a new phone; they pick it again in Settings.
//
// ── Why sliders is the default ─────────────────────────────────────────────
//
// The numbers check-in had not been used on a phone when it was written. A
// new check-in nobody has held should be something a person chooses, not
// something the daily habit changes into overnight. To make it the default,
// change DEFAULT_CHECK_IN_STYLE; nothing else depends on which it is.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type CheckInStyle = 'sliders' | 'numbers';

export const DEFAULT_CHECK_IN_STYLE: CheckInStyle = 'sliders';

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

export function setCheckInStyle(next: CheckInStyle) {
  if (next === current) return;
  current = next;
  emit();
  AsyncStorage.setItem(KEY, next).catch(() => {
    // The choice holds for this session and is asked for again next time.
  });
}
