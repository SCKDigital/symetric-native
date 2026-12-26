import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';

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
 * the 0–10 chips opening on the person's own typical value, Next, and a way
 * out. A typical moment is one tap on Next per question.
 *
 * QuestionCards below is the card flow itself and knows nothing about mind
 * or body: it is fed a list of questions. The mind check-in (the default
 * export) and both body check-ins use it, so the three cannot drift apart.
 * Body once had its own Numbers layout, ten chips per symptom down one long
 * screen; brand-decisions.md ("Check-in") turned that down in favour of this.
 *
 * ── What is different from the design system's drawing ─────────────────────
 *
 * There the last question's button is Save. Here the questions are followed
 * by one more step, "Ready to save": the answers as pills (tap one to change
 * it), the optional note, and Save. The slider check-in has a note field, and
 * a check-in that could not take a note would be a lesser one; a last step is
 * also where the low-energy route lands, so stopping early and finishing
 * normally end on the same screen. The body check-in puts its events
 * and day choice on that step too (`summaryExtra`); where it hurt is a card
 * of its own after the pain questions (`followUp`).
 *
 * ── Skipping ───────────────────────────────────────────────────────────────
 *
 * A skipped question saves nothing for that domain. It is not recorded as the
 * typical value: that would be an answer the person did not give. Skipping is
 * never commented on.
 *
 * Answers live with the caller (`answers` / `onAnswer`). The mind check-in
 * holds them in state, so they are lost if the app is closed mid-check-in;
 * the design system asks for them to be kept, which needs a draft stored
 * against the check-in and is not done yet. The body check-in already keeps
 * a draft, and every answered card goes into it.
 */

export interface CardQuestion {
  key: string;
  /** Short name: the small label above the question, and the answered pill. */
  label: string;
  /** The question in words. Without one, the label is the card's heading and `hint` sits under it. */
  question?: string;
  hint?: string;
  low?: string | null;
  high?: string;
  /** The measurement's data colour, the dot beside its name. */
  color: string;
  /** The person's typical value: where the card opens, marked under its chip. */
  typical?: number;
  /** An extra line under the chips. */
  note?: string;
  /** Always asked: stopping early still comes here before "Ready to save". */
  required?: boolean;
  /** The scale runs 0 to 10. Mind and body both pass it. */
  zero?: boolean;
}

interface QuestionCardsProps {
  /** Above the card on every step: the title, and whatever else belongs there. */
  header: ReactNode;
  /** Under the header on the first question only, e.g. a sentence that should
   *  be read once rather than above every card. */
  aboveFirstCard?: ReactNode;
  questions: CardQuestion[];
  answers: Partial<Record<string, number>>;
  /** A value when Next confirms one; null when the question is skipped. */
  onAnswer: (key: string, value: number | null) => void;
  /** Where to open. Past the last question opens on "Ready to save". */
  initialStep?: number;
  /** Named in the small label for a question with no wording of its own: "Body (2 of 7)". */
  groupLabel?: string;
  /** Extra controls on a question's card, given the number showing on it. */
  renderExtra?: (key: string, value: number) => ReactNode;
  /** One extra card that is not a rating, shown straight after `afterKey` is
   *  answered or skipped, when `when` says so. Body uses it for "Where was
   *  it?", asked while the pain is still in mind rather than at the end. */
  followUp?: {
    afterKey: string;
    when: (answers: Partial<Record<string, number>>) => boolean;
    /** The small label above the title. */
    label: string;
    title: string;
    content: ReactNode;
  };
  /** On "Ready to save", between the answers and the note. As a function it
   *  is handed a way back to the follow-up card. */
  summaryExtra?: ReactNode | ((api: { openFollowUp: () => void }) => ReactNode);
  /** Omit onNotesChange for a check-in that takes no note. */
  notes?: string;
  onNotesChange?: (notes: string) => void;
  notesMax?: number;
  notesPlaceholder?: string;
  /** A line above Save, e.g. that the entry was kept on the phone. */
  status?: string;
  /** Whether Save is allowed. Defaults to "at least one question answered"; body
   *  also allows a day of events or a note alone, the thing most worth
   *  recording on the worst days. */
  canSave?: boolean;
  /** Read out on a disabled Save when canSave says why; the default speaks of
   *  answering a question. */
  cannotSaveHint?: string;
  saving: boolean;
  saveError: string | null;
  saveLabel: string;
  onSave: () => void;
  contentStyle?: StyleProp<ViewStyle>;
  /** False inside a Modal that already handles the keyboard (ModalKeyboardView). */
  avoidKeyboard?: boolean;
}

