import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeThemeStyles } from '@/lib/accent-styles';
import { BASE_THEME_NAMES, THEMES, type BaseThemeName } from '@/theme/theme';
import { useTheme, useThemeChoice } from '@/theme/theme-context';
import { THEME_LABELS, RADIUS } from '@/theme/tokens.generated';

const DESCRIPTIONS: Record<BaseThemeName, string> = {
  tidepool: 'Dark. Deep teal with pale lemon.',
  shoreline: 'Light. For daylight, or if dark text is easier for you to read.',
};

/**
 * The two looks a person can choose between, as swatches.
 *
 * Each swatch is drawn in its OWN theme, not the one that is on: you are
 * choosing between looks, so both have to be visible before you commit. That
 * is why this reads THEMES directly as well as going through the hook.
 *
 * Comfort mode is not here. It is a state with its own switch, and while it
 * is on it replaces whichever of these is chosen.
 */
export function ThemeSwatches() {
  const styles = useStyles();
  const { base, setBase } = useThemeChoice();

  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {BASE_THEME_NAMES.map(option => {
        const c = THEMES[option].colors;
        const selected = option === base;
        return (
          <Pressable
            key={option}
            onPress={() => setBase(option)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${THEME_LABELS[option]}. ${DESCRIPTIONS[option]}`}
            style={({ pressed }) => [styles.swatch, selected && styles.swatchOn, pressed && styles.pressed]}>
            {/* A small picture of the look: its ground, a card, its button. */}
            <View style={[styles.preview, { backgroundColor: c.ground, borderColor: c.lineStrong }]}>
              <View style={[styles.previewCard, { backgroundColor: c.surface, borderColor: c.line }]}>
                <View style={[styles.previewText, { backgroundColor: c.ink }]} />
                <View style={[styles.previewButton, { backgroundColor: c.brand }]} />
              </View>
            </View>
            <View style={styles.nameRow}>
              {selected && (
                <Svg width={12} height={12} viewBox="0 0 16 16" fill="none">
                  <Path d="M3 8l3.5 3.5L13 5" stroke={styles.nameOn.color as string} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
              )}
              <Text style={[styles.name, selected && styles.nameOn]}>{THEME_LABELS[option]}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The look, in Settings.
 *
 * Inline rather than a row that opens a sheet, which is how every other
 * choice in Settings works. The exception is deliberate: this is the one
 * setting whose effect is the screen you are looking at, and the whole app
 * repaints on the tap. A sheet would hide the result behind the thing
 * showing it.
 */
export function ThemePicker() {
  const styles = useStyles();
  const th = useTheme();
  const { base, error } = useThemeChoice();
  const comfortOn = th.name === 'comfort';

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Look</Text>
      <Text style={styles.help}>{DESCRIPTIONS[base]}</Text>
      <ThemeSwatches />
      {comfortOn && (
        <Text style={styles.note}>
          Comfort mode is on, so the app is using its own look. {THEME_LABELS[base]} comes back when it ends.
        </Text>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  wrap: { paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  label: { fontSize: th.fs(15), color: th.colors.ink, fontWeight: '500' },
  help: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 10 },
  row: { flexDirection: 'row', gap: 8 },
  swatch: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADIUS.tile,
    borderWidth: 2,
    // Transparent rather than absent, so selecting one does not shift the
    // other by the ring's width.
    borderColor: 'transparent',
    backgroundColor: th.colors.raised,
  },
  swatchOn: { borderColor: th.colors.brand },
  pressed: { opacity: 0.75 },
  // A miniature screen, nested concentrically in the swatch (padding 12).
  preview: { width: 72, height: 48, borderRadius: RADIUS.tile - 12, borderWidth: 1, padding: 6, justifyContent: 'flex-end' },
  previewCard: { borderRadius: RADIUS.tile - 12 - 6, borderWidth: 1, padding: 5, gap: 4 },
  previewText: { width: 26, height: 3, borderRadius: RADIUS.pill, opacity: 0.85 },
  previewButton: { height: 8, borderRadius: RADIUS.pill },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18 },
  name: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '500' },
  nameOn: { color: th.colors.ink, fontWeight: '700' },
  note: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 10, lineHeight: th.fs(19) },
  error: { fontSize: th.fs(13), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginTop: 8 },
}));
