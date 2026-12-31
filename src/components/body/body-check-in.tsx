import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import DomainSlider from '@/components/checkin/domain-slider';
import BodyMap, { type PainSite } from '@/components/body/body-map';
import CharacterTags from '@/components/body/character-tags';
import EventSitePicker, { type EventSite } from '@/components/body/event-site-picker';
import { QuestionCards, type CardQuestion } from '@/components/checkin/numbers-check-in';
import { ModalKeyboardView, useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { useAuth } from '@/contexts/auth-context';
import {
  trackBodyBackfillUsed, trackBodyCheckInCompleted, trackBodyCheckInStarted, trackBodyEventLogged, trackBodyMapOpened,
} from '@/lib/analytics';
import {
  BODY_DOMAINS, BODY_EARLY_LOG_HOUR, BODY_EARLY_LOG_SENSITIVE_DOMAINS, BODY_EVENT_ORDER, BODY_EVENTS,
  BODY_EVENT_TIMES, BREATHLESSNESS_CHARACTER_TAGS, COUNTED_BODY_EVENTS, CHECKIN_BODY_DOMAIN_ORDER, PAIN_CHARACTER_TAGS, REACTION_CHARACTER_TAGS,
} from '@/lib/body/constants';
import * as Crypto from 'expo-crypto';
import { loadBodyBaselines } from '@/lib/body/load-body-baselines';

import { addDays, parseDateString, todayDateString } from '@/lib/date-utils';
import { pendingPayloads, submit } from '@/lib/offline/outbox';
import { supabase } from '@/lib/supabase';
import type { BodyDomainType, BodyEventType, BodySide } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { clearBodyDraft, readBodyDraft, writeBodyDraft } from '@/lib/body/check-in-draft';
import { useCheckInStyle } from '@/lib/check-in-style';
import { ChoiceChip } from '@/components/shared/choice-chip';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, SPACE } from '@/theme/tokens.generated';
import PrimaryButton from '@/components/shared/primary-button';
import { INNER_RADIUS } from '@/theme/theme';

