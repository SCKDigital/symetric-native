import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { ChevronRightIcon } from '@/components/shared/chevrons';
import { ChoiceChip } from '@/components/shared/choice-chip';
import { Notice } from '@/components/shared/states';
import { SheetButton, SheetShell } from '@/components/settings/settings-primitives';
import { deleteQuestion, updateQuestion } from '@/lib/api/questions';
import type { PrepareQuestion } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';

/**
 * One question as a row in Prepare's "What you want to raise" group. The
 * whole row is the button: tapping it opens the edit sheet, where priority,
 * order, "covered" and delete live. Nothing on the row itself needs a drag,
 * a long-press or a small icon.
 */
export function QuestionRow({ question, onPress }: { question: PrepareQuestion; onPress: () => void }) {
  const styles = useStyles();
  const notes = [question.is_priority ? 'Priority' : null, question.is_addressed ? 'Covered' : null].filter(Boolean).join(', ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint="Opens this question to edit, reorder or delete it"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <Text style={[styles.questionText, question.is_addressed && styles.questionTextDone]}>{question.question_text}</Text>
        {notes ? <Text style={styles.rowNote}>{notes}</Text> : null}
      </View>
      <ChevronRightIcon size={12} />
    </Pressable>
  );
}

interface SheetProps {
  question: PrepareQuestion;
  /** Its place among the questions it can swap with. */
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMove: (direction: -1 | 1) => void;
  onChange: (updated: PrepareQuestion) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

/**
 * Everything she can do to one question, in one place. Moving it happens at
 * once (she can see the list behind the sheet change); the wording, priority
 * and "covered" are saved together.
 */
export default function QuestionEditSheet({ question, canMoveUp, canMoveDown, onMove, onChange, onDelete, onClose }: SheetProps) {
  const th = useTheme();
  const styles = useStyles();
  const [text, setText] = useState(question.question_text);
  const [priority, setPriority] = useState(question.is_priority);
  const [addressed, setAddressed] = useState(question.is_addressed);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function handleSave() {
    const trimmed = text.trim();
    const updates: Partial<PrepareQuestion> = {};
    if (trimmed && trimmed !== question.question_text) updates.question_text = trimmed;
    if (priority !== question.is_priority) updates.is_priority = priority;
    if (addressed !== question.is_addressed) updates.is_addressed = addressed;
    if (Object.keys(updates).length === 0) { onClose(); return; }
    setSaving(true);
    setFailed(null);
    try {
      onChange(await updateQuestion(question, updates));
      onClose();
    } catch {
      setFailed('That didn’t save.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setFailed(null);
    try {
      await deleteQuestion(question);
      onDelete(question.id);
      onClose();
    } catch {
      setFailed('That didn’t delete.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <SheetShell title="Edit question" onClose={onClose}>
      <TextInput
        value={text}
        onChangeText={setText}
        multiline
        numberOfLines={3}
        accessibilityLabel="Question"
        placeholderTextColor={th.colors.inkMuted}
        style={styles.input}
      />

      <View style={styles.chipRow}>
        <ChoiceChip label="Priority" selected={priority} onPress={() => setPriority(v => !v)} />
        <ChoiceChip label="Covered at the appointment" selected={addressed} onPress={() => setAddressed(v => !v)} />
      </View>

      {(canMoveUp || canMoveDown) && (
        <View style={styles.moveRow}>
          <Pressable onPress={() => onMove(-1)} disabled={!canMoveUp} accessibilityRole="button" hitSlop={4} style={styles.textAction}>
            <Text style={[styles.textActionLabel, !canMoveUp && styles.textActionOff]}>Move up</Text>
          </Pressable>
          <Pressable onPress={() => onMove(1)} disabled={!canMoveDown} accessibilityRole="button" hitSlop={4} style={styles.textAction}>
            <Text style={[styles.textActionLabel, !canMoveDown && styles.textActionOff]}>Move down</Text>
          </Pressable>
        </View>
      )}

      {failed && <Notice kind="alert" lead={failed} body="Your question is still here. Try again." />}

      <SheetButton label={saving ? 'Saving…' : 'Save'} onPress={handleSave} disabled={saving || !text.trim()} />

      {!confirmDelete ? (
        <Pressable onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={styles.deleteAction}>
          <Text style={styles.deleteText}>Delete question</Text>
        </Pressable>
      ) : (
        <View style={styles.confirmRow}>
          <Text style={styles.confirmText}>Delete this question?</Text>
          <Pressable onPress={handleDelete} disabled={deleting} accessibilityRole="button" style={styles.textAction}>
            <Text style={styles.deleteText}>{deleting ? 'Deleting…' : 'Yes, delete'}</Text>
          </Pressable>
          <Pressable onPress={() => setConfirmDelete(false)} accessibilityRole="button" style={styles.textAction}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      )}
    </SheetShell>
  );
}

const useStyles = makeThemeStyles(th => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.target, paddingVertical: 14, paddingHorizontal: 16 },
  pressed: { backgroundColor: th.colors.raised },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  questionText: { fontSize: th.fs(TYPE.body.fontSize), lineHeight: th.fs(TYPE.body.lineHeight), color: th.colors.ink },
  questionTextDone: { color: th.colors.inkMuted },
  rowNote: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },

  input: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 12, paddingHorizontal: 14, color: th.colors.ink, fontSize: th.fs(15), minHeight: 72, textAlignVertical: 'top', marginTop: 8,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap, marginTop: 16 },
  moveRow: { flexDirection: 'row', gap: 20, marginTop: 8 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center' },
  textActionLabel: { fontSize: th.fs(TYPE.button.fontSize), fontWeight: '700', color: th.colors.link },
  textActionOff: { color: th.colors.inkMuted },
  deleteAction: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'center', marginTop: 8 },
  deleteText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.danger },
  confirmRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 8 },
  confirmText: { fontSize: th.fs(14), color: th.colors.inkMuted },
  cancelText: { fontSize: th.fs(15), color: th.colors.inkMuted },
}));
