import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import AppLockPinSheet from '@/components/settings/app-lock-pin-sheet';
import ResearchTip from '@/components/today/research-tip';
import { useAppLockSettings } from '@/hooks/use-app-lock-settings';
import type { Comfort } from '@/hooks/use-comfort';
import type { SetupCardState } from '@/hooks/use-setup-cards';
import { useTipDeck } from '@/hooks/use-tip-deck';
import { makeAccentStyles } from '@/lib/accent-styles';
import { PIN_LENGTH } from '@/lib/app-lock';

import type { TipId } from '@/lib/tips/deck';
import { useThemeChoice } from '@/theme/theme-context';
import { ThemeSwatches } from '@/components/settings/theme-picker';
import type { BaseThemeName } from '@/theme/theme';
import { RADIUS, SIZE, THEME_LABELS } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

/**
 * One tip on Today, from the day after sign-up. Which tip, and when, is
 * lib/tips/deck.ts and hooks/use-tip-deck.ts; this is what each one says and
 * what its buttons do.
 *
 * Tips about something that lives in Settings say so in their label
 * ("SETTINGS WORTH KNOWING"), so it's clear where to find it again.
 *
 * Two tips change the app in place rather than describing a change: comfort
 * mode switches on behind its own card ("Try it", then "Keep it on" or
 * "Undo"), and the colour swatches repaint the app on each tap. Comfort mode
 * normally hides tips altogether; the comfort tip is exempt while it is
 * previewing itself.
 */

interface Props {
  setup: SetupCardState;
  /** Today's own comfort state, so the preview repaints Today on the tap. */
  comfort: Comfort;
  /** True while Today has something that mustn't have a tip above it. */
  hidden: boolean;
  onAddEvent: () => void;
  onCheckInNow: () => void;
}

interface Copy {
  eyebrow: string;
  title: string;
  body: string;
  action: string;
  secondary?: 'Not now' | 'Later';
  tone?: 'body';
}

const SETTINGS = 'SETTINGS WORTH KNOWING';

const COPY: Record<Exclude<TipId, 'research'>, Copy> = {
  lock: {
    eyebrow: SETTINGS, title: 'Keep it to yourself',
    body: `Add a ${PIN_LENGTH}-digit PIN and symetric asks for it every time it opens. Worth it if your phone ever gets handed around.`,
    action: 'Set a PIN',
  },
  comfort: {
    eyebrow: SETTINGS, title: 'A calmer symetric',
    body: 'Warmer, softer colours, larger check-in text and no countdowns. Try it and this screen changes right away. You can undo it.',
    action: 'Try it',
  },
  colour: {
    eyebrow: SETTINGS, title: 'Light or dark',
    body: 'symetric is dark unless you choose otherwise. Shoreline is a light look, for daylight or if dark text is easier for you to read. Tap one to see it.',
    action: 'Keep',
  },
  events: {
    eyebrow: 'WORTH KNOWING', title: 'Mark the things that change things',
    body: 'Started a medication, had a therapy session, moved house? Add it as an event and it shows on your charts, so you can see what came before and after.',
    action: 'Add an event',
  },
  checkInAnytime: {
    eyebrow: 'WORTH KNOWING', title: 'You don’t have to wait to be asked',
    body: 'If something shifts between check-ins, log it now. Extra check-ins count alongside the scheduled ones.',
    action: 'Check in now',
  },
  yourData: {
    eyebrow: SETTINGS, title: 'Your data is yours',
    body: 'Export everything as CSV or JSON whenever you like, or delete a stretch of days you’d rather not keep.',
    action: 'Show me',
  },
  firstPattern: {
    eyebrow: 'NEW IN INSIGHTS', title: 'Your first pattern is ready',
    body: 'There’s enough in your check-ins to show a first pattern. Have a look when you have a minute.',
    action: 'Open Insights', secondary: 'Later',
  },
  baseline: {
    eyebrow: 'TWO WEEKS IN', title: 'Your baseline is ready',
    body: 'You’ve checked in enough for symetric to work out what a usual day looks like for you. Changes and patterns are now measured against it, and it keeps updating as you go.',
    action: 'Got it',
  },
  prepare: {
    eyebrow: 'BEFORE YOUR NEXT APPOINTMENT', title: 'Take your check-ins with you',
    body: 'Prepare turns what you’ve logged into a report for your GP or therapist, and keeps the questions you want to ask.',
    action: 'Open Prepare',
  },
  morningBody: {
    eyebrow: 'BODY', title: 'Add a morning check-in?',
    body: 'A couple of quick questions before the day starts. It’s how symetric tells a morning pattern from an evening one.',
    action: 'Set it up', tone: 'body',
  },
};

