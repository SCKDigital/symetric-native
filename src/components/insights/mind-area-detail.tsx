import { useState } from 'react';
import { DomainLabel } from '@/components/shared/domain-label';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import BackRow from '@/components/insights/back-row';
import { ChevronRightIcon } from '@/components/shared/chevrons';
import { ClusterCard } from '@/components/insights/cluster-card';
import { DomainSparklineRow } from '@/components/insights/domain-sparkline';
import { PeriodStrip, type StripRange } from '@/components/insights/finding-visuals';
import WhatGoesWithWhatSection from '@/components/insights/correlation-section';
import {
  CollapsibleRow, countRareDayGroups, RareDayGroups,
  WhatComesBeforeWhatSection, WhenItHappensSection,
} from '@/components/insights/pattern-sections';
import type { ConnectionRow } from '@/lib/correlation-groups';
import { clusterDurationDays, factorLabel } from '@/lib/pattern-findings';
import type { CircadianPattern } from '@/lib/circadian-detection';
import type { DayOfWeekPattern } from '@/lib/detection/day-of-week-patterns';
import type { LagRelationship } from '@/lib/detection/lag-relationships';
import type { RareEvent } from '@/lib/detection/rare-events';
import { dateToString, formatShortDate } from '@/lib/date-utils';

import { aggregateVolatilityGroups, VolatilityGroup } from '@/lib/volatility-aggregation';
import type { CheckIn, ContextTag, DetectedCluster, DomainType } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

// Ported from the web app's components/insights/MindAreaDetail.tsx —
// chunk 2 of the 3-chunk MindAreaDetail port (chunk 1: ClusterCard +
// volatility-aggregation.ts). Everything that used to live directly on the
// Insights tab for the 8 mind domains: the pattern list, key
// differentiating patterns, rare days, predictive patterns, first-month-
// vs-this-month, time & day patterns, and tracked symptoms. Reuses existing
// detection outputs and card components; no new detection logic.
//
// onViewCluster/onViewVolatilityGroup are deliberately no-ops this chunk —
// their destination, PatternDetailScreen, is chunk 3. "View full timeline"
// and the volatility-group rows are tappable but go nowhere yet; this
// matches the pattern used throughout this rewrite of shipping a working-
// but-incomplete slice with an explicit, documented gap rather than faking
// navigation that doesn't exist.

export interface DayScores {
  date: string;
  scores: Partial<Record<DomainType | 'sleep', number>>;
}

function patternSummaryLine(cluster: DetectedCluster): string {
  const fmt = formatShortDate;
  const todayStr = dateToString(new Date());
  const n = clusterDurationDays(cluster, todayStr);
  const s = fmt(cluster.start_date);
  const e = cluster.ongoing ? 'now' : cluster.end_date ? fmt(cluster.end_date) : s;
  if (cluster.cluster_type === 'rapid_cycling') {
    return `Swung between higher and lower than typical, ${s} to ${e} (${n} day${n !== 1 ? 's' : ''})`;
  }
  const qualifier = cluster.direction === 'elevated' ? 'higher' : 'lower';
  return `Consistently ${qualifier} than typical, ${s} to ${e} (${n} day${n !== 1 ? 's' : ''})`;
}

function volatilityGroupSummaryLine(group: VolatilityGroup): string {
  const fmt = formatShortDate;
  if (group.dayCount > 1) {
    const rangeStr = group.swingMin === group.swingMax ? `${group.swingMin} points` : `${group.swingMin} to ${group.swingMax} points`;
    return `Swung ${rangeStr} on ${group.dayCount} days (${fmt(group.startDate)} to ${fmt(group.endDate)})`;
  }
  const swing = group.clusters[0]?.volatility_score;
  return swing != null ? `Swung ${swing} points on ${fmt(group.startDate)}` : `Swung widely within the day on ${fmt(group.startDate)}`;
}

