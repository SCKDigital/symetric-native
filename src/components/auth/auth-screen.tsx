import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, KeyboardAvoidingView, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SymetricLogo } from '@/components/symetric-logo';
import { useAuth } from '@/contexts/auth-context';
import { OFFLINE_TITLE } from '@/components/shared/offline-gate';
import { clearAuthLinkProblem, useAuthLinkProblem } from '@/lib/auth-deep-link';
import { isOnline, useIsOnline } from '@/lib/offline/connectivity';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

// Ported from the web app's src/components/auth/AuthScreen.tsx. Same three
// states (landing / email / sent), same copy, same staggered landing-screen
// fade-in timings. Differences are all platform mechanics: RN Animated
// instead of CSS transitions, KeyboardAvoidingView so the keyboard doesn't
// cover the email field.

function useStaggeredFade(delaysMs: [number, number, number]) {
  const [values] = useState(() => delaysMs.map(() => new Animated.Value(0)));

  useEffect(() => {
    const timers = delaysMs.map((delay, i) =>
      setTimeout(() => {
        Animated.timing(values[i], { toValue: 1, duration: 900, useNativeDriver: true }).start();
      }, delay),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return values;
}

function LandingView({ onContinue }: { onContinue: () => void }) {
  const styles = useStyles();
  const [wordmark, tagline, buttons] = useStaggeredFade([2300, 2600, 2900]);

  return (
    <View style={styles.landingRoot}>
      <View style={styles.landingCenter}>
        <SymetricLogo size={130} animate />

        <View style={styles.wordmarkGroup}>
          <Animated.Text style={[styles.wordmark, { opacity: wordmark }]}>symetric</Animated.Text>
          <Animated.Text style={[styles.tagline, { opacity: tagline }]}>See the whole picture.</Animated.Text>
        </View>

        <Animated.View style={[styles.buttonGroup, { opacity: buttons }]}>
          <Pressable onPress={onContinue} style={({ pressed }) => [styles.continueButton, pressed && styles.pressed]}>
            <Text style={styles.continueButtonText}>Continue with email</Text>
          </Pressable>
          <Text style={styles.disclaimer}>Your data is yours. It’s stored securely and never shared.</Text>
        </Animated.View>
      </View>
    </View>
  );
}

function FormLogoHeader() {
  const styles = useStyles();
  return (
    <View style={styles.formHeader}>
      <SymetricLogo size={48} />
      <Text style={styles.formHeaderText}>symetric</Text>
    </View>
  );
}

// 'password' exists for the store review account only (see
// signInWithPassword in auth-context). It's reached from a small link under
// the email form, so everyone else keeps the magic-link flow.
type Mode = 'landing' | 'email' | 'password' | 'sent';

export function AuthScreen() {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const [mode, setMode] = useState<Mode>('landing');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { signInWithMagicLink, signInWithPassword } = useAuth();
  const online = useIsOnline();
  // Why the last emailed link didn't sign them in, if one didn't. Shown on the
  // email form, which is where it leaves them: ready to send a new one.
  const linkProblem = useAuthLinkProblem();
  const [shownProblem, setShownProblem] = useState<string | null>(null);
  if (linkProblem !== shownProblem) {
    setShownProblem(linkProblem);
    if (linkProblem) setMode('email');
  }

  const handleSubmit = async () => {
    // The link is emailed by the server, so there's nothing to queue.
    if (!isOnline()) {
      setError('Signing in needs a connection. Try again once you’re back online.');
      return;
    }
    clearAuthLinkProblem();
    setError('');
    setLoading(true);
    try {
      await signInWithMagicLink(email);
      setMode('sent');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'That didn’t work. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordSubmit = async () => {
    if (!isOnline()) {
      setError('Signing in needs a connection. Try again once you’re back online.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      // On success the auth listener picks up the session and leaves this screen.
      await signInWithPassword(email.trim(), password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'That didn’t work. Try again in a moment.');
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'landing') {
    return <LandingView onContinue={() => setMode('email')} />;
  }

  if (mode === 'password') {
    return (
      <SafeAreaView style={styles.formRoot} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.formRoot} behavior="padding">
          <View style={styles.formPadding}>
            <FormLogoHeader />

            <View style={styles.formCenter}>
              <Text style={styles.heading}>Sign in with a password</Text>
              <Text style={styles.subheading}>Only for accounts that were given one.</Text>

              <Text style={styles.label}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                placeholder="you@example.com"
                placeholderTextColor={th.colors.inkMuted}
                style={styles.input}
                returnKeyType="next"
              />

              <Text style={styles.label}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoComplete="password"
                secureTextEntry
                placeholderTextColor={th.colors.inkMuted}
                style={styles.input}
                onSubmitEditing={handlePasswordSubmit}
                returnKeyType="go"
              />

              {error ? (
                <View style={styles.errorBox}>
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              ) : null}

              <Pressable
                onPress={handlePasswordSubmit}
                disabled={loading || !email || !password}
                style={({ pressed }) => [pressed && !loading && styles.pressed]}>
                {loading ? (
                  <View style={[styles.submitButton, styles.submitButtonDisabled]}>
                    <ActivityIndicator color={th.colors.inkMuted} />
                  </View>
                ) : (
                  <View style={[styles.submitButton, { backgroundColor: accent.fill }]}>
                    <Text style={styles.submitButtonText}>Sign in</Text>
                  </View>
                )}
              </Pressable>

              <Pressable
                onPress={() => {
                  setMode('email');
                  setPassword('');
                  setError('');
                }}
                style={styles.backButton}>
                <Text style={styles.backButtonText}>Back</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.formRoot} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.formRoot}
        // 'padding' on Android too: the app draws edge-to-edge there, so the
        // window no longer resizes for the keyboard. The padding only covers
        // actual overlap, so it is a no-op wherever the window does resize.
        behavior="padding">
        <View style={styles.formPadding}>
          <FormLogoHeader />

          <View style={styles.formCenter}>
            {mode === 'email' ? (
              <>
                <Text style={styles.heading}>Sign in or sign up</Text>
                <Text style={styles.subheading}>
                  Enter your email and we’ll send you a link to continue. No password needed.
                </Text>

                <Text style={styles.label}>Email</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  autoFocus
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="you@example.com"
                  placeholderTextColor={th.colors.inkMuted}
                  style={styles.input}
                  onSubmitEditing={handleSubmit}
                  returnKeyType="send"
                />

                {!online && !error ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{OFFLINE_TITLE}. Signing in needs a connection.</Text>
                  </View>
                ) : null}

                {error || linkProblem ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error || linkProblem}</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={handleSubmit}
                  disabled={loading || !email}
                  style={({ pressed }) => [pressed && !loading && styles.pressed]}>
                  {loading ? (
                    <View style={[styles.submitButton, styles.submitButtonDisabled]}>
                      <ActivityIndicator color={th.colors.inkMuted} />
                    </View>
                  ) : (
                    <View style={[styles.submitButton, { backgroundColor: accent.fill }]}>
                      <Text style={styles.submitButtonText}>Send link</Text>
                    </View>
                  )}
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMode('landing');
                    setError('');
                  }}
                  style={styles.backButton}>
                  <Text style={styles.backButtonText}>Back</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    clearAuthLinkProblem();
                    setMode('password');
                    setError('');
                  }}
                  hitSlop={8}
                  style={styles.passwordLink}>
                  <Text style={styles.passwordLinkText}>Sign in with a password</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.heading}>Check your email</Text>
                <Text style={styles.sentBody}>We’ve sent you a link. It’ll work for 60 minutes.</Text>
                <Text style={styles.sentSubBody}>Don’t see it? Check your junk or spam folder too.</Text>

                <Pressable
                  onPress={() => {
                    setMode('email');
                    setError('');
                  }}
                  style={styles.backButton}>
                  <Text style={styles.backButtonText}>Back</Text>
                </Pressable>
              </>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  landingRoot: { flex: 1, backgroundColor: th.colors.ground },
  landingCenter: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 36 },
  wordmarkGroup: { alignItems: 'center', gap: 12 },
  wordmark: { fontSize: 24, fontWeight: '600', color: th.colors.ink, letterSpacing: -0.5 },
  tagline: { fontSize: 16, color: th.colors.inkMuted, maxWidth: 210, textAlign: 'center' },
  buttonGroup: { maxWidth: 340, width: '100%', gap: 12 },
  continueButton: { paddingVertical: 18, backgroundColor: b.signIn, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center' },
  continueButtonText: { color: b.onFill, fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.88 },
  disclaimer: { fontSize: 11, color: th.colors.inkMuted, textAlign: 'center' },

  formRoot: { flex: 1, backgroundColor: th.colors.ground },
  formPadding: { flex: 1, paddingHorizontal: 24 },
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, marginBottom: 40 },
  formHeaderText: { fontSize: 18, fontWeight: '600', color: th.colors.ink, letterSpacing: -0.3 },
  formCenter: { flex: 1, justifyContent: 'center', paddingBottom: 48, gap: 4 },
  heading: { fontSize: 24, fontWeight: '600', color: th.colors.ink, marginBottom: 6 },
  subheading: { fontSize: 14, color: th.colors.inkMuted, marginBottom: 24, lineHeight: 20 },
  label: { fontSize: 13, color: th.colors.inkMuted, fontWeight: '500', marginBottom: 8 },
  input: {
    padding: 14,
    backgroundColor: th.colors.surface,
    borderWidth: 1,
    borderColor: th.colors.line,
    borderRadius: RADIUS.field,
    color: th.colors.ink,
    fontSize: 15,
    marginBottom: 16,
  },
  errorBox: { padding: 14, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.tile, marginBottom: 16 },
  errorText: { fontSize: 13, color: th.colors.inkMuted },
  submitButton: { padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  submitButtonDisabled: { backgroundColor: th.colors.raised },
  submitButtonText: { color: b.onFill, fontSize: 15, fontWeight: '600' },
  backButton: { alignItems: 'center', marginTop: 24 },
  backButtonText: { fontSize: 12, color: th.colors.inkMuted },
  passwordLink: { alignItems: 'center', marginTop: 16 },
  passwordLinkText: { fontSize: 11, color: th.colors.inkMuted },
  sentBody: { fontSize: 15, color: th.colors.inkMuted, lineHeight: 22, marginBottom: 8 },
  sentSubBody: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 20 },
}));
