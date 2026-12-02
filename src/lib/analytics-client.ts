import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import { File, Paths } from 'expo-file-system';
import { getCalendars, getLocales } from 'expo-localization';
import { AppState, Dimensions, Platform } from 'react-native';

// A small PostHog client: just the calls analytics.ts makes, sent to PostHog's
// /batch/ endpoint. Replaces posthog-react-native (~325 KB of bundle), which
// this app used for nothing beyond capture, screen, identify, reset, opt-out
// and app lifecycle events.
//
// It keeps what the SDK kept, under the same names, so PostHog sees no
// difference: the anonymous and identified ids, opt-out, installed version and
// build (for Application Installed / Updated), and the lifecycle events
// Application Installed, Updated, Opened, Became Active and Backgrounded.
// State the SDK had already saved on this phone (in .posthog-rn.json) is
// carried over once, so nobody becomes a new person, and nobody who opted out
// is opted back in.
//
// Deliberately not sent, though the SDK sent them: the device's name ("Sam's
// iPhone") and the URL the app was opened from (for a magic-link sign-in,
// that URL carries the sign-in code).

type Value = string | number | boolean | null;
type Props = Record<string, Value | undefined>;

interface QueuedEvent {
  event: string;
  distinct_id: string;
  properties: Record<string, Value>;
  timestamp: string;
  uuid: string;
  type: 'capture';
}

interface State {
  anonymousId: string;
  distinctId: string | null;
  optedOut: boolean;
  installedVersion: string | null;
  installedBuild: string | null;
  queue: QueuedEvent[];
}

const STORAGE_KEY = 'symetric.analytics.v1';
const LEGACY_SDK_FILE = '.posthog-rn.json';
const FLUSH_AT = 20;
const FLUSH_DELAY_MS = 10_000;
const BATCH_SIZE = 50;
const MAX_QUEUE = 200;
const SAVE_DELAY_MS = 1_000;
const REQUEST_TIMEOUT_MS = 10_000;
// PostHog's own session rules: a new session after 30 minutes idle, or 24 hours.
const SESSION_IDLE_MS = 30 * 60_000;
const SESSION_MAX_MS = 24 * 60 * 60_000;

/** Time-ordered UUID (v7), which PostHog expects for event and session ids. */
function uuidv7(): string {
  const b = Crypto.getRandomBytes(16);
  const ms = Date.now();
  b[0] = (ms / 2 ** 40) & 0xff;
  b[1] = (ms / 2 ** 32) & 0xff;
  b[2] = (ms >>> 24) & 0xff;
  b[3] = (ms >>> 16) & 0xff;
  b[4] = (ms >>> 8) & 0xff;
  b[5] = ms & 0xff;
  b[6] = (b[6] & 0x0f) | 0x70;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** What posthog-react-native saved on this phone, if it ever ran here. */
async function readLegacySdkState(): Promise<Partial<State> | null> {
  try {
    const file = new File(Paths.document, LEGACY_SDK_FILE);
    if (!file.exists) return null;
    const content = (JSON.parse(await file.text()) as { content?: Record<string, unknown> }).content ?? {};
    const str = (v: unknown) => (typeof v === 'string' && v ? v : null);
    return {
      anonymousId: str(content.anonymous_id) ?? undefined,
      distinctId: str(content.distinct_id),
      optedOut: content.opted_out === true,
      installedVersion: str(content.installed_app_version),
      installedBuild: str(content.installed_app_build),
    };
  } catch (e) {
    console.warn('[analytics] could not read the previous SDK state:', e);
    return null;
  }
}

function deviceProperties(): Record<string, Value> {
  const props: Props = {
    $lib: 'symetric-react-native',
    $lib_version: '1',
    $os_name: Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS,
    $os_version: Device.osVersion,
    $device_manufacturer: Device.manufacturer,
    $device_model: Device.modelName,
    $device_type: Device.deviceType === Device.DeviceType.TABLET ? 'Tablet' : 'Mobile',
    $app_name: Application.applicationName,
    $app_namespace: Application.applicationId,
    $app_version: Application.nativeApplicationVersion,
    $app_build: Application.nativeBuildVersion,
    $locale: getLocales()[0]?.languageTag,
    $timezone: getCalendars()[0]?.timeZone,
    $screen_width: Math.round(Dimensions.get('screen').width),
    $screen_height: Math.round(Dimensions.get('screen').height),
    // No city or country looked up from the IP.
    $geoip_disable: true,
  };
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v != null)) as Record<string, Value>;
}

