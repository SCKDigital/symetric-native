import { Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { useSeenOnce } from '@/lib/seen-once';
import { RADIUS } from '@/theme/tokens.generated';

/**
 * One plain sentence about her data, at the moment it matters (the design
 * system's PrivacyNote and Privacy guide). It shows until the thing it is
 * about has been done once, then stays out of the way.
 *
 * The sentences are fixed here because each must match the website's "Where
 * your entries go" and the privacy policy in meaning. Never add one that has
 * not been checked against how the app works. The guide's note for the first
 * check-in note ("Notes go in the full report only if you choose to include
 * them") is left out for that reason: the report has no such choice yet.
 */
export const PRIVACY_NOTES = {
  firstExport: 'This file isn’t encrypted once it leaves the app. Keep it somewhere safe.',
  firstReport: 'You choose what’s in it. Body check-ins and cycle dates can be left out.',
} as const;

export type PrivacyNoteId = keyof typeof PRIVACY_NOTES;

/**
 * `usePrivacyNote(id)` gives the note to render and `done()`, to call once the
 * export or share has happened.
 */
export function usePrivacyNote(id: PrivacyNoteId): { note: React.ReactNode; done: () => void } {
  const { seen, markSeen } = useSeenOnce(`privacy.${id}`);
  return { note: seen === false ? <PrivacyNote text={PRIVACY_NOTES[id]} /> : null, done: markSeen };
}

function PrivacyNote({ text }: { text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.note}>
      <Text style={styles.text}>{text}</Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  note: { backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14 },
  text: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.ink },
}));
