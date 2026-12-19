import type { BodyAspect, BodyDomainType, BodyEventType } from '@/lib/supabase';

// Direct port of the web app's src/lib/body/constants.ts — pure data/config,
// unchanged. Ported wholesale (including BODY_MAP_REGIONS/BodyMap-only bits
// not consumed until a later chunk) rather than trimmed to just what
// chunk 1 needs, same as this port's types-first precedent elsewhere.

export interface BodyDomainConfig {
  key: BodyDomainType;
  label: string;
  hint: string;
  lowAnchor: string | null;
  highAnchor: string;
  /** True for domains that must only appear in the evening check-in — filtered
   *  out of the morning form by this property, not a hardcoded list. */
  eveningOnly?: boolean;
  /** True for domains that can't be deactivated — excluded from the toggle
   *  list in BodyTrackingSheet and always included in the check-in form
   *  regardless of profiles.body_domains_active. */
  required?: boolean;
  /** True for domains no longer written to (currently only `pain`, split into
   *  pain_mechanical/pain_widespread — see PAIN_SPLIT_BOUNDARY_DATE below).
   *  Excluded from CHECKIN_BODY_DOMAIN_ORDER (the evening form and the
   *  Settings toggle list) but kept in BODY_DOMAIN_ORDER so History and
   *  detection keep reading pre-boundary rows exactly as before. */
  deprecated?: boolean;
}

/** Date the `pain` column was deprecated and split into `pain_mechanical`
 *  and `pain_widespread`. Pain data before this date is one combined number
 *  covering both; data from this date on lives in the two split columns.
 *  Any future detection work must treat pre- and post-boundary pain as
 *  separate series — never concatenate them into one, since mechanical and
 *  widespread pain often move in opposite directions, which is exactly the
 *  signal the split exists to preserve. */
export const PAIN_SPLIT_BOUNDARY_DATE = '2026-08-20';

// Fixed order — append new domains rather than inserting, so historical row
// ordering stays stable. `brain_fog` is the one exception: it went in before
// `exhaustion` rather than after, because exhaustion has to stay last (see
// below). Safe for the same reason exhaustion's own repositioning was —
// nothing depends on array position, only on which domains are present. `pain` stays in this list (deprecated, not removed) purely
// so History and detection keep iterating it for pre-boundary rows; it's
// filtered out of the check-in form and Settings toggle list via
// CHECKIN_BODY_DOMAIN_ORDER below. `exhaustion` is deliberately LAST despite
// being one of the earliest domains added — it is the end-of-day exhaustion
// wrap-up question and reads oddly asked (or shown) anywhere but last. Nothing else in the codebase depends on array
// position, only on which domains are present, so this one repositioning
// is safe; still, don't reorder further without checking.
export const BODY_DOMAIN_ORDER: BodyDomainType[] = [
  'fatigue',
  'pain',
  'pain_mechanical',
  'pain_widespread',
  'joint_instability',
  'breathlessness',
  'orthostatic',
  'gut',
  'brain_fog',
  'exhaustion',
];

export const BODY_DOMAINS: Record<BodyDomainType, BodyDomainConfig> = {
  fatigue: {
    key: 'fatigue',
    label: 'Fatigue across the day',
    hint: 'Taking the day as a whole, how heavy did your body feel?',
    lowAnchor: 'Light',
    highAnchor: 'Heavy all day',
  },
  pain: {
    key: 'pain',
    label: 'Pain',
    hint: 'One number for everything that hurt, wherever it was.',
    lowAnchor: null,
    highAnchor: 'Severe',
    deprecated: true,
  },
  pain_mechanical: {
    key: 'pain_mechanical',
    label: 'Joint & muscle pain',
    hint: 'Specific places you could point to.',
    lowAnchor: 'None',
    highAnchor: 'Severe',
  },
  pain_widespread: {
    key: 'pain_widespread',
    label: 'Widespread pain',
    hint: 'Aching or burning all over, skin sore to touch.',
    lowAnchor: 'None',
    highAnchor: 'Severe',
  },
  joint_instability: {
    key: 'joint_instability',
    label: 'Joint instability',
    hint: 'Joints that feel loose or give way, and the work of holding yourself together.',
    lowAnchor: 'Steady',
    highAnchor: 'Unstable',
  },
  breathlessness: {
    key: 'breathlessness',
    label: 'Breathing',
    hint: 'Air hunger, breathless on effort, or a tight chest.',
    lowAnchor: 'Easy',
    highAnchor: 'Hard work',
  },
  orthostatic: {
    key: 'orthostatic',
    label: 'Dizziness',
    hint: 'Lightheaded or greying out when you stand up, or your heart racing.',
    lowAnchor: 'None',
    highAnchor: 'Severe',
  },
  gut: {
    key: 'gut',
    label: 'Gut',
    hint: 'Nausea, bloating, cramping, or things moving too fast or too slow.',
    lowAnchor: 'Settled',
    highAnchor: 'Very unsettled',
  },
  brain_fog: {
    key: 'brain_fog',
    label: 'Brain fog',
    hint: 'Woolly thinking, losing the thread, reaching for words.',
    lowAnchor: 'Clear',
    highAnchor: 'Foggy',
  },
  exhaustion: {
    key: 'exhaustion',
    label: 'End of day exhaustion',
    hint: 'Right now, this evening, at the end of it.',
    lowAnchor: 'None',
    highAnchor: 'Wrung out',
    eveningOnly: true,
    required: true,
  },
};

