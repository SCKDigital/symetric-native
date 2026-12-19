import '@/global.css';

import { DarkTheme, DefaultTheme, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { AuthScreen } from '@/components/auth/auth-screen';
import AppTabs from '@/components/app-tabs';
import { DemoTour } from '@/components/demo/demo-tour';
import AppLockScreen from '@/components/lock/app-lock-screen';
import Onboarding from '@/components/onboarding/onboarding';
import { PulseLoadingScreen } from '@/components/pulse-loading-screen';
import { FONT_FILES } from '@/theme/fonts';
import { AppThemeProvider, useTheme } from '@/theme/theme-context';
import { AuthProvider, useAuth } from '@/contexts/auth-context';
import { trySetSessionFromUrl } from '@/lib/auth-deep-link';
import { clearShareFiles } from '@/lib/share-files';
import { IS_DEMO } from '@/lib/supabase';
import { useAppLock } from '@/hooks/use-app-lock';
import { usePushTokenSync } from '@/hooks/use-push-token-sync';
import { useOutboxRunner } from '@/hooks/use-outbox-runner';

SplashScreen.preventAutoHideAsync();

// Files written for a share sheet in a previous run have done their job.
// See lib/share-files.ts.
clearShareFiles();

// Standard Expo boilerplate, no web equivalent (the web app's foreground
// notification display is the browser's own, driven by public/sw.js's
// `push` handler) — without this, a push that arrives while the app is
// already open and foregrounded is silently dropped rather than shown.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/**
 * Hands the app's theme to React Navigation and the status bar.
 *
 * Driven by the theme the person is wearing (src/theme), never by
 * useColorScheme: the app does not follow the phone's light/dark setting.
 */
function NavigationTheme({ children }: { children: ReactNode }) {
  const th = useTheme();
  const value = useMemo(() => {
    const base = th.isLight ? DefaultTheme : DarkTheme;
    const c = th.colors;
    return { ...base, colors: { ...base.colors, primary: c.link, background: c.ground, card: c.ground, text: c.ink, border: c.line, notification: c.brand } };
  }, [th]);
  return (
    <ThemeProvider value={value}>
      <StatusBar barStyle={th.isLight ? 'dark-content' : 'light-content'} backgroundColor={th.colors.ground} />
      {children}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // Nothing draws until the typefaces are in, so text never appears in the
  // system font and then jumps. The splash screen is still up: it is hidden
  // by AuthGate, which has not mounted yet. If loading fails the app carries
  // on in the system font rather than staying on the splash. Nor if it
  // neither loads nor fails: after 4 s the app draws anyway, since a load
  // that never settles would otherwise keep AuthGate (and with it the only
  // code that hides the splash) from ever mounting.
  const [fontsLoaded, fontError] = useFonts(FONT_FILES);
  const [fontWaitOver, setFontWaitOver] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setFontWaitOver(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (!fontsLoaded && !fontError && !fontWaitOver) return null;

  return (
    // Required at the app root for react-native-gesture-handler to work
    // reliably (especially on Android); expo-router expects it.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <AppThemeProvider>
          <NavigationTheme>
            <AuthGate />
          </NavigationTheme>
        </AppThemeProvider>
      </AuthProvider>
    </GestureHandlerRootView>
  );
}

// Mirrors the web app's App.tsx: a top-level conditional on auth/onboarding/
// lock state rather than route guards — same five gates, in the same order
// (no session -> AuthScreen, profile still resolving -> pulse logo,
// onboarding incomplete -> Onboarding, app lock engaged -> AppLockScreen,
// else the tab shell). The `profile === undefined`
// gate matters even though `loading` already covers the *first* profile
// fetch: onAuthStateChange sets profile back to undefined on every fresh
// sign-in event (including the one the magic-link deep link fires) without
// re-flipping `loading` back to true, since `session` itself updates
// synchronously a tick earlier — so this app briefly had `session` truthy
// with `profile` still undefined, which would have flashed the tab shell
// (or worse, the onboarding gate reading a stale/missing profile) for a
// moment. This is also where the one native-only auth mechanic lives:
// catching the magic-link deep link, both cold-start (getInitialURL) and
// while already running (the 'url' event), and handing it to Supabase via
// trySetSessionFromUrl.
function AuthGate() {
  const { session, profile, loading, user, refreshProfile } = useAuth();
  const { locked, unlock, obscured } = useAppLock(user?.id, profile?.app_lock_enabled ?? false);
  usePushTokenSync(user?.id, profile?.push_enabled ?? false, refreshProfile);
  // Sends entries saved while offline. See lib/offline/outbox.ts.
  useOutboxRunner(user?.id);

  useEffect(() => {
    Linking.getInitialURL().then(url => {
      if (url) trySetSessionFromUrl(url).catch(err => console.error('Auth deep link (cold start) failed:', err));
    });

    const subscription = Linking.addEventListener('url', ({ url }) => {
      trySetSessionFromUrl(url).catch(err => console.error('Auth deep link failed:', err));
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Rejects if there is no splash to hide (already hidden, or a remount);
    // nothing to do about that, so don't let it surface as an error.
    if (!loading) SplashScreen.hideAsync().catch(() => {});
  }, [loading]);

  if (loading) return null;
  if (!session) return <AuthScreen />;
  if (profile === undefined) return <PulseLoadingScreen />;
  if (!profile?.onboarding_complete) return <Onboarding />;

  if (locked && profile.app_lock_pin_hash && profile.app_lock_pin_salt) {
    return <AppLockScreen pinHash={profile.app_lock_pin_hash} pinSalt={profile.app_lock_pin_salt} onUnlock={unlock} />;
  }

  if (IS_DEMO) {
    return (
      <View style={{ flex: 1 }}>
        <AppTabs />
        <DemoTour />
      </View>
    );
  }

  // Covered rather than unmounted, so nothing in progress is lost.
  return (
    <View style={{ flex: 1 }}>
      <AppTabs />
      {obscured && (
        <View style={StyleSheet.absoluteFill}>
          <PulseLoadingScreen />
        </View>
      )}
    </View>
  );
}
