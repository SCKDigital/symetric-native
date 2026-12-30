// "Forgot PIN?" on the lock screen.
//
// The PIN is kept on the profile, so it follows the account: reinstalling or
// signing in again still asked for it, and a forgotten one meant writing to
// support to reach your own record. The way back in is the one the account
// already has. Forgetting the PIN signs the person out; signing in again
// with the email link proves who they are; the PIN is then removed.
//
// The request is written only AFTER the sign-out has gone through
// (app-lock-screen.tsx). So while it exists there is no session on this
// phone, and any session that later finds it came from a fresh sign-in.
// Written first, a sign-out that failed would have left a signed-in app that
// drops its own lock on the next launch.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'symetric:appLockReset';

/** Call once signed out. `userId` is whose PIN is to be removed. */
export async function requestPinReset(userId: string): Promise<void> {
  await AsyncStorage.setItem(KEY, userId);
}

/** Whether this account asked for its PIN to be removed. */
export async function pinResetRequested(userId: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEY)) === userId;
  } catch {
    return false;
  }
}

/** Call once the PIN has been removed on the server. */
export async function clearPinReset(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => {});
}