export class AnalyticsClient {
  private state: State = {
    anonymousId: '', distinctId: null, optedOut: false, installedVersion: null, installedBuild: null, queue: [],
  };
  private readonly loaded: Promise<void>;
  private session: { id: string; startedAt: number; lastAt: number } | null = null;
  private context: Record<string, Value> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private flushing = false;
  private saveChain: Promise<void> = Promise.resolve();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  /** Set when saved state couldn't be read: nothing is sent or written this run. */
  private readOnly = false;

  constructor(private readonly apiKey: string, private readonly host: string) {
    // load() never rejects, so ready() and everything queued behind it always
    // proceed; nothing here may throw into the screens that call it.
    this.loaded = this.load();
    void this.loaded.then(() => this.trackLifecycle()).catch(e => console.warn('[analytics] lifecycle:', e));
  }

  /** Resolves once saved state (opt-out included) has been read. */
  ready(): Promise<void> {
    return this.loaded;
  }

  get optedOut(): boolean {
    return this.state.optedOut;
  }

  capture(event: string, properties?: Props): void {
    const at = new Date();
    // Queued behind loading, so nothing is sent before opt-out is known.
    void this.loaded.then(() => this.enqueue(event, properties, at)).catch(e => console.warn('[analytics] capture:', e));
  }

  screen(name: string): void {
    this.capture('$screen', { $screen_name: name });
  }

  async identify(userId: string): Promise<void> {
    try {
      await this.loaded;
      if (this.state.optedOut || this.state.distinctId === userId) return;
      this.state.distinctId = userId;
      this.enqueue('$identify', { $anon_distinct_id: this.state.anonymousId }, new Date());
    } catch (e) {
      console.warn('[analytics] identify:', e);
    }
  }

  async reset(): Promise<void> {
    try {
      await this.loaded;
      // Events already queued keep the id they were captured under.
      this.state.distinctId = null;
      this.state.anonymousId = newId();
      this.session = null;
      await this.saveNow();
    } catch (e) {
      console.warn('[analytics] reset:', e);
    }
  }

  /** Resolves once the choice is written to the phone, so it survives the app being closed straight after. */
  async optOut(): Promise<void> {
    await this.loaded;
    this.state.optedOut = true;
    this.state.queue = [];
    await this.saveNow();
  }

  async optIn(): Promise<void> {
    await this.loaded;
    this.state.optedOut = false;
    await this.saveNow();
  }

