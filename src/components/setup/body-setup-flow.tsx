import { useState } from 'react';
import { Text, View } from 'react-native';

import { TimePair } from '@/components/onboarding/check-in-preferences-step';
import {
  DayBar, FooterRow, Note, OptOutLink, SetupScreen, SuggestRow,
} from '@/components/setup/setup-kit';
import { AlwaysAsked, GroupedPicker } from '@/components/setup/grouped-picker';
import { Toggle } from '@/components/settings/settings-primitives';
import { ChoiceChip } from '@/components/shared/choice-chip';
import { useAuth } from '@/contexts/auth-context';
import { brandTint } from '@/constants/brand';
import { makeAccentStyles } from '@/lib/accent-styles';
import {
  BODY_DOMAINS, CHECKIN_BODY_DOMAIN_ORDER, DEFAULT_MORNING_DOMAINS, MORNING_CAPABLE_DOMAIN_ORDER, MORNING_DOMAIN_LIMIT,
} from '@/lib/body/constants';

import { saveProfile } from '@/lib/offline/queued-writes';
import { bodyTimingProblem } from '@/lib/body/timing';
import type { TimeRange } from '@/lib/quiet-hours';
import type { BodyDomainType } from '@/lib/supabase';
import type { TimeFormat } from '@/lib/time-format';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';

/** One line per row, cut down from each domain's hint in body/constants. */
const ROW_COPY: Partial<Record<BodyDomainType, string>> = {
  fatigue: 'How heavy your body felt',
  pain_mechanical: 'Places you could point to',
  pain_widespread: 'Aching or burning all over',
  joint_instability: 'Looseness, giving way',
  breathlessness: 'Air hunger, tight chest',
  orthostatic: 'Lightheaded on standing',
  gut: 'Nausea, bloating, cramping',
  brain_fog: 'Woolly thinking, lost words',
};

/** The old default three, offered as a button rather than pre-ticked. */
const SUGGESTED: BodyDomainType[] = ['fatigue', 'pain_mechanical', 'orthostatic'];

const PICKABLE = CHECKIN_BODY_DOMAIN_ORDER.filter(d => !BODY_DOMAINS[d].required);
const REQUIRED = CHECKIN_BODY_DOMAIN_ORDER.filter(d => BODY_DOMAINS[d].required);

/**
 * The headings chosen on 2026-12-19. Nothing here is ever preselected: body
 * symptoms are personal enough that a default would steer (the user's rule).
 * "Start with three" stays as an offer the person has to tap.
 */
const GROUP_PLAN: { title: string; domains: BodyDomainType[] }[] = [
  { title: 'Getting through the day', domains: ['fatigue', 'brain_fog', 'orthostatic'] },
  { title: 'Pain and joints', domains: ['pain_mechanical', 'pain_widespread', 'joint_instability'] },
  { title: 'Inside', domains: ['breathlessness', 'gut'] },
];
const GROUPED = GROUP_PLAN.flatMap(g => g.domains);
/** A symptom added to the app later still shows up, under its own heading,
 *  rather than silently going missing from setup. */
const UNGROUPED = PICKABLE.filter(d => !GROUPED.includes(d));
const BODY_GROUPS = [
  ...GROUP_PLAN.map(g => ({ title: g.title, domains: g.domains.filter(d => PICKABLE.includes(d)) })),
  ...(UNGROUPED.length ? [{ title: 'More', domains: UNGROUPED }] : []),
];

/**
 * Body tracking setup as two short screens (2026-11-14 redesign), replacing
 * one long sheet.
 *
 * What it fixes: all eight symptoms started selected and picked-vs-not was only
 * a border colour; the descriptions each symptom already had weren't shown;
 * "End of day exhaustion" was asked every evening but never mentioned; the
 * evening's two times sat as unrelated pickers; turning on the morning
 * check-in repeated all eight pills; and the sheet's content scrolled under
 * the status bar.
 *
 * Nothing is written until Done, in one profile update, so closing half way
 * leaves the setup card exactly as it was.
 */
