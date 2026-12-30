import { useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { InlineDomainChart, MIN_POINTS_FOR_CHART } from '@/components/insights/domain-sparkline';
import { NumberLine, NumberLineKey } from '@/components/report/number-line';
import { useModalTopPadding } from '@/components/shared/modal-keyboard-view';
import { makeThemeStyles } from '@/lib/accent-styles';
import { parseDateString } from '@/lib/date-utils';
import type { Tier } from '@/lib/report/report-findings';
import { biggestChanges, sharedWindowDays, type MeasureGroup, type ReportMeasure, type ReportSummary } from '@/lib/report/report-summary';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

/**
 * The report, on the phone.
 *
 * The PDF is laid out for a sheet of paper and a clinician. This is the same
 * report for the person it is about, to read before they share it: the same
 * findings in the same order, their own questions, how complete the record
 * is, and what changed. It is built from the data the PDF is built from
 * (lib/report/report-summary.ts), so the two cannot disagree.
 *
 * Short first, detail on a tap: the three firmest findings, then "Show more";
 * the measures that moved most, then every measure. A screen of everything at
 * once is the wall of text the PDF's first page exists to avoid.
 *
 * It wears whichever theme is on, like every other screen.
 */

const TOP_FINDINGS = 3;
const BIGGEST_CHANGES = 5;
const TIER_LABEL: Record<Tier, string> = { high: 'Clear', moderate: 'Likely', early: 'Early' };
const GROUP_TITLE: Record<MeasureGroup, string> = { mind: 'Mind', sleep: 'Sleep', body: 'Body' };
/** Body can run to nine or more measures; the rest open on a tap. */
const MEASURES_SHOWN: Record<MeasureGroup, number> = { mind: 8, sleep: 1, body: 4 };

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Builds the report's data. Called each time the view opens. */
  load: () => Promise<ReportSummary>;
  /** Makes and shares the PDF: the same action as on the Prepare screen. */
  onSharePdf: () => void;
  sharing: boolean;
  canShare: boolean;
  /** Why the last attempt to make or share the PDF failed, if it did. Shown
   *  under the button: the caller's own error line sits behind this view. */
  shareError?: string | null;
}

const fmtDay = (d: string) => parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** Confidence as a mark: filled, half or empty. Never colour alone. */
function TierMark({ tier, color, ground }: { tier: Tier; color: string; ground: string }) {
  return (
    <Svg width={11} height={11} viewBox="0 0 10 10">
      {tier === 'high' ? (
        <Circle cx={5} cy={5} r={4} fill={color} />
      ) : (
        <>
          <Circle cx={5} cy={5} r={3.4} fill={ground} stroke={color} strokeWidth={1.2} />
          {tier === 'moderate' && <Path d="M5 1a4 4 0 0 1 0 8z" fill={color} />}
        </>
      )}
    </Svg>
  );
}

export default function ReportView(props: Props) {
  // The content mounts when the view opens and unmounts when it closes, so each
  // opening starts clean and loads again, with no state to reset by hand.
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {props.visible && <ReportContent {...props} />}
    </Modal>
  );
}