// The evening check-in form and the Settings per-domain toggle list both
// consume this — the full BODY_DOMAIN_ORDER minus deprecated domains, so
// `pain` never appears as editable again while History and detection (which
// use BODY_DOMAIN_ORDER directly) are unaffected.
export const CHECKIN_BODY_DOMAIN_ORDER: BodyDomainType[] = BODY_DOMAIN_ORDER.filter(
  d => !BODY_DOMAINS[d].deprecated
);

// ── The morning check-in ────────────────────────────────────────────────────
//
// This used to be a fixed three — fatigue, pain, dizziness — chosen for speed
// rather than because those are the three that differ on waking. They are not.
// Morning stiffness is a recognised feature of inflammatory arthritis and
// joint_instability is the domain closest to it, yet it could not be asked;
// nor could gut, brain fog or breathlessness, all of which are different at 8am
// than at 9pm for the people this app is for. A fixed list also contradicted
// the evening check-in's whole premise, which is that the person picks.
//
// The old list also still contained `pain`, deprecated since the
// mechanical/widespread split, so the form kept writing morning_pain while
// everything reading pain looked for morning_pain_mechanical. See
// 20260918000006_morning_domain_choice.sql.

/** Everything the morning form may offer: the evening list, minus the domains
 *  that only make sense at the end of a day. `exhaustion` is the end-of-day
 *  wrap-up question and means nothing at 8am; `pain` is already excluded by
 *  CHECKIN_BODY_DOMAIN_ORDER for being deprecated. */
export const MORNING_CAPABLE_DOMAIN_ORDER: BodyDomainType[] =
  CHECKIN_BODY_DOMAIN_ORDER.filter(d => !BODY_DOMAINS[d].eveningOnly);

/** Every domain a morning_* column exists for, in BODY_DOMAIN_ORDER order —
 *  including the deprecated `pain`, whose pre-split morning readings are real
 *  data someone logged and must keep rendering. Read paths (History, the
 *  report, morning-vs-evening detection) use this; only the form itself uses
 *  resolveMorningDomains, because only the form is deciding what to ask. */
export const MORNING_READABLE_DOMAIN_ORDER: BodyDomainType[] = BODY_DOMAIN_ORDER.filter(
  d => !BODY_DOMAINS[d].eveningOnly && (!BODY_DOMAINS[d].deprecated || d === 'pain'),
);

/** Kept small on purpose. The morning form is answered by someone newly awake
 *  and often in a flare — the reason the old list was three was sound, even if
 *  the particular three were not. The constraint people accept is "pick your
 *  few", not "we picked for you". */
export const MORNING_DOMAIN_LIMIT = 4;

/** What profiles.body_morning_domains defaults to: the old fixed three, with
 *  pain_mechanical standing in for the deprecated combined pain. */
export const DEFAULT_MORNING_DOMAINS: BodyDomainType[] =
  ['fatigue', 'pain_mechanical', 'orthostatic'];

/**
 * The domains this person's morning check-in actually asks.
 *
 * Intersected with the evening list, not merely read: a morning series earns
 * its place by contrasting with an evening one, so tracking something only in
 * the morning gives up the comparison that makes it worth asking. Anything
 * stale — a domain since switched off, or one of the fixed three from before
 * this was a choice — falls out here rather than at the write path.
 */
