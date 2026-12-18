import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { CheckIcon } from '@/components/marker-icons';
import { ModalKeyboardView } from '@/components/shared/modal-keyboard-view';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { addDays, dateToString, parseDateString, todayDateString } from '@/lib/date-utils';
import type { Appointment, AppointmentFocusCategory } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface Props {
  appointment: Appointment | null;
  onSave: (date: string, focusAreas: string[], focusCategories: AppointmentFocusCategory[]) => Promise<void>;
  onClose: () => void;
}

function CategoryBubble({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const styles = useStyles();
  const accent = useAccent();
  return (
    <Pressable onPress={onPress} style={[styles.bubble, active && styles.bubbleActive]}>
      {active && <CheckIcon size={12} color={accent.text} />}
      <Text style={[styles.bubbleText, active && styles.bubbleTextActive]}>{label}</Text>
    </Pressable>
  );
}

// Ported from the web app's AppointmentModal.tsx. Mechanic swaps: the date
// field uses @react-native-community/datetimepicker instead of
// <input type="date">, and the sheet is a bottom-anchored RN Modal instead
// of a fixed-position overlay div. The web version resets its form fields
// via an effect keyed on a `visible` prop toggling on an always-mounted
// component; here the parent conditionally mounts this component instead
// (matching MarkerModal's `{showModal && <MarkerModal .../>}` convention
// elsewhere in this app), so the form state's useState initializers just
// read the initial props directly and no reset effect is needed.
export default function AppointmentModal({ appointment, onSave, onClose }: Props) {
  const th = useTheme();
  const styles = useStyles();
  // today() reads the clock, so it's captured once via a lazy initializer
  // rather than called directly in the render body (react-hooks/purity).
  const [today] = useState(() => todayDateString());
  const [date, setDate] = useState(() => appointment?.appointment_date ?? addDays(today, 7));
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [focusAreasText, setFocusAreasText] = useState(() => appointment?.focus_areas?.join(', ') ?? '');
  const [focusCategories, setFocusCategories] = useState<AppointmentFocusCategory[]>(() => (appointment?.focus_categories?.length ? appointment.focus_categories : ['mind']));
  const [saving, setSaving] = useState(false);

  function toggleCategory(category: AppointmentFocusCategory) {
    setFocusCategories(prev => {
      if (prev.includes(category)) {
        if (prev.length === 1) return prev;
        return prev.filter(c => c !== category);
      }
      return [...prev, category];
    });
  }

  async function handleSave() {
    if (!date) return;
    setSaving(true);
    try {
      const focusAreas = focusAreasText.split(',').map(s => s.trim()).filter(Boolean);
      await onSave(date, focusAreas, focusCategories);
    } catch (err) {
      console.error('[AppointmentModal] save failed:', err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <ModalKeyboardView>
        <Pressable style={styles.overlay} onPress={onClose}>
          <Pressable style={styles.sheet} onPress={e => e.stopPropagation()}>
            <View style={styles.handle} />
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <View style={styles.header}>
                <Text style={styles.title}>{appointment ? 'Edit appointment' : 'Set appointment'}</Text>
                <Pressable onPress={onClose} hitSlop={8}>
                  <Text style={styles.closeText}>✕</Text>
                </Pressable>
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Date</Text>
                <Pressable onPress={() => setShowDatePicker(true)} style={styles.dateInput}>
                  <Text style={styles.dateInputText}>{date}</Text>
                </Pressable>
                {showDatePicker && (
                  <PlatformPicker
                    style={styles.pickerWrap}
                    mode="date"
                    value={parseDateString(date)}
                    minimumDate={parseDateString(today)}
                    onPick={selected => setDate(dateToString(selected))}
                    onClose={() => setShowDatePicker(false)}
                  />
                )}
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>What&rsquo;s this appointment about?</Text>
                <View style={styles.bubbleRow}>
                  <CategoryBubble label="Mind" active={focusCategories.includes('mind')} onPress={() => toggleCategory('mind')} />
                  <CategoryBubble label="Body" active={focusCategories.includes('body')} onPress={() => toggleCategory('body')} />
                </View>
              </View>

              <View style={styles.field}>
                <View style={styles.focusLabelRow}>
                  <Text style={styles.fieldLabel}>Focus areas</Text>
                  <Text style={styles.optionalText}>optional</Text>
                </View>
                <Text style={styles.hint}>Separate with commas, e.g. &ldquo;Sleep patterns, Concentration&rdquo;</Text>
                <TextInput
                  value={focusAreasText}
                  onChangeText={setFocusAreasText}
                  placeholder="What do you want to focus on?"
                  placeholderTextColor={th.colors.inkMuted}
                  multiline
                  numberOfLines={2}
                  style={styles.textArea}
                />
              </View>

              <View style={styles.actionRow}>
                <Pressable onPress={onClose} style={styles.cancelButton}>
                  <Text style={styles.cancelButtonText}>Cancel</Text>
                </Pressable>
                <Pressable onPress={handleSave} disabled={!date || saving} style={[styles.saveButton, (!date || saving) && styles.saveButtonDisabled]}>
                  {saving ? <ActivityIndicator color={th.colors.onBrand} /> : <Text style={styles.saveButtonText}>Save</Text>}
                </Pressable>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </ModalKeyboardView>
    </Modal>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: th.colors.surface, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, borderWidth: 1, borderColor: th.colors.line, borderBottomWidth: 0, padding: 24, paddingBottom: 40, maxHeight: '90%' },
  handle: { width: 32, height: 3, backgroundColor: th.colors.raised, borderRadius: 2, alignSelf: 'center', marginBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 },
  title: { fontSize: 18, fontWeight: '600', color: th.colors.ink },
  closeText: { color: th.colors.inkMuted, fontSize: 18 },
  field: { marginBottom: 20 },
  fieldLabel: { fontSize: 13, fontWeight: '500', color: th.colors.inkMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  dateInput: { backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field, padding: 12, paddingHorizontal: 14 },
  dateInputText: { fontSize: 15, color: th.colors.ink },
  pickerWrap: { marginTop: 10 },
  bubbleRow: { flexDirection: 'row', gap: 8 },
  bubble: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8, paddingHorizontal: 16, borderRadius: RADIUS.chip, borderWidth: 1.5, borderColor: th.colors.lineStrong },
  // Selected: brand fill, and rounder, so state never rests on colour alone.
  bubbleActive: { borderColor: th.colors.brand, backgroundColor: th.colors.brand, borderRadius: RADIUS.chipOn },
  bubbleText: { fontSize: 13, color: th.colors.inkMuted },
  bubbleTextActive: { color: th.colors.onBrand, fontWeight: '600' },
  focusLabelRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: 4 },
  optionalText: { fontSize: 13, fontWeight: '400', color: th.colors.inkMuted, textTransform: 'none' },
  hint: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 8 },
  textArea: { backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field, padding: 12, paddingHorizontal: 14, color: th.colors.ink, fontSize: 14, minHeight: 60, textAlignVertical: 'top' },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelButton: { flex: 1, padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: th.colors.raised, alignItems: 'center' },
  cancelButtonText: { fontSize: 15, fontWeight: '500', color: th.colors.inkMuted },
  saveButton: { flex: 1, padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', backgroundColor: b.fill, alignItems: 'center' },
  saveButtonDisabled: { backgroundColor: th.colors.raised },
  saveButtonText: { fontSize: 15, fontWeight: '600', color: b.onFill },
}));
