import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthClient } from '@supabase/auth-js';
import { FunctionsClient } from '@supabase/functions-js';
import { PostgrestClient } from '@supabase/postgrest-js';
import { AppState } from 'react-native';

import { createDemoClient } from '@/lib/demo/fake-supabase';
import { isOnline } from '@/lib/offline/connectivity';

/** The website demo: sample data held in memory, no network, no sign-in.
 *  Inlined at build time like the variables below, so an App Store build can
 *  never end up in it. */
export const IS_DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

// These are inlined at build time, so a build made without them produces an
// app that cannot reach the database at all — and the client's own error
// ("supabaseUrl is required") arrives as a white screen at module load, with
// nothing naming the cause. .env is gitignored and eas.json declares no env
// block, so the values come from EAS environment variables: if a build profile
// ever stops resolving them, this is the line that says so.
if (!IS_DEMO && (!supabaseUrl || !supabaseAnonKey)) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. '
    + 'Locally these come from .env; in a build they come from the EAS '
    + 'environment variables for that profile.',
  );
}

/** The parts of Supabase this app uses: sign-in, tables, edge functions. */
export interface SupabaseClient {
  auth: InstanceType<typeof AuthClient>;
  from: PostgrestClient['from'];
  functions: FunctionsClient;
}

// Built from Supabase's own sub-packages rather than @supabase/supabase-js's
// createClient, which also constructs file storage and realtime clients this
// app never uses (~110 KB of bundle). The wiring below mirrors what
// createClient does for these three (supabase-js 2.112.3, SupabaseClient's
// constructor and fetchWithAuth), so requests and the stored session are the
// same as before. In particular the storage key must stay
// `sb-<project ref>-auth-token`, or everyone is signed out on update.
/**
 * fetch with a time limit. React Native's Android HTTP client has no connect
 * or read timeout (OkHttpClientProvider sets both to 0), so one request that
 * stalls (a half-dead connection, a captive network) waits forever, and
 * everything queued behind it waits too: the profile load behind the launch
 * screen, every query behind a stuck token refresh, every outbox send behind
 * the first. Named AbortError (the one failure the query layer doesn't retry)
 * with "timed out" in the message, so isNetworkError() and the offline
 * fallbacks treat it like any other lost connection.
 */
export function withTimeout(ms: number, base: typeof fetch = fetch): typeof fetch {
  return (input, init) => {
    const controller = new AbortController();
    const outer = init?.signal;
    if (outer) {
      if (outer.aborted) controller.abort();
      else outer.addEventListener('abort', () => controller.abort());
    }
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, ms);
    return base(input, { ...init, signal: controller.signal })
      .catch((e: unknown) => {
        if (!timedOut) throw e;
        const err = new Error(`Network request timed out after ${ms / 1000} s`);
        err.name = 'AbortError';
        throw err;
      })
      .finally(() => clearTimeout(timer));
  };
}

// Table reads and writes are small; 15 s is long past any healthy reply.
// Edge functions get longer: delete-account removes every table's rows.
const REQUEST_TIMEOUT_MS = 15_000;
const FUNCTION_TIMEOUT_MS = 45_000;

