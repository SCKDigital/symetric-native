import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import ResearchSheet from '@/components/shared/research-sheet';
import { useResearchConsent } from '@/hooks/use-research-consent';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * The research question on Today. Shown once, for one app open, after
 * check-ins on seven separate days (lib/research-consent.ts; the deck retires
 * it after this open whatever is pressed, see ONCE_TIPS in lib/tips/deck.ts).
 *
 * "Yes" and "No thanks" are the same button on purpose. A filled Yes beside a
 * quiet No is a nudge, and this is a consent question: neither answer is the
 * one the app wants. "Not now" answers nothing and leaves the switch in
 * Settings off, which is where it started.
 */
export default function ResearchTip({ onDone }: { onDone: () => void }) {
  const styles = useStyles();
  const research = useResearchConsent();
  const [sheet, setSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saidYes, setSaidYes] = useState(false);

  const yes = async () => {
    if (saving) return;
    setSaving(true);
    const saved = await research.set(true);
    setSaving(false);
    if (saved) setSaidYes(true);
  };

  if (saidYes) {
    return (
      <View style={styles.card}>
        <Text style={styles.eyebrow}>RESEARCH</Text>
        <Text style={styles.title}>Thank you. That’s switched on.</Text>
        <Text style={styles.body}>
          Nothing is shared yet. You’ll be told about each study before your record is included. You can switch it
          off any time in Settings, under Your data.
        </Text>
        <View style={styles.row}>
          <Pressable onPress={onDone} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
            <Text style={styles.buttonText}>OK</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>OPTIONAL</Text>
      <Text style={styles.title}>Could your record help research?</Text>
      <Text style={styles.body}>
        With your name, email address and date of birth removed. Nothing is shared today, and you’d be told about
        each study first.
      </Text>
      <Pressable
        onPress={() => setSheet(true)} accessibilityRole="button" hitSlop={8}
        style={({ pressed }) => [styles.linkTarget, pressed && styles.pressed]}>
        <Text style={styles.link}>What would be shared</Text>
      </Pressable>

      {research.error && <Text style={styles.error}>{research.error}</Text>}

      <View style={styles.answers}>
        <Pressable
          onPress={yes} disabled={saving} accessibilityRole="button"
          style={({ pressed }) => [styles.button, styles.answer, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Yes, include my record</Text>
        </Pressable>
        <Pressable
          onPress={onDone} disabled={saving} accessibilityRole="button"
          style={({ pressed }) => [styles.button, styles.answer, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>No thanks</Text>
        </Pressable>
      </View>
      <Pressable
        onPress={onDone} disabled={saving} accessibilityRole="button" hitSlop={8}
        style={({ pressed }) => [styles.notNowTarget, pressed && styles.pressed]}>
        <Text style={styles.secondary}>Not now</Text>
      </Pressable>

      <Text style={styles.foot}>
        The app works the same whichever you choose. This card is shown once. After that, the choice lives in
        Settings.
      </Text>

      {sheet && <ResearchSheet onClose={() => setSheet(false)} />}
    </View>
  );
}

// The tip card's shape (tip-card.tsx), so it sits in Today like the others.
const useStyles = makeAccentStyles((b, th) => ({
  card: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
    borderRadius: RADIUS.tile, padding: 16, gap: 8, marginBottom: 24,
  },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.9, color: th.colors.inkMuted },
  title: { fontSize: 15, fontWeight: '600', color: th.colors.ink },
  body: { fontSize: 13.5, color: th.colors.inkMuted, lineHeight: 20 },
  linkTarget: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  link: { fontSize: 13.5, color: th.colors.link, textDecorationLine: 'underline' },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', lineHeight: 19 },
  answers: { gap: 8, marginTop: 4 },
  row: { flexDirection: 'row', marginTop: 4 },
  button: { borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16, backgroundColor: 'transparent', borderWidth: 1.5, borderColor: th.colors.lineStrong },
  answer: { alignSelf: 'stretch' },
  buttonText: { fontSize: th.fs(15), fontWeight: '700', color: th.colors.ink },
  notNowTarget: { alignSelf: 'center', minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 12 },
  secondary: { fontSize: 13, color: th.colors.inkMuted },
  foot: { fontSize: 12.5, color: th.colors.inkMuted, lineHeight: 18 },
  pressed: { opacity: 0.7 },
}));
