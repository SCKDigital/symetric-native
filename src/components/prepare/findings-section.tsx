import { Fragment } from 'react';
import { Text, View } from 'react-native';

import { clusterDescription } from '@/components/insights/cluster-card';
import { ChoiceChip } from '@/components/shared/choice-chip';
import { DomainLabel } from '@/components/shared/domain-label';
import { formatShortDate, parseDateString } from '@/lib/date-utils';
import { domainHeadingLabel } from '@/lib/domains';
import { FACTOR_LABELS } from '@/lib/pattern-findings';
import type { DetectedCluster } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE, TYPE } from '@/theme/tokens.generated';

/** How many of the strongest patterns to offer, before any she has added. */
const TOP = 4;

type RankedCluster = DetectedCluster & { sort_weight?: number };

function periodLabel(c: DetectedCluster): string {
  if (c.ongoing) return `Since ${formatShortDate(c.start_date)}`;
  if (!c.end_date || c.end_date === c.start_date) return formatShortDate(c.start_date);
  const days = Math.round((parseDateString(c.end_date).getTime() - parseDateString(c.start_date).getTime()) / 86_400_000) + 1;
  return `${formatShortDate(c.start_date)} to ${formatShortDate(c.end_date)} (${days} days)`;
}

/**
 * Prepare's "Findings to bring": the strongest patterns in the report's
 * range, ranked as Insights ranks them (sort_weight), each with an Add/Added
 * switch. It is the same flag as "Flag for report" on Insights
 * (detected_clusters.flagged_for_report, through the outbox), so a pattern
 * added here is in the report and shows as flagged there.
 */
export default function FindingsSection({ clusters, onToggle }: {
  /** The patterns that overlap the report's range. */
  clusters: RankedCluster[];
  onToggle: (cluster: DetectedCluster) => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  const ranked = [...clusters].sort((a, b) => (b.sort_weight ?? 0) - (a.sort_weight ?? 0));
  // The top few, plus anything already added that ranks lower, so nothing
  // she chose is hidden.
  const shown = ranked.filter((c, i) => i < TOP || c.flagged_for_report);
  const added = clusters.filter(c => c.flagged_for_report).length;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionLabel} accessibilityRole="header">Findings to bring</Text>
      <Text style={styles.lede}>
        {shown.length === 0
          ? 'Nothing stands out in this range yet. The report still covers every check-in in it.'
          : added === 0
            ? 'The strongest patterns in this range. Add the ones you want the report to point out.'
            : `${added} added to the report.`}
      </Text>

      {shown.length > 0 && (
        <View style={styles.group}>
          {shown.map((c, i) => {
            const domains = c.domains_involved ?? [];
            const on = !!c.flagged_for_report;
            const label = domainHeadingLabel(domains, FACTOR_LABELS);
            return (
              <Fragment key={c.id}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.row}>
                  <View style={styles.rowText}>
                    <DomainLabel color={th.dataColor(domains[0] ?? '')} style={styles.rowTitle}>{label}</DomainLabel>
                    <Text style={styles.rowDetail}>{periodLabel(c)}. {clusterDescription(c)}.</Text>
                  </View>
                  <ChoiceChip
                    label={on ? 'Added' : 'Add'}
                    selected={on}
                    onPress={() => onToggle(c)}
                    accessibilityLabel={`${label}, ${periodLabel(c)}: ${on ? 'added to the report' : 'add to the report'}`}
                  />
                </View>
              </Fragment>
            );
          })}
        </View>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  section: { marginBottom: 24 },
  sectionLabel: { fontSize: th.fs(TYPE.section.fontSize), lineHeight: th.fs(TYPE.section.lineHeight), fontWeight: '600', color: th.colors.ink, marginBottom: 4 },
  lede: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted, marginBottom: 10 },
  group: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, overflow: 'hidden' },
  divider: { height: 1, backgroundColor: th.colors.line, marginHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: SIZE.target, paddingVertical: 12, paddingHorizontal: 16 },
  rowText: { flex: 1, minWidth: 0, gap: 3 },
  rowTitle: { fontSize: th.fs(15), lineHeight: th.fs(20), fontWeight: '600' },
  rowDetail: { fontSize: th.fs(TYPE.caption.fontSize), lineHeight: th.fs(TYPE.caption.lineHeight), color: th.colors.inkMuted },
}));