function DomainCompactRow({ domain, days, baselines, isExpanded, onToggle }: {
  domain: DomainType; days: DayScores[]; baselines: Partial<Record<DomainType | 'sleep', number>>;
  isExpanded: boolean; onToggle: () => void;
}) {
  const th = useTheme();
  const baseline = baselines[domain] ?? 5;
  const values = days
    .filter(d => d.scores[domain] !== undefined)
    .map(d => d.scores[domain]!);

  return (
    <DomainSparklineRow
      label={factorLabel(domain)}
      color={th.dataColor(domain)}
      values={values}
      baseline={baseline}
      isExpanded={isExpanded}
      onToggle={onToggle}
    />
  );
}

function HighDespitePoorSleepCard({ cluster, onView }: { cluster: DetectedCluster; onView: () => void }) {
  const th = useTheme();
  const styles = useStyles();
  const fmt = formatShortDate;
  const start = fmt(cluster.start_date);
  const end = cluster.ongoing ? 'now' : cluster.end_date ? fmt(cluster.end_date) : start;
  const domain = cluster.domains_involved?.[0] as DomainType | undefined;
  const domLabel = domain ? factorLabel(domain) : 'Energy';
  const domainColor = th.dataColor(domain ?? '');

  return (
    <Pressable onPress={onView} style={styles.diffCard}>
      <View style={styles.diffCardContent}>
        <View style={styles.diffCardTagRow}>
          <View style={[styles.diffCardDot, { backgroundColor: domainColor }]} />
          <Text style={styles.diffCardTag}>A rare combination, worth raising on its own</Text>
        </View>
        <Text style={styles.diffCardTitle}>{domLabel} stayed higher than typical even after poor nights</Text>
        <Text style={styles.diffCardDate}>{start}{end !== start ? ` to ${end}` : ''}</Text>
      </View>
      <Svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke={th.colors.inkMuted} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        <Polyline points="9 18 15 12 9 6" />
      </Svg>
    </Pressable>
  );
}

// ── Main component ────────────────────────────────────────────────────────

interface Props {
  onBack: () => void;
  days: DayScores[];
  baselines: Partial<Record<DomainType | 'sleep', number>>;
  clusters: DetectedCluster[];
  contextTags: ContextTag[];
  checkIns: CheckIn[];
  trackedDomains: DomainType[];
  dayOfWeekPatterns: DayOfWeekPattern[];
  lagRelationships: LagRelationship[];
  /** Same-day correlations involving a mind domain, ungrouped. A cross-area
   *  relationship belongs to both screens — that is what it is about. */
  connectionRows: ConnectionRow[];
  rareEvents: RareEvent[];
  circadianPatterns: CircadianPattern[];
  days90dCount: number;
  timeFormat: '12hr' | '24hr';
  onViewCluster: (cluster: DetectedCluster) => void;
  onViewVolatilityGroup: (group: VolatilityGroup) => void;
  onToggleFlag: (clusterId: string) => void;
}

