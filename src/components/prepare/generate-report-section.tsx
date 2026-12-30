import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/contexts/auth-context';
import { trackReportGenerated } from '@/lib/analytics';
import { localDayEndISO, localDayStartISO, parseDateString } from '@/lib/date-utils';
import { useIsOnline } from '@/lib/offline/connectivity';
import { syncBeforeServerAction } from '@/lib/offline/outbox';
import { OFFLINE_TITLE } from '@/components/shared/offline-gate';
import PrimaryButton from '@/components/shared/primary-button';
import { SheetButton, SheetShell } from '@/components/settings/settings-primitives';
import ReportView from '@/components/report/report-view';
import { usePrivacyNote } from '@/components/shared/privacy-note';
import { generateReport, loadReportSummary, type GenerateReportInput } from '@/lib/report/generate-report';
import { adoptShareFile, clearShareFiles } from '@/lib/share-files';
import { maybeAskForReview } from '@/lib/store-review';
import { useComfort } from '@/hooks/use-comfort';
import { supabase } from '@/lib/supabase';
import type { DetectedCluster } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

/** "21 Sept", with the year only when it isn't this year. */
function fmtDate(d: string): string {
  const date = parseDateString(d);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('en-GB', sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  clusters: DetectedCluster[];
  appointmentId?: string;
  fromDate: string;
  toDate: string;
  /** The range as the patient picked it, for the top of the report. */
  rangeLabel?: string;
  /** The date-range controls, shown in the Change sheet. */
  rangeControl?: ReactNode;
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
export default function GenerateReportSection({ clusters, appointmentId, fromDate, toDate, rangeLabel, rangeControl }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const { user, profile } = useAuth();
  const online = useIsOnline();
  const comfort = useComfort();
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [viewing, setViewing] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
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
      // Never the email address: with no name given the report is headed
      // "Patient". It used to print the sign-in email in 30pt, and
      // "name@example.com's usual range" in the key.
      userName: name || profile.display_name || undefined,
      dateFrom: fromDate,
      dateTo: toDate,
      rangeLabel,
      clusters,
      appointmentId,
      bodyTrackingEnabled: profile.body_tracking_enabled ?? false,
      reportVariant,
      // Body check-ins and cycle dates can be left out of either report (the
      // note under this section promises it). Leaving out mind, and adding the
      // full body descriptions, belong to the full report.
      includeBody,
      includeCycle,
      ...(comprehensive
        ? { includeMind, includeBodyDetail: includeBody && includeBodyDetail }
        : { includeMind: true, includeBodyDetail: false }),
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
      // After the share sheet has closed: the report is made and sent, which
      // is the app at its most useful. Not awaited, so it can't hold this up.
      void maybeAskForReview('report', { quiet: comfort.active });
    } catch (e) {
      console.error('[GenerateReportSection]', e);
      // The detail goes to the log, not to her: a stack message on screen
      // reads as her fault and tells her nothing she can act on.
      setError('The report didn’t generate. Your entries are all still here. Try again.');
    } finally {
      setGenerating(false);
    }
  }

  // Nothing selected means nothing to report on.
  const disabled = !online || generating || (comprehensive && !includeMind && !includeBody && !includeCycle);

  const days = Math.round((parseDateString(toDate).getTime() - parseDateString(fromDate).getTime()) / 86_400_000) + 1;
  const tracksBody = profile?.body_tracking_enabled ?? false;
  const tracksCycle = profile?.cycle_tracking_enabled ?? false;
  // What has been left out, said on the section's own line so the choice is
  // visible without opening the sheet again.
  const leftOut = [
    tracksBody && !includeBody ? 'body check-ins' : null,
    tracksCycle && !includeCycle ? 'cycle dates' : null,
  ].filter(Boolean).join(' or ');
  const optionsSummary = [
    comprehensive ? 'Full report' : 'Summary report',
    reportName.trim() ? `for ${reportName.trim()}` : null,
    leftOut ? `without ${leftOut}` : null,
  ].filter(Boolean).join(', ');

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">The report</Text>

      {/* The range, and what kind of report, on one line: the controls are
          in the Change sheet, so this section reads as one step. */}
      <View style={styles.group}>
        <View style={styles.rangeRow}>
          <View style={styles.rangeText}>
            <Text style={styles.rangeLine}>{fmtDate(fromDate)} to {fmtDate(toDate)}, {days} day{days === 1 ? '' : 's'}</Text>
            <Text style={styles.rangeNote}>{optionsSummary}</Text>
          </View>
          <Pressable
            onPress={() => setOptionsOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Change the dates, kind of report and name"
            style={({ pressed }) => [styles.changeAction, pressed && styles.pressed]}>
            <Text style={styles.textActionLabel}>Change</Text>
          </Pressable>
        </View>
      </View>

      {checkInCount !== null && checkInCount === 0 && (
        <Text style={styles.statusText}>No check-ins in this range. Choose a longer one, or check in a few more times first.</Text>
      )}
      {privacy.note}
      {error && <Text style={styles.errorText}>{error}</Text>}
      {generated && <Text style={styles.successText}>Report made.</Text>}

      <View style={styles.primaryWrap}>
        <PrimaryButton
          large
          label={!online ? OFFLINE_TITLE : generated ? 'Make the report again' : 'Make the report'}
          onPress={handleGenerate}
          disabled={disabled && !generating}
          saving={generating}
          savingLabel="Making the report"
        />
      </View>

      {/* The same report, to read on the phone before sharing it. */}
      <Pressable
        onPress={() => setViewing(true)}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Text style={[styles.textActionLabel, disabled && styles.textActionOff]}>View on phone</Text>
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

      {optionsOpen && (
        <SheetShell title="Report options" onClose={() => setOptionsOpen(false)}>
          {rangeControl}

          <Text style={styles.fieldLabel}>What should the report call you?</Text>
          <TextInput
            value={reportName}
            onChangeText={setReportName}
            placeholder="Your first name"
            placeholderTextColor={th.colors.inkMuted}
            accessibilityLabel="Name on the report"
            style={styles.nameInput}
          />
          <Text style={styles.fieldHint}>
            First name or a nickname, whatever you&apos;d want a clinician to call you. symetric doesn&apos;t need your full name.
          </Text>

          <View style={styles.includeList}>
            <IncludeToggle
              label="Summary report"
              hint="Your main patterns, mind and body, on up to 5 pages."
              radio
              checked={!comprehensive}
              onToggle={() => setReportVariant('basic')}
            />
            <IncludeToggle
              label="Full report"
              hint="Every entry in full. Usually 15 to 20 pages."
              radio
              checked={comprehensive}
              onToggle={() => setReportVariant('comprehensive')}
            />
            {comprehensive && (
              <IncludeToggle label="Include mind check-ins" nested checked={includeMind} onToggle={() => setIncludeMind(v => !v)} />
            )}
          </View>

          {/* Body and cycle can be left out of either report, so these sit
              outside the choice of report, and only for what is tracked. */}
          {(tracksBody || tracksCycle) && (
            <View style={styles.includeList}>
              {tracksBody && (
                <IncludeToggle label="Include body check-ins" checked={includeBody} onToggle={() => setIncludeBody(v => !v)} />
              )}
              {/* Only in the full report, and only meaningful with body included. */}
              {tracksBody && comprehensive && includeBody && (
                <IncludeToggle
                  label="Include pain and breathing descriptions"
                  hint="Every one, in your own terms. Can add several pages."
                  nested
                  checked={includeBodyDetail}
                  onToggle={() => setIncludeBodyDetail(v => !v)}
                />
              )}
              {tracksCycle && (
                <IncludeToggle label="Include cycle dates" checked={includeCycle} onToggle={() => setIncludeCycle(v => !v)} />
              )}
            </View>
          )}

          <SheetButton label="Done" onPress={() => setOptionsOpen(false)} />
        </SheetShell>
      )}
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
  section: { marginBottom: 24 },
  sectionLabel: { fontSize: th.fs(TYPE.section.fontSize), lineHeight: th.fs(TYPE.section.lineHeight), fontWeight: '600', color: th.colors.ink, marginBottom: 10 },
  group: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden', marginBottom: 12 },
  rangeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingLeft: 16, paddingRight: 8 },
  rangeText: { flex: 1, minWidth: 0, gap: 3 },
  rangeLine: { fontSize: th.fs(TYPE.body.fontSize), lineHeight: th.fs(TYPE.body.lineHeight), fontWeight: '600', color: th.colors.ink },
  rangeNote: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
  changeAction: { minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 8, borderRadius: RADIUS.field },
  textAction: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'center', paddingHorizontal: 12, borderRadius: RADIUS.field, marginTop: 4 },
  textActionLabel: { fontSize: th.fs(TYPE.button.fontSize), lineHeight: th.fs(TYPE.button.lineHeight), fontWeight: '700', color: th.colors.link },
  textActionOff: { color: th.colors.inkMuted },
  pressed: { backgroundColor: th.colors.raised },
  primaryWrap: { marginTop: 4 },
  fieldLabel: { fontSize: th.fs(14), color: th.colors.ink, marginBottom: 8, marginTop: 8 },
  nameInput: {
    backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field,
    paddingVertical: 12, paddingHorizontal: 14, fontSize: th.fs(15), color: th.colors.ink,
  },
  fieldHint: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18), marginTop: 8, marginBottom: 16 },
  includeList: { gap: 4, marginBottom: 16 },
  includeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.target, paddingVertical: 6 },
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
  includeLabel: { fontSize: th.fs(15), color: th.colors.ink },
  includeHint: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18) },
  statusText: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted, marginBottom: 12 },
  errorText: { fontSize: 13, color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden', marginBottom: 12 },
  successText: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted, marginBottom: 12 },
}));