export function BodySetupFlow({ timeFormat, mindWindow, mindPerDay, onDone, onClose, onOptOut, turningOn }: {
  /** True when this is the Today offer being accepted: body tracking is off,
   *  and finishing setup is what turns it on. The consent sentence is shown on
   *  the first screen, and Done records it. */
  turningOn?: boolean;
  timeFormat: TimeFormat;
  mindWindow: TimeRange;
  mindPerDay: number;
  onDone: () => void;
  onClose: () => void;
  onOptOut: () => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  const { user, profile, refreshProfile } = useAuth();
  const [step, setStep] = useState<1 | 2>(1);
  // Nothing pre-ticked the first time through. body_domains_active's DB
  // default lists every symptom, so reading it before setup has ever been
  // saved made all eight look chosen. Once setup is done, show what was saved.
  const [picks, setPicks] = useState<BodyDomainType[]>(
    () => (profile?.body_setup_complete ? profile.body_domains_active ?? [] : []).filter(d => PICKABLE.includes(d)),
  );
  const [from, setFrom] = useState(profile?.body_available_from?.slice(0, 5) ?? '17:00');
  const [remind, setRemind] = useState(profile?.body_reminder_time?.slice(0, 5) ?? '21:00');
  const [morningOn, setMorningOn] = useState(profile?.body_morning_enabled ?? false);
  const [morningAt, setMorningAt] = useState(profile?.body_morning_time?.slice(0, 5) ?? '08:00');
  const [morningPicks, setMorningPicks] = useState<BodyDomainType[]>(
    () => (profile?.body_morning_domains?.length ? profile.body_morning_domains : DEFAULT_MORNING_DOMAINS),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const togglePick = (d: BodyDomainType) =>
    setPicks(p => (p.includes(d) ? p.filter(x => x !== d) : [...p, d]));

  // The morning form only offers what's tracked in the evening: a morning
  // reading is worth having because it can be compared with one.
  const morningOptions = MORNING_CAPABLE_DOMAIN_ORDER.filter(d => picks.includes(d));
  const morningChosen = morningOptions.filter(d => morningPicks.includes(d)).slice(0, MORNING_DOMAIN_LIMIT);
  const toggleMorning = (d: BodyDomainType) => {
    if (morningChosen.includes(d)) setMorningPicks(p => p.filter(x => x !== d));
    else if (morningChosen.length < MORNING_DOMAIN_LIMIT) setMorningPicks(p => [...p.filter(x => morningOptions.includes(x)), d]);
  };

  // The same rules Settings applies (lib/body/timing.ts).
  const timingProblem = bodyTimingProblem({ eveningFrom: from, reminder: remind, morningEnabled: morningOn, morningAt });

  const save = async () => {
    if (!user || busy || timingProblem) return;
    setBusy(true);
    setError(null);
    const { error: e } = await saveProfile(user.id, {
      body_domains_active: [...CHECKIN_BODY_DOMAIN_ORDER.filter(d => picks.includes(d)), ...REQUIRED],
      body_available_from: from,
      body_reminder_time: remind,
      body_morning_enabled: morningOn,
      body_morning_time: morningAt,
      body_morning_domains: morningChosen,
      body_setup_complete: true,
      ...(turningOn ? { body_tracking_enabled: true, body_consent_recorded_at: new Date().toISOString() } : {}),
    });
    if (e) {
      setError('That didn’t save. Your choices are still here. Try again.');
      setBusy(false);
      return;
    }
    await refreshProfile();
    setBusy(false);
    onDone();
  };

  const optOut = <OptOutLink label="I don't want to track body symptoms" onPress={onOptOut} />;

  if (step === 1) {
    const n = picks.length;
    return (
      <SetupScreen
        stepLabel="Body tracking"
        title="Which body symptoms do you want to track?"
        lede="Asked once each evening. Pick any you live with."
        onClose={onClose}
        footer={(
          <>
            <FooterRow note={n === 0 ? 'Pick 1 or more' : `${n} picked, plus exhaustion`} label="Continue" onPress={() => setStep(2)} disabled={n === 0} />
            {optOut}
          </>
        )}>
        {n === 0 && (
          <SuggestRow title="Not sure? Start with three" detail="Fatigue, joint & muscle pain, dizziness" onUse={() => setPicks(SUGGESTED)} />
        )}
        <GroupedPicker
          groups={BODY_GROUPS.map(g => ({
            title: g.title,
            items: g.domains.map(d => ({ key: d, label: BODY_DOMAINS[d].label, description: ROW_COPY[d] ?? '', color: th.data.body })),
          }))}
          picked={picks}
          onToggle={togglePick}
        />
        {REQUIRED.map(d => (
          <AlwaysAsked key={d} label={BODY_DOMAINS[d].label} description="So every evening has one answer" color={th.data.body} />
        ))}
        {turningOn && (
          <Note>
            Finishing this turns body tracking on. You consent to symetric collecting and storing information on the physical domains you select, and any additional data you provide, for the purposes of record keeping and finding patterns.
          </Note>
        )}
      </SetupScreen>
    );
  }

  return (
    <SetupScreen
      stepLabel="Body tracking"
      title="When should we ask?"
      onClose={onClose}
      footer={(
        <>
          <FooterRow note="All changeable in Settings" label="Done" onPress={save} disabled={!!timingProblem} busy={busy} onBack={() => setStep(1)} />
          {optOut}
        </>
      )}>
      <DayBar
        window={mindWindow}
        checkIns={mindPerDay}
        timeFormat={timeFormat}
        body={{ eveningFrom: from, reminder: remind, morning: morningOn ? morningAt : null, color: th.data.body }}>
        <View style={styles.key}>
          <KeyItem color={th.colors.inkMuted} label="Mind check-ins" />
          <KeyItem color={brandTint(th.data.body, 0.55)} label="Body, evening" />
          {morningOn && <KeyItem color={th.data.body} label="Body, morning" round />}
        </View>
      </DayBar>

      <View style={styles.block}>
        <Text style={styles.blockTitle}>Evening check-in</Text>
        <Text style={styles.blockSub}>Opens in the evening, and stays open until you go to bed.</Text>
        <TimePair
          left={{ label: 'Opens', value: from }}
          right={{ label: 'Remind me', value: remind }}
          timeFormat={timeFormat}
          onChange={(side, v) => (side === 'left' ? setFrom(v) : setRemind(v))}
        />
      </View>

      <View style={styles.block}>
        <View style={styles.blockHead}>
          <View style={styles.blockHeadText}>
            <Text style={styles.blockTitle}>Morning check-in too</Text>
            <Text style={styles.blockSub}>Optional. Lets symetric compare how you wake with how the day ends.</Text>
          </View>
          <Toggle value={morningOn} onValueChange={setMorningOn} accessibilityLabel="Morning check-in too" />
        </View>
        {morningOn && (
          <>
            <TimePair
              left={{ label: 'Opens', value: morningAt }}
              timeFormat={timeFormat}
              onChange={(_, v) => setMorningAt(v)}
            />
            <Text style={styles.blockSub}>
              Up to {MORNING_DOMAIN_LIMIT} of your evening symptoms ({morningChosen.length} of {MORNING_DOMAIN_LIMIT} chosen)
            </Text>
            <View style={styles.chips}>
              {morningOptions.map(d => {
                const on = morningChosen.includes(d);
                const off = !on && morningChosen.length >= MORNING_DOMAIN_LIMIT;
                return <ChoiceChip key={d} label={BODY_DOMAINS[d].label} selected={on} disabled={off} onPress={() => toggleMorning(d)} />;
              })}
            </View>
          </>
        )}
      </View>

      {timingProblem && <Note tone="error">{timingProblem}</Note>}
      {error && <Note tone="error">{error}</Note>}
    </SetupScreen>
  );
}

/** One entry in the day bar's key. Also used by Settings › Body tracking. */
export function KeyItem({ color, label, round }: { color: string; label: string; round?: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.keyItem}>
      <View style={[styles.keySwatch, { backgroundColor: color }, round && styles.keyRound]} />
      <Text style={styles.keyText}>{label}</Text>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keySwatch: { width: 12, height: 7, borderRadius: 4 },
  keyRound: { width: 8, height: 8 },
  keyText: { fontSize: th.fs(13), color: th.colors.inkMuted },

  block: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, gap: 10 },
  blockHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  blockHeadText: { flex: 1, gap: 3 },
  blockTitle: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  blockSub: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18) },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
