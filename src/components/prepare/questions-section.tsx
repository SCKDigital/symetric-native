import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import QuestionEditSheet, { QuestionRow } from '@/components/prepare/question-card';
import { useAuth } from '@/contexts/auth-context';
import { createQuestion, fetchQuestionsForAppointment, reorderQuestions } from '@/lib/api/questions';
import { isOnline } from '@/lib/offline/connectivity';
import { trackQuestionAdded, trackQuestionReordered } from '@/lib/analytics';
import type { PrepareQuestion } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';
import { Notice, SkeletonBar } from '@/components/shared/states';

interface Props {
  appointmentId: string;
}

// Prepare's "What you want to raise": the questions as rows in one group,
// priority ones first. Tapping a row opens its edit sheet, which holds
// priority, order, "covered" and delete, so nothing needs a drag or a
// long-press (the brand book's "No gestures required"). Order is kept within
// the two groups the database sorts by (is_priority, then sort_order).
export default function QuestionsSection({ appointmentId }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const [questions, setQuestions] = useState<PrepareQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ lead: string; body: string; retry: boolean } | null>(null);
  const [addText, setAddText] = useState('');
  const [adding, setAdding] = useState(false);
  const [addFailed, setAddFailed] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = await fetchQuestionsForAppointment(appointmentId);
      setQuestions(qs);
    } catch {
      setError(isOnline()
        ? { lead: 'Your questions didn’t load.', body: 'They’re still saved.', retry: true }
        : { lead: 'Unavailable offline.', body: 'These questions haven’t loaded on this phone yet. They will once you’re back online.', retry: false });
    } finally {
      setLoading(false);
    }
  }, [appointmentId]);

  useEffect(() => {
    // See use-history.ts for why this needs the disable comment.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadQuestions();
  }, [loadQuestions]);

  async function handleAdd() {
    if (!user || !addText.trim()) return;
    setAdding(true);
    setAddFailed(false);
    try {
      const q = await createQuestion(user.id, appointmentId, addText.trim(), false, false);
      setQuestions(prev => [...prev, q]);
      setAddText('');
      setShowAdd(false);
      trackQuestionAdded('manual');
    } catch {
      setAddFailed(true);
    } finally {
      setAdding(false);
    }
  }

  // Priority ones first, each group in its saved order.
  const ordered = useMemo(
    () => [...questions.filter(q => q.is_priority), ...questions.filter(q => !q.is_priority)],
    [questions],
  );

  function handleChange(updated: PrepareQuestion) {
    setQuestions(prev => {
      const old = prev.find(q => q.id === updated.id);
      // A question that changes group goes to the end of its new group.
      if (old && old.is_priority !== updated.is_priority) return [...prev.filter(q => q.id !== updated.id), updated];
      return prev.map(q => (q.id === updated.id ? updated : q));
    });
  }

  function handleDelete(id: string) {
    setQuestions(prev => prev.filter(q => q.id !== id));
  }

  async function handleMove(question: PrepareQuestion, direction: -1 | 1) {
    const group = ordered.filter(q => q.is_priority === question.is_priority);
    const i = group.findIndex(q => q.id === question.id);
    const j = i + direction;
    if (i < 0 || j < 0 || j >= group.length) return;
    const next = [...group];
    [next[i], next[j]] = [next[j], next[i]];
    const other = ordered.filter(q => q.is_priority !== question.is_priority);
    setQuestions(question.is_priority ? [...next, ...other] : [...other, ...next]);
    if (user) await reorderQuestions(user.id, next.map(q => q.id), question.is_priority);
    trackQuestionReordered();
  }

  const editing = editingId ? ordered.find(q => q.id === editingId) ?? null : null;
  const editingGroup = editing ? ordered.filter(q => q.is_priority === editing.is_priority) : [];
  const editingIndex = editing ? editingGroup.findIndex(q => q.id === editing.id) : -1;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">What you want to raise</Text>

      {error && (
        <Notice kind="alert" lead={error.lead} body={error.body} actionLabel={error.retry ? 'Try again' : undefined} onAction={loadQuestions} />
      )}

      <View style={styles.group}>
        {loading ? (
          <View style={styles.skeleton} accessibilityLabel="Loading" accessibilityRole="progressbar">
            <SkeletonBar width="80%" />
            <SkeletonBar width="60%" />
          </View>
        ) : (
          <>
            {ordered.length === 0 && !error && (
              <Text style={styles.emptyText}>Nothing yet. Write down anything you want to ask, so it isn’t lost on the day.</Text>
            )}
            {ordered.map((q, i) => (
              <Fragment key={q.id}>
                {i > 0 && <View style={styles.divider} />}
                <QuestionRow question={q} onPress={() => setEditingId(q.id)} />
              </Fragment>
            ))}
          </>
        )}

        {ordered.length > 0 && <View style={styles.divider} />}
        {!showAdd ? (
          <Pressable onPress={() => setShowAdd(true)} accessibilityRole="button" style={({ pressed }) => [styles.addRow, pressed && styles.pressed]}>
            <Text style={styles.addText}>Add a question</Text>
          </Pressable>
        ) : (
          <View style={styles.addBlock}>
            <TextInput
              value={addText}
              onChangeText={setAddText}
              placeholder="Type a question"
              placeholderTextColor={th.colors.inkMuted}
              accessibilityLabel="New question"
              multiline
              numberOfLines={2}
              autoFocus
              style={styles.addInput}
            />
            {addFailed && <Notice kind="alert" lead="That didn’t add." body="What you typed is still here. Try again." />}
            <View style={styles.addActions}>
              <Pressable
                onPress={handleAdd}
                disabled={adding || !addText.trim()}
                accessibilityRole="button"
                style={[styles.addButton, (adding || !addText.trim()) && styles.addButtonDisabled]}>
                <Text style={[styles.addButtonText, (adding || !addText.trim()) && styles.addButtonTextDisabled]}>{adding ? 'Adding…' : 'Add'}</Text>
              </Pressable>
              <Pressable onPress={() => { setShowAdd(false); setAddText(''); setAddFailed(false); }} accessibilityRole="button" style={styles.cancelButton}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {editing && (
        <QuestionEditSheet
          key={editing.id}
          question={editing}
          canMoveUp={editingIndex > 0}
          canMoveDown={editingIndex >= 0 && editingIndex < editingGroup.length - 1}
          onMove={dir => handleMove(editing, dir)}
          onChange={handleChange}
          onDelete={handleDelete}
          onClose={() => setEditingId(null)}
        />
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  section: { marginBottom: 24 },
  sectionLabel: { fontSize: th.fs(TYPE.section.fontSize), lineHeight: th.fs(TYPE.section.lineHeight), fontWeight: '600', color: th.colors.ink, marginBottom: 10 },
  group: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: th.colors.line, marginHorizontal: 16 },
  skeleton: { padding: 16, gap: 10 },
  emptyText: { fontSize: th.fs(TYPE.body.fontSize), lineHeight: th.fs(TYPE.body.lineHeight), color: th.colors.inkMuted, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  pressed: { backgroundColor: th.colors.raised },
  addRow: { minHeight: SIZE.target, justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 16 },
  addText: { fontSize: th.fs(TYPE.button.fontSize), lineHeight: th.fs(TYPE.button.lineHeight), fontWeight: '700', color: th.colors.link },
  addBlock: { padding: 16 },
  addInput: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 10, paddingHorizontal: 12, color: th.colors.ink, fontSize: th.fs(15), minHeight: 52, textAlignVertical: 'top', marginBottom: 10,
  },
  addActions: { flexDirection: 'row', gap: SIZE.gap },
  // Secondary: "Make the report" is Prepare's one primary.
  addButton: { paddingHorizontal: 20, borderWidth: 1.5, borderColor: th.colors.lineStrong, borderRadius: RADIUS.pill, minHeight: SIZE.target, justifyContent: 'center' },
  addButtonDisabled: { backgroundColor: th.colors.raised, borderColor: th.colors.raised },
  addButtonText: { fontSize: th.fs(15), fontWeight: '700', color: th.colors.ink },
  addButtonTextDisabled: { color: th.colors.inkMuted },
  cancelButton: { minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 12 },
  cancelText: { fontSize: th.fs(15), color: th.colors.inkMuted },
}));
