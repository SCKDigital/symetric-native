import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SampleRibbons } from '@/components/auth/sample-ribbons';
import PrimaryButton from '@/components/shared/primary-button';
import { Notice } from '@/components/shared/states';
import { SymetricLogo } from '@/components/symetric-logo';
import { clearAccountDeleted, wasAccountDeleted } from '@/lib/account-deleted-notice';
import { openSampleReport } from '@/lib/legal-links';
import { useAuth } from '@/contexts/auth-context';
import { OFFLINE_TITLE } from '@/components/shared/offline-gate';
import { clearAuthLinkProblem, useAuthLinkProblem } from '@/lib/auth-deep-link';
import { isOnline, useIsOnline } from '@/lib/offline/connectivity';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

// Three states: landing, email, sent. Sign-in is the magic link only,
// explained in one sentence on the email form.

/**
 * The first screen: the promise she came for, in the homepage's own words,
 * over ribbons of the sample data (first-run guide). One button, one text
 * action, and nothing that has to finish animating before she can press it.
 */
function LandingView({ onContinue, accountDeleted }: { onContinue: () => void; accountDeleted: boolean }) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.landingRoot} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.landingContent}>
        <View style={styles.formHeader}>
          <SymetricLogo size={48} />
          <Text style={styles.formHeaderText}>symetric</Text>
        </View>
        {/* Straight after a delete this is the only screen left to say it worked. */}
        {accountDeleted && (
          <View style={styles.deletedNotice}>
            <Notice lead="Your account has been deleted." body="Everything you recorded is gone. Encrypted backups expire within 7 days." />
          </View>
        )}
        <Text style={styles.promise} accessibilityRole="header">
          Hand your clinician the last three months, not the last three days.
        </Text>
        <SampleRibbons />
      </ScrollView>
      <View style={styles.landingFooter}>
        <PrimaryButton large label="Start" onPress={onContinue} />
        <Pressable onPress={openSampleReport} accessibilityRole="link" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
          <Text style={styles.textActionText}>Read the sample report</Text>
        </Pressable>
      </View>
    </SafeAreaView>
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

// The emailed code. The project sends 8 digits today (Auth > Email > OTP
// length); 6 is Supabase's default, so a change there doesn't lock anyone out.
const CODE_MIN = 6;
const CODE_MAX = 8;

/**
 * The server's error text is written for a log ("Email rate limit exceeded",
 * "Invalid login credentials"). She gets a sentence that says what happened
 * and what to do, without blame.
 */
function calmAuthError(err: unknown, forCode = false): string {
  const message = err instanceof Error ? err.message : '';
  // Only where a code was typed: sending the email can fail with a message
  // that mentions "otp" too, and nobody has entered a code at that point.
  if (forCode && /token|otp/i.test(message)) {
    return 'That code didn’t match, or it has expired. Check it against the newest email, or send yourself a new one.';
  }
  if (/rate limit|too many|seconds/i.test(message)) {
    return 'A link was sent a moment ago. Give it a minute to arrive, then try again if it hasn’t.';
  }
  if (/credentials|password/i.test(message)) {
    return 'That email and password didn’t match. Try again.';
  }
  if (/email/i.test(message) && /valid|format/i.test(message)) {
    return 'That email address didn’t go through. Check it and try again.';
  }
  return 'That didn’t go through. Try again in a moment.';
}

