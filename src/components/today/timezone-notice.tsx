import { Pressable, Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { dismissTimezoneNotice, useTimezoneNotice } from '@/lib/timezone-notice';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * "Check-in times now follow Perth time." Shown on Today once, in the open
 * where the saved time zone was moved to the phone's (lib/timezone-notice.ts).
 * The same quiet grey card as the sync line: it is information, not a warning.
 */
export default function TimezoneNotice() {
  const styles = useStyles();
  const place = useTimezoneNotice();
  if (!place) return null;
  return (
    <View style={styles.banner} accessibilityLiveRegion="polite">
      <Text style={styles.text}>Check-in times now follow {place} time.</Text>
      <Pressable onPress={dismissTimezoneNotice} accessibilityRole="button" accessibilityLabel="OK, dismiss"
        style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <Text style={styles.actionText}>OK</Text>
      </Pressable>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile,
    paddingVertical: 6, paddingHorizontal: 18, marginBottom: 16,
  },
  text: { flex: 1, fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.ink },
  action: { minHeight: SIZE.target, minWidth: SIZE.target, alignItems: 'flex-end', justifyContent: 'center' },
  actionText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.6 },
}));