function createAppClient(url: string, key: string): SupabaseClient {
  const baseUrl = new URL(url.endsWith('/') ? url : `${url}/`);
  const headers = { 'X-Client-Info': 'supabase-js-react-native/2.112.3' };
  const timedFetch = withTimeout(REQUEST_TIMEOUT_MS);
  const functionFetch = withTimeout(FUNCTION_TIMEOUT_MS);

  const auth = new AuthClient({
    // Sign-in, code exchange and token refresh. Every table request awaits
    // getSession() first, so a refresh that never returned stalled them all.
    fetch: timedFetch,
    url: new URL('auth/v1', baseUrl).href,
    headers: { Authorization: `Bearer ${key}`, apikey: key, ...headers },
    storageKey: `sb-${baseUrl.hostname.split('.')[0]}-auth-token`,
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // No browser URL to parse a session out of on native — the magic-link
    // callback instead arrives as a deep link handled by expo-router/expo-linking.
    detectSessionInUrl: false,
    // The link carries a one-time code that only this device can exchange,
    // not the session tokens themselves. See lib/auth-deep-link.ts.
    flowType: 'pkce',
  });

  // Every table and function request carries the signed-in user's token, or
  // the project key when no one is signed in. New-format keys
  // (sb_publishable_…) aren't JWTs, so edge functions never get one as a Bearer.
  const isNewApiKey = key.startsWith('sb_publishable_') || key.startsWith('sb_secret_');
  const authedFetch = (allowKeyAsBearer: boolean, send: typeof fetch): typeof fetch => async (input, init) => {
    // The phone says there's no connection, so don't try. Trying cost 7 s per
    // read (the query layer retries a failed fetch after 1, 2 and 4 s) and,
    // with an expired token, ~25 s more in getSession() waiting on a refresh
    // that can't succeed. Named AbortError because that's the one failure the
    // query layer doesn't retry; callers get the usual status-0 network error
    // ("Network request failed"), so isNetworkError() and the offline
    // fallbacks treat it exactly like a real one. See docs/offline-mode.md.
    if (!isOnline()) {
      const offline = new Error('Network request failed (offline)');
      offline.name = 'AbortError';
      throw offline;
    }
    const { data } = await auth.getSession();
    const token = data.session?.access_token ?? null;
    const h = new Headers(init?.headers);
    if (!h.has('apikey')) h.set('apikey', key);
    if (!h.has('Authorization')) {
      const bearer = token ?? (allowKeyAsBearer ? key : null);
      if (bearer) h.set('Authorization', `Bearer ${bearer}`);
    }
    return send(input, { ...init, headers: h });
  };

  const rest = new PostgrestClient(new URL('rest/v1', baseUrl).href, {
    headers,
    schema: 'public',
    fetch: authedFetch(true, timedFetch),
  });
  const functions = new FunctionsClient(new URL('functions/v1', baseUrl).href, {
    headers,
    customFetch: authedFetch(!isNewApiKey, functionFetch),
  });

  return { auth, from: rest.from.bind(rest) as PostgrestClient['from'], functions };
}

export const supabase: SupabaseClient = IS_DEMO
  // Typed as the real client so no call site has to know. The fake covers
  // only what this app calls; see the note at the top of fake-supabase.ts.
  ? (createDemoClient() as unknown as SupabaseClient)
  : createAppClient(supabaseUrl, supabaseAnonKey);

// Supabase's token auto-refresh timer keeps running in the background unless
// told otherwise — on native that drains battery and can throw once the app
// is backgrounded long enough for the refresh to fail. Tie it to app
// foreground/background state instead, per Supabase's own RN guidance.
AppState.addEventListener('change', state => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});

export type DomainType =
  | 'mood'
  | 'energy'
  | 'anxiety'
  | 'concentration'
  | 'irritability'
  | 'social_battery'
  | 'sensory_sensitivity'
  | 'motivation';

// ── Body tracking (alpha, capture only) ─────────────────────────────────────────

export type BodyDomainType =
  | 'fatigue'
  /** @deprecated 2026-08-20 — split into 'pain_mechanical' and 'pain_widespread'. Kept for reading pre-boundary rows only; see PAIN_SPLIT_BOUNDARY_DATE in src/lib/body/constants.ts. */
  | 'pain'
  | 'pain_mechanical'
  | 'pain_widespread'
  | 'joint_instability'
  | 'breathlessness'
  | 'orthostatic'
  | 'gut'
  | 'brain_fog'
  | 'exhaustion';

export type BodySide = 'L' | 'R';
export type BodyAspect = 'front' | 'back';

export type BodyEventType =
  | 'subluxation'
  | 'presyncope'
  | 'migraine_onset'
  | 'crash_onset'
  | 'reaction'
  | 'injury'
  | 'palpitations';

