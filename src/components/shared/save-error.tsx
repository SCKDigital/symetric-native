import { Text, type StyleProp, type TextStyle } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

/**
 * "That didn’t save. Try again." for the small saves that used to fail with
 * nothing on screen when the server refused them: the sleep rating, moving a
 * check-in's time, the two one-tap saves, and an event. Offline is not this:
 * those saves are kept on the phone and say so. The check-in forms carry
 * their own line, which also says the answers are still there.
 */
export function SaveError({ message = 'That didn’t save. Try again.', style }: { message?: string; style?: StyleProp<TextStyle> }) {
  const styles = useStyles();
  return <Text accessibilityRole="alert" style={[styles.error, style]}>{message}</Text>;
}

const useStyles = makeThemeStyles(th => ({
  error: {
    fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.danger, backgroundColor: th.colors.raised,
    borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden',
  },
}));