function ReportContent({ onClose, load, onSharePdf, sharing, canShare, shareError }: Props) {
  const styles = useStyles();
  const th = useTheme();
  const paddingTop = useModalTopPadding(24);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [allFindings, setAllFindings] = useState(false);
  const [openGroups, setOpenGroups] = useState<Partial<Record<MeasureGroup, boolean>>>({});

  useEffect(() => {
    let live = true;
    load().then(
      s => { if (live) setSummary(s); },
      (e: unknown) => {
        if (!live) return;
        // The one failure with a known cause and a known fix gets its own words.
        const syncing = e instanceof Error && /syncing/i.test(e.message);
        setError(syncing
          ? 'Some of your entries are still syncing, and the report is built from the synced copy. Try again in a moment.'
          : 'The report couldn’t be put together just now. Check your connection and try again.');
      },
    );
    return () => { live = false; };
    // `load` is rebuilt on every render of the caller; mounting, or a retry, is
    // the trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const findings = summary?.findings ?? [];
  const shownFindings = allFindings ? findings : findings.slice(0, TOP_FINDINGS);
  const changes = summary ? biggestChanges(summary.measures, BIGGEST_CHANGES) : [];
  const days = summary ? summary.dates.length : 0;

  return (
      <View style={styles.screen}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop }]}>
          <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
            <Text style={styles.doneText}>Done</Text>
          </Pressable>

          <Text style={styles.title}>Your report</Text>
          {summary && (
            <Text style={styles.caption}>
              {fmtDay(summary.dateFrom)} to {fmtDay(summary.dateTo)}, {days} day{days !== 1 ? 's' : ''}
            </Text>
          )}

          {!summary && !error && (
            <View style={styles.state}>
              <ActivityIndicator color={th.colors.inkMuted} />
              <Text style={styles.stateText}>Putting your report together</Text>
            </View>
          )}
          {error && (
            <View style={styles.state}>
              <Text style={[styles.stateText, styles.errorText]} accessibilityLiveRegion="polite">{error}</Text>
              <Pressable
                onPress={() => { setError(null); setAttempt(n => n + 1); }}
                accessibilityRole="button"
                hitSlop={8}
                style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
                <Text style={styles.moreText}>Try again</Text>
              </Pressable>
            </View>
          )}

          {summary && (
            <>
              <Pressable
                onPress={onSharePdf}
                disabled={!canShare || sharing}
                accessibilityRole="button"
                accessibilityLabel={sharing ? 'Making the PDF' : 'Share PDF'}
                style={({ pressed }) => [styles.primary, (!canShare || sharing) && styles.primaryOff, pressed && styles.pressed]}>
                {sharing
                  ? (
                    <View style={styles.busyRow}>
                      <ActivityIndicator color={th.colors.inkMuted} />
                      <Text style={styles.primaryTextOff}>Making the PDF</Text>
                    </View>
                  )
                  : <Text style={[styles.primaryText, !canShare && styles.primaryTextOff]}>Share PDF</Text>}
              </Pressable>
              {!sharing && shareError ? <Text style={styles.shareError} accessibilityLiveRegion="polite">{shareError}</Text> : null}

              {/* How complete the record is, before any finding: it is what
                  the findings stand on. With nothing scheduled there is no
                  percentage, and "0%" would read as a verdict. */}
              <View style={styles.card}>
                {summary.totalScheduled === 0 ? (
                  <Text style={styles.body}>
                    No check-ins were scheduled in this period, so there’s nothing to measure the record against yet.
                  </Text>
                ) : (
                  <View style={styles.coverageRow}>
                    <Text style={styles.stat}>{summary.completionPct}%</Text>
                    <View style={styles.coverageMain}>
                      <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.min(100, Math.max(0, summary.completionPct))}%` }]} /></View>
                      <Text style={styles.small}>{summary.completedCheckIns} of {summary.totalScheduled} check-ins done</Text>
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.card}>
                <Text style={styles.heading}>{findings.length === 0 ? 'Findings' : 'Clearest findings'}</Text>
                {findings.length === 0 && (
                  <Text style={styles.body}>
                    No pattern has enough data behind it yet for this period. That isn’t the same as nothing happening.
                  </Text>
                )}
                {shownFindings.map((f, i) => (
                  <View key={f.id} style={[styles.finding, i > 0 && styles.divided]}>
                    <View style={styles.tier}>
                      <TierMark tier={f.tier} color={th.colors.inkMuted} ground={th.colors.surface} />
                      <Text style={styles.tierText}>{TIER_LABEL[f.tier]}</Text>
                    </View>
                    <Text style={styles.sentence}>{f.sentence}</Text>
                    <Text style={styles.small}>{f.basis}</Text>
                  </View>
                ))}
                {findings.length > TOP_FINDINGS && (
                  <Pressable onPress={() => setAllFindings(v => !v)} accessibilityRole="button" style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
                    <Text style={styles.moreText}>{allFindings ? 'Show fewer' : `Show ${findings.length - TOP_FINDINGS} more`}</Text>
                  </Pressable>
                )}
              </View>

              {summary.questions.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.heading}>Things to discuss</Text>
                  {summary.questions.map((q, i) => (
                    <View key={i} style={styles.question}>
                      <Text style={styles.questionNum}>{i + 1}</Text>
                      <Text style={styles.body}>{q}</Text>
                    </View>
                  ))}
                </View>
              )}

              {changes.length > 0 && (
                <View style={styles.card}>
                  <Text style={styles.heading}>Biggest changes</Text>
                  {changes.map(m => <NumberLine key={m.domain} measure={m} />)}
                  <NumberLineKey windowDays={sharedWindowDays(summary, changes)} />
                </View>
              )}

              {(['mind', 'sleep', 'body'] as MeasureGroup[]).map(group => {
                const all = summary.measures.filter(m => m.group === group);
                if (all.length === 0) return null;
                // Nothing logged for any of them: one line, not a stack of
                // empty lines each saying so.
                if (all.every(m => m.values.every(v => v == null))) {
                  return (
                    <View key={group} style={styles.card}>
                      <Text style={styles.heading}>{GROUP_TITLE[group]}</Text>
                      <Text style={styles.small}>Nothing logged in this period.</Text>
                    </View>
                  );
                }
                const open = openGroups[group] ?? false;
                const shown = open ? all : all.slice(0, MEASURES_SHOWN[group]);
                return (
                  <View key={group} style={styles.card}>
                    <Text style={styles.heading}>{GROUP_TITLE[group]}</Text>
                    {shown.map((m, i) => <MeasureRow key={m.domain} measure={m} divided={i > 0} />)}
                    {all.length > MEASURES_SHOWN[group] && (
                      <Pressable
                        onPress={() => setOpenGroups(g => ({ ...g, [group]: !open }))}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
                        <Text style={styles.moreText}>{open ? 'Show fewer' : `Show ${all.length - MEASURES_SHOWN[group]} more`}</Text>
                      </Pressable>
                    )}
                  </View>
                );
              })}

              <Text style={styles.foot}>
                Self-reported, and calculated on this phone. Correlation is not causation.
              </Text>
            </>
          )}
        </ScrollView>
      </View>
  );
}

/** One measure: its number line, and its days as a chart when there are
 *  enough of them to draw. */
function MeasureRow({ measure, divided }: { measure: ReportMeasure; divided: boolean }) {
  const styles = useStyles();
  const th = useTheme();
  const points = measure.values
    .map((v, i) => (v == null ? null : { x: i, y: v }))
    .filter((p): p is { x: number; y: number } => p != null);
  return (
    <View style={divided && styles.divided}>
      <NumberLine measure={measure} />
      {points.length >= MIN_POINTS_FOR_CHART && (
        <InlineDomainChart
          points={points}
          baseline={measure.baseline ?? (measure.scale[0] + measure.scale[1]) / 2}
          color={th.dataColor(measure.domain)}
          yMin={measure.scale[0]}
          yMax={measure.scale[1]}
        />
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  screen: { flex: 1, backgroundColor: th.colors.ground },
  content: { paddingHorizontal: 20, paddingBottom: 48, gap: 12 },
  pressed: { opacity: 0.75 },
  done: { alignSelf: 'flex-start', minHeight: SIZE.target, justifyContent: 'center' },
  doneText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link, textDecorationLine: th.name === 'tidepool' ? 'none' : 'underline' },
  title: { fontSize: th.fs(34), lineHeight: th.fs(36), fontWeight: '800', letterSpacing: -0.7, color: th.colors.ink },
  caption: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: -6 },
  state: { paddingVertical: 48, alignItems: 'center', gap: 12 },
  stateText: { fontSize: th.fs(15), color: th.colors.inkMuted, textAlign: 'center', lineHeight: th.fs(22) },
  primary: { minHeight: SIZE.controlLg, borderRadius: RADIUS.pill, backgroundColor: th.colors.brand, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, marginTop: 4 },
  primaryOff: { backgroundColor: th.colors.raised },
  primaryText: { fontSize: th.fs(16), fontWeight: '700', color: th.colors.onBrand },
  primaryTextOff: { fontSize: th.fs(16), fontWeight: '700', color: th.colors.inkMuted },
  busyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Errors are danger red; the copy stays calm. Status notes stay ink.
  errorText: { color: th.colors.danger },
  shareError: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.danger, textAlign: 'center', marginTop: -4 },
  card: { backgroundColor: th.colors.surface, borderRadius: RADIUS.card, padding: 18, gap: 8, borderWidth: th.isLight ? 1 : 0, borderColor: th.colors.line },
  heading: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600', color: th.colors.ink, marginBottom: 2 },
  body: { flex: 1, fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.ink },
  small: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  coverageRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  coverageMain: { flex: 1, gap: 6 },
  stat: { fontSize: th.fs(32), lineHeight: th.fs(34), fontWeight: '800', letterSpacing: -1, color: th.colors.ink, fontVariant: ['tabular-nums'] },
  bar: { height: 8, borderRadius: RADIUS.pill, backgroundColor: th.colors.raised, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: th.colors.inkMuted },
  finding: { gap: 4, paddingVertical: 10 },
  divided: { borderTopWidth: 1, borderTopColor: th.colors.line },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tierText: { fontSize: th.fs(12), fontWeight: '600', color: th.colors.inkMuted },
  sentence: { fontSize: th.fs(15), lineHeight: th.fs(21), fontWeight: '600', color: th.colors.ink },
  more: { minHeight: SIZE.target, justifyContent: 'center' },
  moreText: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link, textDecorationLine: th.name === 'tidepool' ? 'none' : 'underline' },
  question: { flexDirection: 'row', gap: 10, paddingVertical: 4 },
  questionNum: { fontSize: th.fs(15), lineHeight: th.fs(22), fontWeight: '700', color: th.colors.inkMuted, width: 16 },
  foot: { fontSize: th.fs(12), lineHeight: th.fs(17), color: th.colors.inkMuted, textAlign: 'center', paddingHorizontal: 12, paddingTop: 8 },
}));