  async flush(): Promise<void> {
    await this.loaded;
    if (this.flushTimer) { clearTimeout(this.flushTimer); this.flushTimer = null; }
    if (this.flushing || this.state.optedOut || this.state.queue.length === 0) return;
    this.flushing = true;
    try {
      while (this.state.queue.length > 0 && !this.state.optedOut) {
        const batch = this.state.queue.slice(0, BATCH_SIZE);
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
        let res: Response;
        try {
          res = await fetch(`${this.host.replace(/\/$/, '')}/batch/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ api_key: this.apiKey, batch, sent_at: new Date().toISOString() }),
            signal: controller.signal,
          });
        } finally {
          clearTimeout(timeout);
        }
        // A 4xx won't succeed on a retry (a malformed batch, a bad key), so
        // it's dropped rather than resent forever. A 5xx is kept for later.
        if (res.status >= 500) break;
        const sent = new Set(batch.map(e => e.uuid));
        this.state.queue = this.state.queue.filter(e => !sent.has(e.uuid));
        this.save();
      }
    } catch {
      // Offline or timed out: the queue stays on the phone for the next flush.
    } finally {
      this.flushing = false;
    }
  }

  /** Never rejects. */
  private async load(): Promise<void> {
    try {
      let raw: string | null;
      try {
        raw = await AsyncStorage.getItem(STORAGE_KEY);
      } catch (e) {
        // Can't tell whether this person opted out, so send nothing this run
        // and don't write: a save now would overwrite their stored choice.
        console.warn('[analytics] could not read saved state:', e);
        this.state.optedOut = true;
        this.readOnly = true;
        return;
      }
      let saved: Partial<State> | null = null;
      try {
        saved = raw ? (JSON.parse(raw) as Partial<State>) : null;
      } catch (e) {
        console.warn('[analytics] saved state unreadable, starting fresh:', e);
      }
      if (!saved) saved = await readLegacySdkState();
      this.state = {
        anonymousId: saved?.anonymousId || newId(),
        distinctId: saved?.distinctId ?? null,
        optedOut: saved?.optedOut === true,
        installedVersion: saved?.installedVersion ?? null,
        installedBuild: saved?.installedBuild ?? null,
        queue: Array.isArray(saved?.queue) ? saved.queue.slice(-MAX_QUEUE) : [],
      };
      this.save();
    } catch (e) {
      console.warn('[analytics] load failed; sending nothing this run:', e);
      this.state.optedOut = true;
      this.readOnly = true;
    }
  }

  /** Runs once loading is done, so it queues directly: these lead the batch. */
  private trackLifecycle() {
    const version = Application.nativeApplicationVersion;
    const build = Application.nativeBuildVersion;
    const props: Props = { version, build };
    if (build) {
      if (!this.state.installedBuild) {
        this.enqueue('Application Installed', props, new Date());
      } else if (this.state.installedBuild !== build) {
        this.enqueue('Application Updated', {
          ...props, previous_version: this.state.installedVersion, previous_build: this.state.installedBuild,
        }, new Date());
      }
      this.state.installedVersion = version;
      this.state.installedBuild = build;
      this.save();
    }
    this.enqueue('Application Opened', props, new Date());
    AppState.addEventListener('change', appState => {
      if (appState === 'active') {
        this.capture('Application Became Active');
      } else if (appState === 'background') {
        this.capture('Application Backgrounded');
        // Sent and saved now: the phone may not wake the app again for a long
        // time, or may close it.
        void this.loaded.then(async () => { await this.saveNow(); await this.flush(); })
          .catch(e => console.warn('[analytics] background flush:', e));
      }
    });
  }

  private enqueue(event: string, properties: Props | undefined, at: Date) {
    if (this.state.optedOut) return;
    const now = at.getTime();
    if (!this.session || now - this.session.lastAt > SESSION_IDLE_MS || now - this.session.startedAt > SESSION_MAX_MS) {
      this.session = { id: uuidv7(), startedAt: now, lastAt: now };
    }
    this.session.lastAt = now;
    this.context ??= deviceProperties();

    const distinctId = this.state.distinctId ?? this.state.anonymousId;
    const clean = Object.fromEntries(
      Object.entries(properties ?? {}).filter(([, v]) => v !== undefined),
    ) as Record<string, Value>;
    this.state.queue.push({
      event,
      distinct_id: distinctId,
      properties: {
        ...this.context,
        ...clean,
        distinct_id: distinctId,
        $session_id: this.session.id,
        // Anonymous events don't create person profiles, as with the SDK's
        // default ('identified_only').
        ...(this.state.distinctId ? {} : { $process_person_profile: false }),
      },
      timestamp: at.toISOString(),
      uuid: uuidv7(),
      type: 'capture',
    });
    if (this.state.queue.length > MAX_QUEUE) this.state.queue.splice(0, this.state.queue.length - MAX_QUEUE);
    this.save();

    if (this.state.queue.length >= FLUSH_AT) {
      void this.flush();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => { this.flushTimer = null; void this.flush(); }, FLUSH_DELAY_MS);
    }
  }

  /** Coalesces writes: one per second at most, however many events arrive. */
  private save() {
    if (this.readOnly || this.saveTimer) return;
    this.saveTimer = setTimeout(() => { void this.saveNow(); }, SAVE_DELAY_MS);
  }

  /** Writes now. Chained, so an older snapshot never lands after a newer one. */
  private saveNow(): Promise<void> {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    if (this.readOnly) return Promise.resolve();
    const snapshot = JSON.stringify(this.state);
    this.saveChain = this.saveChain
      .then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot))
      .catch(e => console.warn('[analytics] could not save state:', e));
    return this.saveChain;
  }
}

/** uuidv7, or a random fallback if the native random source ever fails. */
function newId(): string {
  try {
    return uuidv7();
  } catch {
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
  }
}
