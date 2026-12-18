import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Svg, { Path, Polygon, Polyline } from 'react-native-svg';

import { deleteQuestion, markQuestionAddressed, updateQuestion } from '@/lib/api/questions';
import type { PrepareQuestion } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

// Edit/delete glyphs, traced from the web app's QuestionCard.tsx — same path
// data, same 24-unit viewBox, same 14px render size and 2 stroke.
function EditIcon() {
  const th = useTheme();
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={th.colors.lineStrong}
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
      <Path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
    </Svg>
  );
}

function DeleteIcon() {
  const th = useTheme();
  return (
    <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={th.colors.lineStrong}
      strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Polyline points="3 6 5 6 21 6" />
      <Path d="M19 6l-1 14H6L5 6" />
      <Path d="M10 11v6M14 11v6" />
      <Path d="M9 6V4h6v2" />
    </Svg>
  );
}

interface Props {
  question: PrepareQuestion;
  onChange: (updated: PrepareQuestion) => void;
  onDelete: (id: string) => void;
  onTogglePriority: (question: PrepareQuestion) => Promise<void>;
  /** Long-press-to-drag handle, passed down by DraggableFlatList's renderItem
   *  (the web version's dnd-kit dragHandleProps equivalent). */
  drag?: () => void;
  isActive?: boolean;
}

function StarIcon({ filled, color }: { filled: boolean; color: string }) {
  return (
    <Svg width={12} height={12} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </Svg>
  );
}

