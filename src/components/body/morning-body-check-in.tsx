import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import DomainSlider from '@/components/checkin/domain-slider';
import { useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import { trackBodyMorningCheckInCompleted } from '@/lib/analytics';
import { BODY_DOMAINS, MORNING_READABLE_DOMAIN_ORDER, resolveMorningDomains } from '@/lib/body/constants';

import { useAccent } from '@/contexts/accent-context';
import { todayDateString } from '@/lib/date-utils';
import { pendingPayloads, submit } from '@/lib/offline/outbox';
import { supabase } from '@/lib/supabase';
import type { BodyDomainType } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

interface Props {
  visible: boolean;
  onClose: () => void;
}

// Prefixed with morning_ on the row — separate columns from the evening
// domains of the same name, e.g. morning_pain vs pain. Never overwrite one
// with the other; that difference (waking stiff vs. crashing later) is the
// entire point of having both.
type MorningValues = Partial<Record<BodyDomainType, number>>;

// Morning-specific phrasing for domains whose evening hint doesn't fit a
// waking-up context. Only overrides where given — orthostatic falls back to
// the shared BODY_DOMAINS hint below.
const MORNING_HINTS: Partial<Record<BodyDomainType, string>> = {
  fatigue: "How much does it feel like you're wading through mud right now?",
  pain_mechanical: 'Stiff or sore joints and muscles right now, in the places you could point to.',
  pain_widespread: 'Aching or burning all over right now, skin sore to touch.',
  joint_instability: 'How loose or unreliable do your joints feel getting out of bed?',
  breathlessness: 'Breathing as you get up and start moving about.',
  gut: 'Nausea, bloating or cramping, first thing.',
  brain_fog: 'How clear is your head before the day has started?',
};

// One label reads wrong at 8am: "Fatigue across the day" is a question about a
// day that has not happened yet. Only override where the evening wording
// actually breaks — orthostatic's "Dizziness" is if anything more apt on
// standing up for the first time.
const MORNING_LABELS: Partial<Record<BodyDomainType, string>> = {
  fatigue: 'Fatigue on waking',
};

// The domains asked are the person's own choice now (profiles
// .body_morning_domains, capped at four) rather than a fixed three. Reads cover
// every morning column that exists so a value logged under a previous choice
// still appears; writes touch only what is currently asked, so changing the set
// never nulls a reading this form is no longer showing.
//
// Chunk 5 of the body-tracking port (see project_rn_body_tracking_scoping.md):
// the optional morning check-in — three sliders (fatigue, pain, standing
// up), no backfill (always today, a same-morning-only snapshot), no
// events/map/character tags. Ported from the web app's
// MorningBodyCheckIn.tsx. NOT ported: MorningBodyCheckInCard's Today-tab
// availability-window/dismissal logic — same "Settings entry point, no
// Today-tab card" scoping as the evening check-in's own entry point.
export default function MorningBodyCheckIn({ visible, onClose }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const { user, profile } = useAuth();
  // Save is a control, so it wears the accent; the body colour identifies
  // body data on charts and must not double as a button colour.
  const accent = useAccent();
  const paddingTop = useModalTopPadding(40);
  // What this person asked to be asked. Resolved rather than read straight off
  // the profile — see resolveMorningDomains for why it is intersected with the
  // evening list.
  const morningDomains = resolveMorningDomains(profile?.body_morning_domains, profile?.body_domains_active);
  // Always today — there's no backfill for the morning check-in.
  // Sliders live inside this ScrollView. A horizontal drag that starts with
  // any vertical component gets claimed by the scroll, which is what made the
  // sliders feel sticky — worst on the last domain, where there is the most
  // scroll travel left to compete for. Locked while a slider is being dragged.
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [selectedDate] = useState(() => todayDateString());

  const [loading, setLoading] = useState(true);
  const [checkinId, setCheckinId] = useState<string | null>(null);
  const [existingRetro, setExistingRetro] = useState(false);
  const [values, setValues] = useState<MorningValues>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user || !visible) return;
    let cancelled = false;
    // Re-synced to true on every visible change, not just once — see
    // use-history.ts for why this needs the disable comment.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);

    (async () => {
      const { data: checkin } = await supabase
        .from('body_checkins')
        // Whole row: the morning columns to read are decided at runtime now, and
        // a runtime column list defeats supabase-js's typed select parser.
        .select('*')
        .eq('user_id', user.id)
        .eq('entry_date', selectedDate)
        .maybeSingle();

      if (cancelled) return;

      // A morning entry still waiting to sync is newer than the server's
      // copy, and offline it is the only copy.
      const pending = pendingPayloads('body.upsert')
        .filter(p => p.entryDate === selectedDate && 'morning_logged_at' in p.fields).at(-1);

      if (checkin || pending) {
        setCheckinId(checkin?.id ?? 'pending');
        setExistingRetro(checkin?.entered_retroactively ?? false);
        const row = { ...(checkin ?? {}), ...(pending?.fields ?? {}) } as unknown as Record<string, number | null>;
        const nextValues: MorningValues = {};
        for (const d of MORNING_READABLE_DOMAIN_ORDER) {
          const v = row[`morning_${d}`];
          if (v !== null && v !== undefined) nextValues[d] = v;
        }
        setValues(nextValues);
      } else {
        setCheckinId(null);
        setExistingRetro(false);
        setValues({});
      }
      setLoading(false);
    })();

    return () => { cancelled = true; };
  }, [user, visible, selectedDate]);

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setError('');

    const payload: Record<string, unknown> = {
      user_id: user.id,
      entry_date: selectedDate,
      // Never downgrade a row already flagged retroactive by the evening
      // entry — the morning save itself is always same-day.
      entered_retroactively: existingRetro,
      morning_logged_at: new Date().toISOString(),
    };
    for (const d of morningDomains) {
      payload[`morning_${d}`] = values[d] ?? null;
    }

    // Through the outbox. Keyed on the day rather than the row id, so it
    // lands on the evening entry's row if that reached the server first.
    const { user_id: _userId, entry_date: _entryDate, ...fields } = payload;
    if (checkinId) fields.edited_at = new Date().toISOString();
    const result = await submit(user.id, 'body.upsert', { entryDate: selectedDate, fields });
    if (result.status === 'rejected') {
      console.error('[MorningBodyCheckIn] save rejected:', result.error);
      setSaving(false);
      setError('Could not save. Try again.');
      return;
    }

    const domainCount = morningDomains.filter(d => values[d] !== undefined).length;
    trackBodyMorningCheckInCompleted(domainCount, false);

    setSaving(false);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 700);
  };

  if (!user) return null;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]} showsVerticalScrollIndicator={false} scrollEnabled={scrollEnabled}>
          <View style={styles.header}>
            <Text style={styles.headerLabel}>Morning body check-in</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Text style={styles.closeIcon}>✕</Text>
            </Pressable>
          </View>

          <View style={styles.dateBlock}>
            <Text style={styles.dateLabel}>Today</Text>
            <Text style={styles.dateSubtitle}>How you woke up, separate from your end of day check-in.</Text>
          </View>

          {!loading && (
            <>
              <View style={styles.slidersCard}>
                <View style={styles.slidersGroup}>
                  {morningDomains.map(d => {
                    const config = BODY_DOMAINS[d];
                    return (
                      <DomainSlider
              onSlidingStart={() => setScrollEnabled(false)}
              onSlidingComplete={() => setScrollEnabled(true)}
                        key={d}
                        domain={`morning_${d}`}
                        label={MORNING_LABELS[d] ?? config.label}
                        hint={MORNING_HINTS[d] ?? config.hint}
                        lowLabel={config.lowAnchor}
                        highLabel={config.highAnchor}
                        value={values[d] ?? 5}
                        onChange={v => setValues(prev => ({ ...prev, [d]: v }))}
                        color={th.data.body}
                      />
                    );
                  })}
                </View>
              </View>

              <Pressable onPress={handleSave} disabled={saving} style={[styles.saveButton, { backgroundColor: accent.fill }, saving && styles.saveButtonDisabled]}>
                {saving ? <ActivityIndicator color={th.colors.inkMuted} /> : <Text style={[styles.saveButtonText, { color: accent.onFill }]}>{saved ? 'Saved' : checkinId ? 'Save changes' : 'Save'}</Text>}
              </Pressable>

              {error && <Text style={styles.errorText}>{error}</Text>}
            </>
          )}
        </ScrollView>
      </View>
    </Modal>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  // paddingTop comes from useModalTopPadding.
  content: { paddingHorizontal: 20, paddingBottom: 96 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  headerLabel: { fontSize: 13, fontWeight: '500', color: th.data.body, textTransform: 'uppercase', letterSpacing: 0.6 },
  closeIcon: { fontSize: 18, color: th.colors.inkMuted },
  dateBlock: { marginBottom: 20 },
  dateLabel: { fontSize: 20, fontWeight: '600', color: th.colors.ink, letterSpacing: -0.2, marginBottom: 6 },
  dateSubtitle: { fontSize: 13, color: th.colors.inkMuted },
  slidersCard: { marginBottom: 20 },
  slidersGroup: { gap: 28 },
  saveButton: { padding: 14, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center' },
  saveButtonDisabled: { backgroundColor: th.colors.raised },
  saveButtonText: { fontSize: 15, fontWeight: '600' },
  errorText: { fontSize: 13, color: th.colors.danger, marginTop: 12, textAlign: 'center' },
}));
