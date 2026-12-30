import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { MyPeople } from '@/components/shared/my-people';
import { makeThemeStyles } from '@/lib/accent-styles';
import { NOT_A_CRISIS_SERVICE, OUTSIDE_AUSTRALIA, SUPPORT_LINES, type SupportLine } from '@/lib/support-lines';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * "Get support now": a short list of people who can help right now, one tap to
 * call. The design system's SupportNow component and Support guide.
 *
 * It is always in the same places (Settings, the foot of every check-in, the
 * "Logged" screen) and it never opens, pulses or changes because of a score,
 * a note or a pattern. Nothing in this file reads what the person entered.
 * It looks like every other screen: no red, no alarm icon.
 *
 * Her own contacts, "People I can call", sit above the helplines
 * (components/shared/my-people.tsx). They are kept only on this phone.
 */

function call(line: SupportLine) {
  // Opens the phone's dialler with the number filled in. Nothing is dialled
  // until the person presses call there. On a device that cannot make calls
  // this does nothing, and the number is on screen to read.
  Linking.openURL(`tel:${line.dial}`).catch(() => {});
}

export function SupportNowSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const styles = useStyles();
  const paddingTop = useModalTopPadding(28);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">Get support now</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
          <Text style={styles.lead}>{NOT_A_CRISIS_SERVICE}</Text>

          <MyPeople />

          <Text style={styles.groupHeading} accessibilityRole="header">Helplines</Text>
          <View style={styles.list}>
            {SUPPORT_LINES.map((line, index) => (
              <Pressable
                key={line.dial}
                onPress={() => call(line)}
                accessibilityRole="button"
                accessibilityLabel={`Call ${line.name}, ${line.number}. ${line.about}`}
                style={({ pressed }) => [styles.row, index > 0 && styles.rowDivided, pressed && styles.pressed]}>
                <View style={styles.rowText}>
                  {/* Two pieces in a wrapping row, so a long name moves the number to
                      the next line whole and never splits it. */}
                  <View style={styles.rowHead}>
                    <Text style={styles.rowName}>{line.name}</Text>
                    <Text style={[styles.rowName, styles.rowNumber]}>{line.number}</Text>
                  </View>
                  <Text style={styles.rowAbout}>{line.about}</Text>
                </View>
                <Text style={styles.rowCall}>Call</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.foot}>{OUTSIDE_AUSTRALIA}</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** The quiet text link that opens the sheet. Holds its own open state, so a
 *  screen only has to place it. */
export function SupportNowLink() {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
        <Text style={styles.linkText}>Get support now</Text>
      </Pressable>
      {open && <SupportNowSheet visible onClose={() => setOpen(false)} />}
    </>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: 20, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  title: { fontSize: th.fs(26), fontWeight: '700', color: th.colors.ink, letterSpacing: -0.2 },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  lead: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted, marginBottom: 20 },
  groupHeading: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink, marginBottom: 8 },
  list: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, paddingHorizontal: 16 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowDivided: { borderTopWidth: 1, borderTopColor: th.colors.line },
  rowText: { flex: 1, gap: 2 },
  rowHead: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  rowName: { fontSize: th.fs(16), lineHeight: th.fs(22), fontWeight: '700', color: th.colors.ink },
  rowNumber: { fontVariant: ['tabular-nums'] },
  rowAbout: { fontSize: th.fs(13.5), lineHeight: th.fs(19), color: th.colors.inkMuted },
  rowCall: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  foot: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted, marginTop: 16 },
  link: { minHeight: SIZE.target, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  linkText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.inkMuted, textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
}));
