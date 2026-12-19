import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DomainSlider from '@/components/checkin/domain-slider';
import { useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import { trackBodyMorningCheckInCompleted } from '@/lib/analytics';
import { BODY_DOMAINS, MORNING_READABLE_DOMAIN_ORDER, resolveMorningDomains } from '@/lib/body/constants';

import { todayDateString } from '@/lib/date-utils';
import { pendingPayloads, submit } from '@/lib/offline/outbox';
import { supabase } from '@/lib/supabase';
import type { BodyDomainType } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { FooterRow } from '@/components/setup/setup-kit';
import { QuestionCards, type CardQuestion } from '@/components/checkin/numbers-check-in';
import { SupportNowLink } from '@/components/shared/support-now';
import { loadMorningBodyBaselines } from '@/lib/body/load-body-baselines';
import { useCheckInStyle } from '@/lib/check-in-style';
import { SIZE, RADIUS } from '@/theme/tokens.generated';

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
// standing up for the first time. Exported so Today's morning card names the
// same questions this form asks.
export const MORNING_LABELS: Partial<Record<BodyDomainType, string>> = {
  fatigue: 'Fatigue on waking',
};

// The same goes for fatigue's high anchor: "Heavy all day" describes a day
// that has not happened yet.
const MORNING_HIGH_ANCHORS: Partial<Record<BodyDomainType, string>> = {
  fatigue: 'Heavy',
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
  const paddingTop = useModalTopPadding(40);
  // The form opens as a full-screen modal, so the tab bar isn't under the
  // pinned Save; only the home indicator is.
  const { bottom: bottomInset } = useSafeAreaInsets();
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
  const [selectedDate, setSelectedDate] = useState(() => todayDateString());
  // Kept mounted with Today, so read the date on each opening rather than
  // once: otherwise a morning entry made the next day went to yesterday.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (visible) setSelectedDate(todayDateString());
  }, [visible]);

  const [loading, setLoading] = useState(true);
  const [checkinId, setCheckinId] = useState<string | null>(null);
  const [existingRetro, setExistingRetro] = useState(false);
  const [values, setValues] = useState<MorningValues>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const checkInStyle = useCheckInStyle();
  // Each morning domain's own typical value: where an untouched rating rests
  // and what is saved for it, as in the evening check-in. The form never
  // shows a number it does not save.
  const [baselines, setBaselines] = useState<MorningValues>({});
  const morningKey = morningDomains.join(',');
  useEffect(() => {
    if (!user || !visible) return;
    let cancelled = false;
    loadMorningBodyBaselines(user.id, selectedDate, morningKey ? (morningKey.split(',') as BodyDomainType[]) : []).then(next => {
      if (!cancelled) setBaselines(next);
    });
    return () => { cancelled = true; };
  }, [user, visible, selectedDate, morningKey]);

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
    })().catch(e => {
      // Never leave the form on its loading state; start it empty instead.
      console.warn('[body] could not load the morning entry:', e);
      if (!cancelled) setLoading(false);
    });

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
      // Numbers can skip a question or stop early, and saves nothing for one
      // not answered (as the mind check-in's Numbers does): null, not left
      // out, so skipping one saved earlier clears it from the row. Sliders show a
      // number for every domain, so every domain saves what it showed.
      if (checkInStyle === 'numbers') {
        payload[`morning_${d}`] = values[d] ?? null;
      } else {
        payload[`morning_${d}`] = values[d] ?? baselines[d] ?? 5;
      }
    }

    // Through the outbox. Keyed on the day rather than the row id, so it
    // lands on the evening entry's row if that reached the server first.
    const { user_id: _userId, entry_date: _entryDate, ...fields } = payload;
    if (checkinId) fields.edited_at = new Date().toISOString();
    const result = await submit(user.id, 'body.upsert', { entryDate: selectedDate, fields });
    if (result.status === 'rejected') {
      console.error('[MorningBodyCheckIn] save rejected:', result.error);
      setSaving(false);
      setError('That didn’t save. Your answers are still here. Try again.');
      return;
    }

    const domainCount = morningDomains.filter(d => values[d] !== undefined).length;
    trackBodyMorningCheckInCompleted(domainCount, false);

    const queued = result.status === 'queued';
    setSaving(false);
    setSaved(true);
    setSavedOffline(queued);
    setTimeout(() => {
      setSaved(false);
      setSavedOffline(false);
      onClose();
    }, queued ? 2500 : 1500);
  };

  if (!user) return null;

  const titleRow = (
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">Morning body check-in</Text>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
        <Text style={styles.closeText}>Close</Text>
      </Pressable>
    </View>
  );
  const subtitle = <Text style={styles.subtitle}>How you woke up, separate from your end of day check-in.</Text>;
  const saveLabel = saved ? 'Saved' : checkinId ? 'Save changes' : 'Save';

  // Saved: "Logged" on its own screen for a second and a half, as the mind
  // and evening check-ins show it.
  if (saved) {
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={[styles.root, styles.logged]} accessibilityLiveRegion="polite">
          <Text style={styles.loggedTitle}>Logged</Text>
          <Text style={styles.loggedLine}>
            {savedOffline ? 'Saved on this phone. It will sync when you’re back online.' : 'This morning’s body check-in is saved.'}
          </Text>
        </View>
      </Modal>
    );
  }

  // Numbers: one question per card, the mind check-in's QuestionCards fed the
  // morning questions (see body-check-in.tsx). No note, events or day choice
  // here: the morning check-in is always today. Reopened on a saved morning,
  // the cards start at the first question with no answer, or on "Ready to
  // save" when every one has one.
  if (checkInStyle === 'numbers') {
    const questions: CardQuestion[] = morningDomains.map(d => ({
      key: d,
      label: MORNING_LABELS[d] ?? BODY_DOMAINS[d].label,
      hint: MORNING_HINTS[d] ?? BODY_DOMAINS[d].hint,
      low: BODY_DOMAINS[d].lowAnchor,
      high: MORNING_HIGH_ANCHORS[d] ?? BODY_DOMAINS[d].highAnchor,
      color: th.data.body,
      typical: baselines[d],
      zero: true,
    }));
    const firstOpen = morningDomains.findIndex(d => values[d] == null);
    const contentStyle = { paddingTop, paddingBottom: 48 + bottomInset };
    const header = <View>{titleRow}{subtitle}</View>;
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        {loading ? (
          <View style={styles.root}>
            <ScrollView contentContainerStyle={[styles.content, contentStyle]}>{header}</ScrollView>
          </View>
        ) : (
          <QuestionCards
            header={header}
            questions={questions}
            answers={values}
            onAnswer={(key, value) => setValues(prev => {
              const next = { ...prev };
              if (value == null) delete next[key as BodyDomainType];
              else next[key as BodyDomainType] = value;
              return next;
            })}
            initialStep={firstOpen === -1 ? questions.length : firstOpen}
            groupLabel="Body"
            status={savedOffline ? 'Saved on this phone. It will sync when you’re back online.' : undefined}
            saving={saving}
            saveError={error || null}
            saveLabel={saveLabel}
            onSave={handleSave}
            contentStyle={contentStyle}
          />
        )}
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]} showsVerticalScrollIndicator={false} scrollEnabled={scrollEnabled}>
          {titleRow}
          {subtitle}

          {!loading && (
            <>
              <View style={styles.ratings}>
                {morningDomains.map(d => {
                  const config = BODY_DOMAINS[d];
                  const shown = values[d] ?? baselines[d] ?? 5;
                  const change = (v: number) => setValues(prev => ({ ...prev, [d]: v }));
                  return (
                    <DomainSlider
                      onSlidingStart={() => setScrollEnabled(false)}
                      onSlidingComplete={() => setScrollEnabled(true)}
                      key={d}
                      domain={`morning_${d}`}
                      min={0}
                      label={MORNING_LABELS[d] ?? config.label}
                      hint={MORNING_HINTS[d] ?? config.hint}
                      lowLabel={config.lowAnchor}
                      highLabel={MORNING_HIGH_ANCHORS[d] ?? config.highAnchor}
                      value={shown}
                      onChange={change}
                      color={th.data.body}
                    />
                  );
                })}
              </View>

              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <View style={styles.foot}>
                <SupportNowLink />
              </View>
            </>
          )}
        </ScrollView>
        {/* Save pinned in a footer, as in the mind check-in's Sliders form,
            so it is in reach without scrolling past every domain. */}
        {!loading && (
          <View style={[styles.footer, { paddingBottom: 8 + bottomInset }]}>
            {savedOffline && (
              <Text style={styles.savedNote}>Saved on this phone. It will sync when you’re back online.</Text>
            )}
            <FooterRow label={error ? 'Try again' : saveLabel} onPress={handleSave} busy={saving} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  // paddingTop comes from useModalTopPadding.
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 4 },
  title: { flex: 1, fontSize: th.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  subtitle: { fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.inkMuted, marginBottom: 24 },
  ratings: { gap: 32, marginBottom: 28 },
  errorText: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },
  savedNote: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.inkMuted, marginBottom: 8, textAlign: 'center' },
  footer: { borderTopWidth: 1, borderTopColor: th.colors.line, paddingHorizontal: 20, paddingTop: 12, backgroundColor: th.colors.ground },
  foot: { marginTop: 20 },
  // "Logged", for a second and a half, as the mind check-in shows it.
  logged: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loggedTitle: { fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.inkMuted, marginBottom: 6 },
  loggedLine: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, textAlign: 'center' },
  pressed: { opacity: 0.6 },
}));