export function QuestionCards({
  header, aboveFirstCard, questions, answers, onAnswer, initialStep = 0, groupLabel, renderExtra, followUp, summaryExtra,
  notes = '', onNotesChange, notesMax = 200, notesPlaceholder = 'Note (optional)', status, canSave: canSaveProp, cannotSaveHint,
  saving, saveError, saveLabel, onSave, contentStyle, avoidKeyboard = true,
}: QuestionCardsProps) {
  const th = useTheme();
  const styles = useStyles();

  // `questions.length` is the "Ready to save" step.
  const [step, setStep] = useState(Math.min(initialStep, questions.length));
  // The number showing on the current card before Next confirms it.
  const [draft, setDraft] = useState<number | null>(null);

  // Once the last step has been seen, changing one answer returns to it
  // rather than walking the remaining questions again.
  const [reviewed, setReviewed] = useState(initialStep >= questions.length);
  // On the follow-up card that belongs to the current step's question.
  const [onFollowUp, setOnFollowUp] = useState(false);
  const goTo = (next: number) => {
    setDraft(null);
    setOnFollowUp(false);
    setStep(next);
    if (next >= questions.length) setReviewed(true);
  };
  const onward = (from: number) => goTo(reviewed ? questions.length : from + 1);
  const openFollowUp = () => {
    const at = followUp ? questions.findIndex(cq => cq.key === followUp.afterKey) : -1;
    if (at < 0) return;
    setDraft(null);
    setStep(at);
    setOnFollowUp(true);
  };

  const answered = questions.filter(q => answers[q.key] != null);
  const canSave = canSaveProp ?? answered.length > 0;
  // Inside a Modal the keyboard is already handled, and iOS needs the
  // ScrollView to adjust its own insets instead (see ModalKeyboardView).
  const scrollKeyboardProps = avoidKeyboard ? {} : { automaticallyAdjustKeyboardInsets: true };

  if (step >= questions.length) {
    const summary = (
      <ScrollView contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled" {...scrollKeyboardProps}>
        {header}

        <View style={styles.card}>
          <Text style={styles.question}>Ready to save</Text>
          {answered.length > 0 ? (
            <>
              <Text style={styles.caption}>Tap an answer to change it.</Text>
              <View style={styles.pills}>
                {questions.map((q, index) => answers[q.key] != null && (
                  <Pressable
                    key={q.key}
                    onPress={() => goTo(index)}
                    hitSlop={{ top: 6, bottom: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel={`${q.label}, ${answers[q.key]}. Change`}
                    style={({ pressed }) => [styles.pill, pressed && styles.pressedFaint]}>
                    <View style={[styles.dot, { backgroundColor: q.color }]} />
                    <Text style={styles.pillText}>{q.label} {answers[q.key]}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <Text style={styles.caption}>{canSave ? 'No questions answered. What you add below is still saved.' : 'Nothing answered yet. Answer at least one question to save.'}</Text>
          )}

          {typeof summaryExtra === 'function' ? summaryExtra({ openFollowUp }) : summaryExtra}

          {onNotesChange && (
            <View style={styles.notesBox}>
              <TextInput
                value={notes}
                onChangeText={text => onNotesChange(text.slice(0, notesMax))}
                placeholder={notesPlaceholder}
                placeholderTextColor={th.colors.inkMuted}
                accessibilityLabel="Note, optional"
                multiline
                maxLength={notesMax}
                style={styles.notesInput}
              />
              {notes.length > 0 && <Text style={styles.notesCount}>{notes.length} / {notesMax}</Text>}
            </View>
          )}

          {saveError && <Text style={styles.saveError}>{saveError}</Text>}
          {status && <Text style={styles.caption}>{status}</Text>}

          <PrimaryButton
            large
            label={saveError ? 'Try again' : saveLabel}
            onPress={onSave}
            disabled={!canSave}
            saving={saving}
            accessibilityHint={canSave ? undefined : cannotSaveHint ?? 'Answer at least one question to save'}
          />
          {answered.length < questions.length && (
            <Pressable
              onPress={() => goTo(Math.max(0, questions.findIndex(q => answers[q.key] == null)))}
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
    );
    return avoidKeyboard
      ? <KeyboardAvoidingView style={styles.root} behavior="padding">{summary}</KeyboardAvoidingView>
      : <View style={styles.root}>{summary}</View>;
  }

  const q = questions[step];
  const typical = q.typical == null ? undefined : Math.round(q.typical);
  const value = draft ?? answers[q.key] ?? typical ?? 5;
  const counter = `(${step + 1} of ${questions.length})`;

  // After this question: its follow-up card if it has one and it applies,
  // otherwise the next question. `after` is the answers as they now stand,
  // since the caller's own copy has not caught up yet.
  const leave = (after: Partial<Record<string, number>>) => {
    if (followUp && q.key === followUp.afterKey && followUp.when(after)) {
      setDraft(null);
      setOnFollowUp(true);
    } else {
      onward(step);
    }
  };
  const next = () => {
    onAnswer(q.key, value);
    leave({ ...answers, [q.key]: value });
  };
  const skip = () => {
    onAnswer(q.key, null);
    const { [q.key]: _skipped, ...rest } = answers;
    leave(rest);
  };

  if (onFollowUp && followUp) {
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled" {...scrollKeyboardProps}>
          {header}
          <View style={styles.card}>
            <View style={styles.labelRow}>
              <View style={[styles.dot, { backgroundColor: q.color }]} />
              <Text style={styles.qlabel}>{followUp.label}</Text>
            </View>
            <Text style={styles.question} accessibilityRole="header">{followUp.title}</Text>
            {followUp.content}
            {/* Next with nothing chosen is the way to skip it. */}
            <PrimaryButton large label="Next" onPress={() => onward(step)} />
            <View style={styles.exits}>
              <Pressable onPress={() => setOnFollowUp(false)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressedFaint]}>
                <Text style={styles.textActionLabel}>Back</Text>
              </Pressable>
              <View />
            </View>
          </View>
          <View style={styles.foot}>
            <SupportNowLink />
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={[styles.content, contentStyle]} {...scrollKeyboardProps}>
        {header}
        {step === 0 && aboveFirstCard}

        <View style={styles.card}>
          <View style={styles.labelRow}>
            <View style={[styles.dot, { backgroundColor: q.color }]} />
            <Text style={styles.qlabel}>{q.question || !groupLabel ? q.label : groupLabel} {counter}</Text>
          </View>
          {q.question ? (
            <Text style={styles.question} accessibilityRole="header">{q.question}</Text>
          ) : (
            <View style={styles.headingBlock}>
              <Text style={styles.question} accessibilityRole="header">{q.label}</Text>
              {q.hint && <Text style={styles.hint}>{q.hint}</Text>}
            </View>
          )}

          <ScaleChips
            value={value}
            onChange={setDraft}
            typical={typical}
            low={q.low}
            high={q.high}
            label={q.label}
            zero={q.zero}
          />

          <Text style={styles.caption}>
            {typical != null
              ? `Starts on ${typical}, typical for you. Tap another number to change it.`
              : 'Starts on 5. Tap another number to change it.'}
          </Text>
          {q.note && <Text style={styles.caption}>{q.note}</Text>}

          {renderExtra?.(q.key, value)}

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
        {/* Offered only when there is something to save: an earlier answer, or a
            number tapped on this card. Otherwise it led to a save step with
            nothing in it. */}
        {step > 0 && step < questions.length - 1 && (answered.length > 0 || draft != null) && (
          <Pressable
            onPress={() => {
              // A question that is always asked (body's End of day exhaustion)
              // still comes first, so every saved evening has its one answer.
              // A number tapped on this card is an answer, even though Next
              // was never pressed: without this, tapping one and stopping
              // dropped it, and stopping on the first tapped card arrived at
              // "Nothing answered yet". A card left on its starting number is
              // not counted: nobody chose that.
              if (draft != null) onAnswer(q.key, draft);
              const mustAsk = questions.findIndex((cq, i) => i > step && cq.required && answers[cq.key] == null);
              goTo(mustAsk >= 0 ? mustAsk : questions.length);
            }}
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

/** Grounded in the domain and in "right now", never "How do you feel?".
 *  Exported for the bonus check-in on Today, which asks the same questions. */
export const QUESTIONS: Record<DomainType, string> = {
  mood: 'How’s your mood right now?',
  energy: 'How much energy do you have right now?',
  anxiety: 'How anxious do you feel right now?',
  concentration: 'How easy is it to focus right now?',
  irritability: 'How on edge do you feel right now?',
  social_battery: 'How much do you have left for other people right now?',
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
  /** How many questions have an answer, each time that changes. */
  onAnsweredChange?: (count: number) => void;
}

/** The mind check-in in Numbers style. */
export default function NumbersCheckIn({
  title, meta, domains, baselines, notes, onNotesChange, saving, saveError, saveLabel, onSave, onAnsweredChange,
}: NumbersCheckInProps) {
  const th = useTheme();
  const styles = useStyles();
  const [answers, setAnswers] = useState<DomainValues>({});
  const answeredCount = Object.keys(answers).length;
  useEffect(() => { onAnsweredChange?.(answeredCount); }, [answeredCount, onAnsweredChange]);

  const questions: CardQuestion[] = domains.map(domain => ({
    key: domain,
    label: DOMAIN_COPY[domain].label,
    question: QUESTIONS[domain],
    low: SLIDER_LABELS[domain]?.low,
    high: SLIDER_LABELS[domain]?.high,
    color: th.dataColor(domain),
    typical: baselines[domain],
    zero: true,
  }));

  const onAnswer = (key: string, value: number | null) => {
    setAnswers(prev => {
      const next = { ...prev };
      if (value == null) delete next[key as DomainType];
      else next[key as DomainType] = value;
      return next;
    });
  };

  return (
    <QuestionCards
      header={(
        <View style={styles.header}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{meta}</Text>
        </View>
      )}
      questions={questions}
      answers={answers}
      onAnswer={onAnswer}
      notes={notes}
      onNotesChange={onNotesChange}
      saving={saving}
      saveError={saveError}
      saveLabel={saveLabel}
      onSave={() => onSave(answers)}
    />
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  // The screen's 20px gutter, so the card's edge lines up with the title
  // above it (design system: "cards sit on it").
  content: { paddingHorizontal: SPACE[5], paddingTop: 8, paddingBottom: 48 },
  header: { gap: 2, marginBottom: 16 },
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
  headingBlock: { gap: 6 },
  hint: { fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.ink },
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
