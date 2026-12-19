import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import ScaleChips from '@/components/checkin/scale-chips';
import PrimaryButton from '@/components/shared/primary-button';
import { makeThemeStyles } from '@/lib/accent-styles';
import { DOMAIN_COPY, SLIDER_LABELS } from '@/lib/domains';
import type { DomainValues } from '@/lib/offline/commands';
import type { DomainType } from '@/lib/supabase';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, SPACE, TYPE } from '@/theme/tokens.generated';
import { SupportNowLink } from '@/components/shared/support-now';

/**
 * The "Numbers" check-in: one question per card.
 *
 * The design system's QuestionCard. Each card is the domain, the question,
 * the 1–10 chips opening on the person's own typical value, Next, and a way
 * out. A typical moment is one tap on Next per question.
 *
 * ── What is different from the design system's drawing ─────────────────────
 *
 * There the last question's button is Save. Here the questions are followed
 * by one more step, "Ready to save": the answers as pills (tap one to change
 * it), the optional note, and Save. The slider check-in has a note field, and
 * a check-in that could not take a note would be a lesser one; a last step is
 * also where the low-energy route lands, so stopping early and finishing
 * normally end on the same screen.
 *
 * ── Skipping ───────────────────────────────────────────────────────────────
 *
 * A skipped question saves nothing for that domain. It is not recorded as the
 * typical value: that would be an answer the person did not give. Skipping is
 * never commented on.
 *
 * Answers are held in this component, so they are lost if the app is closed
 * mid-check-in. The design system asks for them to be kept; that needs the
 * draft stored against the check-in and is not done yet.
 */

/** Grounded in the domain and in "right now", never "How do you feel?". */
const QUESTIONS: Record<DomainType, string> = {
  mood: 'How are your spirits right now?',
  energy: 'How much energy do you have right now?',
  anxiety: 'How much tension, worry or unease right now?',
  concentration: 'How easy is it to focus right now?',
  irritability: 'How on edge do you feel right now?',
  social_battery: 'How drained are you by other people right now?',
  sensory_sensitivity: 'How much are noise, light and touch getting to you right now?',
  motivation: 'How much drive do you have right now?',
};

interface NumbersCheckInProps {
  title: string;
  meta: string;
  domains: DomainType[];
  baselines: Partial<Record<DomainType, number>>;
  notes: string;
  onNotesChange: (notes: string) => void;
  saving: boolean;
  saveError: string | null;
  saveLabel: string;
  /** Called with only the domains that were answered. */
  onSave: (values: DomainValues) => void;
}

