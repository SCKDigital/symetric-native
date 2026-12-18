import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { createAppointment, deleteAppointment, updateAppointment } from '@/lib/api/appointments';
import { trackAppointmentCreated } from '@/lib/analytics';
import { parseDateString, todayDateString } from '@/lib/date-utils';
import { useAuth } from '@/contexts/auth-context';
import type { Appointment, AppointmentFocusCategory } from '@/lib/supabase';

import AppointmentModal from './appointment-modal';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS, TYPE } from '@/theme/tokens.generated';
import PrimaryButton from '@/components/shared/primary-button';
import { EmptyState, Notice } from '@/components/shared/states';

function fmtDate(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

function daysUntilLabel(dateStr: string, todayStr: string): string {
  const diff = Math.round((parseDateString(dateStr).getTime() - parseDateString(todayStr).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 0) return `In ${diff} day${diff === 1 ? '' : 's'}`;
  const abs = Math.abs(diff);
  return `${abs} day${abs === 1 ? '' : 's'} ago`;
}

interface Props {
  appointment: Appointment | null;
  onAppointmentChange: () => void;
}

// Ported from the web app's AppointmentContext.tsx. `today` is captured once
// via a lazy initializer (not read directly in the render body) since
// Date.now() during render trips react-hooks/purity.
export default function AppointmentContext({ appointment, onAppointmentChange }: Props) {
  const styles = useStyles();
  const { user } = useAuth();
  const [today] = useState(() => todayDateString());
  const [showModal, setShowModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  async function handleSave(date: string, focusAreas: string[], focusCategories: AppointmentFocusCategory[]) {
    if (!user) return;
    if (appointment) {
      await updateAppointment(appointment.id, { appointment_date: date, focus_areas: focusAreas, focus_categories: focusCategories });
    } else {
      await createAppointment(user.id, date, focusAreas, focusCategories);
      const daysUntil = Math.round((parseDateString(date).getTime() - parseDateString(today).getTime()) / 86400000);
      trackAppointmentCreated(daysUntil);
    }
    setShowModal(false);
    onAppointmentChange();
  }

  async function handleDelete() {
    if (!appointment) return;
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await deleteAppointment(appointment.id);
      setShowDeleteConfirm(false);
      onAppointmentChange();
    } catch (e) {
      console.error('[AppointmentContext] delete:', e);
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  if (!appointment) {
    return (
      <>
        {/* The States guide's line for Prepare with no appointment. The
            one primary on the screen while it's empty. */}
        <View style={styles.emptyWrap}>
          <EmptyState
            title="No appointment yet"
            body="Add an appointment when you have one. Questions you write down will wait here, and the report will be ready for it."
          />
          <PrimaryButton label="Add an appointment" onPress={() => setShowModal(true)} />
        </View>
        {showModal && <AppointmentModal appointment={null} onSave={handleSave} onClose={() => setShowModal(false)} />}
      </>
    );
  }

  const daysLabel = daysUntilLabel(appointment.appointment_date, today);
  const isPast = appointment.appointment_date < today;

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.sectionLabel}>Appointment</Text>
        {/* How far off it is leads, as the one figure on the card; the
            full date sits under it. A past date is just a fact, never red. */}
        <View style={styles.row}>
          <View style={styles.rowMain}>
            <Text style={styles.daysLabel}>{daysLabel}</Text>
            <Text style={styles.date}>{isPast ? 'Was ' : ''}{fmtDate(appointment.appointment_date)}</Text>
          </View>
          <Pressable onPress={() => setShowModal(true)} hitSlop={8}>
            <Text style={styles.editText}>Edit</Text>
          </Pressable>
        </View>

        {appointment.focus_areas && appointment.focus_areas.length > 0 && (
          <View style={styles.focusBlock}>
            <Text style={styles.focusLabel}>Focus areas</Text>
            <Text style={styles.focusText}>{appointment.focus_areas.join(', ')}</Text>
          </View>
        )}

        {!showDeleteConfirm ? (
          <Pressable onPress={() => setShowDeleteConfirm(true)} style={styles.removeButton}>
            <Text style={styles.removeText}>Remove appointment</Text>
          </Pressable>
        ) : (
          <View style={styles.confirmRow}>
            <Text style={styles.confirmText}>Remove this appointment?</Text>
            <Pressable onPress={handleDelete} disabled={deleting} hitSlop={8}>
              <Text style={styles.confirmYes}>{deleting ? 'Removing…' : 'Yes, remove'}</Text>
            </Pressable>
            <Pressable onPress={() => setShowDeleteConfirm(false)} hitSlop={8}>
              <Text style={styles.confirmCancel}>Cancel</Text>
            </Pressable>
          </View>
        )}
        {deleteFailed && (
          <Notice kind="alert" lead="That didn’t remove." body="Your appointment is still here. Try again." />
        )}
      </View>

      {showModal && <AppointmentModal appointment={appointment} onSave={handleSave} onClose={() => setShowModal(false)} />}
    </>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 20, marginBottom: 16 },
  emptyWrap: { gap: 12, marginBottom: 24 },
  sectionLabel: { fontSize: th.fs(TYPE.section.fontSize), lineHeight: th.fs(TYPE.section.lineHeight), fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 },
  rowMain: { flex: 1, gap: 6 },
  // The `stat` style: one key figure per card.
  daysLabel: { fontSize: th.fs(TYPE.stat.fontSize), lineHeight: th.fs(TYPE.stat.lineHeight + 4), fontWeight: '800', letterSpacing: TYPE.stat.letterSpacing, color: th.colors.ink },
  date: { fontSize: th.fs(TYPE.body.fontSize), lineHeight: th.fs(TYPE.body.lineHeight), color: th.colors.inkMuted },
  editText: { color: b.text, fontSize: 13, fontWeight: '500' },
  focusBlock: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: th.colors.line },
  focusLabel: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 6, fontWeight: '600' },
  focusText: { fontSize: 13, color: th.colors.inkMuted },
  removeButton: { marginTop: 14 },
  removeText: { color: th.colors.inkMuted, fontSize: 13 },
  confirmRow: { marginTop: 12, flexDirection: 'row', gap: 12, alignItems: 'center' },
  confirmText: { fontSize: 13, color: th.colors.inkMuted },
  confirmYes: { fontSize: 13, fontWeight: '600', color: th.colors.danger },
  confirmCancel: { fontSize: 13, color: th.colors.inkMuted },
}));