export type BaselineSource = 'onboarding' | 'rolling_median' | 'manual_reset';
export type CheckInStatus = 'pending' | 'completed' | 'expired';
export type ClusterType =
  | 'sustained_deviation'
  | 'intraday_volatility'
  | 'rapid_cycling'
  | 'expiry_correlated'
  | 'baseline_shift';

export interface Profile {
  id: string;
  email: string;
  display_name?: string;
  created_at: string;
  timezone: string;
  onboarding_complete: boolean;
  push_enabled: boolean;
  /** No longer read on native — one colour for everything is part of comfort
   *  mode now (the comfort theme's data colours). Kept because the web app still
   *  writes it. */
  simplified_colors: boolean;
  /** Always-on comfort mode. Quiet colours, larger check-in type, no expiry
   *  countdown. Deliberately does NOT mute push — see comfort_until. */
  comfort_mode: boolean;
  /** Comfort mode armed until this moment; null or past means not armed.
   *  Adds push muting and the one-tap check-in on top of what comfort_mode
   *  does. Bounded on purpose: a permanent push mute would starve detection
   *  of the coverage it needs. */
  comfort_until?: string | null;
  /** Whether an armed comfort window also mutes reminder push. Defaults true —
   *  the behaviour that shipped. Muting costs coverage (a check-in expires 30
   *  minutes after it is due), so it is the user's call. */
  comfort_pauses_reminders?: boolean;
  /** Take a break (lib/break.ts, 20261219000001). A break is on while
   *  break_started_at is in the past and break_until is null or ahead. */
  break_started_at?: string | null;
  break_until?: string | null;
  break_log?: { from: string; to: string }[] | null;
  /** Which accent the app wears: 'slate' (the default), 'porcelain', 'teal' or 'plum'.
   *  Purely presentational. Typed as a bare string rather than AccentName on
   *  purpose — an older build meeting a value it does not know should fall
   *  back to the default rather than render undefined tokens, which is what
   *  toAccentName() in constants/accents.ts is for. */
  accent?: string | null;
  /** Which theme the app wears when comfort mode is off: 'tidepool' (the
   *  default) or 'shoreline'. A bare string for the same reason as accent: an
   *  older build meeting a value it does not know falls back in
   *  toBaseThemeName() (src/theme/theme.ts). Comfort mode is not a value here;
   *  it wins over this choice while it is on. */
  theme?: string | null;
  haptic_feedback_enabled: boolean;
  symptom_summary_enabled: boolean;  // WP4: off by default, requires product/clinical sign-off
  report_display_name?: string | null; // optional name/nickname for the clinical report header
  body_tracking_enabled: boolean; // master toggle for the body-tracking alpha, off by default
  body_setup_complete: boolean; // true once the user has been through the "Set up Body tracking" Today card
  body_available_from: string; // HH:MM — local time the Today body card starts showing
  body_reminder_time: string; // HH:MM — local time the single daily body-checkin push fires
  body_backfill_days: number; // how many days back the body date selector allows, 0-7
  body_domains_active: BodyDomainType[];
  body_reminder_sent_date?: string | null; // local date the reminder push was last sent, dedup guard
  body_morning_enabled: boolean; // opt-in, off by default — optional morning check-in
  body_morning_time: string; // HH:MM — local time the Today morning card starts showing / reminder fires
  /** Which domains the morning check-in asks about — the person's own choice,
   *  capped at 4. Read through resolveMorningDomains, never directly: it is
   *  intersected with body_domains_active, and can hold stale entries. */
  body_morning_domains?: BodyDomainType[];
  body_morning_reminder_sent_date?: string | null; // dedup guard, same purpose as body_reminder_sent_date
  cycle_tracking_enabled: boolean; // opt-in for period event markers + phase/day display in History
  date_of_birth?: string | null; // 'YYYY-MM-DD', collected at onboarding for the 18+ age gate
  age_confirmed_18: boolean; // the onboarding "I confirm I am 18 years or older" checkbox
  mind_not_health_service_ack: boolean; // onboarding disclosure ack: not a mental health service/diagnostic tool
  mind_data_consent: boolean; // onboarding consent: mental-domain data collection
  mind_consent_recorded_at?: string | null;
  body_consent_recorded_at?: string | null; // set only when body_tracking_enabled was turned on at onboarding
  cycle_consent_recorded_at?: string | null; // set only when cycle_tracking_enabled was turned on at onboarding
  /** When the user dismissed the optional "when did your last period start"
   *  card. The card also hides once a cycle_phase marker exists, so this only
   *  records the no-thanks case. */
  cycle_day_one_prompt_ack_at?: string | null;
  consent_ip_address?: string | null; // server-observed, stamped by the record-consent edge function
  consent_user_agent?: string | null;
  app_lock_enabled: boolean; // opt-in, off by default — requires PIN before showing the app
  app_lock_pin_hash?: string | null; // SHA-256(salt:pin) hex digest, verified client-side
  app_lock_pin_salt?: string | null;
  /** Opt-in to research use with name, email and date of birth removed. Off
   *  by default. Optional in the type because a profile cached before the
   *  column existed has no value; treat missing as off. See lib/research-consent.ts. */
  research_consent?: boolean;
  research_consent_wording?: string | null;
  research_consent_changed_at?: string | null; // server-stamped by trigger
  /** When the one-time research card was shown on Today. Non-null: never again. */
  research_asked_at?: string | null;
}