export default function TipCard({ setup, comfort, hidden, onAddEvent, onCheckInNow }: Props) {
  const styles = useStyles();
  const themeChoice = useThemeChoice();
  const appLock = useAppLockSettings();
  const [previewingComfort, setPreviewingComfort] = useState(false);
  const [pinSheet, setPinSheet] = useState(false);
  // The look they had when the tip appeared, for "Not now" to put back.
  const [originalBase] = useState<BaseThemeName>(themeChoice.base);
  const [error, setError] = useState<string | null>(null);

  const deck = useTipDeck(setup, hidden || (comfort.active && !previewingComfort));
  const tip = deck.tip;
  if (!tip) return null;
  // Not a tip but a question, with two equal answers and its own card.
  if (tip === 'research') return <ResearchTip onDone={deck.retire} />;

  const copy = COPY[tip];

  const primary = async () => {
    setError(null);
    switch (tip) {
      case 'lock': setPinSheet(true); return;
      case 'comfort':
        if (!previewingComfort) {
          setPreviewingComfort(true);
          await comfort.setStanding(true);
          return;
        }
        // "Keep it on". The preview is over, so tips go back to staying
        // away in Comfort mode; left set, they kept appearing above Today.
        setPreviewingComfort(false);
        deck.retire();
        return;
      case 'colour': deck.retire(); return;
      case 'events': deck.retire(); onAddEvent(); return;
      case 'checkInAnytime': deck.retire(); onCheckInNow(); return;
      case 'yourData': deck.retire(); router.push({ pathname: '/settings', params: { open: 'export' } }); return;
      case 'firstPattern': deck.retire(); router.push('/insights'); return;
      case 'baseline': deck.retire(); return;
      case 'prepare': deck.retire(); router.push('/prepare'); return;
      case 'morningBody': deck.retire(); router.push({ pathname: '/settings', params: { open: 'bodyMorning' } }); return;
    }
  };

  const secondary = async () => {
    if (tip === 'comfort' && previewingComfort) {
      await comfort.setStanding(false); // "Undo"
      deck.retire();
      return;
    }
    if (tip === 'colour' && themeChoice.base !== originalBase) await themeChoice.setBase(originalBase);
    if (copy.secondary === 'Later') deck.defer();
    else deck.retire();
  };

  const previewing = tip === 'comfort' && previewingComfort;
  const title = previewing ? 'This is Comfort mode' : copy.title;
  const body = previewing
    ? 'Keep it on, or put it back. On a hard day you can also turn it on for 2 hours from the face button, top right.'
    : copy.body;
  const actionLabel = previewing ? 'Keep it on'
    : tip === 'colour' ? `Keep ${THEME_LABELS[themeChoice.base]}`
    : copy.action;
  const secondaryLabel = previewing ? 'Undo' : (copy.secondary ?? 'Not now');

  return (
    <View style={styles.card}>
      <Text style={styles.eyebrow}>{previewing ? 'PREVIEW' : copy.eyebrow}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.body}>{body}</Text>

      {tip === 'colour' && <ThemeSwatches />}

      {(error || comfort.error || themeChoice.error) && (
        <Text style={styles.error}>{error ?? comfort.error ?? themeChoice.error}</Text>
      )}

      <View style={styles.actions}>
        <Pressable onPress={primary} accessibilityRole="button" style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>{actionLabel}</Text>
        </Pressable>
        <Pressable onPress={secondary} accessibilityRole="button" hitSlop={8} style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.secondary}>{secondaryLabel}</Text>
        </Pressable>
      </View>

      {pinSheet && (
        <AppLockPinSheet
          mode="enable"
          onClose={() => setPinSheet(false)}
          onSetPin={async pin => {
            try {
              await appLock.setPin(pin);
              deck.retire();
            } catch {
              setError('Your PIN didn’t save. Try again.');
            }
          }}
          onDisable={async () => {
            try { await appLock.disable(); } catch { setError('That didn’t turn off. Try again.'); }
          }}
        />
      )}
    </View>
  );
}

// The setup card's shape (setup-cards.tsx), so tips read as part of the same
// app, with the label above the title to tell them apart from setup steps.
const useStyles = makeAccentStyles((b, th) => ({
  card: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
    borderRadius: RADIUS.tile, padding: 16, gap: 8, marginBottom: 24,
  },
  eyebrow: { fontSize: 11, fontWeight: '600', letterSpacing: 0.9, color: th.colors.inkMuted },
  title: { fontSize: 15, fontWeight: '600', color: th.colors.ink },
  body: { fontSize: 13.5, color: th.colors.inkMuted, lineHeight: 20 },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', lineHeight: 19 },
  swatches: { flexDirection: 'row', gap: 8, marginTop: 2 },
  swatch: {
    flex: 1, alignItems: 'center', gap: 6, paddingTop: 10, paddingBottom: 8,
    borderRadius: INNER_RADIUS.tile, borderWidth: 2, borderColor: 'transparent', backgroundColor: th.colors.surface,
  },
  chip: { width: 36, height: 24, borderRadius: RADIUS.pill },
  swatchName: { fontSize: 13, color: th.colors.inkMuted, fontWeight: '500' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 16, marginTop: 4 },
  button: { borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', paddingVertical: 10, paddingHorizontal: 16, backgroundColor: 'transparent', borderWidth: 1.5, borderColor: th.colors.lineStrong },
  buttonText: { fontSize: th.fs(15), fontWeight: '700', color: th.colors.ink },
  secondary: { fontSize: 13, color: th.colors.inkMuted },
  pressed: { opacity: 0.7 },
}));
