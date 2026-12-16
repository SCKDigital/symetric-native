import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { Tabs } from 'expo-router';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE, SPACE } from '@/theme/tokens.generated';

/**
 * The app's destinations in a capsule above the content, as words.
 *
 * The design system's TabBar (docs/design-system/components/TabBar): five
 * plain words are quicker to read than five symbols to decode, especially
 * mid-flare. The current tab is ink, bold, on a raised pill; the others are
 * muted.
 *
 * ── What is different from the design system's drawing ─────────────────────
 *
 * There the capsule floats over the content on blurred glass. Here it sits in
 * its own band, below the content, on the ground colour. Floating it means
 * every screen has to keep its last row clear of the bar, on every phone
 * height and with the keyboard up, and that could not be checked on a phone
 * when this was written; a bar that hides the Save button is a worse fault
 * than a bar without blur. The capsule itself is the `glass` token, so making
 * it float later is this file's `band` style and the screens' bottom padding,
 * nothing else.
 *
 * It stays put: no hiding on scroll, no shrinking.
 */

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/** The capsule's own height: a 44px target inside 6px of padding. */
const CAPSULE_HEIGHT = SIZE.target + 12;
const BAND_TOP = SPACE[2];
const BAND_BOTTOM = SPACE[3];

/** How much room the bar takes above the bottom inset. The demo tour's card
 *  sits just above this. */
export const TAB_BAR_HEIGHT = CAPSULE_HEIGHT + BAND_TOP + BAND_BOTTOM;

export function TabBar({ state, descriptors, navigation, insets }: TabBarProps) {
  const styles = useStyles();

  // A route declared with `href: null` (the auth callback, the not-found
  // screen, Settings in the website demo) is in the navigator but has no tab.
  // expo-router marks those by hiding the item.
  const tabs = state.routes.filter(route => {
    const itemStyle = descriptors[route.key].options.tabBarItemStyle as { display?: string } | undefined;
    return itemStyle?.display !== 'none';
  });

  return (
    <View style={[styles.band, { paddingBottom: BAND_BOTTOM + insets.bottom }]}>
      <View style={styles.capsule} accessibilityRole="tablist">
        {tabs.map(route => {
          const { options } = descriptors[route.key];
          const label = typeof options.title === 'string' ? options.title : route.name;
          const current = state.routes[state.index]?.key === route.key;

          const onPress = () => {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!current && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              onLongPress={() => navigation.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: current }}
              accessibilityLabel={label}
              style={({ pressed }) => [styles.tab, current && styles.tabCurrent, pressed && !current && styles.tabPressed]}>
              {/* One line always. The phone's text-size setting is honoured up
                  to the point where five words stop fitting side by side. */}
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                maxFontSizeMultiplier={1.25}
                style={current ? styles.labelCurrent : styles.label}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  band: {
    backgroundColor: th.colors.ground,
    paddingTop: BAND_TOP,
    paddingHorizontal: SPACE[4],
    alignItems: 'center',
  },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 6,
    width: '100%',
    maxWidth: 380,
    borderRadius: RADIUS.pill,
    backgroundColor: th.colors.glass,
    boxShadow: th.shadows.glassLift,
  },
  tab: {
    flex: 1,
    minHeight: SIZE.target,
    paddingHorizontal: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCurrent: { backgroundColor: th.colors.raised, borderColor: th.colors.lineStrong },
  tabPressed: { opacity: 0.7 },
  label: { fontSize: th.fs(12.5), lineHeight: th.fs(16), fontWeight: '600', color: th.colors.inkMuted },
  labelCurrent: { fontSize: th.fs(12.5), lineHeight: th.fs(16), fontWeight: '700', color: th.colors.ink },
}));