// Ported from the web app's QuestionCard.tsx. Mechanic swap: the drag
// handle uses DraggableFlatList's `drag`/`isActive` render-item callbacks
// (onLongPress={drag}) instead of dnd-kit's pointer-sensor listeners — no
// separate SortableQuestionCard wrapper needed, DraggableFlatList handles
// that role itself.
export default function QuestionCard({ question, onChange, onDelete, onTogglePriority, drag, isActive }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const [editing, setEditing] = useState(false);
  const [editText, setEditText] = useState(question.question_text);
  const [saving, setSaving] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);

  async function handleSaveEdit() {
    if (!editText.trim() || editText.trim() === question.question_text) {
      setEditing(false);
      setEditText(question.question_text);
      return;
    }
    setSaving(true);
    try {
      const updated = await updateQuestion(question, { question_text: editText.trim() });
      onChange(updated);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteQuestion(question);
      onDelete(question.id);
    } finally {
      setDeleting(false);
    }
  }

  async function handleToggleAddressed() {
    const updated = await markQuestionAddressed(question, !question.is_addressed);
    onChange(updated);
  }

  async function handleTogglePriority() {
    setToggling(true);
    try {
      await onTogglePriority(question);
    } finally {
      setToggling(false);
    }
  }

  return (
    <View style={[styles.card, question.is_addressed && styles.cardAddressed, isActive && styles.cardActive]}>
      <View style={styles.row}>
        {drag && (
          <Pressable onLongPress={drag} disabled={isActive} hitSlop={8} style={styles.dragHandle}>
            <Text style={styles.dragHandleText}>⠿</Text>
          </Pressable>
        )}

        <Pressable onPress={handleToggleAddressed} hitSlop={4} style={[styles.checkbox, question.is_addressed ? styles.checkboxChecked : styles.checkboxEmpty]}>
          {question.is_addressed && <Text style={styles.checkmark}>✓</Text>}
        </Pressable>

        <View style={styles.textWrap}>
          {editing ? (
            <TextInput
              value={editText}
              onChangeText={setEditText}
              multiline
              numberOfLines={2}
              autoFocus
              style={styles.editInput}
            />
          ) : (
            <Text style={styles.questionText}>{question.question_text}</Text>
          )}
          {question.is_auto_generated && !editing && <Text style={styles.autoGenText}>Auto-generated</Text>}
        </View>

        {!editing && (
          <View style={styles.actions}>
            <Pressable onPress={() => setEditing(true)} hitSlop={6} style={styles.iconButton}>
              <EditIcon />
            </Pressable>
            <Pressable onPress={() => setShowDelete(v => !v)} hitSlop={6} style={styles.iconButton}>
              <DeleteIcon />
            </Pressable>
          </View>
        )}
      </View>

      {editing && (
        <View style={styles.editActions}>
          <Pressable onPress={handleSaveEdit} disabled={saving} style={[styles.saveButton, saving && styles.saveButtonDisabled]}>
            <Text style={[styles.saveButtonText, saving && styles.saveButtonTextDisabled]}>{saving ? 'Saving…' : 'Save'}</Text>
          </Pressable>
          <Pressable onPress={() => { setEditing(false); setEditText(question.question_text); }} hitSlop={4}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </View>
      )}

      {!editing && (
        <View style={styles.bottomRow}>
          <Pressable onPress={handleTogglePriority} disabled={toggling} style={styles.priorityButton}>
            <StarIcon filled={question.is_priority} color={question.is_priority ? accent.text : th.colors.inkMuted} />
            <Text style={[styles.priorityText, question.is_priority && styles.priorityTextActive]}>
              {question.is_priority ? 'Priority' : 'Make priority'}
            </Text>
          </Pressable>

          {showDelete && (
            <>
              <Pressable onPress={handleDelete} disabled={deleting} hitSlop={4}>
                <Text style={styles.deleteText}>{deleting ? 'Deleting…' : 'Delete'}</Text>
              </Pressable>
              <Pressable onPress={() => setShowDelete(false)} hitSlop={4}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </>
          )}
        </View>
      )}
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: th.colors.line },
  cardAddressed: { opacity: 0.4 },
  cardActive: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  dragHandle: { paddingTop: 2, paddingBottom: 2 },
  dragHandleText: { color: th.colors.inkMuted, fontSize: 16 },
  checkbox: { width: 18, height: 18, borderRadius: INNER_RADIUS.tile, marginTop: 3, alignItems: 'center', justifyContent: 'center' },
  checkboxEmpty: { borderWidth: 1.5, borderColor: th.colors.lineStrong },
  checkboxChecked: { backgroundColor: th.colors.raised },
  checkmark: { color: th.colors.inkMuted, fontSize: 13, fontWeight: '700' },
  textWrap: { flex: 1, minWidth: 0 },
  questionText: { fontSize: 14, color: th.colors.ink, lineHeight: 20 },
  editInput: { backgroundColor: th.colors.ground, borderWidth: 1, borderColor: b.border, borderRadius: RADIUS.field, padding: 8, paddingHorizontal: 10, color: th.colors.ink, fontSize: 14, minHeight: 44, textAlignVertical: 'top' },
  autoGenText: { fontSize: 13, color: th.colors.inkMuted, marginTop: 4 },
  actions: { flexDirection: 'row', gap: 6 },
  iconButton: { padding: 2 },
  editActions: { flexDirection: 'row', gap: 8, marginTop: 8, paddingLeft: 28 },
  saveButton: { paddingVertical: 6, paddingHorizontal: 14, backgroundColor: 'transparent', borderWidth: 1.5, borderColor: th.colors.lineStrong, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center' },
  saveButtonDisabled: { backgroundColor: th.colors.raised, borderColor: th.colors.raised },
  saveButtonText: { fontSize: th.fs(14), fontWeight: '700', color: th.colors.ink },
  saveButtonTextDisabled: { color: th.colors.inkMuted },
  cancelText: { fontSize: 13, color: th.colors.inkMuted },
  bottomRow: { paddingLeft: 28, marginTop: 6, flexDirection: 'row', gap: 12, alignItems: 'center' },
  priorityButton: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priorityText: { fontSize: 13, color: th.colors.inkMuted },
  priorityTextActive: { color: b.text },
  deleteText: { fontSize: 13, color: th.colors.danger, fontWeight: '600' },
}));
