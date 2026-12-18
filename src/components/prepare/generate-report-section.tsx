import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/contexts/auth-context';
import { trackReportGenerated } from '@/lib/analytics';
import { localDayEndISO, localDayStartISO, parseDateString } from '@/lib/date-utils';
import { useIsOnline } from '@/lib/offline/connectivity';
import { syncBeforeServerAction } from '@/lib/offline/outbox';
import { OFFLINE_TITLE } from '@/components/shared/offline-gate';
import ReportView from '@/components/report/report-view';
import { usePrivacyNote } from '@/components/shared/privacy-note';
import { generateReport, loadReportSummary, type GenerateReportInput } from '@/lib/report/generate-report';
import { adoptShareFile, clearShareFiles } from '@/lib/share-files';
import { supabase } from '@/lib/supabase';
import type { DetectedCluster } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

function fmtDate(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  clusters: DetectedCluster[];
  appointmentId?: string;
  fromDate: string;
  toDate: string;
  /** The range as the patient picked it, for the top of the report. */
  rangeLabel?: string;
}

// Chunk 1 of the PDF report port — see generate-report.ts's header comment
// for exactly what's in Page 1 and what's deferred. This component itself
// is also scoped down from the web app's GenerateReportSection.tsx: no
// copy-as-markdown alternative. The patient picks a basic report (a summary
// of whatever they track, at most five sheets) or a comprehensive one, which
// carries the mind/body/cycle include options. Mechanic swap: the web app's
// auto-download anchor click -> expo-print's printToFileAsync followed by
// the native share sheet (expo-sharing), since there's no browser
// downloads folder on native to drop a file into.
export default function GenerateReportSection({ clusters, appointmentId, fromDate, toDate, rangeLabel }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const { user, profile } = useAuth();
  const online = useIsOnline();
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkInCount, setCheckInCount] = useState<number | null>(null);
  const [reportName, setReportName] = useState(profile?.report_display_name ?? '');
  const [includeMind, setIncludeMind] = useState(true);
  const [includeBody, setIncludeBody] = useState(profile?.body_tracking_enabled ?? false);
  const [includeCycle, setIncludeCycle] = useState(profile?.cycle_tracking_enabled ?? false);
  const [includeBodyDetail, setIncludeBodyDetail] = useState(false);
  // Basic is the default: a summary on at most five sheets. Comprehensive
  // lists every entry and offers the include options.
  const [reportVariant, setReportVariant] = useState<'basic' | 'comprehensive'>('basic');
  const comprehensive = reportVariant === 'comprehensive';

  useEffect(() => {
    if (!user) return;
    supabase
      .from('check_ins')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', 'completed')
      .gte('scheduled_at', localDayStartISO(fromDate))
      .lte('scheduled_at', localDayEndISO(toDate))
      // A failed count (offline) leaves it unknown rather than 0, which
      // would claim there are no check-ins in the period.
      .then(({ count, error }) => { if (!error) setCheckInCount(count ?? 0); });
  }, [user, fromDate, toDate]);

  /** What the generator is asked for: the same for the PDF and for the
   *  on-device view, so the two are the same report. */
  function reportInput(name: string): GenerateReportInput {
    if (!user || !profile) throw new Error('Not signed in.');
    return {
      userId: user.id,
      userName: name || profile.display_name || profile.email,
      dateFrom: fromDate,
      dateTo: toDate,
      rangeLabel,
      clusters,
      appointmentId,
      bodyTrackingEnabled: profile.body_tracking_enabled ?? false,
      reportVariant,
      // The basic report covers whatever is tracked; the include options
      // belong to the comprehensive one.
      ...(comprehensive
        ? { includeMind, includeBody, includeCycle, includeBodyDetail: includeBody && includeBodyDetail }
        : {
          includeMind: true,
          includeBody: profile.body_tracking_enabled ?? false,
          includeCycle: profile.cycle_tracking_enabled ?? false,
          includeBodyDetail: false,
        }),
    };
  }

  /** The report as data, for the on-device view. Built from the server's copy
   *  like the PDF, so anything still waiting to sync is sent first. */
  async function loadSummary() {
    if (!(await syncBeforeServerAction())) throw new Error('Some entries are still syncing.');
    return loadReportSummary(reportInput(reportName.trim()));
  }

  const privacy = usePrivacyNote('firstReport');

  async function handleGenerate() {
    if (!user || !profile) return;
    setGenerating(true);
    setError(null);
    setGenerated(false);
    try {
      // The report is built from the server's copy, so anything still
      // waiting to sync would be missing from it. Send it first.
      if (!(await syncBeforeServerAction())) {
        setError('Some entries are still syncing. Try again in a moment.');
        return;
      }
      // Remembered for next time, same as the web app — a clinician-facing
      // name is not something to retype every appointment.
      const trimmed = reportName.trim();
      if (trimmed !== (profile.report_display_name ?? '')) {
        await supabase.from('profiles').update({ report_display_name: trimmed || null }).eq('id', user.id);
      }

      const startedAt = Date.now();
      // The last report's PDF is not needed once a new one is on its way.
      clearShareFiles();
      const { uri: printedUri } = await generateReport(reportInput(trimmed));
      // Counts and timing only, per analytics.ts's rule.
      trackReportGenerated(
        Math.round((parseDateString(toDate).getTime() - parseDateString(fromDate).getTime()) / 86_400_000) + 1,
        clusters.length,
        clusters.filter(c => c.flagged_for_report).length,
        { generationTimeMs: Date.now() - startedAt },
      );
      // Into the folder sign-out clears; expo-print leaves it in the cache.
      const uri = adoptShareFile(printedUri, `symetric_report_${toDate}.pdf`);
      const Sharing = await import('expo-sharing');
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf' });
      }
      setGenerated(true);
      privacy.done();
    } catch (e) {
      console.error('[GenerateReportSection]', e);
      // The detail goes to the log, not to her: a stack message on screen
      // reads as her fault and tells her nothing she can act on.
      setError('The report didn’t generate. Your entries are all still here. Try again.');
    } finally {
      setGenerating(false);
    }
  }

  const flaggedCount = clusters.filter(c => c.flagged_for_report).length;
  // Nothing selected means nothing to report on.
  const disabled = !online || generating || (comprehensive && !includeMind && !includeBody && !includeCycle);

  return (
    <View style={styles.card}>
      <Text style={styles.sectionLabel}>Generate report</Text>
      <Text style={styles.dateRange}>{fmtDate(fromDate)} - {fmtDate(toDate)}</Text>

      <Text style={styles.fieldLabel}>What should the report call you?</Text>
      <TextInput
        value={reportName}
        onChangeText={setReportName}
        placeholder="Your first name"
        placeholderTextColor={th.colors.inkMuted}
        style={styles.nameInput}
      />
      <Text style={styles.fieldHint}>
        First name or a nickname - whatever you&apos;d want a clinician to call you. Symetric doesn&apos;t need your full name.
      </Text>

      <View style={styles.includeList}>
        <IncludeToggle
          label="Basic report"
          hint="A summary: your main patterns, mind and body, on up to 5 pages."
          radio
          checked={!comprehensive}
          onToggle={() => setReportVariant('basic')}
        />
        <IncludeToggle
          label="Comprehensive report"
          hint="Every entry in full. Usually 15 to 20 pages."
          radio
          checked={comprehensive}
          onToggle={() => setReportVariant('comprehensive')}
        />
        {comprehensive && (
          <>
            <IncludeToggle label="Include mind check-ins" nested checked={includeMind} onToggle={() => setIncludeMind(v => !v)} />
            <IncludeToggle label="Include body check-ins" nested checked={includeBody} onToggle={() => setIncludeBody(v => !v)} />
            {/* Only meaningful with body included, so only offered then. */}
            {includeBody && (
              <IncludeToggle
                label="Include full detail"
                hint="Adds every pain and breathing description, in your own terms. Can add several pages."
                nested={2}
                checked={includeBodyDetail}
                onToggle={() => setIncludeBodyDetail(v => !v)}
              />
            )}
            <IncludeToggle label="Include cycle dates" nested checked={includeCycle} onToggle={() => setIncludeCycle(v => !v)} />
          </>
        )}
      </View>

      <Text style={styles.patternCount}>
        {flaggedCount === 0 ? 'No patterns flagged. Flag one on Insights to add it to the report.' : `${flaggedCount} pattern${flaggedCount !== 1 ? 's' : ''} selected for this report`}
      </Text>

      {checkInCount !== null && checkInCount === 0 && (
        <Text style={styles.statusText}>No check-ins in this period. Select a longer range or log more check-ins first.</Text>
      )}
      {privacy.note}
      {error && <Text style={styles.errorText}>{error}</Text>}
      {generated && <Text style={styles.successText}>✓ Report generated</Text>}

      <Pressable onPress={handleGenerate} disabled={disabled} style={[styles.generateButton, disabled && styles.generateButtonDisabled]}>
        {generating ? (
          <View style={styles.generatingRow}>
            <ActivityIndicator size="small" color={accent.text} />
            <Text style={styles.generateButtonText}>Generating…</Text>
          </View>
        ) : (
          <Text style={styles.generateButtonText}>{!online ? OFFLINE_TITLE : generated ? 'Generate PDF again' : 'Generate PDF'}</Text>
        )}
      </Pressable>

      {/* The same report, to read on the phone before sharing it. */}
      <Pressable
        onPress={() => setViewing(true)}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [styles.viewButton, disabled && styles.viewButtonDisabled, pressed && styles.viewButtonPressed]}>
        <Text style={[styles.viewButtonText, disabled && styles.viewButtonTextDisabled]}>View on device</Text>
      </Pressable>

      <ReportView
        visible={viewing}
        onClose={() => setViewing(false)}
        load={loadSummary}
        onSharePdf={handleGenerate}
        sharing={generating}
        canShare={!disabled || generating}
        shareError={error}
      />
    </View>
  );
}

