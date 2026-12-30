import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { AuthChangeEvent, Session, User } from '@supabase/auth-js';

import { clearAccountDeleted } from '@/lib/account-deleted-notice';
import { clearPinReset, pinResetRequested } from '@/lib/app-lock-reset';
import { noteTimezoneChanged } from '@/lib/timezone-notice';
import { identifyUser, resetUser } from '@/lib/analytics';
import { buildEmailRedirectUrl } from '@/lib/auth-deep-link';
import { readCache, writeCache } from '@/lib/offline/cache';
import { isOnline } from '@/lib/offline/connectivity';
import { readStoredSession } from '@/lib/offline/session';
import { onSynced, useOutbox } from '@/lib/offline/outbox';
import { overlayProfile } from '@/lib/offline/overlays';
import { removeThisDevicePushToken } from '@/lib/push-notifications';
import { clearShareFiles } from '@/lib/share-files';
import { IS_DEMO, Profile, supabase } from '@/lib/supabase';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null | undefined;
  loading: boolean;
  signInWithMagicLink: (email: string) => Promise<void>;
  signInWithEmailCode: (email: string, code: string) => Promise<void>;
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Ported from the web app's src/contexts/AuthContext.tsx — same profile-fetch-
// with-retry (handles the brief race where the profiles row isn't created
// yet), same 8s loading timeout, same TOKEN_REFRESHED short-circuit. Only
// signInWithMagicLink differs: it needs an emailRedirectTo pointing at a deep
// link (see lib/auth-deep-link.ts) since there's no browser URL for Supabase
// to fall back to.
/** One read. Returns undefined on error and null-ish when the row isn't there
 *  yet, which is the distinction fetchProfileWithRetry below retries on. */
async function fetchProfile(userId: string) {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) {
    console.error('Error fetching profile:', error);
    return undefined;
  }
  return data;
}

// Module scope, not component scope. It captures nothing — it takes a userId
// and calls the module-level fetchProfile — but living inside the component
// made the auth effect's dependency array look wrong to the linter, and a
// standing warning on the auth path is the last place you want noise. Hoisting
// makes "captures nothing" structural instead of something you have to read the
// body to confirm.
//
// The retries exist because a profile row is created by a trigger on signup,
// and the first read after a brand-new account can land before it commits.
async function fetchProfileWithRetry(userId: string) {
  let data = await fetchProfile(userId);
  // A failed read with no connection isn't the signup race, and waiting three
  // and a half seconds to fail twice more only delays the cached profile.
  if (data === undefined && !isOnline()) return undefined;
  if (data == null) {
    await new Promise(resolve => setTimeout(resolve, 1500));
    data = await fetchProfile(userId);
  }
  if (data == null) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    data = await fetchProfile(userId);
  }
  return data;
}

/** The profile, from the server if it answers, else the last copy on this
 *  phone. Without the fallback a failed read came back as "no profile", and
 *  AuthGate sent an onboarded account offline straight to Onboarding. */
