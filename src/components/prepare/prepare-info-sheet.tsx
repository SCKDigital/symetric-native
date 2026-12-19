import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

// Prepare read top to bottom, in the screen's own order and with its own
// section names, so each step can be found where the sheet says it is. If a
// section on Prepare is renamed, moved or removed, change it here too.
const STEPS = [
  {
    title: 'Your appointment',
    body: 'Add the date and what it’s about. Everything below builds towards it.',
  },
  {
    title: 'What you want to raise',
    body: 'Write questions down as you think of them. Tap one to edit it, move it, mark it a priority or delete it.',
  },
  {
    title: 'Findings to bring',
    body: 'The strongest patterns in the report’s range. Add the ones you want the report to point out.',
  },
  {
    title: 'The report',
    body: 'Change sets the dates (30 days, 90 days, since your last appointment, or your own), how much it includes and your name. Make the report gives you a PDF to send ahead or bring on the day.',
  },
  {
    title: 'After your appointment',
    body: 'Add notes from the visit and mark it as done. Prepare is then clear for the next one.',
  },
];

// The website's sentence ("Where your entries go"), word for word, as the
// Privacy guide asks. The PDF is built on the phone by expo-print and leaves
// only through the share sheet. Change it here, on the website and in the
// privacy policy together, or not at all.
const REPORT_PRIVACY = 'The report is made on your phone, and you decide who gets it. symetric never sends it anywhere on its own.';

// No drag handle: nothing here can be dragged. It closes with Close, a tap on
// the dimmed screen above it, or the Android back button.
export default function PrepareInfoSheet({ isOpen, onClose }: Props) {
  const styles = useStyles();
  return (
    <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} importantForAccessibility="no" />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">How Prepare works</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <View style={styles.list}>
              {STEPS.map((step, i) => (
                <View key={step.title} style={styles.step} accessible accessibilityLabel={`Step ${i + 1}, ${step.title}. ${step.body}`}>
                  <Text style={styles.number}>{i + 1}</Text>
                  <View style={styles.stepText}>
                    <Text style={styles.stepTitle}>{step.title}</Text>
                    <Text style={styles.stepBody}>{step.body}</Text>
                  </View>
                </View>
              ))}
            </View>

            <Text style={styles.footer}>{REPORT_PRIVACY}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: th.scrim },
  sheet: {
    backgroundColor: th.colors.surface,
    borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card,
    paddingTop: 12, paddingHorizontal: 20, maxHeight: '85%',
    boxShadow: th.isLight ? th.shadows.cardLift : undefined,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 },
  title: { flex: 1, fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  pressed: { opacity: 0.6 },
  scroll: { paddingBottom: 48 },
  list: { gap: 20 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'flex-start' },
  number: {
    minWidth: th.fs(18), fontSize: th.fs(15), lineHeight: th.fs(22), fontWeight: '700',
    color: th.colors.inkMuted, fontVariant: ['tabular-nums'],
  },
  stepText: { flex: 1, gap: 2 },
  stepTitle: { fontSize: th.fs(15), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  stepBody: { fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.inkMuted },
  footer: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, marginTop: 24 },
}));
