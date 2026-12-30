// The one line Today shows after the profile's time zone has been moved to
// the phone's.
//
// The zone used to be written once, at setup, and never again: someone who
// moved from Sydney to Perth, or was travelling, kept waking hours and
// check-in times on the old clock with no way to change them, under a times
// screen that says "Times follow your phone's clock". It now follows the
// phone when the app opens (auth-context.tsx), and says so once, because a
// reminder arriving three hours off what it was yesterday should not be a
// surprise.
//
// Kept in memory only: it is for the open in which the change happened.

import { useSyncExternalStore } from 'react';

let place: string | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach(l => l());
}

/** "Australia/Perth" → "Perth", "America/New_York" → "New York". */
export function placeName(timeZone: string): string {
  return (timeZone.split('/').pop() ?? timeZone).replace(/_/g, ' ');
}

/** Call when a saved zone has been replaced by the phone's. */
export function noteTimezoneChanged(timeZone: string): void {
  place = placeName(timeZone);
  emit();
}

export function dismissTimezoneNotice(): void {
  place = null;
  emit();
}

/** The place to name, or null when there is nothing to say. */
export function useTimezoneNotice(): string | null {
  return useSyncExternalStore(
    l => { listeners.add(l); return () => { listeners.delete(l); }; },
    () => place,
    () => place,
  );
}