export function resolveMorningDomains(
  chosen: string[] | null | undefined,
  activeEvening: BodyDomainType[] | null | undefined,
): BodyDomainType[] {
  const evening = activeEvening?.length ? activeEvening : CHECKIN_BODY_DOMAIN_ORDER;
  const wanted = chosen?.length ? chosen : DEFAULT_MORNING_DOMAINS;
  return MORNING_CAPABLE_DOMAIN_ORDER
    .filter(d => wanted.includes(d) && evening.includes(d))
    .slice(0, MORNING_DOMAIN_LIMIT);
}

/** Domains for which logging before the day is effectively over deserves a quiet inline hint. */
export const BODY_EARLY_LOG_SENSITIVE_DOMAINS: BodyDomainType[] = [];
export const BODY_EARLY_LOG_HOUR = 19; // local hour before which the early-log hint shows

// ── Character tags ───────────────────────────────────────────────────────────
//
// Descriptive context, like the body map — not scored, never a domain, never
// enters correlation/pattern logic. Persisted to body_checkins.pain_character
// / breathlessness_character. Validated here and at the write path rather
// than with a DB CHECK constraint, since this vocabulary is expected to
// change and a constraint would need a migration every time it does.
// Plain descriptions of sensation only — never label these as a screening
// tool, never group them under condition names, never surface an
// interpretation of what a combination might mean.

/** Shown when pain_mechanical or pain_widespread scores above 0 — one shared set for both. */
export const PAIN_CHARACTER_TAGS: string[] = [
  'aching',
  'burning',
  'electric or shooting',
  'pins and needles',
  'numbness',
  'skin sore to touch',
  'throbbing',
  'stiff',
];

/** Shown when breathlessness scores above 0. */
export const BREATHLESSNESS_CHARACTER_TAGS: string[] = [
  "can't get a full breath",
  'breathless on effort',
  'chest feels tight',
  'breathless when upright',
  'breathless at rest',
];

// ── Events ────────────────────────────────────────────────────────────────────
//
// Display order is fixed, matching the checklist order in BodyCheckIn.

export interface BodyEventConfig {
  key: BodyEventType;
  label: string;
  hint: string | null;
  sitePrompt: boolean; // only subluxation and injury prompt for a site
  /** True for event types that prompt for descriptive character tags instead of a site — currently only reaction. */
  characterPrompt?: boolean;
}

/** Shown when a 'reaction' event is ticked — same descriptive, non-scored intent as PAIN_CHARACTER_TAGS. */
export const REACTION_CHARACTER_TAGS: string[] = [
  'flushing',
  'hives',
  'sudden gut upset',
  'racing heart',
  'itching',
  'swelling',
];

/** Events that can happen more than once in a day, so the check-in asks how
 *  many times (body_events.times: 1 once, 2 twice, 3 three or more). The
 *  others are a beginning (a crash, a bad headache) or are told apart by where
 *  (an injury). */
export const COUNTED_BODY_EVENTS: BodyEventType[] = ['subluxation', 'presyncope', 'reaction', 'palpitations'];

export const BODY_EVENT_TIMES: { value: number; label: string }[] = [
  { value: 1, label: 'Once' },
  { value: 2, label: 'Twice' },
  { value: 3, label: '3 or more' },
];

export const BODY_EVENT_ORDER: BodyEventType[] = [
  'subluxation',
  'presyncope',
  'migraine_onset',
  'crash_onset',
  'reaction',
  'injury',
  'palpitations',
];

export const BODY_EVENTS: Record<BodyEventType, BodyEventConfig> = {
  subluxation: {
    key: 'subluxation',
    label: 'A joint went out',
    hint: 'Partly or fully out of place',
    sitePrompt: true,
  },
  presyncope: {
    key: 'presyncope',
    label: 'Nearly fainted, or did',
    hint: null,
    sitePrompt: false,
  },
  migraine_onset: {
    key: 'migraine_onset',
    // Described, not diagnosed: the app names no conditions (design-system README).
    label: 'Bad headache started',
    hint: 'Onset, not a continuing one',
    sitePrompt: false,
  },
  crash_onset: {
    key: 'crash_onset',
    label: 'A crash began',
    hint: 'Payback after exertion',
    sitePrompt: false,
  },
  reaction: {
    key: 'reaction',
    label: 'Reaction',
    hint: 'Flushing, hives, sudden gut',
    characterPrompt: true,
    sitePrompt: false,
  },
  injury: {
    key: 'injury',
    label: 'Injury or strain',
    hint: null,
    sitePrompt: true,
  },
  palpitations: {
    key: 'palpitations',
    label: 'Palpitations',
    hint: 'Heart racing, pounding, or skipping beats',
    sitePrompt: false,
  },
};

