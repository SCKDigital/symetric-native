import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View, type DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { makeThemeStyles } from '@/lib/accent-styles';
import { EASE_OUT, RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';

// The design system's EmptyState component: the empty, loading, offline and
// error patterns, with the rules in docs/design-system/guides/05-states.md.
// Each answers what's happening, why, and what she can do now. Never her
// fault, never an error code on its own. Errors are said in `danger`, calmly.

/**
 * Nothing to show yet. A title in the display face, one or two sentences on
 * what's happening and when something will appear, and at most one action,
 * which is a text action, never a second primary.
 */
export function EmptyState({ title, body, actionLabel, onAction }: {
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle} accessibilityRole="header">{title}</Text>
      {body ? <Text style={styles.emptyBody}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
          <Text style={styles.textActionLabel}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * A calm inline message: `raised` fill, `ink` text, a bold lead and the rest
 * in plain weight. `alert` for something that didn't work (say what happened,
 * that her answers are safe, and one way forward), with the lead in `danger`;
 * `status` for anything else, offline included, all in `ink`.
 */
export function Notice({ lead, body, kind = 'status', actionLabel, onAction }: {
  lead: string;
  body?: string;
  kind?: 'status' | 'alert';
  actionLabel?: string;
  onAction?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.notice} accessibilityRole={kind === 'alert' ? 'alert' : 'text'} accessibilityLiveRegion="polite">
      <Text style={styles.noticeText}>
        <Text style={[styles.noticeLead, kind === 'alert' && styles.noticeLeadAlert]}>{lead}</Text>
        {body ? ` ${body}` : ''}
      </Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.noticeAction, pressed && styles.pressed]}>
          <Text style={styles.textActionLabel}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** One `sy-skeleton` bar. Pulses slowly unless reduced motion is on. */
export function SkeletonBar({ width = '100%', height = 14 }: { width?: DimensionValue; height?: number }) {
  const styles = useStyles();
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (reduced || cancelled) return;
      loop = Animated.loop(Animated.sequence([
        Animated.timing(opacity, { toValue: 0.55, duration: 1600, easing: Easing.bezier(...EASE_OUT), useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 1600, easing: Easing.bezier(...EASE_OUT), useNativeDriver: true }),
      ]));
      loop.start();
    }).catch(() => {});
    return () => { cancelled = true; loop?.stop(); };
  }, [opacity]);
  return <Animated.View style={[styles.bar, { width, height, opacity }]} />;
}

/**
 * A tab's first load. Shows nothing for the first second (most loads finish
 * inside it), then quiet bars in the shape of a screen: a title and a few
 * cards. Past ten seconds it says what's happening in a sentence.
 */
export function ScreenSkeleton({ what = 'this' }: { what?: string }) {
  const styles = useStyles();
  const [phase, setPhase] = useState<'blank' | 'bars' | 'slow'>('blank');
  useEffect(() => {
    const show = setTimeout(() => setPhase('bars'), 1000);
    const slow = setTimeout(() => setPhase('slow'), 10_000);
    return () => { clearTimeout(show); clearTimeout(slow); };
  }, []);
  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {phase !== 'blank' && (
        <View style={styles.screenInner} accessibilityLabel="Loading" accessibilityRole="progressbar">
          <SkeletonBar width="45%" height={34} />
          {[0, 1, 2].map(i => (
            <View key={i} style={styles.skeletonCard}>
              <SkeletonBar width="60%" />
              <SkeletonBar />
              <SkeletonBar width="40%" />
            </View>
          ))}
          {phase === 'slow' && (
            <Text style={styles.slow}>Still loading {what}. It can take a while on a slow connection, and nothing you’ve logged is affected.</Text>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

const useStyles = makeThemeStyles(th => ({
  empty: { gap: 8, paddingVertical: 8 },
  // The `question` style: the smallest the display face goes in the app.
  emptyTitle: {
    fontSize: th.fs(TYPE.question.fontSize), lineHeight: th.fs(TYPE.question.lineHeight), fontWeight: '800',
    letterSpacing: TYPE.question.letterSpacing, color: th.colors.ink,
  },
  emptyBody: { fontSize: th.fs(TYPE.body.fontSize), lineHeight: th.fs(TYPE.body.lineHeight), color: th.colors.inkMuted },
  textAction: { alignSelf: 'flex-start', minHeight: SIZE.target, justifyContent: 'center' },
  textActionLabel: { fontSize: th.fs(TYPE.button.fontSize), lineHeight: th.fs(TYPE.button.lineHeight), fontWeight: '700', color: th.colors.link },
  pressed: { opacity: 0.7 },

  notice: { backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 16 },
  noticeText: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.ink },
  noticeLead: { fontWeight: '700' },
  // An error is said in `danger`, calmly: the lead names what happened; the
  // rest (her answers are safe, the way forward) stays in `ink`.
  noticeLeadAlert: { color: th.colors.danger },
  noticeAction: { alignSelf: 'flex-start', minHeight: SIZE.target, justifyContent: 'center', marginBottom: -8 },

  bar: { borderRadius: RADIUS.pill, backgroundColor: th.colors.raised },
  screen: { flex: 1, backgroundColor: th.colors.ground },
  screenInner: { paddingHorizontal: 20, paddingTop: 72, gap: 16 },
  skeletonCard: { backgroundColor: th.colors.surface, borderRadius: RADIUS.tile, padding: 16, gap: 10 },
  slow: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
}));