export default function MindAreaDetail({
  onBack, days, baselines, clusters, contextTags, checkIns, trackedDomains,
  dayOfWeekPatterns, lagRelationships, connectionRows, rareEvents, circadianPatterns,
  days90dCount, timeFormat, onViewCluster, onViewVolatilityGroup, onToggleFlag,
}: Props) {
  const th = useTheme();
  const styles = useStyles();
  const [showAllGroups, setShowAllGroups] = useState(false);
  const [expandedDomain, setExpandedDomain] = useState<DomainType | null>(null);

  const highDespitePoorSleep = clusters.filter(c => c.high_despite_poor_sleep === true).sort((a, b) => b.start_date.localeCompare(a.start_date));
  const volatilityGroups = aggregateVolatilityGroups(clusters);
  const nonVolatility = clusters.filter(c => c.cluster_type !== 'intraday_volatility');

  interface DomainGroup { domain: string; maxSeverity: number; entries: { summaryLine: string; cluster?: DetectedCluster; vg?: VolatilityGroup }[] }
  const groupMap = new Map<string, DomainGroup>();
  const ensure = (d: string) => {
    if (!groupMap.has(d)) groupMap.set(d, { domain: d, maxSeverity: 0, entries: [] });
    return groupMap.get(d)!;
  };
  nonVolatility.forEach(c => {
    const g = ensure(c.domains_involved?.[0] ?? 'mood');
    g.maxSeverity = Math.max(g.maxSeverity, c.severity_score ?? 0);
    g.entries.push({ summaryLine: patternSummaryLine(c), cluster: c });
  });
  volatilityGroups.forEach(vg => {
    const g = ensure(vg.domain);
    g.maxSeverity = Math.max(g.maxSeverity, vg.swingMax);
    g.entries.push({ summaryLine: volatilityGroupSummaryLine(vg), vg });
  });
  const domainGroups = [...groupMap.values()]
    .map(g => ({
      ...g,
      entries: [...g.entries].sort((a, b) =>
        (b.cluster?.start_date ?? '').localeCompare(a.cluster?.start_date ?? '')),
    }))
    .sort((a, b) => b.maxSeverity - a.maxSeverity);
  // Every strip shares the window's x-axis, so a stretch in one domain lines
  // up with the same dates in the next.
  const sortedDays = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const windowFrom = sortedDays[0]?.date;
  const windowTo = sortedDays[sortedDays.length - 1]?.date;
  const rangesFor = (entries: DomainGroup['entries']): StripRange[] => entries.map(entry =>
    entry.cluster
      ? { start: entry.cluster.start_date, end: entry.cluster.ongoing || !entry.cluster.end_date ? (windowTo ?? entry.cluster.start_date) : entry.cluster.end_date }
      : { start: entry.vg!.startDate, end: entry.vg!.endDate });
  const visibleGroups = showAllGroups ? domainGroups : domainGroups.slice(0, 3);
  const hiddenCount = domainGroups.length - 3;
  const totalPatternCount = nonVolatility.length + volatilityGroups.length;
  // Everything that belongs under "What's changed", including the parts that
  // are not cluster cards — the section header counts what is behind it.
  const changedCount = totalPatternCount + highDespitePoorSleep.length + countRareDayGroups(rareEvents);

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <BackRow label="Mind" onBack={onBack} />

      {changedCount === 0 ? (
        <View>
          <Text style={styles.sectionLabel}>What’s changed</Text>
          <Text style={styles.emptyText}>No standout patterns in this window yet.</Text>
        </View>
      ) : (
        <CollapsibleRow label="What’s changed" defaultOpen meta={`${changedCount}`}>
          <Text style={styles.intro}>Stretches of several days when you were higher or lower than typical, or that kept coming back.</Text>
          <View style={styles.list}>
            {/* Grouped, not flattened. domainGroups was already built here and
                then immediately flatMapped back apart, so its only effect was
                ordering — four overlapping Motivation periods rendered as four
                unlabelled near-identical cards with no indication they were all
                the same domain. The heading is the finding; the cards under it
                are the evidence. */}
            {visibleGroups.map(g => (
              <View key={g.domain} style={styles.domainGroup}>
                <DomainLabel color={th.dataColor(g.domain)} style={styles.domainGroupLabel}>
                  {factorLabel(g.domain)}
                  {g.entries.length > 1 ? ` (${g.entries.length} periods)` : ''}
                </DomainLabel>
                {/* One group card per domain, a row per period. */}
                <View style={styles.periodGroup}>
                  {windowFrom && windowTo && (
                    <View style={styles.periodStrip}>
                      <PeriodStrip
                        points={sortedDays
                          .filter(d => d.scores[g.domain as DomainType] !== undefined)
                          .map(d => ({ date: d.date, value: d.scores[g.domain as DomainType]! }))}
                        ranges={rangesFor(g.entries)}
                        from={windowFrom}
                        to={windowTo}
                        typical={baselines[g.domain as DomainType]}
                        color={th.dataColor(g.domain)}
                      />
                    </View>
                  )}
                  {g.entries.map((entry, i) => (
                    <View key={entry.cluster?.id ?? `vol-${i}`}>
                      {i > 0 && <View style={styles.periodDivider} />}
                      {entry.cluster ? (
                        <ClusterCard
                          asRow
                          cluster={entry.cluster}
                          days={days}
                          baselines={baselines}
                          contextTags={contextTags.filter(t => t.cluster_id === entry.cluster!.id)}
                          checkIns={checkIns}
                          expanded={false}
                          onToggle={() => onViewCluster(entry.cluster!)}
                          onViewTimeline={() => onViewCluster(entry.cluster!)}
                          onToggleFlag={() => onToggleFlag(entry.cluster!.id)}
                          timeFormat={timeFormat}
                          underDomainHeading
                        />
                      ) : entry.vg ? (
                        <VolatilityGroupRow vg={entry.vg} summaryLine={entry.summaryLine} onView={() => onViewVolatilityGroup(entry.vg!)} />
                      ) : null}
                    </View>
                  ))}
                </View>
              </View>
            ))}
            {!showAllGroups && hiddenCount > 0 && (
              <Pressable onPress={() => setShowAllGroups(true)} accessibilityRole="button" style={styles.showMore}>
                <Text style={styles.showMoreText}>Show {hiddenCount} more {hiddenCount === 1 ? 'domain' : 'domains'}</Text>
              </Pressable>
            )}
          </View>

          {highDespitePoorSleep.length > 0 && (
            <View style={styles.subBlock}>
              <Text style={styles.subLabel}>Higher even after poor nights</Text>
              <View style={styles.list}>
                {highDespitePoorSleep.map(c => <HighDespitePoorSleepCard key={c.id} cluster={c} onView={() => onViewCluster(c)} />)}
              </View>
            </View>
          )}

          <RareDayGroups events={rareEvents} daysOfData={days90dCount} />
        </CollapsibleRow>
      )}

      <WhatGoesWithWhatSection rows={connectionRows} />
      <WhatComesBeforeWhatSection relationships={lagRelationships} />
      <WhenItHappensSection circadian={circadianPatterns} dayOfWeek={dayOfWeekPatterns} />

      <CollapsibleRow label="Tracked symptoms" defaultOpen>
        {trackedDomains.map(domain => (
          <DomainCompactRow key={domain} domain={domain} days={days} baselines={baselines}
            isExpanded={expandedDomain === domain} onToggle={() => setExpandedDomain(prev => prev === domain ? null : domain)} />
        ))}
      </CollapsibleRow>
    </ScrollView>
  );
}