function IncludeToggle({ label, hint, nested, radio, checked, onToggle }: {
  label: string;
  hint?: string;
  /** Indent: true or 1 for one level, 2 for two. */
  nested?: boolean | 1 | 2;
  /** One of a pair where exactly one is chosen (Basic / Comprehensive). */
  radio?: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole={radio ? 'radio' : 'checkbox'}
      accessibilityState={{ checked }}
      style={({ pressed }) => [
        styles.includeRow,
        nested && styles.includeRowNested,
        nested === 2 && styles.includeRowNested2,
        pressed && { opacity: 0.7 },
      ]}>
      <View style={[styles.checkbox, radio && styles.radio, checked && styles.checkboxOn]}>
        {checked && <Text style={styles.checkboxTick}>✓</Text>}
      </View>
      <View style={styles.includeText}>
        <Text style={styles.includeLabel}>{label}</Text>
        {hint && <Text style={styles.includeHint}>{hint}</Text>}
      </View>
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 20, marginBottom: 16 },
  sectionLabel: { fontSize: 16, fontWeight: '600', color: th.colors.ink, marginBottom: 12 },
  dateRange: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 16 },
  fieldLabel: { fontSize: 14, color: th.colors.ink, marginBottom: 8 },
  nameInput: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 12, paddingHorizontal: 14, fontSize: 15, color: th.colors.ink,
  },
  fieldHint: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 18, marginTop: 8, marginBottom: 16 },
  includeList: { gap: 12, marginBottom: 16 },
  includeRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 22, height: 22, borderRadius: INNER_RADIUS.tile, borderWidth: 1, borderColor: th.colors.lineStrong,
    alignItems: 'center', justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: b.fill, borderColor: b.fill },
  checkboxTick: { fontSize: 13, color: b.onFill, fontWeight: '700' },
  radio: { borderRadius: RADIUS.pill },
  includeRowNested: { marginLeft: 34, alignItems: 'flex-start' },
  includeRowNested2: { marginLeft: 68 },
  includeText: { flex: 1, gap: 2 },
  includeLabel: { fontSize: 15, color: th.colors.ink },
  includeHint: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 18 },
  patternCount: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 16 },
  statusText: { fontSize: 13, color: th.colors.inkMuted, marginBottom: 12 },
  errorText: { fontSize: 13, color: th.colors.ink, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },
  successText: { fontSize: 13, color: b.text, marginBottom: 12 },
  generateButton: { width: '100%', padding: 13, backgroundColor: b.fill, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', alignItems: 'center' },
  generateButtonDisabled: { backgroundColor: th.colors.raised },
  generateButtonText: { fontSize: 15, fontWeight: '600', color: b.onFill },
  generatingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // The alternative to the primary, never a second primary: outlined.
  viewButton: { width: '100%', marginTop: 10, minHeight: SIZE.control, borderRadius: RADIUS.pill, borderWidth: 1.5, borderColor: th.colors.lineStrong, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  viewButtonDisabled: { borderColor: th.colors.line },
  viewButtonPressed: { backgroundColor: th.colors.raised },
  viewButtonText: { fontSize: 15, fontWeight: '600', color: th.colors.ink },
  viewButtonTextDisabled: { color: th.colors.inkMuted },
}));
