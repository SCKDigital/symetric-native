import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useAuth } from '@/contexts/auth-context';
import { makeThemeStyles } from '@/lib/accent-styles';
import { readSeen, writeSeen } from '@/lib/seen-once';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * The card that greets someone back (the design system's Break component,
 * "Coming back", and the Reminders guide).
 *
 * Shown once, on the first open after seven or more days without a mind
 * check-in. It looks forward. It never says how long she was away or how many
 * check-ins went by, and never asks her to fill the gap in.
 *
 * "Once" is per gap: what is remembered is the check-in the gap began after,
 * so the next long gap is greeted too. It stays up for the rest of that open,
 * or until she closes it or checks in.
 *
 * Not built yet: "Take a break" (pausing reminders needs the server), and
 * offering "Answer just two" for three days after a return.
 */

const GAP_MS = 7 * 24 * 60 * 60 * 1000;

export default function ReturnCard({ lastCheckInAt }: {
  /** When the most recent mind check-in was completed; null if never. */
  lastCheckInAt: string | null;
}) {
  const styles = useStyles();
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  const userId = user?.id;

  useEffect(() => {
    if (!userId || !lastCheckInAt) return;
    let cancelled = false;
    const name = `returnCard.${userId}`;
    readSeen(name).then(greetedFor => {
      if (cancelled) return;
      const away = Date.now() - new Date(lastCheckInAt).getTime();
      if (away >= GAP_MS && greetedFor !== lastCheckInAt) {
        setShow(true);
        writeSeen(name, lastCheckInAt);
      } else if (away < GAP_MS) {
        // She has checked in since: the card has done its job.
        setShow(false);
      }
    });
    return () => { cancelled = true; };
  }, [userId, lastCheckInAt]);

  if (!show) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">Good to have you back.</Text>
      <Text style={styles.body}>Your record picks up from today. There’s nothing to catch up on.</Text>
      <Pressable onPress={() => setShow(false)} accessibilityRole="button" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
        <Text style={styles.closeText}>Close</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4, gap: 4, marginBottom: 24 },
  title: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  body: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },
  close: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  closeText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.7 },
}));