function friendlyDate(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';
  return parseDateString(dateStr).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

interface Props {
  visible: boolean;
  onClose: () => void;
  initialDate?: string;
}

type DomainValues = Partial<Record<BodyDomainType, number>>;

/** The symptoms the body map belongs to: either kind of pain, and joints
 *  that feel unstable. */
const MAP_DOMAINS: BodyDomainType[] = ['pain_mechanical', 'pain_widespread', 'joint_instability'];

/** The symptoms each event goes with. The events card opens on the ones that
 *  fit what this person tracks, so someone tracking only gut is not asked
 *  about joints; the rest are one tap away under "Show more". Exhaustion is
 *  always asked, so "A crash began" is always shown. */
const EVENT_DOMAINS: Record<BodyEventType, BodyDomainType[]> = {
  subluxation: ['joint_instability', 'pain_mechanical'],
  presyncope: ['orthostatic'],
  migraine_onset: ['pain_widespread', 'brain_fog'],
  crash_onset: ['fatigue', 'exhaustion'],
  reaction: ['gut', 'breathlessness'],
  injury: ['pain_mechanical', 'joint_instability'],
  palpitations: ['orthostatic', 'breathlessness'],
};

/** checkinId when the day's only entry is one still waiting to sync: there is
 *  an entry (so a save is an edit) but no server id for it yet. */
const PENDING_ENTRY = 'pending';

// The evening check-in form (chunks 1, 3, and 4 of the body-tracking port,
// see project_rn_body_tracking_scoping.md): domain sliders (now respecting
// profile.body_domains_active, customizable via Settings' real toggle
// sheet as of chunk 4), the interactive BodyMap pain-site diagram (chunk 3
// — closes the check-in-form gap: pain_diffuse/body_pain_sites, deferred
// since chunk 1), event checklist (with the chip-based EventSitePicker),
// character tags, and a note field. Deliberately NOT ported: the optional
// morning check-in, onboarding's body-consent step.
export default function BodyCheckIn({ visible, onClose, initialDate }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const paddingTop = useModalTopPadding(40);
  const { bottom: bottomInset } = useSafeAreaInsets();
  const { user, profile } = useAuth();
  // Sliders live inside this ScrollView. A horizontal drag that starts with
  // any vertical component gets claimed by the scroll, which is what made the
  // sliders feel sticky — worst on the last domain, where there is the most
  // scroll travel left to compete for. Locked while a slider is being dragged.
  const [scrollEnabled, setScrollEnabled] = useState(true);
  const [today, setToday] = useState(() => todayDateString());

  const [selectedDate, setSelectedDate] = useState(initialDate ?? today);

  // Today's card keeps this form mounted for as long as Today is (the tabs
  // keep it alive), so a date read once at mount went stale overnight: opened
  // the next evening, "Today" was yesterday, and the save overwrote
  // yesterday's row as if it were same-day. Read the date on every opening.
  useEffect(() => {
    if (!visible) return;
    const now = todayDateString();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToday(now);
    setSelectedDate(initialDate ?? now);
  }, [visible, initialDate]);
  const [loading, setLoading] = useState(true);
  const [checkinId, setCheckinId] = useState<string | null>(null);
  const [values, setValues] = useState<DomainValues>({});
  // Each domain's own rolling baseline, used as the slider's resting position
  // and as the value stored for a domain that is never touched. Empty until
  // the history fetch lands; every read falls back to the 0-10 midpoint, which
  // is also what rollingBodyBaseline returns before there are 7 logged days.
  const [domainBaselines, setDomainBaselines] = useState<Partial<Record<BodyDomainType, number>>>({});
  const [painDiffuse, setPainDiffuse] = useState(false);
  const [painSites, setPainSites] = useState<PainSite[]>([]);
  const [painCharacter, setPainCharacter] = useState<string[]>([]);
  const [breathlessnessCharacter, setBreathlessnessCharacter] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [noteExpanded, setNoteExpanded] = useState(false);
  const [tickedEvents, setTickedEvents] = useState<Set<BodyEventType>>(new Set());
  const [existingEventIds, setExistingEventIds] = useState<Partial<Record<BodyEventType, string>>>({});
  const [eventSites, setEventSites] = useState<Partial<Record<BodyEventType, EventSite[]>>>({});
  const [eventCharacter, setEventCharacter] = useState<Partial<Record<BodyEventType, string[]>>>({});
  // How many times, for the events that can repeat in a day. Absent means once.
  const [eventTimes, setEventTimes] = useState<Partial<Record<BodyEventType, number>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [savedOffline, setSavedOffline] = useState(false);
  const [showAllEvents, setShowAllEvents] = useState(false);
  // The day's saved entry could not be read (offline, usually), so the form
  // is empty without knowing whether the day has one.
  const [loadFailed, setLoadFailed] = useState(false);
  const checkInStyle = useCheckInStyle();
  // A half-done entry is kept on the phone (lib/body/check-in-draft.ts).
  // `dirtyRef` is set by the person's own changes, so that opening the form
  // and loading what is already saved does not itself count as a draft.
  const dirtyRef = useRef(false);
  const [restoredDraft, setRestoredDraft] = useState(false);
  // Bumped by "Start over" to load the day again without the draft.
  const [reloadKey, setReloadKey] = useState(0);
  const markDirty = () => { dirtyRef.current = true; };

  // profile.body_domains_active's DB default/history can still carry the
  // legacy 'exertion' value (see BODY_DOMAIN_ORDER's comment) — filtering
  // through CHECKIN_BODY_DOMAIN_ORDER.includes/BODY_DOMAINS lookups below
  // already drops anything not in the current config, same defensive
  // pattern the web app's own bodyClusterDetection.ts uses.
  const activeDomains = profile?.body_domains_active?.length
    ? CHECKIN_BODY_DOMAIN_ORDER.filter(d => profile.body_domains_active.includes(d) || BODY_DOMAINS[d].required)
    : CHECKIN_BODY_DOMAIN_ORDER;

  useEffect(() => {
    if (visible) trackBodyCheckInStarted();
  }, [visible]);

  useEffect(() => {
    if (selectedDate !== today) {
      const daysAgo = Math.round((parseDateString(today).getTime() - parseDateString(selectedDate).getTime()) / 86400000);
      trackBodyBackfillUsed(daysAgo);
    }
  }, [selectedDate, today]);

  // The body map is open whenever one of its symptoms is asked and:
  // - has an answer above 0, or
  // - has no answer yet and would start above 0: her typical value, or 5
  //   before she has one. Someone whose pain usually sits at 6 sees the map
  //   straight away, instead of only after moving the rating. The scale
  //   starts at 0, so a typical value of 1 is pain and opens it too.
  //   Sliders only: Numbers saves nothing for a question not answered, so
  //   there a skipped pain question does not ask where it hurt.
  const mapOpen = MAP_DOMAINS.some(d => activeDomains.includes(d)
    && (values[d] != null ? values[d]! > 0 : checkInStyle !== 'numbers' && (domainBaselines[d] ?? 5) > 0));
  const showBodyMap = mapOpen;

  useEffect(() => {
    if (mapOpen) trackBodyMapOpened();
  }, [mapOpen]);

  // An untouched slider records this domain's baseline rather than a flat 5,
  // so "typical for me" is what gets stored on a day nothing was changed. Same
  // rolling-median rule the detectors use, so the stored value and the value
  // it is later compared against come from one definition. Days before the one
  // being edited only — including it would fold a value into its own baseline.
  useEffect(() => {
    if (!user || !visible) return;
    let cancelled = false;
    loadBodyBaselines(user.id, selectedDate).then(next => {
      if (!cancelled) setDomainBaselines(next);
    });
    return () => { cancelled = true; };
  }, [user, visible, selectedDate]);

  useEffect(() => {
    if (!user || !visible) return;
    let cancelled = false;
    // Re-synced to true on every selectedDate/visible change, not just once
    // — see use-history.ts for why this needs the disable comment.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);

    (async () => {
      const { data: checkin, error: loadError } = await supabase
        .from('body_checkins').select('*').eq('user_id', user.id).eq('entry_date', selectedDate).maybeSingle();

      if (cancelled) return;

      if (checkin) {
        setCheckinId(checkin.id);
        const nextValues: DomainValues = {};
        for (const d of CHECKIN_BODY_DOMAIN_ORDER) {
          const v = checkin[d as keyof typeof checkin] as number | null | undefined;
          if (v !== null && v !== undefined) nextValues[d] = v;
        }
        setValues(nextValues);
        setPainDiffuse(checkin.pain_diffuse);
        setPainCharacter(checkin.pain_character ?? []);
        setBreathlessnessCharacter(checkin.breathlessness_character ?? []);
        setNote(checkin.note ?? '');
        setNoteExpanded(!!checkin.note);

        const { data: sites } = await supabase.from('body_pain_sites').select('*').eq('body_checkin_id', checkin.id);
        if (!cancelled) setPainSites((sites ?? []).map(s => ({ region: s.region, side: s.side, aspect: s.aspect })));
      } else {
        setCheckinId(null);
        setValues({});
        setPainDiffuse(false);
        setPainSites([]);
        setPainCharacter([]);
        setBreathlessnessCharacter([]);
        setNote('');
        setNoteExpanded(false);
      }

      const { data: events } = await supabase
        .from('body_events').select('*, body_event_sites(region, side)')
        .eq('user_id', user.id).eq('event_date', selectedDate);

      if (cancelled) return;

      const nextTicked = new Set<BodyEventType>();
      const nextIds: Partial<Record<BodyEventType, string>> = {};
      const nextSites: Partial<Record<BodyEventType, EventSite[]>> = {};
      const nextCharacter: Partial<Record<BodyEventType, string[]>> = {};
      const nextTimes: Partial<Record<BodyEventType, number>> = {};
      for (const ev of events ?? []) {
        const type = ev.event_type as BodyEventType;
        nextTicked.add(type);
        nextIds[type] = ev.id;
        const sitesForEvent = (ev as unknown as { body_event_sites: { region: string; side: BodySide | null }[] }).body_event_sites;
        if (sitesForEvent?.length) nextSites[type] = sitesForEvent.map(s => ({ region: s.region, side: s.side }));
        const characterForEvent = (ev as unknown as { character: string[] | null }).character;
        if (characterForEvent?.length) nextCharacter[type] = characterForEvent;
        const timesForEvent = (ev as unknown as { times?: number | null }).times;
        if (timesForEvent != null && timesForEvent > 1) nextTimes[type] = timesForEvent;
      }

      // An entry for this day still waiting in the outbox is newer than
      // anything the server holds (and is all there is offline), so the form
      // reopens on it. Server event ids are kept, so unticking an event that
      // is already on the server still removes it.
      const pending = pendingPayloads('body.save').filter(p => p.entryDate === selectedDate).at(-1);
      if (pending) {
        const f = pending.fields as Record<string, unknown>;
        if (!checkin) setCheckinId(PENDING_ENTRY);
        const nextValues: DomainValues = {};
        for (const d of CHECKIN_BODY_DOMAIN_ORDER) {
          const v = f[d];
          if (typeof v === 'number') nextValues[d] = v;
        }
        setValues(nextValues);
        setPainDiffuse(!!f.pain_diffuse);
        setPainCharacter((f.pain_character as string[] | undefined) ?? []);
        setBreathlessnessCharacter((f.breathlessness_character as string[] | undefined) ?? []);
        setNote((f.note as string | null) ?? '');
        setNoteExpanded(!!f.note);
        setPainSites(pending.painSites.map(s => ({ region: s.region, side: s.side, aspect: s.aspect }) as PainSite));
        nextTicked.clear();
        for (const k of Object.keys(nextSites) as BodyEventType[]) delete nextSites[k];
        for (const k of Object.keys(nextCharacter) as BodyEventType[]) delete nextCharacter[k];
        for (const k of Object.keys(nextTimes) as BodyEventType[]) delete nextTimes[k];
        for (const ev of pending.events) {
          if (ev.times != null && ev.times > 1) nextTimes[ev.type] = ev.times;
          nextTicked.add(ev.type);
          nextIds[ev.type] ??= ev.newId;
          if (ev.sites.length) nextSites[ev.type] = ev.sites.map(s => ({ region: s.region, side: s.side as BodySide | null }));
          if (ev.character?.length) nextCharacter[ev.type] = ev.character;
        }
      }

      // A draft is what the person last saw in this form, so it wins over the
      // saved entry it was started from.
      const draft = await readBodyDraft(user.id, selectedDate);
      if (cancelled) return;
      dirtyRef.current = false;
      setRestoredDraft(!!draft);
      if (draft) {
        setValues(draft.values);
        setPainDiffuse(draft.painDiffuse);
        setPainSites(draft.painSites as PainSite[]);
        setPainCharacter(draft.painCharacter);
        setBreathlessnessCharacter(draft.breathlessnessCharacter);
        setNote(draft.note);
        setNoteExpanded(!!draft.note);
        nextTicked.clear();
        for (const type of draft.tickedEvents) nextTicked.add(type);
        for (const k of Object.keys(nextSites) as BodyEventType[]) delete nextSites[k];
        for (const k of Object.keys(nextCharacter) as BodyEventType[]) delete nextCharacter[k];
        for (const k of Object.keys(nextTimes) as BodyEventType[]) delete nextTimes[k];
        Object.assign(nextTimes, draft.eventTimes ?? {});
        for (const [type, sites] of Object.entries(draft.eventSites)) nextSites[type as BodyEventType] = sites as EventSite[];
        for (const [type, tags] of Object.entries(draft.eventCharacter)) nextCharacter[type as BodyEventType] = tags;
      }

      setLoadFailed(!!loadError && !pending && !draft);
      setTickedEvents(nextTicked);
      setExistingEventIds(nextIds);
      setEventSites(nextSites);
      setEventCharacter(nextCharacter);
      setEventTimes(nextTimes);
      setLoading(false);
    })().catch(e => {
      // Anything thrown above (a draft that won't parse, storage) used to
      // leave the form on its loading state for good: the header and the
      // day toggle with nothing under them. Show the empty form and say the
      // day couldn't be read instead.
      console.warn('[body] could not load the day:', e);
      if (cancelled) return;
      setLoadFailed(true);
      setLoading(false);
    });

    return () => { cancelled = true; };
  }, [user, visible, selectedDate, reloadKey]);

  // Keep the draft current as the form changes. Only after a change the
  // person made, and never while the day is still loading.
  useEffect(() => {
    if (!user || !visible || loading || !dirtyRef.current) return;
    writeBodyDraft(user.id, selectedDate, {
      values, painDiffuse, painSites, painCharacter, breathlessnessCharacter, note,
      tickedEvents: [...tickedEvents], eventSites, eventCharacter, eventTimes,
    });
  }, [user, visible, loading, selectedDate, values, painDiffuse, painSites, painCharacter, breathlessnessCharacter, note, tickedEvents, eventSites, eventCharacter, eventTimes]);

  const startOver = () => {
    if (!user) return;
    clearBodyDraft(user.id, selectedDate);
    dirtyRef.current = false;
    setReloadKey(k => k + 1);
  };

  const painCharacterAnchor = activeDomains.includes('pain_widespread')
    ? 'pain_widespread'
    : activeDomains.includes('pain_mechanical')
      ? 'pain_mechanical'
      : null;
  const isEarlyLog = selectedDate === today && new Date().getHours() < BODY_EARLY_LOG_HOUR;

  const toggleEvent = (type: BodyEventType) => {
    markDirty();
    setTickedEvents(prev => {
      const next = new Set(prev);
      if (next.has(type)) {
        next.delete(type);
        setEventSites(s => ({ ...s, [type]: [] }));
        setEventCharacter(c => ({ ...c, [type]: [] }));
        setEventTimes(({ [type]: _dropped, ...rest }) => rest);
      } else {
        next.add(type);
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!user) return;
    setSaving(true);
    setError('');

    const retro = selectedDate !== today;
    const payload: Record<string, unknown> = {
      user_id: user.id,
      entry_date: selectedDate,
      pain_diffuse: painDiffuse,
      pain_character: painCharacter.filter(t => PAIN_CHARACTER_TAGS.includes(t)),
      breathlessness_character: breathlessnessCharacter.filter(t => BREATHLESSNESS_CHARACTER_TAGS.includes(t)),
      note: note || null,
      entered_retroactively: retro,
    };
    for (const d of activeDomains) {
      // Every domain the form showed stores what its slider was showing,
      // touched or not, so the form never claims a rating it didn't save. For
      // an untouched domain that is the rolling baseline — invented data, but
      // "typical for me" rather than a flat 5, which distorts the baselines it
      // feeds far less.
      //
      // activeDomains, not CHECKIN_BODY_DOMAIN_ORDER: a domain this person has
      // never turned on has no slider, so there is nothing it was showing and
      // nothing to invent. Iterating the full list wrote a value for every
      // domain in the app on every save, and a never-enabled domain has no
      // history for rollingBodyBaseline to work from, so that value was the 5
      // fallback — every day, forever. That is how a flat 5 for gut reached
      // History for someone who had never been offered the question.
      //
      // Domains that are off are omitted from the payload rather than written
      // as null, which is the rule the morning form already states: writes
      // touch only what is currently asked, so turning a domain off never
      // nulls the readings taken while it was on.
      //
      // Numbers asks one question per card and can skip one, or stop early.
      // There nothing was showing for a question not answered, so nothing is
      // saved for it: the same rule as the mind check-in's Numbers. Written
      // as null rather than left out, because the save merges into the day's
      // row: left out, skipping a rating saved earlier kept the old value,
      // which came back the next time the form opened. Stopping early leaves
      // earlier answers in `values`, so only an explicit skip clears one.
      if (checkInStyle === 'numbers') {
        payload[d] = values[d] ?? null;
      } else {
        payload[d] = values[d] ?? domainBaselines[d] ?? 5;
      }
    }

    // The whole entry goes as one command: the day's row, its pain sites and
    // its events, as the form now shows them. Sent now if the server can be
    // reached, kept on the phone otherwise. The handler (lib/offline/commands
    // .ts) reconciles against the server when it runs, so the delete-then-
    // insert steps that used to run here, each able to fail on its own, now
    // either all land or are all retried.
    const { user_id: _userId, entry_date: _entryDate, ...fields } = payload;
    if (checkinId) fields.edited_at = new Date().toISOString();
    const result = await submit(user.id, 'body.save', {
      entryDate: selectedDate,
      fields,
      painSites: painSites.map(s => ({ region: s.region, side: s.side, aspect: s.aspect })),
      events: BODY_EVENT_ORDER.filter(type => tickedEvents.has(type)).map(type => ({
        type,
        newId: Crypto.randomUUID(),
        retro,
        character: eventCharacter[type]?.length ? eventCharacter[type]! : null,
        times: COUNTED_BODY_EVENTS.includes(type) ? eventTimes[type] ?? 1 : 1,
        sites: (eventSites[type] ?? []).map(s => ({ region: s.region, side: s.side })),
      })),
      removedEventTypes: BODY_EVENT_ORDER.filter(type => type in existingEventIds && !tickedEvents.has(type)),
    });
    if (result.status === 'rejected') {
      console.error('[BodyCheckIn] save rejected:', result.error);
      setSaving(false);
      setError('That didn’t save. Your answers are still here. Try again.');
      return;
    }
    for (const type of tickedEvents) {
      if (!(type in existingEventIds)) trackBodyEventLogged(type);
    }

    const domainCount = activeDomains.filter(d => values[d] !== undefined).length;
    trackBodyCheckInCompleted(domainCount, tickedEvents.size, retro);

    clearBodyDraft(user.id, selectedDate);
    dirtyRef.current = false;
    setRestoredDraft(false);
    const queued = result.status === 'queued';
    setSaving(false);
    setSaved(true);
    setSavedOffline(queued);
    // Long enough to read: a line of text when it was kept on the phone.
    setTimeout(() => {
      setSaved(false);
      setSavedOffline(false);
      onClose();
    }, queued ? 2500 : 1500);
  };

  if (!user) return null;

  const dateShortcuts = [
    { label: 'Today', value: today },
    { label: 'Yesterday', value: addDays(today, -1) },
  ];
  // The selected chip already names Today or Yesterday; a written date is
  // only needed for a day the chips don't cover (opened on an older date).
  const dateOffShortcuts = !dateShortcuts.some(s => s.value === selectedDate);

  // Pieces both styles show.
  const titleRow = (
    // A plain title, as the mind check-in has. The body colour marks body
    // measurements (the dot beside each rating), not headings.
    <View style={styles.header}>
      <Text style={styles.title} accessibilityRole="header">Body check-in</Text>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
        <Text style={styles.closeText}>Close</Text>
      </Pressable>
    </View>
  );
  const dateChoice = (
    <View style={styles.dateBlock}>
      {dateOffShortcuts && <Text style={styles.dateLabel}>{friendlyDate(selectedDate, today)}</Text>}
      <View style={styles.dateShortcutRow} accessibilityRole="radiogroup">
        {dateShortcuts.map(({ label, value }) => (
          <ChoiceChip key={value} role="radio" label={label} selected={selectedDate === value} onPress={() => { dirtyRef.current = false; setSelectedDate(value); }} />
        ))}
      </View>
    </View>
  );
  const draftNotice = restoredDraft && (
    <View style={styles.draftNote}>
      <Text style={styles.draftNoteText}>Picked up where you left off. Nothing is saved until you press Save.</Text>
      <Pressable onPress={startOver} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Text style={styles.textActionLabel}>Start over</Text>
      </Pressable>
    </View>
  );
  const bodyMapControls = (
    <>
      <BodyMap sites={painSites} onChange={sites => { markDirty(); setPainSites(sites); }} />
      <Pressable
        onPress={() => { markDirty(); setPainDiffuse(prev => !prev); }}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: painDiffuse }}
        style={({ pressed }) => [styles.checkRow, styles.checkRowSeparate, pressed && styles.pressed]}>
        <View style={[styles.checkbox, painDiffuse && styles.checkboxOn]}>
          {painDiffuse && <Text style={styles.checkboxTick}>✓</Text>}
        </View>
        <Text style={styles.checkLabel}>All over: can’t pin it anywhere</Text>
      </Pressable>
    </>
  );
  const bodyMapSection = (
    <>
      <Text style={styles.cardTitle}>Where does it hurt or feel unstable?</Text>
      {bodyMapControls}
    </>
  );
  // Numbers asks where on a card of its own, straight after the last of the
  // two questions that share the map, while the pain is still in mind.
  const whereAfter = [...activeDomains].reverse().find(d => MAP_DOMAINS.includes(d));
  const placesLine = painSites.length > 0
    ? `${painSites.length} ${painSites.length === 1 ? 'place' : 'places'} marked${painDiffuse ? ', and all over' : ''}`
    : painDiffuse ? 'Marked as all over' : 'No places marked';
  const loadNotice = loadFailed && (
    <View style={styles.draftNote} accessibilityRole="alert">
      <Text style={styles.draftNoteText}>This day couldn’t be loaded, so it opens empty. If you’ve already logged it, wait until you’re back online to change it.</Text>
    </View>
  );
  const relevantEvents = BODY_EVENT_ORDER.filter(type => tickedEvents.has(type) || EVENT_DOMAINS[type].some(d => activeDomains.includes(d)));
  const hiddenEvents = BODY_EVENT_ORDER.length - relevantEvents.length;
  const shownEvents = showAllEvents ? BODY_EVENT_ORDER : relevantEvents;
  const eventsSection = (
    <>
      <Text style={styles.cardTitle}>Anything happen {selectedDate === today ? 'today' : 'that day'}?</Text>
      <View>
        {shownEvents.map(type => {
          const config = BODY_EVENTS[type];
          const ticked = tickedEvents.has(type);
          return (
            <View key={type}>
              <Pressable
                onPress={() => toggleEvent(type)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: ticked }}
                accessibilityLabel={config.hint ? `${config.label}. ${config.hint}` : config.label}
                style={({ pressed }) => [styles.checkRow, pressed && styles.pressed]}>
                <View style={[styles.checkbox, ticked && styles.checkboxOn]}>
                  {ticked && <Text style={styles.checkboxTick}>✓</Text>}
                </View>
                <View style={styles.checkText}>
                  <Text style={styles.checkLabel}>{config.label}</Text>
                  {config.hint && <Text style={styles.checkHint}>{config.hint}</Text>}
                </View>
              </Pressable>
              {ticked && COUNTED_BODY_EVENTS.includes(type) && (
                <View style={styles.timesBlock}>
                  <Text style={styles.timesLabel}>How many times?</Text>
                  <View style={styles.timesRow} accessibilityRole="radiogroup">
                    {BODY_EVENT_TIMES.map(({ value, label }) => (
                      <ChoiceChip
                        key={value}
                        role="radio"
                        label={label}
                        accessibilityLabel={`${config.label}: ${label.toLowerCase()}`}
                        selected={(eventTimes[type] ?? 1) === value}
                        onPress={() => { markDirty(); setEventTimes(prev => ({ ...prev, [type]: value })); }}
                        style={styles.timesChip}
                      />
                    ))}
                  </View>
                </View>
              )}
              {ticked && config.sitePrompt && (
                <EventSitePicker eventType={type} sites={eventSites[type] ?? []} onChange={sites => { markDirty(); setEventSites(prev => ({ ...prev, [type]: sites })); }} />
              )}
              {ticked && config.characterPrompt && (
                <CharacterTags options={REACTION_CHARACTER_TAGS} selected={eventCharacter[type] ?? []} onChange={tags => { markDirty(); setEventCharacter(prev => ({ ...prev, [type]: tags })); }} />
              )}
            </View>
          );
        })}
        {hiddenEvents > 0 && !showAllEvents && (
          <Pressable onPress={() => setShowAllEvents(true)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
            <Text style={styles.textActionLabel}>Show {hiddenEvents} more</Text>
          </Pressable>
        )}
      </View>
    </>
  );
  const earlyLogNote = (d: BodyDomainType) => (isEarlyLog && BODY_EARLY_LOG_SENSITIVE_DOMAINS.includes(d)
    ? "The day isn't over yet. You can come back and edit this later."
    : undefined);
  // Pain and breathlessness ask what it felt like once there is a rating to
  // go with it. `shown` lets a Numbers card count the number on it before
  // Next confirms it.
  const characterTagsFor = (d: BodyDomainType, shown: DomainValues) => {
    if (d === painCharacterAnchor && ((shown.pain_mechanical ?? 0) > 0 || (shown.pain_widespread ?? 0) > 0)) {
      return <CharacterTags options={PAIN_CHARACTER_TAGS} selected={painCharacter} onChange={tags => { markDirty(); setPainCharacter(tags); }} />;
    }
    if (d === 'breathlessness' && (shown.breathlessness ?? 0) > 0) {
      return <CharacterTags options={BREATHLESSNESS_CHARACTER_TAGS} selected={breathlessnessCharacter} onChange={tags => { markDirty(); setBreathlessnessCharacter(tags); }} />;
    }
    return null;
  };
  const saveLabel = saved ? 'Saved' : checkinId ? 'Save changes' : 'Save';

  // Saved: "Logged" on its own screen for a second and a half, as the mind
  // check-in shows it, and read out by a screen reader. The body
  // check-ins carry no Get support now link at all (removed 2026-12-26); it
  // stays in Settings and at the foot of the mind check-ins.
  if (saved) {
    const whose = selectedDate === today ? 'Today’s' : selectedDate === addDays(today, -1) ? 'Yesterday’s' : 'That day’s';
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <View style={[styles.root, styles.logged]} accessibilityLiveRegion="polite">
          <Text style={styles.loggedTitle}>Logged</Text>
          <Text style={styles.loggedLine}>
            {savedOffline ? 'Saved on this phone. It will sync when you’re back online.' : `${whose} body check-in is saved.`}
          </Text>
        </View>
      </Modal>
    );
  }

  // ── Numbers: one question per card ──────────────────────────────────────
  //
  // The mind check-in's QuestionCards, fed the body questions: the label is
  // the card's heading and the hint is the question, all in the one body
  // colour. Exhaustion is required and last in CHECKIN_BODY_DOMAIN_ORDER, so
  // it is always the final card. The day choice stays at the top of every
  // card (changing it loads that day, as on the sliders screen). Where it
  // hurt is a card of its own, after the last pain or instability question
  // scored above 0; events and the note are on "Ready to save".
  //
  // Each answered card goes into `values`, so the draft keeps it. Reopened on
  // a draft or a saved entry, the cards start at the first question with no
  // answer, or on "Ready to save" when every one has one.
  if (checkInStyle === 'numbers') {
    const header = (
      <View>
        {titleRow}
        {dateChoice}
        {!loading && draftNotice}
        {!loading && loadNotice}
      </View>
    );
    const questions: CardQuestion[] = activeDomains.map(d => ({
      key: d,
      label: BODY_DOMAINS[d].label,
      hint: BODY_DOMAINS[d].hint,
      required: BODY_DOMAINS[d].required,
      low: BODY_DOMAINS[d].lowAnchor,
      high: BODY_DOMAINS[d].highAnchor,
      color: th.data.body,
      typical: domainBaselines[d],
      zero: true,
      note: earlyLogNote(d),
    }));
    const firstOpen = activeDomains.findIndex(d => values[d] == null);
    const contentStyle = { paddingTop, paddingBottom: 48 + bottomInset };
    return (
      <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
        <ModalKeyboardView fullScreen style={styles.root}>
          {loading ? (
            <ScrollView contentContainerStyle={[styles.numbersLoading, contentStyle]}>{header}</ScrollView>
          ) : (
            <QuestionCards
              key={`${selectedDate}:${reloadKey}`}
              header={header}
              questions={questions}
              answers={values}
              onAnswer={(key, value) => {
                markDirty();
                setValues(prev => {
                  const next = { ...prev };
                  if (value == null) delete next[key as BodyDomainType];
                  else next[key as BodyDomainType] = value;
                  return next;
                });
              }}
              initialStep={firstOpen === -1 ? questions.length : firstOpen}
              groupLabel="Body"
              canSave={Object.keys(values).length > 0 || tickedEvents.size > 0 || painSites.length > 0 || note.trim().length > 0}
              renderExtra={(key, value) => characterTagsFor(key as BodyDomainType, { ...values, [key]: value })}
              followUp={whereAfter ? {
                afterKey: whereAfter,
                when: a => MAP_DOMAINS.some(d => (a[d] ?? 0) > 0),
                label: 'Where it hurt or felt unstable',
                title: 'Where was it?',
                content: bodyMapControls,
              } : undefined}
              summaryExtra={({ openFollowUp }) => (
                <>
                  {showBodyMap && (
                    <View style={[styles.summarySection, styles.placesRow]}>
                      <Text style={styles.placesText}>{placesLine}</Text>
                      <Pressable onPress={openFollowUp} accessibilityRole="button" accessibilityLabel={`${placesLine}. ${painSites.length > 0 || painDiffuse ? 'Change' : 'Add'}`} style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
                        <Text style={styles.textActionLabel}>{painSites.length > 0 || painDiffuse ? 'Change' : 'Add'}</Text>
                      </Pressable>
                    </View>
                  )}
                  <View style={styles.summarySection}>{eventsSection}</View>
                </>
              )}
              notes={note}
              onNotesChange={t => { markDirty(); setNote(t); }}
              notesMax={500}
              notesPlaceholder="Anything else worth remembering?"
              status={savedOffline ? 'Saved on this phone. It will sync when you’re back online.' : undefined}
              saving={saving}
              saveError={error || null}
              saveLabel={saveLabel}
              onSave={handleSave}
              contentStyle={contentStyle}
              avoidKeyboard={false}
            />
          )}
        </ModalKeyboardView>
      </Modal>
    );
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <ModalKeyboardView fullScreen style={styles.root}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingTop }]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={scrollEnabled}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets>
          {titleRow}
          {dateChoice}

          {!loading && (
            <>
              {draftNotice}
              {loadNotice}

              <View style={styles.ratings}>
                {activeDomains.map(d => {
                  // What every slider is showing, touched or not: an
                  // untouched one rests on its typical value and saves it, so
                  // "what did it feel like" goes by that number too.
                  const shownValues: DomainValues = {};
                  for (const a of activeDomains) shownValues[a] = values[a] ?? domainBaselines[a] ?? 5;
                  const config = BODY_DOMAINS[d];
                  const shown = values[d] ?? domainBaselines[d] ?? 5;
                  const change = (v: number) => { markDirty(); setValues(prev => ({ ...prev, [d]: v })); };
                  return (
                    <View key={d}>
                      <DomainSlider
                        onSlidingStart={() => setScrollEnabled(false)}
                        onSlidingComplete={() => setScrollEnabled(true)}
                        domain={d}
                        min={0}
                        label={config.label}
                        hint={config.hint}
                        lowLabel={config.lowAnchor}
                        highLabel={config.highAnchor}
                        value={shown}
                        onChange={change}
                        color={th.data.body}
                        note={earlyLogNote(d)}
                      />
                      {characterTagsFor(d, shownValues)}
                    </View>
                  );
                })}
              </View>

              {showBodyMap && <View style={styles.card}>{bodyMapSection}</View>}

              <View style={styles.card}>{eventsSection}</View>

              {noteExpanded ? (
                <View style={styles.noteBox}>
                  <TextInput
                    value={note}
                    onChangeText={t => { markDirty(); setNote(t.slice(0, 500)); }}
                    placeholder="Anything else worth remembering?"
                    placeholderTextColor={th.colors.inkMuted}
                    accessibilityLabel="Note, optional"
                    multiline
                    style={styles.noteInput}
                  />
                </View>
              ) : (
                <Pressable onPress={() => setNoteExpanded(true)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, styles.addNote, pressed && styles.pressed]}>
                  <Text style={styles.textActionLabel}>Add a note</Text>
                </Pressable>
              )}

              {error ? <Text style={styles.errorText}>{error}</Text> : null}
            </>
          )}
        </ScrollView>
        {/* Save pinned in a footer, as in the mind check-in's Sliders form:
            inline it sat far below the fold, under every rating and event.
            This is a full-screen modal, so the tab bar isn't under it; only
            the home indicator is. */}
        {!loading && (
          <View style={[styles.footer, { paddingBottom: 8 + bottomInset }]}>
            {savedOffline && (
              <Text style={styles.savedNote}>Saved on this phone. It will sync when you’re back online.</Text>
            )}
            <PrimaryButton large label={saved ? 'Saved' : error ? 'Try again' : checkinId ? 'Save changes' : 'Save'} onPress={handleSave} saving={saving} />
          </View>
        )}
      </ModalKeyboardView>
    </Modal>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { flex: 1, backgroundColor: th.colors.ground },
  // paddingTop comes from useModalTopPadding.
  content: { paddingHorizontal: 20, paddingBottom: 24 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  title: { fontSize: th.fs(26), color: th.colors.ink, fontWeight: '600', letterSpacing: -0.2 },
  close: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  closeText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  dateBlock: { marginBottom: 24, gap: 10 },
  dateLabel: { fontSize: th.fs(15), lineHeight: th.fs(20), color: th.colors.inkMuted },
  dateShortcutRow: { flexDirection: 'row', gap: SIZE.gap, flexWrap: 'wrap' },
  draftNote: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20, padding: 14, borderRadius: RADIUS.field, backgroundColor: th.colors.raised },
  draftNoteText: { flex: 1, fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.ink },
  ratings: { gap: 32, marginBottom: 28 },
  numbersLoading: { paddingHorizontal: 20 },
  // A part of "Ready to save" (body map, events), split from the rest by a
  // hairline rather than drawn as a card inside the card.
  summarySection: { gap: 12, paddingTop: 16, borderTopWidth: 1, borderTopColor: th.colors.line },
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.card, padding: SPACE['4'], marginBottom: 16, gap: 12 },
  cardTitle: { fontSize: th.fs(16), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink },
  // A tick box and its words, as one target at least 44px tall.
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.control, paddingVertical: 6 },
  checkRowSeparate: { marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: th.colors.line },
  // Off: an empty outlined box. On: filled, with a tick. The tick carries the
  // state as well as the fill.
  checkbox: { width: 24, height: 24, borderRadius: INNER_RADIUS.tile, borderWidth: 1.5, borderColor: th.colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  checkboxOn: { borderColor: th.colors.brand, backgroundColor: th.colors.brand },
  checkboxTick: { fontSize: 15, lineHeight: 18, fontWeight: '700', color: th.colors.onBrand },
  checkText: { flex: 1 },
  checkLabel: { fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.ink, flexShrink: 1 },
  checkHint: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, marginTop: 1 },
  noteBox: { borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 16 },
  noteInput: { color: th.colors.ink, fontSize: th.fs(15), lineHeight: th.fs(21), minHeight: 66, textAlignVertical: 'top', padding: 0 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center' },
  addNote: { alignSelf: 'flex-start', marginBottom: 12 },
  textActionLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  errorText: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },
  savedNote: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.inkMuted, marginBottom: 8, textAlign: 'center' },
  footer: { borderTopWidth: 1, borderTopColor: th.colors.line, paddingHorizontal: 20, paddingTop: 12, backgroundColor: th.colors.ground },
  // "2 places marked" and Change, on Ready to save.
  placesRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  placesText: { flex: 1, fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.ink },
  // Under a ticked event that can repeat in a day. It opens on Once, so
  // ticking the event is still a single tap.
  timesBlock: { marginTop: 4, marginBottom: 8, padding: 14, borderRadius: RADIUS.field, borderWidth: 1, borderColor: th.colors.line, gap: 10 },
  timesLabel: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  timesRow: { flexDirection: 'row', gap: SIZE.gap },
  timesChip: { flex: 1 },
  // "Logged", for a second and a half, as the mind check-in shows it.
  logged: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  loggedTitle: { fontSize: th.fs(15), lineHeight: th.fs(21), color: th.colors.inkMuted, marginBottom: 6 },
  loggedLine: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, textAlign: 'center' },
  pressed: { opacity: 0.6 },
}));