// ── Site lists ────────────────────────────────────────────────────────────────
//
// `region` is the exact string persisted to body_pain_sites.region / body_event_sites.region.
// `midline` regions never prompt for a side (side is stored as null).

export interface BodySiteOption {
  region: string;
  label: string;
  midline: boolean;
}

/** Sites offered by EventSitePicker when "subluxation" is ticked. */
export const SUBLUXATION_SITES: BodySiteOption[] = [
  { region: 'jaw', label: 'Jaw', midline: false },
  { region: 'neck', label: 'Neck', midline: true },
  { region: 'shoulder', label: 'Shoulder', midline: false },
  { region: 'elbow', label: 'Elbow', midline: false },
  { region: 'wrist', label: 'Wrist', midline: false },
  { region: 'fingers', label: 'Fingers', midline: false },
  { region: 'thumb', label: 'Thumb', midline: false },
  { region: 'ribs', label: 'Ribs', midline: true },
  { region: 'hip', label: 'Hip', midline: false },
  { region: 'kneecap', label: 'Kneecap', midline: false },
  { region: 'knee', label: 'Knee', midline: false },
  { region: 'ankle', label: 'Ankle', midline: false },
  { region: 'toes', label: 'Toes', midline: false },
];

/** Sites offered by EventSitePicker when "injury" is ticked. */
export const INJURY_SITES: BodySiteOption[] = [
  { region: 'neck', label: 'Neck', midline: true },
  { region: 'shoulder', label: 'Shoulder', midline: false },
  { region: 'upper_back', label: 'Upper back', midline: true },
  { region: 'elbow', label: 'Elbow', midline: false },
  { region: 'wrist', label: 'Wrist', midline: false },
  { region: 'hand', label: 'Hand', midline: false },
  { region: 'ribs', label: 'Ribs', midline: true },
  { region: 'low_back', label: 'Low back', midline: true },
  { region: 'hip', label: 'Hip', midline: false },
  { region: 'groin', label: 'Groin', midline: false },
  { region: 'hamstring', label: 'Hamstring', midline: false },
  { region: 'knee', label: 'Knee', midline: false },
  { region: 'calf', label: 'Calf', midline: false },
  { region: 'ankle', label: 'Ankle', midline: false },
  { region: 'foot', label: 'Foot', midline: false },
];

/** Only these two event types prompt for a site (see BodyEventConfig.sitePrompt). */
export const EVENT_SITE_LISTS: Partial<Record<BodyEventType, BodySiteOption[]>> = {
  subluxation: SUBLUXATION_SITES,
  injury: INJURY_SITES,
};

// ── Body map regions ─────────────────────────────────────────────────────────
//
// Used by BodyMap (hex tap targets, not ported until a later chunk) and its
// peer text-list mode. Region keys are persisted to body_pain_sites.region —
// they intentionally overlap with the event site region keys above where
// they refer to the same body part (e.g. 'shoulder', 'knee'), so the same
// region string means the same thing regardless of context.
//
// Laterality is anatomical, not visual: on the front view the viewer's left is the
// subject's right, and it flips on the back view. BodyMap is responsible for that
// mapping — this file only enumerates which regions exist per aspect.

export const BODY_MAP_REGIONS: Record<BodyAspect, BodySiteOption[]> = {
  front: [
    { region: 'jaw', label: 'Jaw', midline: false },
    { region: 'neck', label: 'Neck', midline: true },
    { region: 'shoulder', label: 'Shoulder', midline: false },
    { region: 'ribs', label: 'Ribs', midline: true },
    { region: 'elbow', label: 'Elbow', midline: false },
    { region: 'hip', label: 'Hip', midline: false },
    { region: 'wrist', label: 'Wrist', midline: false },
    { region: 'fingers', label: 'Fingers', midline: false },
    { region: 'knee', label: 'Knee', midline: false },
    { region: 'ankle', label: 'Ankle', midline: false },
  ],
  back: [
    { region: 'neck', label: 'Neck', midline: true },
    { region: 'shoulder', label: 'Shoulder', midline: false },
    { region: 'shoulder_blade', label: 'Shoulder blade', midline: false },
    { region: 'elbow', label: 'Elbow', midline: false },
    { region: 'low_back', label: 'Low back', midline: true },
    { region: 'si_joint', label: 'SI joint', midline: false },
    { region: 'wrist', label: 'Wrist', midline: false },
    { region: 'knee', label: 'Knee', midline: false },
    { region: 'ankle', label: 'Ankle', midline: false },
  ],
};
