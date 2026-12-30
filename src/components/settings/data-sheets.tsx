import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SheetButton, SheetCancel, SheetShell } from '@/components/settings/settings-primitives';
import { PlatformPicker } from '@/components/shared/platform-picker';
import { useAuth } from '@/contexts/auth-context';
import { median, round2, stddevPop } from '@/lib/baseline-stats';
import { buildCsvExport, buildJsonExport, type ExportFile } from '@/lib/data-export';
import { usePrivacyNote } from '@/components/shared/privacy-note';
import { markAccountDeleted } from '@/lib/account-deleted-notice';
import { clearMyPeople } from '@/lib/my-people';
import { dateToString } from '@/lib/date-utils';
import { resolveActiveDomains } from '@/lib/domains';
import { clearCache } from '@/lib/offline/cache';
import { useIsOnline } from '@/lib/offline/connectivity';
import { clearOutbox, notifyServerChanged, syncBeforeServerAction } from '@/lib/offline/outbox';
import { clearShareFiles, writeShareFile } from '@/lib/share-files';
import { OFFLINE_TITLE } from '@/components/shared/offline-gate';
import { supabase } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, TYPE } from '@/theme/tokens.generated';

// The "Your data" and "Account" sheets, ported from the web app's
// sheets/SettingsSheets.tsx (ExportSheet), DeleteRangeSheet.tsx,
// DeleteAllSheet.tsx and ResetBaselineSheet.tsx. The queries are unchanged;
// what differs is how a file reaches the user and how a date is picked.

// The range a delete covers: built from local date fields, not Intl's en-CA
// pattern, so what gets deleted can't depend on the device's locale data.
const fmtDate = dateToString;

function displayDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Writes to the cache directory and opens the share sheet — a phone has no
 *  downloads folder for the web version's downloadBlob() to target. Same route
 *  the PDF report already takes in prepare/generate-report-section.tsx. */
async function shareExportFile(file: ExportFile): Promise<void> {
  const uri = writeShareFile(file.name, file.content);
  const Sharing = await import('expo-sharing');
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: file.mimeType, UTI: file.mimeType === 'application/json' ? 'public.json' : 'public.comma-separated-values-text' });
  }
}

/** Between two share sheets. shareAsync can't say whether the last one was
 *  cancelled, so without asking, cancelling the first of six files still
 *  opened the other five. */
