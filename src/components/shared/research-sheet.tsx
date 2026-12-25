import * as WebBrowser from 'expo-web-browser';
import { Pressable, Text, View } from 'react-native';

import { SheetCancel, SheetShell } from '@/components/settings/settings-primitives';
import { guardOnline } from '@/components/shared/offline-gate';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RESEARCH_POLICY_URL } from '@/lib/research-consent';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * "What would be shared": one tap from the research card on Today and from
 * the research switch in Settings. It explains; it has no switch of its own,
 * so reading it can never change the answer.
 *
 * What is said here is a promise. Keep it in step with the privacy policy's
 * research section, and bump RESEARCH_WORDING (lib/research-consent.ts) when
 * either list changes.
 */

const INCLUDED: [string, string][] = [
  ['Your check-in scores and sleep', 'With the date and time of each one.'],
  ['Body check-ins and cycle dates', 'Only if you track them.'],
  ['Events you logged', 'Whether it was medication, therapy or a life event, and the date.'],
];

const REMOVED: [string, string | null][] = [
  ['Your name, email address and date of birth', null],
  ['Everything you typed in your own words', 'Notes, event labels and appointment questions.'],
];

function List({ rows }: { rows: [string, string | null][] }) {
  const styles = useStyles();
  return (
    <View style={styles.list}>
      {rows.map(([title, sub], i) => (
        <View key={title} style={[styles.item, i > 0 && styles.itemDivider]}>
          <Text style={styles.itemTitle}>{title}</Text>
          {sub ? <Text style={styles.itemSub}>{sub}</Text> : null}
        </View>
      ))}
    </View>
  );
}

export default function ResearchSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const openPolicy = guardOnline(() => WebBrowser.openBrowserAsync(RESEARCH_POLICY_URL), 'The privacy policy');
  return (
    <SheetShell
      title="What would be shared"
      description="Only if you say yes, and only once a study has been named to you. Nothing is shared today."
      onClose={onClose}>
      <Text style={styles.heading} accessibilityRole="header">Included</Text>
      <List rows={INCLUDED} />
      <Text style={styles.heading} accessibilityRole="header">Removed first</Text>
      <List rows={REMOVED} />
      <Text style={styles.small}>
        A record with dates in it can never be made impossible to trace back, only very hard. If you later change
        your answer, sharing stops. What a study already holds can’t always be taken back.
      </Text>
      <Pressable onPress={openPolicy} accessibilityRole="link" style={({ pressed }) => [styles.linkTarget, pressed && styles.pressed]}>
        <Text style={styles.link}>Read the privacy policy</Text>
      </Pressable>
      <SheetCancel onPress={onClose} label="Close" />
    </SheetShell>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  heading: { fontSize: 14, fontWeight: '600', color: th.colors.ink, marginTop: 4, marginBottom: 8 },
  list: {
    backgroundColor: th.colors.raised, borderRadius: RADIUS.field, marginBottom: 16, overflow: 'hidden',
  },
  item: { paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  itemDivider: { borderTopWidth: 1, borderTopColor: th.colors.line },
  itemTitle: { fontSize: 14.5, fontWeight: '600', color: th.colors.ink, lineHeight: 20 },
  itemSub: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 19 },
  small: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 19 },
  linkTarget: { minHeight: SIZE.target, justifyContent: 'center', marginTop: 4 },
  link: { fontSize: 14, color: th.colors.link, textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
}));
