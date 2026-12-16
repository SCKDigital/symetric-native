import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput } from 'react-native';

import DomainSlider from '@/components/checkin/domain-slider';
import { ModalKeyboardView, useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import { DOMAIN_COPY } from '@/lib/domains';
import { submit } from '@/lib/offline/outbox';
import { CheckIn, DomainType } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

// Port of the web app's EditCheckInModal.tsx — correcting a check-in inside
// the ten-minute window. Note what it does NOT write: completed_at stays
// untouched, so editing never extends the window it was opened from.

interface Props {
  checkIn: CheckIn;
  activeDomains: DomainType[];
  baselines: Record<DomainType, number>;
  onClose: () => void;
  onSaved: (updated: CheckIn) => void;
}

export default function EditCheckInModal({ checkIn, activeDomains, baselines, onClose, onSaved }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const paddingTop = useModalTopPadding(60);
  const { user } = useAuth();

  // Only domains this check-in actually recorded. `activeDomains` is what's
  // tracked *today* — a domain added to tracking after this check-in happened
  // has no value here, and defaulting it would invent data that was never
  // reported for that moment.
  const editableDomains = activeDomains.filter(d => checkIn[d] != null);

  const [values, setValues] = useState<Record<DomainType, number>>(
    editableDomains.reduce((acc, d) => ({ ...acc, [d]: checkIn[d]! }), {} as Record<DomainType, number>),
  );
  const [notes, setNotes] = useState(checkIn.notes ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const handleSave = async () => {
    if (saving || !user) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updates: Partial<CheckIn> = {
        ...values,
        notes: notes || undefined,
        edited_at: new Date().toISOString(),
      };
      // Queued like any other entry when offline; edited_at is fixed here so
      // a resend doesn't count as a second edit.
      const result = await submit(user.id, 'checkIn.edit', {
        checkInId: checkIn.id,
        editedAt: updates.edited_at!,
        notes: updates.notes,
        values,
      });
      if (result.status === 'rejected') {
        console.error('[EditCheckInModal] save rejected:', result.error);
        setSaveError("Couldn't save changes. Try again.");
        setSaving(false);
        return;
      }
      onSaved({ ...checkIn, ...updates });
    } catch (e) {
      console.error('[EditCheckInModal] save threw:', e);
      setSaveError("Couldn't save changes. Try again.");
      setSaving(false);
    }
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <ModalKeyboardView fullScreen style={styles.sheet}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <Text style={styles.label}>EDIT CHECK-IN</Text>
          <Text style={styles.heading}>Change what you logged</Text>

          {editableDomains.map(d => (
            <DomainSlider
              key={d}
              domain={d}
              label={DOMAIN_COPY[d]?.label ?? d}
              value={values[d]}
              baseline={baselines[d]}
              touched
              color={th.dataColor(d)}
              onChange={v => setValues(prev => ({ ...prev, [d]: v }))}
            />
          ))}

          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Anything worth noting? (optional)"
            placeholderTextColor={th.colors.inkMuted}
            multiline
            style={styles.notes}
          />

          {saveError && <Text style={styles.error}>{saveError}</Text>}

          <Pressable onPress={handleSave} disabled={saving} style={({ pressed }) => [styles.submit, pressed && styles.pressed]}>
            <Text style={styles.submitText}>{saving ? 'Saving...' : 'Save changes'}</Text>
          </Pressable>
          <Pressable onPress={onClose} disabled={saving}>
            <Text style={styles.cancel}>Cancel</Text>
          </Pressable>
        </ScrollView>
      </ModalKeyboardView>
    </Modal>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  pressed: { opacity: 0.7 },
  sheet: { flex: 1, backgroundColor: th.colors.ground },
  // paddingTop comes from useModalTopPadding.
  content: { paddingHorizontal: 20, paddingBottom: 60, gap: 8 },
  label: { fontSize: 11, color: b.text, fontWeight: '600', letterSpacing: 0.9 },
  heading: { fontSize: 22, fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  notes: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field,
    padding: 14, fontSize: 14, color: th.colors.ink, minHeight: 80, marginTop: 12,
    textAlignVertical: 'top',
  },
  error: { fontSize: 13, color: th.colors.danger, marginTop: 10 },
  submit: { marginTop: 20, backgroundColor: b.fill, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', paddingVertical: 14, alignItems: 'center' },
  submitText: { fontSize: 15, fontWeight: '600', color: b.onFill },
  cancel: { fontSize: 14, color: th.colors.inkMuted, textAlign: 'center', paddingVertical: 14 },
}));