export function AuthScreen() {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const [mode, setMode] = useState<Mode>('landing');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [sentAgain, setSentAgain] = useState(false);
  const { signInWithMagicLink, signInWithEmailCode, signInWithPassword } = useAuth();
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
    setSentAgain(false);
    setLoading(true);
    try {
      // A trailing space from autofill is the commonest way an address fails.
      const address = email.trim();
      setEmail(address);
      await signInWithMagicLink(address);
      // A new email replaces the one before, so an old code is no use now.
      setCode('');
      if (mode === 'sent') setSentAgain(true);
      setMode('sent');
    } catch (err: unknown) {
      console.error('[AuthScreen] sign-in failed:', err);
      setError(calmAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = async () => {
    // The keyboard's go key comes here too, past the disabled button.
    if (loading || code.length < CODE_MIN) return;
    if (!isOnline()) {
      setError('Signing in needs a connection. Try again once you’re back online.');
      return;
    }
    setError('');
    setSentAgain(false);
    setLoading(true);
    try {
      // On success the auth listener picks up the session and leaves this screen.
      await signInWithEmailCode(email, code);
    } catch (err: unknown) {
      console.error('[AuthScreen] code sign-in failed:', err);
      setError(calmAuthError(err, true));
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
      console.error('[AuthScreen] sign-in failed:', err);
      setError(calmAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  if (mode === 'landing') {
    return (
      <LandingView
        accountDeleted={wasAccountDeleted()}
        onContinue={() => {
          clearAccountDeleted();
          setMode('email');
        }}
      />
    );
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
                <Text style={[styles.subheading, styles.subheadingFirst]}>
                  Enter your email and we’ll send you a link to continue. No password needed.
                </Text>
                {/* Why an account at all, said before the email is asked for. */}
                <Text style={styles.subheading}>
                  Your record is kept in your own account in Sydney, so it’s still there if you change phones.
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
                {/* The address, so a typo is caught here and not after ten minutes of waiting. */}
                <Text style={styles.sentBody}>
                  We’ve sent an email to {email}. Tap the link in it on this phone, or type the code from it here. Both work
                  for 60 minutes.
                </Text>

                <Text style={styles.label}>Code from the email</Text>
                <TextInput
                  value={code}
                  onChangeText={t => setCode(t.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  maxLength={CODE_MAX}
                  placeholderTextColor={th.colors.inkMuted}
                  style={[styles.input, styles.codeInput]}
                  onSubmitEditing={handleCodeSubmit}
                  returnKeyType="go"
                />

                {error ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : sentAgain ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>Sent again. Only the newest email works.</Text>
                  </View>
                ) : null}

                <Pressable
                  onPress={handleCodeSubmit}
                  disabled={loading || code.length < CODE_MIN}
                  style={({ pressed }) => [pressed && !loading && styles.pressed]}>
                  {loading ? (
                    <View style={[styles.submitButton, styles.submitButtonDisabled]}>
                      <ActivityIndicator color={th.colors.inkMuted} />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.submitButton,
                        code.length < CODE_MIN ? styles.submitButtonDisabled : { backgroundColor: accent.fill },
                      ]}>
                      <Text style={[styles.submitButtonText, code.length < CODE_MIN && { color: th.colors.inkMuted }]}>
                        Sign in
                      </Text>
                    </View>
                  )}
                </Pressable>

                <Text style={styles.sentSubBody}>
                  Nothing after a minute? Check your junk or spam folder, and that the address above is right.
                </Text>

                <Pressable onPress={handleSubmit} disabled={loading} style={styles.backButton}>
                  <Text style={styles.backButtonText}>Send it again</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    setMode('email');
                    setError('');
                    setCode('');
                    setSentAgain(false);
                  }}
                  style={styles.passwordLink}>
                  <Text style={styles.backButtonText}>Use a different email</Text>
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
  landingContent: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  // The design system's hero, at its phone size: 30px with 0.96 leading.
  promise: { fontSize: th.fs(30), lineHeight: th.fs(30), fontWeight: '800', letterSpacing: -1.05, color: th.colors.ink, marginBottom: 32 },
  deletedNotice: { marginBottom: 24 },
  landingFooter: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 4 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center', alignItems: 'center' },
  textActionText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.7 },

  formRoot: { flex: 1, backgroundColor: th.colors.ground },
  formPadding: { flex: 1, paddingHorizontal: 24 },
  formHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, marginBottom: 40 },
  formHeaderText: { fontSize: 18, fontWeight: '600', color: th.colors.ink, letterSpacing: -0.3 },
  formCenter: { flex: 1, justifyContent: 'center', paddingBottom: 48, gap: 4 },
  heading: { fontSize: th.fs(24), lineHeight: th.fs(28), fontWeight: '800', color: th.colors.ink, marginBottom: 6 },
  subheading: { fontSize: 14, color: th.colors.inkMuted, marginBottom: 24, lineHeight: 20 },
  subheadingFirst: { marginBottom: 8 },
  label: { fontSize: 13, color: th.colors.inkMuted, fontWeight: '500', marginBottom: 8 },
  input: {
    padding: 14,
    backgroundColor: th.colors.surface,
    borderWidth: 1,
    borderColor: th.colors.lineStrong,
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
  backButton: { alignItems: 'center', justifyContent: 'center', minHeight: SIZE.target, marginTop: 12 },
  backButtonText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  passwordLink: { alignItems: 'center', justifyContent: 'center', minHeight: SIZE.target, marginTop: 8 },
  passwordLinkText: { fontSize: th.fs(13), color: th.colors.inkMuted },
  sentBody: { fontSize: 15, color: th.colors.inkMuted, lineHeight: 22, marginBottom: 8 },
  sentSubBody: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 20, marginTop: 16 },
  codeInput: { fontSize: 22, letterSpacing: 4, fontVariant: ['tabular-nums'] },
}));