export interface Baseline {
  id: string;
  user_id: string;
  domain: DomainType;
  baseline_score: number;
  baseline_variability?: number;
  set_at: string;
  source: BaselineSource;
}

export interface CheckInSettings {
  id: string;
  user_id: string;
  check_ins_per_day: number;
  window_start: string;
  window_end: string;
  quick_checkin_domains: DomainType[]; // DEPRECATED - keep for migration compatibility
  active_domains: DomainType[]; // NEW - replaces quick_checkin_domains
  time_format: '12hr' | '24hr';
  dnd_enabled: boolean;
  dnd_start_time: string | null; // HH:MM:SS format
  dnd_end_time: string | null;
  /** When the user confirmed their window and frequency on the Today setup
   *  card. Null means that card is still showing. Every other column here has
   *  a NOT NULL default, so the row existing proves nothing about intent. */
  setup_times_confirmed_at: string | null;
  /** When the user answered the reminders card, enabled or declined. Distinct
   *  from profiles.push_enabled, which only records success. */
  setup_notifications_ack_at: string | null;
  /** When the user answered the optional privacy-and-comfort card — app lock
   *  and comfort mode — by setting something up or dismissing it. */
  setup_preferences_ack_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CheckIn {
  id: string;
  user_id: string;
  scheduled_at: string;
  scheduled_date?: string;
  expires_at: string;
  completed_at?: string;
  status: CheckInStatus;
  mood?: number;
  energy?: number;
  anxiety?: number;
  concentration?: number;
  irritability?: number;
  social_battery?: number;
  sensory_sensitivity?: number;
  motivation?: number;
  notes?: string;
  rescheduled_at?: string | null;
  notified_at?: string | null;
  edited_at?: string | null;
  edit_count?: number;
  /** Submitted via comfort mode's one-tap rather than by moving the sliders.
   *  Real data — the form rests at the user's own baseline — but weaker
   *  evidence, so detection caps confidence at partial, never excludes it. */
  low_demand?: boolean;
}

export interface SleepLog {
  id: string;
  user_id: string;
  log_date: string;
  score: number | null;
  hours_slept: number | null;
  skipped: boolean;
  created_at: string;
  edited_at?: string | null;
  edit_count?: number;
}

// ── Body tracking tables (alpha, capture only) ──────────────────────────────────

export interface BodyCheckIn {
  id: string;
  user_id: string;
  entry_date: string; // DATE as YYYY-MM-DD
  fatigue?: number | null;
  /** @deprecated 2026-08-20 — see BodyDomainType['pain']. Read-only. */
  pain?: number | null;
  pain_mechanical?: number | null;
  pain_widespread?: number | null;
  joint_instability?: number | null;
  breathlessness?: number | null;
  orthostatic?: number | null;
  gut?: number | null;
  brain_fog?: number | null;
  exertion?: number | null;
  exhaustion?: number | null;
  morning_fatigue?: number | null;
  morning_pain?: number | null;
  morning_orthostatic?: number | null;
  morning_pain_mechanical?: number | null;
  morning_pain_widespread?: number | null;
  morning_joint_instability?: number | null;
  morning_breathlessness?: number | null;
  morning_gut?: number | null;
  morning_brain_fog?: number | null;
  morning_logged_at?: string | null;
  pain_diffuse: boolean;
  /** Descriptive tags only — never scored, never enters detection. Shown when pain_mechanical or pain_widespread > 0. */
  pain_character: string[];
  /** Descriptive tags only — never scored, never enters detection. Shown when breathlessness > 0. */
  breathlessness_character: string[];
  note?: string | null;
  entered_retroactively: boolean;
  logged_at: string;
  edit_count: number;
  edited_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface BodyPainSite {
  id: string;
  body_checkin_id: string;
  user_id: string;
  region: string;
  side: BodySide | null; // anatomical (subject's) side; null for midline regions
  aspect: BodyAspect;
}

export interface BodyEvent {
  id: string;
  user_id: string;
  event_date: string; // DATE as YYYY-MM-DD
  event_type: BodyEventType;
  body_checkin_id?: string | null;
  entered_retroactively: boolean;
  /** Descriptive tags, e.g. what a reaction felt like — only meaningful for event types with characterPrompt. */
  character?: string[] | null;
  /** How many times that day: 1 once, 2 twice, 3 three or more. Absent on rows read before the column existed. */
  times?: number | null;
  created_at: string;
}

export interface BodyEventSite {
  id: string;
  body_event_id: string;
  user_id: string;
  region: string;
  side: BodySide | null;
}

export interface DetectedCluster {
  id: string;
  user_id: string;
  start_date: string;
  end_date?: string;
  ongoing: boolean;
  cluster_type?: ClusterType;
  domains_involved: DomainType[];
  direction?: 'elevated' | 'depressed' | null;
  severity_score?: number;
  volatility_score?: number;
  avg_sleep_during_pattern?: number | null;
  improved_with_sleep?: boolean;
  high_despite_poor_sleep?: boolean;
  data_points_used?: number | null;
  data_quality?: 'solid' | 'partial' | 'limited' | null;
  user_notes?: string;
  enrichment_completed: boolean;
  flagged_for_report?: boolean;
  created_at: string;
}

export interface ContextTag {
  id: string;
  user_id: string;
  cluster_id: string;
  tag: string;
}

// ── Prepare tab types ──────────────────────────────────────────────────────────

export type AppointmentFocusCategory = 'mind' | 'body';

/** Which table a Prepare pattern reference (pattern_id / source_pattern_id) actually belongs to. */
export type PatternSource = 'cluster' | 'sleep_connection';

export interface Appointment {
  id: string;
  user_id: string;
  appointment_date: string; // DATE as YYYY-MM-DD
  focus_areas: string[] | null;
  focus_categories: AppointmentFocusCategory[]; // which check-in categories this appointment is about
  notes: string | null;
  is_completed: boolean;
  created_at: string;
  updated_at: string;
}

export interface PrepareQuestion {
  id: string;
  user_id: string;
  appointment_id: string | null;
  question_text: string;
  is_priority: boolean;
  is_auto_generated: boolean;
  source_pattern_id: string | null;
  source_pattern_source: PatternSource | null;
  sort_order: number;
  is_addressed: boolean;
  created_at: string;
  updated_at: string;
}

export interface PreparePatternReview {
  id: string;
  user_id: string;
  appointment_id: string;
  pattern_id: string;
  pattern_source: PatternSource;
  should_discuss: boolean;
  user_note: string | null;
  was_discussed: boolean;
  created_at: string;
  updated_at: string;
}
