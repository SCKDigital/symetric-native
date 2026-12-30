import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import DomainSlider from '@/components/checkin/domain-slider';
import { ModalKeyboardView, useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import { DOMAIN_COPY } from '@/lib/domains';
import { submit } from '@/lib/offline/outbox';
import { CheckIn, DomainType } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';
import PrimaryButton from '@/components/shared/primary-button';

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
      // An emptied note is sent as null. Sent as undefined it was dropped
      // from the update, so clearing a note closed the sheet as if it had
      // worked while History and the report kept the note.
      const nextNotes = notes.trim() ? notes : null;
      const updates: Partial<CheckIn> = {
        ...values,
        notes: nextNotes ?? undefined,
        edited_at: new Date().toISOString(),
      };
      // Queued like any other entry when offline; edited_at is fixed here so
      // a resend doesn't count as a second edit.
      const result = await submit(user.id, 'checkIn.edit', {
        checkInId: checkIn.id,
        editedAt: updates.edited_at!,
        notes: nextNotes,
        values,
      });
      if (result.status === 'rejected') {
        console.error('[EditCheckInModal] save rejected:', result.error);
        setSaveError('That didn’t save. Your changes are still here. Try again.');
        setSaving(false);
        return;
      }
      onSaved({ ...checkIn, ...updates });
    } catch (e) {
      console.error('[EditCheckInModal] save threw:', e);
      setSaveError('That didn’t save. Your changes are still here. Try again.');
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

          <View style={styles.submitWrap}>
            <PrimaryButton large label="Save changes" onPress={handleSave} saving={saving} />
          </View>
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
  label: { fontSize: 11, color: th.colors.inkMuted, fontWeight: '600', letterSpacing: 0.9 },
  heading: { fontSize: 22, fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  notes: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field,
    padding: 14, fontSize: 14, color: th.colors.ink, minHeight: 80, marginTop: 12,
    textAlignVertical: 'top',
  },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginTop: 10 },
  submitWrap: { marginTop: 20 },
  cancel: { fontSize: 14, color: th.colors.inkMuted, textAlign: 'center', paddingVertical: 14 },
}));
