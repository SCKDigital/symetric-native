import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import DraggableFlatList, { type RenderItemParams } from 'react-native-draggable-flatlist';

import QuestionCard from '@/components/prepare/question-card';
import { useAuth } from '@/contexts/auth-context';
import { createQuestion, fetchQuestionsForAppointment, reorderQuestions, updateQuestion } from '@/lib/api/questions';
import { isOnline } from '@/lib/offline/connectivity';
import { trackQuestionAdded, trackQuestionReordered } from '@/lib/analytics';
import type { PrepareQuestion } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface Props {
  appointmentId: string;
}

// Ported from the web app's QuestionsSection.tsx (+ SortableQuestionCard.tsx,
// folded into this file's renderItem since DraggableFlatList already plays
// SortableQuestionCard's wrapper role — no separate component needed).
// Mechanic swap: @dnd-kit's DndContext/SortableContext -> two
// react-native-draggable-flatlist lists (priority/other, matching the web
// app's own two-group split), each scrollEnabled=false since they're
// nested inside prepare.tsx's outer ScrollView. Requires
// GestureHandlerRootView at the app root (added to _layout.tsx).
export default function QuestionsSection({ appointmentId }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const [questions, setQuestions] = useState<PrepareQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [addText, setAddText] = useState('');
  const [adding, setAdding] = useState(false);
  const [showAdd, setShowAdd] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = await fetchQuestionsForAppointment(appointmentId);
      setQuestions(qs);
    } catch {
      setError(isOnline()
        ? 'Questions didn’t load. Check your connection and try again.'
        : 'Unavailable offline. These questions haven’t loaded on this phone yet; they will once you’re back online.');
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
    try {
      const q = await createQuestion(user.id, appointmentId, addText.trim(), false, false);
      setQuestions(prev => [...prev, q]);
      setAddText('');
      setShowAdd(false);
      trackQuestionAdded('manual');
    } finally {
      setAdding(false);
    }
  }

  async function handleTogglePriority(question: PrepareQuestion) {
    const updated = await updateQuestion(question, { is_priority: !question.is_priority });
    setQuestions(prev => prev.map(q => (q.id === updated.id ? updated : q)));
  }

  function handleChange(updated: PrepareQuestion) {
    setQuestions(prev => prev.map(q => (q.id === updated.id ? updated : q)));
  }

  function handleDelete(id: string) {
    setQuestions(prev => prev.filter(q => q.id !== id));
  }

  async function handleDragEnd(reordered: PrepareQuestion[], isPriority: boolean) {
    setQuestions(prev => {
      const otherGroup = isPriority ? prev.filter(q => !q.is_priority) : prev.filter(q => q.is_priority);
      return isPriority ? [...reordered, ...otherGroup] : [...otherGroup, ...reordered];
    });
    if (user) await reorderQuestions(user.id, reordered.map(q => q.id), isPriority);
    trackQuestionReordered();
  }

  const priority = useMemo(() => questions.filter(q => q.is_priority), [questions]);
  const other = useMemo(() => questions.filter(q => !q.is_priority), [questions]);

  const renderQuestion = ({ item, drag, isActive }: RenderItemParams<PrepareQuestion>) => (
    <QuestionCard question={item} onChange={handleChange} onDelete={handleDelete} onTogglePriority={handleTogglePriority} drag={drag} isActive={isActive} />
  );

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionLabel}>Questions</Text>
        <Text style={styles.countText}>{loading ? '…' : `${questions.length} question${questions.length === 1 ? '' : 's'}`}</Text>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable onPress={loadQuestions} hitSlop={4}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </View>
      )}

      {loading ? (
        <View style={styles.skeleton}>
          {[80, 60, 70].map((w, i) => (
            <View key={i} style={[styles.skeletonLine, { width: `${w}%` }]} />
          ))}
        </View>
      ) : (
        <>
          {questions.length === 0 && <Text style={styles.emptyText}>No questions yet. Add your own below.</Text>}

          {priority.length > 0 && (
            <View>
              <Text style={styles.groupLabelPriority}>Priority</Text>
              <DraggableFlatList
                data={priority}
                keyExtractor={q => q.id}
                renderItem={renderQuestion}
                onDragEnd={({ data }) => handleDragEnd(data, true)}
                scrollEnabled={false}
                activationDistance={10}
              />
            </View>
          )}

          {other.length > 0 && (
            <View>
              {priority.length > 0 && <Text style={styles.groupLabel}>Other</Text>}
              <DraggableFlatList
                data={other}
                keyExtractor={q => q.id}
                renderItem={renderQuestion}
                onDragEnd={({ data }) => handleDragEnd(data, false)}
                scrollEnabled={false}
                activationDistance={10}
              />
            </View>
          )}
        </>
      )}

      <View style={styles.addBlock}>
        {!showAdd ? (
          <Pressable onPress={() => setShowAdd(true)} hitSlop={4}>
            <Text style={styles.addText}>+ Add question</Text>
          </Pressable>
        ) : (
          <View>
            <TextInput
              value={addText}
              onChangeText={setAddText}
              placeholder="Type a question…"
              placeholderTextColor={th.colors.inkMuted}
              multiline
              numberOfLines={2}
              autoFocus
              style={styles.addInput}
            />
            <View style={styles.addActions}>
              <Pressable onPress={handleAdd} disabled={adding || !addText.trim()} style={[styles.addButton, (adding || !addText.trim()) && styles.addButtonDisabled]}>
                <Text style={[styles.addButtonText, (adding || !addText.trim()) && styles.addButtonTextDisabled]}>{adding ? 'Adding…' : 'Add'}</Text>
              </Pressable>
              <Pressable onPress={() => { setShowAdd(false); setAddText(''); }} hitSlop={4}>
                <Text style={styles.cancelText}>Cancel</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 20, marginBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  sectionLabel: { fontSize: 16, fontWeight: '600', color: th.colors.ink },
  countText: { fontSize: 12, color: th.colors.inkMuted },
  errorBanner: { marginBottom: 12, padding: 10, paddingHorizontal: 12, backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.danger, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  errorText: { fontSize: 13, color: th.colors.danger, flex: 1 },
  retryText: { fontSize: 13, fontWeight: '600', color: th.colors.danger },
  skeleton: { paddingVertical: 8 },
  skeletonLine: { height: 14, backgroundColor: th.colors.raised, borderRadius: 4, marginBottom: 10, opacity: 0.6 },
  emptyText: { fontSize: 14, fontWeight: '500', color: th.colors.inkMuted, paddingVertical: 12 },
  groupLabelPriority: { fontSize: 12.5, fontWeight: '600', color: b.text, marginTop: 8 },
  groupLabel: { fontSize: 12.5, fontWeight: '600', color: th.colors.inkMuted, marginTop: 12 },
  addBlock: { marginTop: 12 },
  addText: { fontSize: 13, fontWeight: '500', color: b.text },
  addInput: { backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, padding: 10, paddingHorizontal: 12, color: th.colors.ink, fontSize: 14, minHeight: 52, textAlignVertical: 'top' },
  addActions: { flexDirection: 'row', gap: 8, marginTop: 8 },
  addButton: { paddingVertical: 7, paddingHorizontal: 16, backgroundColor: b.fill, borderRadius: RADIUS.pill, minHeight: SIZE.target, justifyContent: 'center' },
  addButtonDisabled: { backgroundColor: th.colors.raised },
  addButtonText: { fontSize: 13, fontWeight: '500', color: b.onFill },
  addButtonTextDisabled: { color: th.colors.inkMuted },
  cancelText: { fontSize: 13, color: th.colors.inkMuted, paddingVertical: 7, paddingHorizontal: 14 },
}));
