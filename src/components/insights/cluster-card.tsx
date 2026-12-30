import { Pressable, Text, View } from 'react-native';
import { DomainLabel, NAME_IN_SENTENCE } from '@/components/shared/domain-label';
import { ChevronRightIcon } from '@/components/shared/chevrons';
import Svg, { Polygon } from 'react-native-svg';

import { dateToString, formatShortDate, parseDateString } from '@/lib/date-utils';
import { formatTime } from '@/lib/time-format';
import { DOMAIN_ORDER, domainHeadingLabel } from '@/lib/domains';
import type { CheckIn, ContextTag, DetectedCluster, DomainType } from '@/lib/supabase';
import { FACTOR_LABELS, describeDeviationFromUsual, factorLabel } from '@/lib/pattern-findings';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

// Ported from the web app's components/ClusterCard.tsx. Mechanic swap: the
// web version hand-rolls a 500ms touch-hold timer (onTouchStart/End/Move)
// for its "long-press to flag" gesture, since the web platform has no
// native long-press event — RN's Pressable has one built in (onLongPress,
// default ~500ms delay), so that whole timer/ref dance is gone. Also
// dropped: navigator.vibrate haptic feedback on long-press — expo-haptics
// isn't a dependency anywhere else in this app yet, and a single tactile
// nicety isn't worth adding one for.

export interface DayScores {
  date: string;
  scores: Partial<Record<DomainType | 'sleep', number>>;
}

export function clusterDescription(cluster: DetectedCluster): string {
  if (cluster.cluster_type === 'baseline_shift') {
    const dir = cluster.direction === 'elevated' ? 'higher' : 'lower';
    const shift = cluster.severity_score;
    return shift != null ? `What is typical for you shifted ${dir} by ${shift.toFixed(1)} points` : `What is typical for you shifted ${dir}`;
  }
  if (cluster.cluster_type === 'intraday_volatility') {
    const swing = cluster.volatility_score;
    return swing != null ? `Swung ${swing} points` : 'Swung widely within the day';
  }
  if (cluster.cluster_type === 'rapid_cycling') {
    return 'Shifting between higher and lower than typical';
  }
  const domains = cluster.domains_involved ?? [];
  const dir = cluster.direction;
  const dirWord = dir === 'elevated' ? 'higher' : 'lower';
  if (domains.length === 0) return `Several ${dirWord} than typical`;
  if (domains.length === 1) return `Consistently ${dirWord} than typical`;
  if (domains.length <= 3) return `Both ${dirWord} than typical`;
  return `${dirWord.charAt(0).toUpperCase() + dirWord.slice(1)} than typical`;
}

function clusterDurationLabel(cluster: DetectedCluster): string {
  if (cluster.ongoing) return 'ongoing';
  if (!cluster.end_date) return '1 day';
  const d = Math.round((parseDateString(cluster.end_date).getTime() - parseDateString(cluster.start_date).getTime()) / 86400000) + 1;
  return d === 1 ? '1 day' : `${d} days`;
}

function getClusterDayScores(days: DayScores[], cluster: DetectedCluster): DayScores[] {
  return days.filter(d => d.date >= cluster.start_date && (!cluster.end_date || d.date <= cluster.end_date));
}

interface ClusterDomainStat {
  average: number;
  baseline: number;
  deviation: number;
  trend: 'declining' | 'improving' | 'stable';
  startValue: number;
  endValue: number;
  min: number;
  max: number;
  count: number;
}

function computeDomainStat(domain: DomainType, clusterDays: DayScores[], baseline: number): ClusterDomainStat | null {
  const values = clusterDays.filter(d => d.scores[domain] !== undefined).map(d => d.scores[domain]!);
  if (values.length === 0) return null;
  const average = values.reduce((a, b) => a + b, 0) / values.length;
  const deviation = average - baseline;
  const startValue = values[0];
  const endValue = values[values.length - 1];
  const change = endValue - startValue;
  const min = Math.min(...values);
  const max = Math.max(...values);
  let trend: 'declining' | 'improving' | 'stable';
  if (values.length < 2 || Math.abs(change) < 1.5) trend = 'stable';
  else if (deviation < 0) trend = change < 0 ? 'declining' : 'improving';
  else trend = change > 0 ? 'improving' : 'declining';
  return { average, baseline, deviation, trend, startValue, endValue, min, max, count: values.length };
}