async function loadProfile(userId: string): Promise<{ profile: Profile | null | undefined; fromServer: boolean }> {
  // The launch screen waits on this. Each request gives up after 15 s, but
  // the signup-race retries could still stack three of them, so past 20 s
  // stop waiting and use the phone's copy; a late answer is ignored.
  const fetched = await Promise.race([
    fetchProfileWithRetry(userId),
    new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 20_000)),
  ]);
  if (fetched !== undefined) {
    if (fetched) writeCache(userId, 'profile', fetched);
    return { profile: fetched, fromServer: true };
  }
  const cached = await readCache<Profile>(userId, 'profile');
  return { profile: cached ?? undefined, fromServer: false };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  // The server's copy (or, offline, the last one saved). What the app sees is
  // this with any profile changes still waiting in the outbox laid over it, so
  // a setting changed offline (comfort mode, accent, app lock, body settings)
  // takes effect at once rather than when it reaches the server.
  const [baseProfile, setProfile] = useState<Profile | null | undefined>(undefined);
  const { items: outboxItems } = useOutbox();
  const profile = useMemo(
    () => (baseProfile ? overlayProfile(baseProfile) : baseProfile),
    // Recomputed when the outbox changes, which is when the overlay changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseProfile, outboxItems],
  );
  const [loading, setLoading] = useState(true);
  const fetchGenRef = useRef(0);

  const refreshProfile = useCallback(async () => {
    if (user) {
      const profileData = await fetchProfile(user.id);
      // A failed read keeps the profile already held. Setting null here sent
      // anyone whose refresh happened offline back to Onboarding.
      if (profileData === undefined) return;
      if (profileData) writeCache(user.id, 'profile', profileData);
      setProfile(profileData);
    }
  }, [user]);

  // Once queued profile changes reach the server, take its copy again, so the
  // base catches up with what the overlay was showing.
  useEffect(() => onSynced(types => {
    if (types.includes('profile.update')) refreshProfile();
  }), [refreshProfile]);

  useEffect(() => {
    const timeout = setTimeout(() => setLoading(false), 8000);
    // Whose session is currently held. A token refresh, or a repeat SIGNED_IN
    // for the same account, is not a change of identity.
    let currentUserId: string | null = null;

    // Set once Supabase has reported anything; see the fallback below.
    let heard = false;

    const handle = (_event: AuthChangeEvent, reportedSession: Session | null) => {
      (async () => {
        let session = reportedSession;
        if (!session && _event === 'INITIAL_SESSION' && !IS_DEMO) {
          session = await readStoredSession();
          if (session) console.warn('[auth] session could not be refreshed; continuing on the stored one until online');
        }
        const nextUserId = session?.user?.id ?? null;
        // Signed in again (a link from an older email, say): the notice about
        // a deleted account has had its moment and mustn't show at the next
        // ordinary sign-out.
        if (nextUserId) clearAccountDeleted();
        const identityChanged = nextUserId !== currentUserId;
        currentUserId = nextUserId;

        setSession(session);
        // Keep the same User object while the account is unchanged. A token
        // refresh hands back a fresh object for the same person, and two dozen
        // effects are keyed on `user`: each refresh refetched every screen and
        // sent Today through its loading state, which unmounted a check-in the
        // user was halfway through.
        setUser(prev => (prev?.id === nextUserId ? prev : session?.user ?? null));

        if (_event === 'TOKEN_REFRESHED') return;

        if (session?.user) {
          identifyUser(session.user.id);
          const gen = ++fetchGenRef.current;
          // Only a new identity goes back through the loading screen; the
          // same account just gets its profile re-read in place.
          if (identityChanged) setProfile(undefined);
          const loaded = await loadProfile(session.user.id);
          let profileData = loaded.profile;
          if (gen !== fetchGenRef.current) return;
          // The time zone follows the phone, as the times screen says. It
          // used to be written once and never again, so someone who moved or
          // was travelling kept their check-in hours on the old clock. A
          // changed zone is said once on Today (lib/timezone-notice.ts); the
          // first one is not news.
          const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
          if (!IS_DEMO && loaded.fromServer && profileData && tz && profileData.timezone !== tz) {
            const previous = profileData.timezone;
            const { error: tzError } = await supabase.from('profiles').update({ timezone: tz }).eq('id', session.user.id);
            if (!tzError || !previous) profileData = { ...profileData, timezone: tz };
            if (!tzError && previous) noteTimezoneChanged(tz);
          }
          // "Forgot PIN?" signed this account out; having signed in again,
          // the PIN goes (lib/app-lock-reset.ts).
          if (loaded.fromServer && profileData?.app_lock_enabled && await pinResetRequested(session.user.id)) {
            const cleared = { app_lock_enabled: false, app_lock_pin_hash: null, app_lock_pin_salt: null };
            const { error: lockError } = await supabase.from('profiles').update(cleared).eq('id', session.user.id);
            if (!lockError) {
              profileData = { ...profileData, ...cleared } as Profile;
              await clearPinReset();
            }
          }
          // The saved copy used offline has to match, or an offline launch
          // would bring back the old zone, or the PIN just removed.
          if (loaded.fromServer && profileData) writeCache(session.user.id, 'profile', profileData);
          setProfile(profileData ?? null);
        } else {
          setProfile(null);
        }
        clearTimeout(timeout);
        setLoading(false);
      })().catch(e => {
        console.error('[auth] state change handling failed:', e);
        clearTimeout(timeout);
        setLoading(false);
      });
    };

    // No separate getSession() call: subscribing fires INITIAL_SESSION with
    // the stored session, and handling both meant every launch fetched the
    // profile twice.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, reportedSession) => {
      heard = true;
      handle(event, reportedSession);
    });

    // Offline, with a token more than an hour old, INITIAL_SESSION only comes
    // once Supabase gives up refreshing it: ~25 s, during which the 8 s timeout
    // above showed a signed-in person the sign-in screen. If nothing has been
    // heard after 1.5 s, carry on with the session stored on the phone, as the
    // INITIAL_SESSION handling would. When the event does come, it's the same
    // account, so nothing reloads; if it says signed out (a revoked token, so
    // the stored session is gone), that wins as usual.
    const fallback = IS_DEMO ? null : setTimeout(() => {
      if (heard) return;
      readStoredSession().then(stored => {
        if (!heard && stored) handle('INITIAL_SESSION', null);
      }).catch(e => console.warn('[auth] stored-session fallback failed:', e));
    }, 1500);

    return () => {
      clearTimeout(timeout);
      if (fallback) clearTimeout(fallback);
      subscription.unsubscribe();
    };
  }, []);

  // The zone is also checked each time the app comes back to the front: a
  // phone that keeps the app in memory through a flight never relaunches it.
  const baseProfileRef = useRef(baseProfile);
  useEffect(() => { baseProfileRef.current = baseProfile; }, [baseProfile]);
  useEffect(() => {
    if (IS_DEMO || !user) return;
    const userId = user.id;
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active' || !isOnline()) return;
      const held = baseProfileRef.current;
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!held || held.id !== userId || !tz || !held.timezone || held.timezone === tz) return;
      (async () => {
        const { error } = await supabase.from('profiles').update({ timezone: tz }).eq('id', userId);
        if (error) return;
        const current = baseProfileRef.current;
        if (!current || current.id !== userId) return;
        const next = { ...current, timezone: tz };
        writeCache(userId, 'profile', next);
        setProfile(next);
        noteTimezoneChanged(tz);
      })().catch(e => console.warn('[auth] time zone update failed:', e));
    });
    return () => sub.remove();
  }, [user]);

  const signInWithMagicLink = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        shouldCreateUser: true,
        emailRedirectTo: buildEmailRedirectUrl(),
      },
    });
    if (error) throw error;
  };

  // The same email carries a code as well as the link. The link only opens
  // the app on the phone that asked for it, so someone reading their email on
  // a laptop, or whose mail scanner used the link up before they tapped it,
  // had no way in. The code is typed here, so it works from anywhere, and a
  // successful check signs in directly (no PKCE exchange needed).
  const signInWithEmailCode = async (email: string, code: string) => {
    const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
    if (error) throw error;
  };

  // For the App Store / Play review account only. Store reviewers can't open
  // a magic link sent to an inbox they don't have, so that one account is
  // given a password. Every real account is created by signInWithOtp and has
  // no password, so this path can't sign any of them in.
  const signInWithPassword = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => {
    // Before the session goes: the row is only deletable while signed in.
    // Left behind, it kept delivering this account's reminders to a device
    // someone else may now be using.
    await removeThisDevicePushToken();
    // Exports and reports written for the share sheet are this account's
    // health data; they must not outlive the session on this phone.
    clearShareFiles();
    const { error } = await supabase.auth.signOut();
    if (error) {
      // Offline, or the server rejected the revoke. Signing out of this
      // device must still work; the server-side session expires on its own.
      console.error('[auth] sign-out failed, clearing the local session:', error);
      await supabase.auth.signOut({ scope: 'local' });
    }
    resetUser();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        loading,
        signInWithMagicLink,
        signInWithEmailCode,
        signInWithPassword,
        signOut,
        refreshProfile,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
