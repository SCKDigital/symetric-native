import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { TAB_BAR_HEIGHT } from '@/components/tab-bar';

// The website demo's guided tour (IS_DEMO builds only — see _layout.tsx). One
// card per tab, floating above the tab bar. It follows the visitor rather than
// leading them: reaching a tab for the first time shows that tab's card, and
// Next just navigates to the following one.
//
// The card gets out of the way as soon as the visitor touches anything else,
// leaving a small pill to bring it back. It has to: step one asks them to
// fill in a check-in, and a card parked over the bottom of the screen would
// sit on that form's Save button. Web only, like the demo, hence the
// document listener.

const STEPS = [
  {
    path: '/',
    title: 'Twenty seconds a check-in',
    body: 'A few times a day, symetric asks how you’re doing. Try it: tap Log now and move a slider.',
  },
  {
    path: '/history',
    title: 'Every day at a glance',
    body: 'Check-ins, sleep, notes and life events, summed up day by day. Tap a day for the detail.',
  },
  {
    path: '/insights',
    title: 'Patterns you’d miss',
    body: 'After a few weeks, symetric spots what moves together, like how a bad night shows up the next day.',
  },
  {
    path: '/prepare',
    title: 'Ready for your appointment',
    body: 'Turn what you’ve tracked into questions and a report to share with your clinician.',
  },
];

// Clears the tab bar with a gap.
const ABOVE_TAB_BAR = TAB_BAR_HEIGHT + 12;

export function DemoTour() {
  const styles = useStyles();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const seen = useRef(new Set<string>());
  const cardRef = useRef<View>(null);

  const index = STEPS.findIndex(s => s.path === pathname);

  // A tab the visitor hasn't had the card for yet opens it again.
  useEffect(() => {
    if (index === -1 || seen.current.has(pathname)) return;
    seen.current.add(pathname);
    setOpen(true);
  }, [pathname, index]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const onPointerDown = (e: PointerEvent) => {
      // On web a View's ref is its DOM node.
      const card = cardRef.current as unknown as HTMLElement | null;
      if (card && !card.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [open]);

  if (index === -1) return null;

  if (!open) {
    return (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Open the tour" style={styles.pill}>
        <Text style={styles.pillText}>Tour</Text>
      </Pressable>
    );
  }

  const step = STEPS[index];
  const next = STEPS[index + 1];

  return (
    <View ref={cardRef} style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.counter}>A quick look around</Text>
        <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel="Close the tour" style={styles.closeButton}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
      </View>
      <Text style={styles.title}>{step.title}</Text>
      <Text style={styles.body}>{step.body}</Text>
      {/* Secondary, not brand-filled: the screen underneath already has its
          one primary action, and the tour must not compete with it. */}
      <Pressable
        onPress={() => (next ? router.navigate(next.path as never) : setOpen(false))}
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.buttonText}>{next ? 'Next' : 'Explore on your own'}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  // Floats over the screen, so it stands off by one surface step (raised on
  // surface cards) rather than by a shadow: the brand is almost flat.
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: ABOVE_TAB_BAR,
    padding: 16,
    borderRadius: RADIUS.tile,
    borderWidth: 1,
    borderColor: th.colors.lineStrong,
    backgroundColor: th.colors.raised,
    gap: 6,
  },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  counter: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  // A full 44px target, pulled into the header row by negative margins so the
  // card's layout doesn't grow around it.
  closeButton: {
    minWidth: SIZE.target, minHeight: SIZE.target, marginVertical: -12, marginRight: -12,
    alignItems: 'center', justifyContent: 'center',
  },
  close: { fontSize: th.fs(18), color: th.colors.ink },
  title: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  body: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },
  button: {
    marginTop: 8, paddingVertical: 11, borderRadius: RADIUS.pill, minHeight: SIZE.control,
    justifyContent: 'center', alignItems: 'center', borderWidth: 1.5, borderColor: th.colors.lineStrong,
  },
  buttonText: { fontSize: th.fs(15), fontWeight: '700', color: th.colors.ink },
  pressed: { backgroundColor: th.colors.surface, borderRadius: RADIUS.field },
  pill: {
    position: 'absolute',
    right: 12,
    bottom: ABOVE_TAB_BAR,
    paddingHorizontal: 16,
    minHeight: SIZE.target,
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: th.colors.line,
    backgroundColor: th.colors.surface,
  },
  // A bordered pill is already plainly a control, so no Shoreline underline.
  pillText: { fontSize: th.fs(15), fontWeight: '700', color: th.colors.link, textDecorationLine: 'none' },
}));