/** Within-day swings as a row in the domain's group: the heading above
 *  already names the domain, so the row leads with what happened. */
function VolatilityGroupRow({ vg, summaryLine, onView }: { vg: VolatilityGroup; summaryLine: string; onView: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onView}
      accessibilityRole="button"
      accessibilityHint="Opens these days"
      style={({ pressed }) => [styles.volRow, pressed && styles.volRowPressed]}>
      <View style={styles.volCardText}>
        <Text style={styles.volRowTitle}>Within-day swings</Text>
        <Text style={styles.volCardSummary}>{summaryLine}</Text>
      </View>
      {/* Chevron only, matching the pattern rows beside it. */}
      <ChevronRightIcon />
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  root: { padding: 20, gap: 28 },
  intro: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 12, lineHeight: th.fs(18) },
  list: { gap: 10 },
  emptyText: { fontSize: th.fs(14), color: th.colors.inkMuted, lineHeight: th.fs(20) },
  // `section` role: sentence case. Uppercase is the `label` role, kept for
  // chart captions only.
  sectionLabel: { fontSize: th.fs(17), lineHeight: th.fs(22), color: th.colors.ink, fontWeight: '600', marginBottom: 12 },
  domainGroup: { gap: 8 },
  subBlock: { gap: 8, marginTop: 4 },
  subLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  domainGroupLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  showMore: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  showMoreText: { fontSize: th.fs(15), fontWeight: '700', color: b.text },
  periodGroup: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  periodStrip: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: th.colors.line },
  periodDivider: { height: 1, backgroundColor: th.colors.line, marginHorizontal: 16 },
  volRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.target, paddingVertical: 12, paddingHorizontal: 16 },
  volRowPressed: { backgroundColor: th.colors.raised },
  volRowTitle: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  volCardText: { flex: 1, minWidth: 0, gap: 3 },
  volCardSummary: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  diffCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 12 },
  diffCardContent: { flex: 1 },
  diffCardTagRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 8 },
  diffCardDot: { width: 7, height: 7, borderRadius: 3.5 },
  diffCardTag: { flex: 1, fontSize: th.fs(13), fontWeight: '600', color: th.colors.inkMuted },
  diffCardTitle: { fontSize: th.fs(15), color: th.colors.ink, fontWeight: '600', marginBottom: 6, lineHeight: th.fs(20) },
  diffCardDate: { fontSize: th.fs(13), color: th.colors.inkMuted },
  smallCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, paddingHorizontal: 16, marginBottom: 8 },
  smallCardSentence: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19) },
  smallCardBody: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19), marginBottom: 5 },
  smallCardMuted: { fontSize: th.fs(13), color: th.colors.inkMuted },
  bold: { fontWeight: '700' },
  rareCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, paddingHorizontal: 16, marginBottom: 8 },
  rareCardNote: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19), marginBottom: 5 },
  rareCardConsequence: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 6, lineHeight: th.fs(18) },
  rareCardDates: { fontSize: th.fs(13), color: th.colors.inkMuted },
  collapsibleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 0 },
  collapsibleLabel: { fontSize: th.fs(17), lineHeight: th.fs(22), color: th.colors.ink, fontWeight: '600', flex: 1 },
  collapsibleMeta: { fontSize: th.fs(13), color: th.colors.inkMuted },
  collapsibleBody: { gap: 8, marginTop: 16 },
  collapsibleIntro: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 4, lineHeight: th.fs(18) },
  collapsibleFooter: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 4, lineHeight: th.fs(18) },
  chevronExpanded: { transform: [{ rotate: '180deg' }] },
  circadianCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, paddingHorizontal: 20, marginBottom: 8 },
  circadianHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 },
  circadianDomain: { fontSize: th.fs(14), fontWeight: '500', color: th.colors.ink },
  circadianRange: { fontSize: th.fs(13), color: th.colors.inkMuted },
  circadianGrid: { flexDirection: 'row', gap: 8 },
  circadianBlock: { flex: 1, backgroundColor: th.colors.raised, borderRadius: INNER_RADIUS.tile, padding: 10, paddingBottom: 8 },
  circadianBlockName: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 4 },
  circadianBlockValue: { fontSize: th.fs(22), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(24) },
  circadianBlockCount: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 4 },
  circadianFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: th.colors.line, fontSize: th.fs(13), color: th.colors.inkMuted },
  compactRow: { borderRadius: RADIUS.tile, borderWidth: 1, borderColor: th.colors.line, backgroundColor: th.colors.surface, overflow: 'hidden', marginBottom: 8 },
  compactRowHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16 },
  compactRowLabel: { fontSize: th.fs(11), fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, minWidth: 100 },
  compactRowBar: { flex: 1, height: 6, backgroundColor: th.colors.raised, borderRadius: 3, position: 'relative' },
  compactRowFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 3, opacity: 0.7 },
  compactRowBaselineTick: { position: 'absolute', top: -3, bottom: -3, width: 2, backgroundColor: th.colors.lineStrong, borderRadius: 1 },
  compactRowRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  compactRowTrend: { fontSize: th.fs(13), color: th.colors.inkMuted },
  compactRowExpanded: { paddingHorizontal: 16, paddingBottom: 14, paddingTop: 4, borderTopWidth: 1, borderTopColor: th.colors.line },
  compactRowNoData: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 10, lineHeight: th.fs(18) },
}));
