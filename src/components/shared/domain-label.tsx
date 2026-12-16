import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { sansFor } from '@/theme/fonts';

/**
 * A measurement's name inside a sentence: semibold, in the sentence's own
 * colour. Never its data colour, which belongs to charts, keys and the dot.
 */
export const NAME_IN_SENTENCE = { fontFamily: sansFor('600') } as const;

/**
 * A measurement's name, with its colour as a small dot beside it.
 *
 * The design system's one place for a data colour in chrome: "the small dot
 * that names a domain beside its label". The name itself is always `ink`.
 * Colouring the words made a heading out of a data colour, and in Shoreline
 * the darker data colours read as body text anyway.
 *
 * `style` sets the name's size and weight; any colour in it is overridden.
 */
export function DomainLabel({ color, style, children }: {
  /** The measurement's data colour, from th.dataColor(). */
  color: string;
  style?: StyleProp<TextStyle>;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[style, styles.name]}>{children}</Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  // No font size or weight here, so the caller's typeface is kept.
  name: { color: th.colors.ink, flexShrink: 1, marginBottom: 0 },
}));