export default function NumbersCheckIn({
  title, meta, domains, baselines, notes, onNotesChange, saving, saveError, saveLabel, onSave,
}: NumbersCheckInProps) {
  const th = useTheme();
  const styles = useStyles();

  // `domains.length` is the "Ready to save" step.
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<DomainValues>({});
  // The number showing on the current card before Next confirms it.
  const [draft, setDraft] = useState<number | null>(null);

  const typicalFor = (domain: DomainType) => (baselines[domain] == null ? undefined : Math.round(baselines[domain]!));
  // Once the last step has been seen, changing one answer returns to it
  // rather than walking the remaining questions again.
  const [reviewed, setReviewed] = useState(false);
  const goTo = (next: number) => {
    setDraft(null);
    setStep(next);
    if (next >= domains.length) setReviewed(true);
  };
  const onward = (from: number) => goTo(reviewed ? domains.length : from + 1);

  const answered = domains.filter(d => answers[d] != null);

  if (step >= domains.length) {
    return (
      <KeyboardAvoidingView style={styles.root} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.meta}>{meta}</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.question}>Ready to save</Text>
            {answered.length > 0 ? (
              <>
                <Text style={styles.caption}>Tap an answer to change it.</Text>
                <View style={styles.pills}>
                  {domains.map((domain, index) => answers[domain] != null && (
                    <Pressable
                      key={domain}
                      onPress={() => goTo(index)}
                      hitSlop={{ top: 6, bottom: 6 }}
                      accessibilityRole="button"
                      accessibilityLabel={`${DOMAIN_COPY[domain].label}, ${answers[domain]}. Change`}
                      style={({ pressed }) => [styles.pill, pressed && styles.pressedFaint]}>
                      <View style={[styles.dot, { backgroundColor: th.dataColor(domain) }]} />
                      <Text style={styles.pillText}>{DOMAIN_COPY[domain].label} {answers[domain]}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : (
              <Text style={styles.caption}>Nothing answered yet. Answer at least one question to save.</Text>
            )}

            <View style={styles.notesBox}>
              <TextInput
                value={notes}
                onChangeText={text => onNotesChange(text.slice(0, 200))}
                placeholder="Note (optional)"
                placeholderTextColor={th.colors.inkMuted}
                accessibilityLabel="Note, optional"
                multiline
                maxLength={200}
                style={styles.notesInput}
              />
              {notes.length > 0 && <Text style={styles.notesCount}>{notes.length} / 200</Text>}
            </View>

            {saveError && <Text style={styles.saveError}>{saveError}</Text>}

            <PrimaryButton
              large
              label={saveError ? 'Try again' : saveLabel}
              onPress={() => onSave(answers)}
              disabled={answered.length === 0}
              saving={saving}
              accessibilityHint={answered.length === 0 ? 'Answer at least one question to save' : undefined}
            />
            {answered.length < domains.length && (
              <Pressable
                onPress={() => goTo(Math.max(0, domains.findIndex(d => answers[d] == null)))}
                accessibilityRole="button"
                style={({ pressed }) => [styles.textAction, pressed && styles.pressedFaint]}>
                <Text style={styles.textActionLabel}>
                  {answered.length === 0 ? 'Back to the questions' : 'Answer the ones I skipped'}
                </Text>
              </Pressable>
            )}
          </View>
          <View style={styles.foot}>
          <SupportNowLink />
        </View>
      </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const domain = domains[step];
  const typical = typicalFor(domain);
  const value = draft ?? answers[domain] ?? typical ?? 5;
  const label = DOMAIN_COPY[domain].label;
  const anchors = SLIDER_LABELS[domain];

  const next = () => {
    setAnswers({ ...answers, [domain]: value });
    onward(step);
  };
  const skip = () => {
    const rest = { ...answers };
    delete rest[domain];
    setAnswers(rest);
    onward(step);
  };

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>

        <View style={styles.card}>
          <View style={styles.labelRow}>
            <View style={[styles.dot, { backgroundColor: th.dataColor(domain) }]} />
            <Text style={styles.qlabel}>{label} ({step + 1} of {domains.length})</Text>
          </View>
          <Text style={styles.question} accessibilityRole="header">{QUESTIONS[domain]}</Text>

          <ScaleChips
            value={value}
            onChange={setDraft}
            typical={typical}
            low={anchors?.low}
            high={anchors?.high}
            label={label}
          />

          <Text style={styles.caption}>
            {typical != null
              ? `Starts on ${typical}, typical for you. Tap another number to change it.`
              : 'Starts on 5. Tap another number to change it.'}
          </Text>

          <PrimaryButton large label="Next" onPress={next} />
          <View style={styles.exits}>
            {step > 0 ? (
              <Pressable onPress={() => goTo(step - 1)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressedFaint]}>
                <Text style={styles.textActionLabel}>Back</Text>
              </Pressable>
            ) : <View />}
            <Pressable onPress={skip} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressedFaint]}>
              <Text style={styles.textActionLabel}>Skip this one</Text>
            </Pressable>
          </View>
        </View>

        {/* The low-energy route: stop here and save what has been answered. */}
        {step > 0 && step < domains.length - 1 && (
          <Pressable
            onPress={() => goTo(domains.length)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.lowEnergy, pressed && styles.pressedFaint]}>
            <Text style={styles.lowEnergyText}>
              Low on energy? <Text style={styles.lowEnergyLink}>Stop here and save.</Text>
            </Text>
          </Pressable>
        )}
        <View style={styles.foot}>
          <SupportNowLink />
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: SPACE[3], paddingTop: 28, paddingBottom: 48 },
  header: { gap: 2, marginBottom: 16, paddingHorizontal: SPACE[2] },
  title: { fontSize: th.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  meta: { fontSize: th.fs(13), color: th.colors.inkMuted },
  card: {
    backgroundColor: th.colors.surface,
    borderWidth: 1,
    borderColor: th.colors.line,
    borderRadius: RADIUS.card,
    padding: 20,
    gap: 16,
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  qlabel: { fontSize: th.fs(13), lineHeight: th.fs(18), fontWeight: '600', color: th.colors.inkMuted },
  question: {
    fontSize: th.fs(TYPE.question.fontSize), lineHeight: th.fs(TYPE.question.lineHeight),
    fontWeight: '800', letterSpacing: TYPE.question.letterSpacing, color: th.colors.ink,
  },
  caption: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
  exits: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -6 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 8, alignSelf: 'center' },
  textActionLabel: { fontSize: th.fs(15), lineHeight: th.fs(20), fontWeight: '600', color: th.colors.link },
  pressedFaint: { opacity: 0.6 },
  lowEnergy: { minHeight: SIZE.target, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  lowEnergyText: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
  lowEnergyLink: { color: th.colors.link, fontWeight: '600' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap, rowGap: 12 },
  pill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    minHeight: 32, paddingHorizontal: 12,
    borderRadius: RADIUS.pill, borderWidth: 1, borderColor: th.colors.lineStrong,
  },
  pillText: { fontSize: th.fs(13), lineHeight: th.fs(18), fontWeight: '600', color: th.colors.ink, fontVariant: ['tabular-nums'] },
  notesBox: { borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingHorizontal: 14, paddingVertical: 12 },
  notesInput: { color: th.colors.ink, fontSize: th.fs(15), minHeight: 22, textAlignVertical: 'top', padding: 0 },
  notesCount: { fontSize: th.fs(13), color: th.colors.inkMuted, textAlign: 'right', marginTop: 8 },
  foot: { marginTop: 16 },
  saveError: { fontSize: th.fs(13), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', lineHeight: th.fs(19) },
}));