function confirmNextFile(next: number, total: number): Promise<boolean> {
  return new Promise(resolve => {
    Alert.alert(
      `File ${next} of ${total}`,
      'Share the next file of your export?',
      [
        { text: 'Stop', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Share next', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

// ── Export ───────────────────────────────────────────────────────────────────

export function ExportSheet({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const { user } = useAuth();
  const online = useIsOnline();
  const [fmt, setFmt] = useState<'CSV' | 'JSON'>('CSV');
  const privacy = usePrivacyNote('firstExport');
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleExport = async () => {
    if (!user || exporting) return;
    setExporting(true);
    setError(null);
    try {
      // The export reads the server's copy; unsent entries would be missing.
      if (!(await syncBeforeServerAction())) {
        setError('Some entries are still syncing. Try again in a moment.');
        return;
      }
      // Last export's files are not needed once a new one is on its way.
      clearShareFiles();
      if (fmt === 'CSV') {
        // Four files as on the web, plus body files when there is body data.
        // The share sheet can only take one at a time, so they go one after
        // another rather than as a single archive.
        const files = await buildCsvExport(user.id);
        for (let i = 0; i < files.length; i++) {
          if (i > 0 && !(await confirmNextFile(i + 1, files.length))) break;
          await shareExportFile(files[i]);
        }
      } else {
        await shareExportFile(await buildJsonExport(user.id));
      }
      privacy.done();
    } catch (e) {
      console.error('[ExportSheet] export failed:', e);
      setError('The export didn’t build. Nothing has changed. Try again.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <SheetShell title="Export my data" description="Your data. Take it anywhere." onClose={onClose}>
      <View style={styles.segmented}>
        {(['CSV', 'JSON'] as const).map(f => (
          <Pressable key={f} onPress={() => setFmt(f)} style={[styles.segment, fmt === f && styles.segmentActive]}>
            <Text style={[styles.segmentText, fmt === f && styles.segmentTextActive]}>{f}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.hint}>
        {fmt === 'CSV'
          ? 'CSV files for check-ins, sleep logs, patterns and events, plus body check-ins, body events, appointments and their questions if you have any. They are shared one after another.'
          : 'A single JSON file with everything you have recorded, including body tracking and appointments.'}
      </Text>
      {privacy.note}
      {error && <Text style={styles.error}>{error}</Text>}
      <SheetButton
        label={!online ? OFFLINE_TITLE : exporting ? 'Exporting...' : `Export as ${fmt}`}
        onPress={handleExport} disabled={!online || exporting} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Delete a date range ──────────────────────────────────────────────────────

function DateField({ label, value, onChange }: { label: string; value: Date | null; onChange: (d: Date) => void }) {
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  return (
    <View style={styles.dateField}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <Pressable onPress={() => setPicking(true)} style={({ pressed }) => [styles.input, pressed && styles.pressed]}>
        <Text style={[styles.inputText, !value && styles.inputPlaceholder]}>{value ? displayDate(value) : 'Choose a date'}</Text>
      </Pressable>
      {picking && (
        <PlatformPicker
          variant="plain"
          mode="date"
          value={value ?? new Date()}
          maximumDate={new Date()}
          onPick={onChange}
          onClose={() => setPicking(false)}
        />
      )}
    </View>
  );
}

/** "7 check-ins, 3 body check-ins and 3 sleep logs", leaving out what there was none of. */
function listRemoved(counts: [number, string, string][]): string {
  const parts = counts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`);
  if (parts.length < 2) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

export function DeleteRangeSheet({ userId, onClose, onDeleted }: {
  userId: string; onClose: () => void; onDeleted: (message: string) => void;
}) {
  const styles = useStyles();
  const online = useIsOnline();
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // By calendar day. Each picked date carries the time of day its picker
  // opened at, so a same-day range picked "To" first was refused.
  const wrongOrder = from !== null && to !== null && fmtDate(from) > fmtDate(to);
  const canProceed = from !== null && to !== null && !wrongOrder;

  const handleConfirmDelete = async () => {
    if (!from || !to) return;
    setDeleting(true);
    setError(null);
    // An entry still waiting to sync would arrive after the delete and put
    // back part of the period the person just removed. Send it first.
    if (!(await syncBeforeServerAction())) {
      setDeleting(false);
      setError('Some entries are still syncing. Try again in a moment.');
      return;
    }
    const fromStr = fmtDate(from);
    const toStr = fmtDate(to);
    const results = await Promise.all([
      // Each asks for the rows it removed, so the message can count them.
      supabase.from('check_ins').delete().eq('user_id', userId)
        .gte('scheduled_at', new Date(`${fromStr}T00:00:00`).toISOString())
        .lte('scheduled_at', new Date(`${toStr}T23:59:59`).toISOString()).select('status'),
      supabase.from('sleep_logs').delete().eq('user_id', userId).gte('log_date', fromStr).lte('log_date', toStr).select('id'),
      // Pain and event sites cascade from these.
      supabase.from('body_checkins').delete().eq('user_id', userId).gte('entry_date', fromStr).lte('entry_date', toStr).select('id'),
      supabase.from('body_events').delete().eq('user_id', userId).gte('event_date', fromStr).lte('event_date', toStr).select('id'),
    ]);
    setDeleting(false);
    if (results.some(r => r.error)) {
      console.error('[DeleteRangeSheet] delete failed:', results.map(r => r.error));
      // Four separate deletes: some may have gone through, so the screens
      // behind re-read, and the message doesn't claim nothing was removed.
      notifyServerChanged();
      setError('That range wasn’t fully deleted. Try again to remove the rest.');
      return;
    }
    // History and Today are already open behind this sheet and only read on
    // mount; without this they kept showing the days just deleted.
    notifyServerChanged();
    const [checkIns, sleepLogs, bodyCheckIns, bodyEvents] = results.map(r => (r.data as { status?: string }[] | null) ?? []);
    // Reminders that were never answered go too, but they aren't check-ins
    // the person made, so they aren't counted.
    const removed = listRemoved([
      [checkIns.filter(c => c.status === 'completed').length, 'check-in', 'check-ins'],
      [bodyCheckIns.length, 'body check-in', 'body check-ins'],
      [bodyEvents.length, 'body event', 'body events'],
      [sleepLogs.length, 'sleep log', 'sleep logs'],
    ]);
    const period = fromStr === toStr ? displayDate(from) : `${displayDate(from)} to ${displayDate(to)}`;
    onDeleted(removed ? `Deleted from ${period}: ${removed}.` : `Nothing was recorded from ${period}, so nothing was removed.`);
    onClose();
  };

  if (step === 'confirm' && from && to) {
    return (
      <SheetShell
        title="Delete this period?"
        description={`Every check-in, body check-in, body event and sleep log from ${displayDate(from)} to ${displayDate(to)} will be removed. This cannot be undone.`}
        onClose={onClose}>
        {error && <Text style={styles.error}>{error}</Text>}
        <SheetButton danger
          label={!online ? OFFLINE_TITLE : deleting ? 'Deleting...' : 'Delete this period'}
          onPress={handleConfirmDelete} disabled={!online || deleting} />
        <SheetCancel onPress={() => setStep('pick')} label="Back" />
      </SheetShell>
    );
  }

  return (
    <SheetShell title="Delete a date range" description="Remove a specific period from your record." onClose={onClose}>
      <View style={styles.dateRow}>
        <DateField label="From" value={from} onChange={setFrom} />
        <DateField label="To" value={to} onChange={setTo} />
      </View>
      {wrongOrder && <Text style={styles.error}>The start date needs to come first.</Text>}
      <SheetButton label="Continue" onPress={() => setStep('confirm')} disabled={!canProceed} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Delete everything ────────────────────────────────────────────────────────

export function DeleteAllSheet({ onClose }: { onClose: () => void }) {
  const th = useTheme();
  const styles = useStyles();
  const { user, signOut } = useAuth();
  const online = useIsOnline();
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const isConfirmed = confirmText === 'DELETE';

  // One server-side call that deletes the login itself, and every table
  // cascades from it. Deleting row by row from here, as before, could only
  // reach tables keyed to profiles: body tracking, push tokens and the login
  // (with the email address) survived an account the user was told had gone.
  // The user is only signed out once the server confirms the delete.
  const handleDeleteAll = async () => {
    if (!user || !isConfirmed) return;
    setDeleting(true);
    setDeleteError(null);

    const { error } = await supabase.functions.invoke('delete-account');
    if (error) {
      console.error('[DeleteAllSheet] delete-account failed:', error);
      setDeleteError('Your account could not be deleted, so nothing has been removed and you have not been signed out. Try again, or contact support.');
      setDeleting(false);
      return;
    }

    // Nothing left on the server for queued entries to reach, and nothing on
    // this phone should outlive the account.
    await Promise.all([clearOutbox(user.id), clearCache(user.id), clearMyPeople(user.id)]);
    // And everything else kept under this account's id: a half-finished body
    // check-in (ratings, pain sites, the note) used to stay in app storage
    // after the account was gone.
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter(k => k.includes(user.id));
      if (keys.length) await AsyncStorage.multiRemove(keys);
    } catch (e) {
      console.warn('[DeleteAllSheet] could not clear local keys:', e);
    }
    // The welcome screen says so, once: see account-deleted-notice.ts.
    markAccountDeleted();
    await signOut();
  };

  // "Straight away" because delete-account is one synchronous deleteUser call
  // that every table cascades from; the 7 days is the privacy policy's backup
  // expiry (section 10). The privacy guide asks for what happens and how long.
  return (
    <SheetShell
      title="Delete all data and account"
      description="Everything you have recorded, mind, body, cycle, events and appointments, is removed along with your account and sign-in. It happens straight away, then you are signed out, and encrypted backups holding it expire within 7 days. This is permanent and cannot be undone."
      onClose={onClose}>
      <Text style={styles.fieldLabel}>Type DELETE to confirm</Text>
      <TextInput
        value={confirmText}
        onChangeText={setConfirmText}
        placeholder="DELETE"
        placeholderTextColor={th.colors.inkMuted}
        autoCapitalize="characters"
        autoCorrect={false}
        editable={!deleting}
        style={styles.textInput}
      />
      {deleteError && <Text style={styles.error}>{deleteError}</Text>}
      <SheetButton danger
        label={!online ? OFFLINE_TITLE : deleting ? 'Deleting...' : 'Delete everything'}
        onPress={handleDeleteAll} disabled={!online || !isConfirmed || deleting} />
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

// ── Reset baselines ──────────────────────────────────────────────────────────

interface CurrentBaseline { domain: string; baseline_score: number; source: string; set_at: string }

export function ResetBaselineSheet({ userId, onClose }: { userId: string; onClose: () => void }) {
  const styles = useStyles();
  const online = useIsOnline();
  const [state, setState] = useState<'idle' | 'loading' | 'done' | 'unchanged' | 'error'>('idle');
  const [current, setCurrent] = useState<CurrentBaseline[] | null>(null);

  useEffect(() => {
    supabase
      .from('baselines')
      .select('domain, baseline_score, source, set_at')
      .eq('user_id', userId)
      .eq('is_current', true)
      .order('domain')
      .then(({ data }) => setCurrent((data as CurrentBaseline[]) ?? []));
  }, [userId]);

  const handleReset = async () => {
    setState('loading');

    // Entries still waiting to sync belong in the last 30 days too.
    if (!(await syncBeforeServerAction())) { setState('error'); return; }

    // A failed read is an error, and nothing to work from is "nothing
    // changed": both used to end on "Baselines updated."
    const { data: settings, error: settingsError } = await supabase
      .from('check_in_settings').select('active_domains, quick_checkin_domains')
      .eq('user_id', userId).maybeSingle();
    if (settingsError) { setState('error'); return; }

    const activeDomains = resolveActiveDomains(settings);
    if (activeDomains.length === 0) { setState('unchanged'); return; }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: checkIns, error: checkInsError } = await supabase
      .from('check_ins')
      .select('scheduled_date, mood, energy, anxiety, concentration, irritability, social_battery, sensory_sensitivity, motivation')
      .eq('user_id', userId).eq('status', 'completed')
      .gte('scheduled_date', fmtDate(thirtyDaysAgo));
    if (checkInsError) { setState('error'); return; }

    if (!checkIns || checkIns.length === 0) { setState('unchanged'); return; }

    const now = new Date().toISOString();

    // Append-only, per domain: insert the new row, then retire the old ones.
    // Never an in-place update — the baseline history is what pattern evolution
    // reads. Insert first: retiring first meant a rejected insert left the
    // domain with no current baseline at all, while the sheet said "updated".
    let failed = false;
    for (const domain of activeDomains) {
      const vals = checkIns
        .map(ci => (ci as Record<string, unknown>)[domain] as number | null)
        .filter((v): v is number => v !== null && v !== undefined);
      // Nothing logged for this one in 30 days (just turned on, say): its
      // baseline stays as it is. It used to be replaced by a made-up 5.
      if (vals.length === 0) continue;

      const { data: inserted, error: insertError } = await supabase.from('baselines').insert({
        user_id: userId,
        domain,
        baseline_score: round2(median(vals)),
        baseline_variability: round2(stddevPop(vals)),
        source: 'manual_reset',
        set_at: now,
        is_current: true,
      }).select('id').single();
      if (insertError || !inserted) { failed = true; continue; }

      const { error: retireError } = await supabase.from('baselines').update({ is_current: false })
        .eq('user_id', userId).eq('domain', domain).eq('is_current', true).neq('id', inserted.id);
      if (retireError) failed = true;
    }

    if (failed) { setState('error'); return; }
    setState('done');
    setTimeout(onClose, 1400);
  };

  return (
    <SheetShell
      title="Reset baselines"
      description="Recalculates what counts as typical for you from your last 30 days of check-ins. Your check-ins themselves are untouched."
      onClose={onClose}>
      {current && current.length > 0 && (
        <View style={styles.baselineList}>
          {current.map(b => (
            <View key={b.domain} style={styles.baselineRow}>
              <Text style={styles.baselineDomain}>{b.domain.replace('_', ' ')}</Text>
              <Text style={styles.baselineScore}>{b.baseline_score}</Text>
            </View>
          ))}
        </View>
      )}
      {state === 'error' && (
        <Text style={styles.error}>Some baselines could not be updated. Your previous ones are still in use. Try again.</Text>
      )}
      {state === 'unchanged' && (
        <Text style={styles.hint}>There are no check-ins in the last 30 days to work from, so nothing changed.</Text>
      )}
      {state === 'done'
        ? <Text style={styles.hint}>Baselines updated.</Text>
        : <SheetButton
            label={!online ? OFFLINE_TITLE : state === 'loading' ? 'Recalculating...' : 'Recalculate baselines'}
            onPress={handleReset} disabled={!online || state === 'loading'} />}
      <SheetCancel onPress={onClose} />
    </SheetShell>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  pressed: { opacity: 0.7 },
  error: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12, lineHeight: 18 },
  hint: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 18, marginBottom: 12 },
  // Caption style, sentence case: uppercase is kept for chart captions.
  fieldLabel: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted, marginBottom: 6 },

  segmented: {
    flexDirection: 'row', backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
    borderRadius: RADIUS.pill, padding: 4, gap: 2, marginBottom: 16,
  },
  segment: { flex: 1, paddingVertical: 8, borderRadius: RADIUS.pill, alignItems: 'center' },
  segmentActive: { backgroundColor: th.colors.raised },
  segmentText: { fontSize: 14, fontWeight: '500', color: th.colors.inkMuted },
  segmentTextActive: { color: th.colors.ink },

  dateRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  dateField: { flex: 1 },
  input: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 11, paddingHorizontal: 14,
  },
  inputText: { fontSize: 15, color: th.colors.ink },
  inputPlaceholder: { color: th.colors.inkMuted },

  textInput: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 11, paddingHorizontal: 14, fontSize: 15, color: th.colors.ink, marginBottom: 20,
  },

  baselineList: { marginBottom: 20, gap: 6 },
  baselineRow: { flexDirection: 'row', justifyContent: 'space-between' },
  baselineDomain: { fontSize: 13, color: th.colors.inkMuted, textTransform: 'capitalize' },
  baselineScore: { fontSize: 13, color: th.colors.ink },
}));