const FlagIcon = ({ color, filled }: { color: string; filled: boolean }) => (
  <Svg width={12} height={12} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} strokeWidth={filled ? 0 : 2}>
    <Polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
  </Svg>
);

interface Props {
  cluster: DetectedCluster;
  days: DayScores[];
  baselines: Partial<Record<DomainType | 'sleep', number>>;
  contextTags: ContextTag[];
  checkIns?: CheckIn[];
  expanded: boolean;
  onToggle: () => void;
  onViewTimeline: () => void;
  onToggleFlag: () => void;
  timezone?: string | null;
  timeFormat?: '12hr' | '24hr';
  /** Under a heading that already names the domain: a single-domain card
   *  leads with its dates instead of repeating the name. */
  underDomainHeading?: boolean;
  /** A row inside a domain's group card, not a card of its own: dates lead,
   *  then the figure, and tapping it opens the pattern. */
  asRow?: boolean;
}

export function ClusterCard({
  cluster, days, baselines, contextTags, checkIns = [], expanded, onToggle, onViewTimeline, onToggleFlag,
  timezone, timeFormat, underDomainHeading = false, asRow = false,
}: Props) {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const fmt = formatShortDate;

  const dateRange = cluster.ongoing
    ? `${fmt(cluster.start_date)} to now`
    : cluster.end_date && cluster.end_date !== cluster.start_date ? `${fmt(cluster.start_date)} to ${fmt(cluster.end_date)}` : fmt(cluster.start_date);

  const duration = clusterDurationLabel(cluster);
  const clusterDays = getClusterDayScores(days, cluster);

  const primaryDomain = cluster.domains_involved[0] as DomainType | undefined;
  const primaryBaseline = primaryDomain ? (baselines[primaryDomain] ?? 5) : 5;
  const primaryStats = primaryDomain ? computeDomainStat(primaryDomain, clusterDays, primaryBaseline) : null;

  let description = clusterDescription(cluster);
  // Only against a typical value that exists. Sleep has no stored one (it is
  // rated 1 to 5), so the 5 fallback had a run of poor nights "3.3 points
  // below typical"; it keeps the plain description instead.
  if (cluster.cluster_type === 'sustained_deviation' && primaryStats && primaryDomain && baselines[primaryDomain] != null) {
    description = describeDeviationFromUsual(primaryStats.average, primaryBaseline, cluster.direction);
  }

  if (asRow) {
    const multi = (cluster.domains_involved ?? []).length > 1;
    return (
      <Pressable
        onPress={onViewTimeline}
        accessibilityRole="button"
        accessibilityHint="Opens this pattern"
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
        <View style={styles.rowText}>
          <View style={styles.headerLeft}>
            <Text style={styles.headingDates}>{dateRange}</Text>
            {cluster.flagged_for_report && <FlagIcon color={accent.fillAlt} filled />}
          </View>
          <Text style={styles.rowFigure}>
            {multi ? <Text style={NAME_IN_SENTENCE}>{domainHeadingLabel(cluster.domains_involved ?? [], FACTOR_LABELS)}. </Text> : null}
            {duration === 'ongoing' ? 'Ongoing' : duration}. {description}
          </Text>
        </View>
        {/* Chevron only, as The evidence rows use: a "View pattern" column
            took ~90px from every row and pushed each sentence onto two
            lines. The hint still says where the row goes. */}
        <ChevronRightIcon />
      </Pressable>
    );
  }

  const intradayCheckIns = (cluster.cluster_type === 'intraday_volatility' && primaryDomain)
    ? checkIns
        .filter(ci => ci.scheduled_date === cluster.start_date && ci[primaryDomain] !== null && ci[primaryDomain] !== undefined)
        .sort((a, b) => new Date(a.completed_at || a.scheduled_at).getTime() - new Date(b.completed_at || b.scheduled_at).getTime())
    : [];
  const intradayValues = intradayCheckIns.map(ci => ci[primaryDomain!] as number);
  const intradayMin = intradayValues.length > 0 ? Math.min(...intradayValues) : null;
  const intradayMax = intradayValues.length > 0 ? Math.max(...intradayValues) : null;
  const intradaySwing = intradayMin !== null && intradayMax !== null ? intradayMax - intradayMin : null;

  const coOccurring = DOMAIN_ORDER
    .filter(d => d !== primaryDomain)
    .map(d => {
      const stat = computeDomainStat(d, clusterDays, baselines[d] ?? 5);
      return stat ? { domain: d, ...stat } : null;
    })
    .filter((s): s is ClusterDomainStat & { domain: DomainType } => s !== null && Math.abs(s.deviation) >= 1.5)
    .sort((a, b) => Math.abs(b.deviation) - Math.abs(a.deviation));

  const periodNotes = checkIns
    .filter(ci => {
      if (!ci.notes?.trim()) return false;
      const date = dateToString(new Date(ci.scheduled_at));
      return date >= cluster.start_date && (!cluster.end_date || date <= cluster.end_date);
    })
    .map(ci => ({
      date: new Date(ci.scheduled_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      text: ci.notes as string,
    }))
    .slice(0, 3);

  const domainColor = th.dataColor(cluster.domains_involved?.[0] ?? '');
  const headingLabel = domainHeadingLabel(cluster.domains_involved ?? [], FACTOR_LABELS);

  return (
    <Pressable onPress={onToggle} onLongPress={onToggleFlag} style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          {underDomainHeading && (cluster.domains_involved ?? []).length <= 1
            ? <Text style={styles.headingDates}>{dateRange}</Text>
            : <DomainLabel color={domainColor} style={styles.heading}>{headingLabel}</DomainLabel>}
          {cluster.flagged_for_report && <FlagIcon color={accent.fillAlt} filled />}
        </View>
        <View style={styles.viewPatternRow}>
          <Text style={styles.viewPatternText}>View pattern</Text>
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={th.colors.inkMuted} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <Polygon points="9 18 15 12 9 6" />
          </Svg>
        </View>
      </View>

      <Text style={styles.summary}>
        {underDomainHeading && (cluster.domains_involved ?? []).length <= 1
          ? <><Text style={styles.summaryMuted}>{duration}.</Text> {description}</>
          : <>{dateRange} <Text style={styles.summaryMuted}>({duration})</Text>. {description}</>}
      </Text>

      {cluster.ongoing && (
        <View style={styles.ongoingPill}>
          <Text style={styles.ongoingText}>Ongoing</Text>
        </View>
      )}

      {expanded && (
        <View style={styles.expanded}>
          {cluster.cluster_type !== 'intraday_volatility' && <Text style={styles.expandedDescription}>{description}</Text>}

          {primaryStats && primaryDomain && (
            <View style={styles.primaryStatsBox}>
              <View style={styles.primaryStatsLabelWrap}><DomainLabel color={domainColor} style={styles.primaryStatsLabel}>{factorLabel(primaryDomain)}</DomainLabel></View>
              {cluster.cluster_type === 'intraday_volatility' ? (
                intradayCheckIns.length >= 2 ? (
                  <View>
                    {intradayCheckIns.map((ci, i) => {
                      const val = ci[primaryDomain!] as number;
                      const timeStr = formatTime(ci.completed_at || ci.scheduled_at, timeFormat ?? '12hr');
                      return (
                        <View key={i} style={styles.intradayRow}>
                          <Text style={styles.intradayTime}>{timeStr}</Text>
                          <Text style={styles.intradayValue}>{val}</Text>
                        </View>
                      );
                    })}
                    <Text style={styles.swingLine}>
                      Swing: <Text style={styles.swingValue}>{intradaySwing} point{intradaySwing !== 1 ? 's' : ''}</Text>
                      <Text style={styles.swingMuted}> ({intradayMin} → {intradayMax})</Text>
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.swingLine}>
                    Range: <Text style={styles.swingValue}>{intradayMin ?? primaryStats.min} → {intradayMax ?? primaryStats.max}</Text>
                    <Text style={styles.swingMuted}> ({intradaySwing ?? (primaryStats.max - primaryStats.min).toFixed(1)} point swing)</Text>
                  </Text>
                )
              ) : (
                <>
                  <Text style={styles.averageLine}>
                    Averaged <Text style={styles.averageValue}>{primaryStats.average.toFixed(1)}</Text>
                    <Text style={styles.averageMuted}> (typical: {primaryStats.baseline})</Text>
                    <Text style={styles.averageMuted}>, {Math.abs(primaryStats.deviation).toFixed(1)} points {primaryStats.deviation < 0 ? 'lower' : 'higher'}</Text>
                  </Text>
                  {primaryStats.count >= 2 && (
                    <Text style={styles.trendLine}>
                      {/* computeDomainStat's 'improving' is always a rise and
                          'declining' always a fall, so the words say which way
                          the number went rather than judging it. */}
                      {primaryStats.trend === 'stable'
                        ? '→ Stable across the period'
                        : primaryStats.trend === 'declining'
                        ? `↓ Gradually falling (${primaryStats.startValue.toFixed(1)} → ${primaryStats.endValue.toFixed(1)})`
                        : `↗ Gradually rising (${primaryStats.startValue.toFixed(1)} → ${primaryStats.endValue.toFixed(1)})`}
                    </Text>
                  )}
                </>
              )}
            </View>
          )}

          {coOccurring.length > 0 ? (
            <View style={styles.coOccurringBox}>
              <Text style={styles.coOccurringLabel}>Also moved during this period:</Text>
              <View style={{ gap: 4 }}>
                {coOccurring.slice(0, 4).map(s => (
                  <Text key={s.domain} style={styles.coOccurringLine}>
                    <Text style={NAME_IN_SENTENCE}>{factorLabel(s.domain)}</Text>
                    {' '}averaged <Text style={styles.coOccurringValue}>{s.average.toFixed(1)}</Text>
                    <Text style={styles.coOccurringMuted}> (typical: {s.baseline})</Text>
                    , {Math.abs(s.deviation).toFixed(1)} points {s.deviation < 0 ? 'lower' : 'higher'}
                  </Text>
                ))}
              </View>
            </View>
          ) : (primaryStats && cluster.cluster_type !== 'intraday_volatility' && cluster.cluster_type !== 'rapid_cycling') && (
            <Text style={styles.isolatedNote}>Only this one moved. Your other tracked symptoms stayed typical for you.</Text>
          )}

          {periodNotes.length > 0 && (
            <View style={styles.notesBox}>
              <Text style={styles.notesLabel}>Your notes:</Text>
              <View style={{ gap: 6 }}>
                {periodNotes.map((note, i) => (
                  <Text key={i} style={styles.noteText}>
                    <Text style={styles.noteDate}>{note.date}:</Text> “{note.text.length > 120 ? note.text.slice(0, 117) + '...' : note.text}”
                  </Text>
                ))}
              </View>
            </View>
          )}

          {cluster.enrichment_completed && contextTags.length > 0 && (
            <View style={styles.contextBox}>
              <Text style={styles.contextLabel}>Context:</Text>
              <View style={styles.contextTagsRow}>
                {contextTags.map(t => (
                  <View key={t.id} style={styles.contextTag}>
                    <Text style={styles.contextTagText}>{t.tag}</Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {cluster.avg_sleep_during_pattern != null && (
            <View style={styles.sleepBox}>
              <Text style={styles.sleepLabel}>Sleep during this time</Text>
              <Text style={styles.sleepText}>
                Average sleep quality: <Text style={styles.sleepValue}>{Number(cluster.avg_sleep_during_pattern).toFixed(1)}</Text> out of 5
              </Text>
              {cluster.improved_with_sleep && <Text style={styles.sleepNote}>This moved back toward typical as sleep scores rose</Text>}
              {cluster.high_despite_poor_sleep && <Text style={styles.sleepWarning}>ⓘ Energy stayed high even when sleep quality was low</Text>}
            </View>
          )}

          {cluster.data_points_used != null && (
            <Text style={styles.dataQualityText}>
              Based on {cluster.data_points_used} check-in{cluster.data_points_used !== 1 ? 's' : ''} over this period
              {cluster.data_quality === 'partial' && <Text style={styles.dataQualityWarning}>. Some days in this stretch have no check-in</Text>}
              {cluster.data_quality === 'limited' && <Text style={styles.dataQualityWarning}>. Limited data, so this may be incomplete</Text>}
            </Text>
          )}

          <View style={styles.actionsRow}>
            <Pressable onPress={onViewTimeline} style={styles.actionButton}>
              <Text style={styles.actionButtonText}>View full timeline →</Text>
            </Pressable>
            <Pressable onPress={onToggleFlag} style={styles.actionButton}>
              <View style={styles.flagButtonRow}>
                <FlagIcon color={cluster.flagged_for_report ? accent.text : th.colors.inkMuted} filled={!!cluster.flagged_for_report} />
                <Text style={[styles.actionButtonText, cluster.flagged_for_report && styles.actionButtonTextActive]}>
                  {cluster.flagged_for_report ? 'Flagged for report' : 'Flag for report'}
                </Text>
              </View>
            </Pressable>
          </View>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  card: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.target, paddingVertical: 12, paddingHorizontal: 16 },
  rowPressed: { backgroundColor: th.colors.raised },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  rowFigure: { fontSize: th.fs(13), lineHeight: th.fs(19), color: th.colors.inkMuted },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 6 },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  heading: { fontSize: th.fs(13), fontWeight: '600' },
  headingDates: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, fontVariant: ['tabular-nums'] },
  viewPatternRow: { flexDirection: 'row', alignItems: 'center', gap: 3, flexShrink: 0 },
  viewPatternText: { fontSize: th.fs(13), color: th.colors.inkMuted },
  summary: { fontSize: th.fs(14), color: th.colors.ink, lineHeight: th.fs(20) },
  summaryMuted: { color: th.colors.inkMuted, fontSize: th.fs(13) },
  ongoingPill: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2, paddingHorizontal: 8, backgroundColor: th.colors.raised, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.pill },
  ongoingText: { fontSize: th.fs(13), color: th.colors.ink, fontWeight: '500' },
  expanded: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 0 },
  expandedDescription: { fontSize: th.fs(14), color: th.colors.ink, lineHeight: th.fs(21), marginBottom: 14 },
  primaryStatsBox: { backgroundColor: th.colors.raised, borderRadius: INNER_RADIUS.tile, padding: 12, paddingHorizontal: 14, marginBottom: 12 },
  primaryStatsLabelWrap: { marginBottom: 8 },
  primaryStatsLabel: { fontSize: th.fs(13), fontWeight: '600' },
  intradayRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 },
  intradayTime: { fontSize: th.fs(13), color: th.colors.inkMuted },
  intradayValue: { fontSize: th.fs(13), color: th.colors.ink, fontWeight: '700' },
  swingLine: { fontSize: th.fs(13), color: th.colors.ink, marginTop: 8 },
  swingValue: { color: th.colors.ink, fontWeight: '700' },
  swingMuted: { color: th.colors.inkMuted },
  averageLine: { fontSize: th.fs(13), color: th.colors.ink, marginBottom: 4 },
  averageValue: { color: th.colors.ink, fontWeight: '700' },
  averageMuted: { color: th.colors.inkMuted },
  trendLine: { fontSize: th.fs(13), color: th.colors.inkMuted },
  coOccurringBox: { marginBottom: 12 },
  coOccurringLabel: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', marginBottom: 7 },
  coOccurringLine: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19) },
  coOccurringValue: { color: th.colors.ink, fontWeight: '700' },
  coOccurringMuted: { color: th.colors.inkMuted },
  isolatedNote: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 12 },
  notesBox: { marginBottom: 12 },
  notesLabel: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', marginBottom: 7 },
  noteText: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  noteDate: { color: th.colors.inkMuted },
  contextBox: { marginBottom: 12 },
  contextLabel: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', marginBottom: 7 },
  contextTagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  contextTag: { backgroundColor: th.colors.raised, borderRadius: RADIUS.pill, paddingVertical: 3, paddingHorizontal: 8 },
  contextTagText: { fontSize: th.fs(13), color: th.colors.inkMuted },
  sleepBox: { backgroundColor: th.colors.raised, borderRadius: INNER_RADIUS.tile, padding: 10, paddingHorizontal: 14, marginBottom: 12 },
  sleepLabel: { fontSize: th.fs(13), color: th.colors.inkMuted, fontWeight: '600', marginBottom: 6 },
  sleepText: { fontSize: th.fs(13), color: th.colors.ink },
  sleepValue: { color: th.colors.ink, fontWeight: '700' },
  sleepNote: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 4, lineHeight: th.fs(18) },
  sleepWarning: { fontSize: th.fs(13), color: th.colors.ink, marginTop: 4, lineHeight: th.fs(18) },
  dataQualityText: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18), marginBottom: 12 },
  dataQualityWarning: { color: th.colors.ink },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 6 },
  actionButton: { padding: 0 },
  actionButtonText: { fontSize: th.fs(13), color: b.text },
  actionButtonTextActive: { color: b.text },
  flagButtonRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
}));
