import { Alert, Text, View } from 'react-native';

import { isOnline } from '@/lib/offline/connectivity';
import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

// What the app does with anything that can't work without the server.
//
// Nearly everything works offline: entries, settings, appointments, flags all
// go through the outbox (lib/offline/outbox.ts). What's left genuinely needs
// the server at that moment: signing in, onboarding consent, push
// registration, export, deletes, the report, web links. Those say so, in the
// same words everywhere, rather than failing with a connection error.

export const OFFLINE_TITLE = 'Unavailable offline';

/**
 * Wraps a handler for something that needs the server. Offline, it explains
 * instead of running. Checked at the moment of the tap, not render, so a
 * control rendered while online can't slip through after the connection drops.
 */
export function guardOnline<A extends unknown[]>(
  fn: (...args: A) => unknown,
  what = 'This',
): (...args: A) => void {
  return (...args: A) => {
    if (!isOnline()) {
      Alert.alert(OFFLINE_TITLE, `${what} needs a connection. Try again once you’re back online.`);
      return;
    }
    fn(...args);
  };
}

/** In place of something with nothing to show offline: a screen never loaded
 *  online, a chart whose data comes from the server. */
export function OfflineUnavailable({ detail }: { detail: string }) {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Text style={styles.title}>{OFFLINE_TITLE}</Text>
      <Text style={styles.meta}>{detail}</Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  card: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile,
    paddingVertical: 14, paddingHorizontal: 18, marginBottom: 16,
  },
  title: { fontSize: 15, fontWeight: '500', color: th.colors.inkMuted },
  meta: { fontSize: 13, color: th.colors.inkMuted, marginTop: 2, lineHeight: 18 },
}));
