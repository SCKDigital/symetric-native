import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * The domain picker chosen on 2026-12-19: one column of full-width rows under
 * plain group headings, replacing the two-column tile grid.
 *
 * Why a list: each row is a 68px target with its description on its own line,
 * nothing is truncated at large text, and the groups let someone on a hard day
 * find "what wears me down" without reading all eight. The grid asked for a
 * careful tap on a half-width tile.
 *
 * The tiles' rules carry over. The item's chart colour is only the dot
 * before its name. Being picked is shown in chrome (a brand tick, a stronger
 * edge, a rounder corner), never by filling the row with a data colour.
 */

export interface PickerItem<K extends string> {
  key: K;
  label: string;
  description: string;
  /** The dot before the name: the item's own chart colour. */
  color: string;
}

export interface PickerGroup<K extends string> {
  title: string;
  items: PickerItem<K>[];
}

export function GroupedPicker<K extends string>({ groups, picked, onToggle }: {
  groups: PickerGroup<K>[];
  picked: readonly K[];
  onToggle: (key: K) => void;
}) {
  const styles = useStyles();
  return (
    <>
      {groups.map(group => {
        const on = group.items.filter(it => picked.includes(it.key)).length;
        return (
          <View key={group.title} style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={styles.groupTitle} accessibilityRole="header">{group.title}</Text>
              {on > 0 && <Text style={styles.groupCount}>{on} of {group.items.length}</Text>}
            </View>
            {group.items.map(it => (
              <SelectRow
                key={it.key}
                label={it.label}
                description={it.description}
                color={it.color}
                selected={picked.includes(it.key)}
                onPress={() => onToggle(it.key)}
              />
            ))}
          </View>
        );
      })}
    </>
  );
}

/** One full-width choice. */
export function SelectRow({ label, description, color, selected, onPress }: {
  label: string; description?: string; color: string; selected: boolean; onPress: () => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      style={({ pressed }) => [styles.row, selected && styles.rowOn, pressed && styles.pressed]}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <View style={styles.rowText}>
        <Text style={styles.rowLabel}>{label}</Text>
        {description ? <Text style={styles.rowDesc}>{description}</Text> : null}
      </View>
      <View style={[styles.tick, selected && styles.tickOn]}>
        {selected && (
          <Svg width={12} height={12} viewBox="0 0 12 12" fill="none">
            <Path d="M2 6l2.5 2.5L10 3.5" stroke={th.colors.onBrand} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
      </View>
    </Pressable>
  );
}

/** Something asked whatever is picked: shown in the list's shape, dashed, and
 *  not a button, so it reads as part of the check-in rather than a choice. */
export function AlwaysAsked({ title = 'Always asked', label, description, color }: {
  title?: string; label: string; description: string; color: string;
}) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      <Text style={styles.groupTitle} accessibilityRole="header">{title}</Text>
      <View style={styles.fixed} accessible accessibilityLabel={`${label}. ${description}. ${title}.`}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <View style={styles.rowText}>
          <Text style={styles.fixedLabel}>{label}</Text>
          <Text style={styles.rowDesc}>{description}</Text>
        </View>
      </View>
    </View>
  );
}

/** A plain link-style action above the list: "Go back to the three". */
export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
      <Text style={styles.textActionText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeThemeStyles(th => ({
  group: { gap: 8, marginTop: 6 },
  groupHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  groupTitle: { flex: 1, fontSize: th.fs(15), fontWeight: '700', color: th.colors.ink, lineHeight: th.fs(20) },
  groupCount: { fontSize: th.fs(13), color: th.colors.inkMuted },

  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, backgroundColor: th.colors.surface, borderWidth: 1.5, borderColor: th.colors.line, borderRadius: RADIUS.field },
  rowOn: { backgroundColor: th.colors.raised, borderColor: th.colors.lineStrong, borderRadius: 28 },
  rowText: { flex: 1, gap: 2 },
  rowLabel: { fontSize: th.fs(17), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(22) },
  rowDesc: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18) },
  dot: { width: 10, height: 10, borderRadius: 5 },
  tick: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: th.colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: th.colors.brand, borderColor: th.colors.brand },

  fixed: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: th.colors.lineStrong, borderRadius: RADIUS.field },
  fixedLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(20) },

  textAction: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start', marginTop: -6 },
  textActionText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.7 },
}));
