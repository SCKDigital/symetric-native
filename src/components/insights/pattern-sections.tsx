import { useMemo, useState } from 'react';
import { DomainLabel } from '@/components/shared/domain-label';
import { Pressable, Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { CircadianPattern, formatCircadianPattern } from '@/lib/circadian-detection';
import { formatShortDate } from '@/lib/date-utils';
import type { DayOfWeekPattern } from '@/lib/detection/day-of-week-patterns';
import type { LagRelationship } from '@/lib/detection/lag-relationships';
import type { RareEvent } from '@/lib/detection/rare-events';
import { ChevronDownIcon } from '@/components/shared/chevrons';
import FindingCard from '@/components/insights/finding-card';
import { BeforeAfterFlow, CompareBars } from '@/components/insights/finding-visuals';

import { dayOfWeekFindings, factorLabel, lagRelationshipFindings, type PatternFinding } from '@/lib/pattern-findings';
import type { DetectedCluster } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import { INNER_RADIUS } from '@/theme/theme';

/**
 * The pattern sections shared by the Mind and Body drill-downs.
 *
 * These lived only inside mind-area-detail.tsx, which meant body-domain
 * findings had nowhere to go: the Body screen had no equivalent sections, so
 * the only place they appeared was a flat list at the bottom of the Insights
 * index — where they sat alongside the *same* mind findings, unscoped. Every
 * finding was therefore on screen two or three times (once in "What stands
 * out", once in that flat list, once in a drill-down) while body findings had
 * no home of their own at all.
 *
 * One implementation, used by both screens, because a second copy is precisely
 * how the Mind screen came to render body domains through a mind-only label
 * map in the first place.
 *
 * Both drill-downs are now built from the same four buckets, in the same
 * order, named for the kind of answer a finding is rather than for the
 * detector that produced it:
 *
 *   What's changed          clusters, evolution, event frequency, rare days
 *   What moves together     same-day correlations (correlation-section.tsx)
 *   What comes before what  lag relationships, body-event impact
 *   When it happens         day-of-week, circadian, morning-vs-evening
 *
 * Every finding has exactly one home in that list. That is the point: Body
 * used to render its day-of-week, lag and rare-event findings as cards under
 * "Patterns" *and* again in the sections underneath, so scrolling far enough
 * showed the same finding twice. Routing by kind removes the duplication by
 * construction rather than by filtering it back out at each call site.
 *
 * Each section owns its open/closed state and renders nothing when it has no
 * content, so a caller can drop them all in and let them decide.
 */

export function CollapsibleRow({ label, meta, defaultOpen = false, children }: {
  label: string;
  meta?: string;
  /** Open on mount. Use for the section a screen is primarily *about*. */
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const th = useTheme();
  const styles = useStyles();
  const [expanded, setExpanded] = useState(defaultOpen);
  return (
    <View>
      <Pressable
        onPress={() => setExpanded(o => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.collapsibleHeader}>
        <Text style={styles.collapsibleLabel}>{label}</Text>
        {meta ? <Text style={styles.collapsibleMeta}>{meta}</Text> : null}
        <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={th.colors.inkMuted} strokeWidth={2.5}
          strokeLinecap="round" strokeLinejoin="round" style={expanded ? styles.chevronExpanded : undefined}>
          <Polyline points="6 9 12 15 18 9" />
        </Svg>
      </Pressable>
      {expanded && <View style={styles.collapsibleBody}>{children}</View>}
    </View>
  );
}

function LagRelationshipCard({ rel }: { rel: LagRelationship }) {
  const th = useTheme();
  const gap = rel.lagDays === 1 ? 'the next day' : 'two days later';
  const predDisplay = rel.predictor === 'sleep' ? 'Sleep quality' : factorLabel(rel.predictor);
  const outDisplay = factorLabel(rel.outcome);

  // Sleep is rated the other way up from a symptom, so its two cases are
  // worded from the sleep side: a better night, or a worse one.
  const firstState = rel.predictor !== 'sleep' ? 'higher than typical'
    : rel.direction === 'positive' ? 'rated higher than typical' : 'rated lower than typical';
  const thenState = rel.predictor === 'sleep' || rel.direction === 'positive' ? 'tends to be higher' : 'tends to be lower';

  return (
    <FindingCard
      finding={lagRelationshipFindings([rel])[0]}
      body={
        <BeforeAfterFlow
          first={{ name: predDisplay, state: firstState, color: th.dataColor(rel.predictor) }}
          gap={gap}
          then={{ name: outDisplay, state: thenState, color: th.dataColor(rel.outcome) }}
          label={`When ${predDisplay} is ${firstState}, ${outDisplay} ${thenState} ${gap}.`}
        />
      }
    />
  );
}

function DayOfWeekPatternCard({ pat }: { pat: DayOfWeekPattern }) {
  const th = useTheme();
  const domLabel = factorLabel(pat.domain);
  const hl = pat.direction === 'elevated' ? 'higher' : 'lower';
  const weekend = pat.type === 'weekday_weekend';
  // The bars carry the two averages, so the sentence only has to say which
  // way and when.
  const primaryText = weekend
    ? `${domLabel} is ${hl} on ${pat.direction === 'elevated' ? 'weekends' : 'weekdays'}`
    : `${domLabel} is ${hl} on ${pat.dayName}s`;

  const weekendRow = { label: 'Weekends', value: pat.weekendAvg ?? 0 };
  const weekdayRow = { label: 'Weekdays', value: pat.weekdayAvg ?? 0 };
  const standout = weekend
    ? (pat.direction === 'elevated' ? weekendRow : weekdayRow)
    : { label: `${pat.dayName}s`, value: pat.standoutAvg ?? 0 };
  const comparison = weekend
    ? (pat.direction === 'elevated' ? weekdayRow : weekendRow)
    : { label: 'Other days', value: pat.comparisonAvg ?? 0 };
  const hasAverages = weekend
    ? pat.weekendAvg != null && pat.weekdayAvg != null
    : pat.standoutAvg != null && pat.comparisonAvg != null;

  return (
    <FindingCard
      finding={dayOfWeekFindings([pat])[0]}
      lead
      accent={th.dataColor(pat.domain)}
      visual={hasAverages ? <CompareBars standout={standout} comparison={comparison} color={th.dataColor(pat.domain)} /> : undefined}>
      {primaryText}
    </FindingCard>
  );
}

// ── Rare days, grouped by domain ────────────────────────────────────────────
//
// This used to be one card per detected thing, so a domain that swung on four
// separate days produced four near-identical cards and the section read as a
// list of dates rather than a list of findings. Grouping by domain answers the
// question the section is actually for — "what is unusual about *this* domain"
// — and pushes the dates into an expandable detail.
//
// Events that are inherently about several domains at once (all elevated, all
// suppressed, a multi-domain crash) have no single owner and go into their own
// group at the end rather than being duplicated into every domain.

const CROSS_DOMAIN = '__cross__';

interface RareDayOccurrence {
  /** Already-formatted date or date range. */
  when: string;
  note?: string;
}

interface RareDayEntry {
  key: string;
  /** Lowercase noun phrase — reads as "volatility recorded on 4 days". */
  kind: string;
  count: number;
  /** Volatility and spikes are counted in days; runs of poor sleep in times. */
  unit: 'days' | 'times';
  occurrences: RareDayOccurrence[];
}

interface RareDayGroup {
  domain: string;
  label: string;
  entries: RareDayEntry[];
  total: number;
}

function formatRange(cluster: DetectedCluster): string {
  const start = formatShortDate(cluster.start_date);
  if (!cluster.end_date) return `${start}, ongoing`;
  if (cluster.end_date === cluster.start_date) return start;
  return `${start} to ${formatShortDate(cluster.end_date)}`;
}

/** Inclusive day span of a cluster; an ongoing one counts as its start day. */
function clusterDayCount(c: DetectedCluster): number {
  if (!c.end_date || c.end_date === c.start_date) return 1;
  const ms = new Date(c.end_date + 'T12:00:00').getTime() - new Date(c.start_date + 'T12:00:00').getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

function buildRareDayGroups(events: RareEvent[], volatilityClusters: DetectedCluster[]): RareDayGroup[] {
  const byDomain = new Map<string, RareDayEntry[]>();
  const push = (domain: string, entry: RareDayEntry) => {
    const list = byDomain.get(domain);
    if (list) list.push(entry);
    else byDomain.set(domain, [entry]);
  };

  // Volatility: all of a domain's clusters collapse into a single entry, so
  // four separate swings read as "volatility recorded on 4 days".
  const volatilityByDomain = new Map<string, DetectedCluster[]>();
  volatilityClusters.forEach(c => {
    const domain = (c.domains_involved ?? [])[0] ?? CROSS_DOMAIN;
    const list = volatilityByDomain.get(domain);
    if (list) list.push(c);
    else volatilityByDomain.set(domain, [c]);
  });
  volatilityByDomain.forEach((clusters, domain) => {
    push(domain, {
      key: `volatility:${domain}`,
      kind: 'volatility',
      count: clusters.reduce((sum, c) => sum + clusterDayCount(c), 0),
      unit: 'days',
      occurrences: clusters
        .slice()
        .sort((a, b) => b.start_date.localeCompare(a.start_date))
        .map(c => ({ when: formatRange(c), note: 'Swung more than typical within the day' })),
    });
  });

  events.forEach((e, i) => {
    const dates = e.occurrence_dates.slice().sort((a, b) => b.localeCompare(a));
    const occurrences: RareDayOccurrence[] = dates.map(d => ({ when: formatShortDate(d) }));
    // consequence_pattern is one statement about the event as a whole, not
    // about any single occurrence, so it rides on the first row.
    if (e.consequence_pattern && occurrences.length > 0) occurrences[0].note = e.consequence_pattern;

    if (e.event_type === 'consecutive_poor_sleep') {
      push('sleep', {
        key: `sleep-run:${i}`,
        kind: 'three or more poor nights in a row',
        count: e.frequency,
        unit: 'times',
        occurrences: occurrences.map(o => ({ ...o, note: o.note ?? 'Run started this day' })),
      });
      return;
    }

    if (e.event_type === 'extreme_spike') {
      const domain = e.affected_domains[0] ?? CROSS_DOMAIN;
      push(domain, {
        key: `spike:${domain}:${i}`,
        kind: 'a reading three or more points from typical',
        count: e.frequency,
        unit: 'days',
        occurrences,
      });
      return;
    }

    const kind =
      e.event_type === 'all_elevated' ? 'everything you track higher than typical at once'
      : e.event_type === 'all_suppressed' ? 'everything you track lower than typical at once'
      : 'three or more dropping within 48 hours';
    push(CROSS_DOMAIN, { key: `${e.event_type}:${i}`, kind, count: e.frequency, unit: 'days', occurrences });
  });

  const groups: RareDayGroup[] = [];
  byDomain.forEach((entries, domain) => {
    groups.push({
      domain,
      label: domain === CROSS_DOMAIN ? 'Across everything you track' : factorLabel(domain),
      entries,
      total: entries.reduce((sum, e) => sum + e.count, 0),
    });
  });

  // Busiest domain first; the cross-domain group is not about any one domain,
  // so it sits at the end regardless of size.
  return groups.sort((a, b) => {
    if (a.domain === CROSS_DOMAIN) return 1;
    if (b.domain === CROSS_DOMAIN) return -1;
    return b.total - a.total || a.label.localeCompare(b.label);
  });
}

/** "Volatility recorded on 4 days" / "Three or more poor nights in a row recorded 2 times". */
function describeRareDayEntry(e: RareDayEntry): string {
  const noun = e.unit === 'days'
    ? `on ${e.count} day${e.count === 1 ? '' : 's'}`
    : `${e.count} time${e.count === 1 ? '' : 's'}`;
  const sentence = `${e.kind} recorded ${noun}`;
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** One domain's rare days as a row in the Rare days group, with a disclosure. */
function RareDayGroupRow({ group }: { group: RareDayGroup }) {
  const th = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const color = group.domain === CROSS_DOMAIN ? th.colors.inkMuted : th.dataColor(group.domain);

  return (
    <View style={styles.rareRow}>
      <Pressable
        onPress={() => setOpen(o => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.rareGroupHeader, pressed && styles.pressed]}>
        <View style={styles.rareGroupHeading}>
          <DomainLabel color={color} style={styles.smallCardTitle}>{group.label}</DomainLabel>
          {group.entries.map(e => (
            <Text key={e.key} style={styles.smallCardBody}>{describeRareDayEntry(e)}</Text>
          ))}
        </View>
        <View style={[styles.rareChevron, open && styles.chevronExpanded]}>
          <ChevronDownIcon size={14} />
        </View>
      </Pressable>

      {open && (
        <View style={styles.rareGroupDetail}>
          {group.entries.map(e => (
            <View key={e.key} style={styles.rareEntryDetail}>
              {group.entries.length > 1 && (
                <Text style={[styles.smallCardBody, styles.rareEntryKind]}>{e.kind}</Text>
              )}
              {e.occurrences.map((o, i) => (
                <View key={`${e.key}:${i}`} style={styles.rareOccurrence}>
                  <View style={[styles.rareOccurrenceDot, { backgroundColor: color }]} />
                  <View style={styles.rareOccurrenceText}>
                    <Text style={styles.smallCardBody}>{o.when}</Text>
                    {o.note && <Text style={[styles.smallCardBody, styles.smallCardSubtext]}>{o.note}</Text>}
                  </View>
                </View>
              ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** How many rare-day groups a screen has, for its section count. */
export function countRareDayGroups(events: RareEvent[], volatilityClusters: DetectedCluster[] = []): number {
  return buildRareDayGroups(events, volatilityClusters).length;
}

/**
 * The rare-day cards on their own, for embedding under "What's changed".
 *
 * A rare day *is* something that changed, so it belongs in that bucket rather
 * than in a section of its own — and a collapsible inside a collapsible is a
 * worse thing to hand someone than a sub-heading.
 */
export function RareDayGroups({ events, volatilityClusters = [], daysOfData }: {
  events: RareEvent[];
  /** Intraday swings. Grouped in here rather than listed as patterns —
   *  a one-day swing is a rare day, not a pattern that persisted. */
  volatilityClusters?: DetectedCluster[];
  daysOfData: number;
}) {
  const styles = useStyles();
  const groups = useMemo(
    () => buildRareDayGroups(events, volatilityClusters),
    [events, volatilityClusters],
  );
  if (groups.length === 0) return null;
  return (
    <View style={styles.subBlock}>
      <Text style={styles.subLabel}>Rare days</Text>
      <Text style={styles.collapsibleIntro}>Days that stood well apart from what is typical for you.</Text>
      <View style={styles.rareGroup}>
        {groups.map((g, i) => (
          <View key={g.domain}>
            {i > 0 && <View style={styles.rareDivider} />}
            <RareDayGroupRow group={g} />
          </View>
        ))}
      </View>
      <Text style={styles.collapsibleFooter}>Based on {daysOfData} days of data.</Text>
    </View>
  );
}

export function WhatComesBeforeWhatSection({ relationships, impactFindings = [] }: {
  relationships: LagRelationship[];
  /** Body-event impact findings — "X tends to rise in the days after Y" is the
   *  same kind of statement as a lag relationship, so it belongs here. */
  impactFindings?: PatternFinding[];
}) {
  const total = relationships.length + impactFindings.length;
  if (total === 0) return null;
  return (
    <CollapsibleRow
      label="What comes before what"
      meta={`${total} pattern${total !== 1 ? 's' : ''}`}>
      {[...relationships].sort((a, b) => b.instanceCount - a.instanceCount).map(rel => (
        <LagRelationshipCard key={`${rel.predictor}-${rel.outcome}-${rel.lagDays}`} rel={rel} />
      ))}
      {impactFindings.map(f => <FindingCard key={f.id} finding={f} />)}
    </CollapsibleRow>
  );
}

export function WhenItHappensSection({ circadian, dayOfWeek, timeOfDayFindings = [] }: {
  circadian: CircadianPattern[];
  dayOfWeek: DayOfWeekPattern[];
  /** Body morning-vs-evening findings — a time-of-day statement, same bucket. */
  timeOfDayFindings?: PatternFinding[];
}) {
  const styles = useStyles();
  // A sub-2-point swing across the day is noise dressed as a finding.
  const meaningful = circadian.filter(p => p.range >= 2.0);
  const timeOfDayCount = meaningful.length + timeOfDayFindings.length;
  if (timeOfDayCount === 0 && dayOfWeek.length === 0) return null;

  return (
    <CollapsibleRow
      label="When it happens"
      meta={[
        dayOfWeek.length > 0 && `${dayOfWeek.length} by day of week`,
        timeOfDayCount > 0 && `${timeOfDayCount} by time of day`,
      ].filter(Boolean).join(', ')}>
      {dayOfWeek.map((pat, i) => <DayOfWeekPatternCard key={`${pat.domain}-${pat.type}-${i}`} pat={pat} />)}
      {timeOfDayFindings.map(f => <FindingCard key={f.id} finding={f} />)}
      {meaningful.map(pattern => {
        const formatted = formatCircadianPattern(pattern);
        return (
          <View key={pattern.domain} style={styles.circadianCard}>
            <View style={styles.circadianHeader}>
              <Text style={styles.circadianDomain}>{formatted.domain}</Text>
              <Text style={styles.circadianRange}>{formatted.range.toFixed(1)} pt range</Text>
            </View>
            <View style={styles.circadianGrid}>
              {(['Morning', 'Midday', 'Afternoon', 'Evening'] as const).map(blockName => {
                const block = formatted.blocks.find(b => b.name === blockName);
                return (
                  <View key={blockName} style={styles.circadianBlock}>
                    <Text style={styles.circadianBlockName}>{blockName}</Text>
                    <Text style={styles.circadianBlockValue}>{block ? block.avg.toFixed(1) : '-'}</Text>
                    <Text style={styles.circadianBlockCount}>{block ? `${block.count} log${block.count !== 1 ? 's' : ''}` : 'no data'}</Text>
                  </View>
                );
              })}
            </View>
            <Text style={styles.circadianFooter}>Higher in the {pattern.highest_block}, lower in the {pattern.lowest_block}</Text>
          </View>
        );
      })}
    </CollapsibleRow>
  );
}

const useStyles = makeThemeStyles(th => ({
  smallCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, paddingHorizontal: 16, marginBottom: 8 },
  smallCardSentence: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19) },
  smallCardBody: { fontSize: th.fs(14), color: th.colors.inkMuted, lineHeight: th.fs(20), marginBottom: 3 },
  smallCardMuted: { fontSize: th.fs(13), color: th.colors.inkMuted },
  smallCardSubtext: { marginTop: 4, color: th.colors.inkMuted },
  bold: { fontWeight: '700' },
  rareCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, paddingHorizontal: 16, marginBottom: 8 },
  rareCardNote: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19), marginBottom: 5 },
  rareCardConsequence: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 6, lineHeight: th.fs(18) },
  rareCardDates: { fontSize: th.fs(13), color: th.colors.inkMuted },
  collapsibleHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: SIZE.target },
  collapsibleLabel: { fontSize: th.fs(17), lineHeight: th.fs(22), color: th.colors.ink, fontWeight: '600', flex: 1 },
  collapsibleMeta: { fontSize: th.fs(13), color: th.colors.inkMuted },
  collapsibleBody: { gap: 8, marginTop: 16 },
  collapsibleIntro: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 4, lineHeight: th.fs(18) },
  collapsibleFooter: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 4, lineHeight: th.fs(18) },
  // No gap: the rare-day cards carry their own marginBottom, and stacking the
  // two puts a 16pt trench between every group.
  subBlock: { marginTop: 4 },
  subLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, marginBottom: 6 },
  chevronExpanded: { transform: [{ rotate: '180deg' }] },
  // Rare days: one group card, a row per domain, each with its own disclosure.
  rareGroup: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden', marginBottom: 8 },
  rareDivider: { height: 1, backgroundColor: th.colors.line, marginHorizontal: 16 },
  rareRow: { paddingVertical: 12, paddingHorizontal: 16 },
  rareChevron: { width: 24, minHeight: 24, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  rareGroupHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: SIZE.target },
  rareGroupHeading: { flex: 1 },
  rareGroupDetail: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 12 },
  rareEntryDetail: { gap: 6 },
  rareEntryKind: { color: th.colors.ink },
  rareOccurrence: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rareOccurrenceDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  rareOccurrenceText: { flex: 1 },
  smallCardTitle: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, marginBottom: 3 },
  pressed: { opacity: 0.7 },
  circadianCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 16, paddingHorizontal: 20, marginBottom: 8 },
  circadianHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 },
  circadianDomain: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink },
  circadianRange: { fontSize: th.fs(13), color: th.colors.inkMuted },
  circadianGrid: { flexDirection: 'row', gap: 8 },
  circadianBlock: { flex: 1, backgroundColor: th.colors.raised, borderRadius: INNER_RADIUS.tile, padding: 10, paddingBottom: 8 },
  circadianBlockName: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 4 },
  circadianBlockValue: { fontSize: th.fs(22), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(24) },
  circadianBlockCount: { fontSize: th.fs(13), color: th.colors.inkMuted, marginTop: 4 },
  circadianFooter: { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: th.colors.line, fontSize: th.fs(13), color: th.colors.inkMuted },
}));
