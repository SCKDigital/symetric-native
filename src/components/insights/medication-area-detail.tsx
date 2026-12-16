import { ScrollView, Text, View } from 'react-native';

import AllEventsList from '@/components/insights/all-events-list';
import BackRow from '@/components/insights/back-row';
import HighlightedSentence from '@/components/shared/highlighted-sentence';
import type { InterventionImpact } from '@/lib/detection/intervention-impact';
import { parseDateString } from '@/lib/date-utils';
import { CONFIDENCE_COPY, interventionImpactFindings, type PatternFinding } from '@/lib/pattern-findings';
import type { InterventionMarker } from '@/types/marker';
import { makeAccentStyles } from '@/lib/accent-styles';
import { RADIUS } from '@/theme/tokens.generated';

// Ported from the web app's components/insights/MedicationAreaDetail.tsx —
// before/after effects of the events you log. No new detection logic; reuses
// detectInterventionImpacts (already ported, already feeding the Events area
// row and "What stands out"). Which markers count as an event lives in one
// place, readsAsEvent, rather than in a filter repeated per screen.

function fmtDate(d: string): string {
  return parseDateString(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

interface Props {
  onBack: () => void;
  impacts: InterventionImpact[];
  /** Events with no finding that are still waiting on data (isAwaitingData),
   *  newest first. Events already read with no clear change are not here. */
  awaitingMarkers: InterventionMarker[];
  /** Re-runs Insights' load after an event is added, edited or deleted. */
  onEventsChanged: () => void;
  cycleTrackingEnabled: boolean;
  /** Domains that differ around a recorded cycle Day 1, over the selected
   *  range. Always empty when cycle tracking is off. */
  cycleFindings: PatternFinding[];
}

export default function MedicationAreaDetail({ onBack, impacts, awaitingMarkers: noImpactYet, onEventsChanged, cycleTrackingEnabled, cycleFindings }: Props) {
  const styles = useStyles();
  const findings = interventionImpactFindings(impacts);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackRow label="Events" onBack={onBack} />

      {findings.length === 0 ? (
        <Text style={styles.emptyText}>No standout effects yet. Effects can usually only be read once at least a week has passed on either side of a change.</Text>
      ) : (
        <View style={styles.list}>
          {impacts.map(impact => {
            const f = findings.find(x => x.id === `impact-${impact.marker_id}`);
            if (!f) return null;
            return (
              <View key={impact.marker_id} style={styles.impactCard}>
                <View style={styles.impactHeader}>
                  <Text style={styles.impactLabel}>{impact.marker_label}</Text>
                  <Text style={styles.impactDate}>{fmtDate(impact.marker_date)}</Text>
                </View>
                <Text style={styles.impactSentence}>
                  <HighlightedSentence sentence={f.sentence} highlights={f.sentenceHighlights} />
                </Text>
                <Text style={styles.impactEvidence}>{f.evidenceLine}</Text>
              </View>
            );
          })}
        </View>
      )}

      {noImpactYet.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Too early to read</Text>
          <View style={styles.tooEarlyList}>
            {noImpactYet.map(m => (
              <Text key={m.id} style={styles.tooEarlyText}>{m.label}, {fmtDate(m.marker_date)}: too early to read</Text>
            ))}
          </View>
        </View>
      )}

      {cycleTrackingEnabled && (
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>Around cycle Day 1</Text>
          {cycleFindings.length === 0 ? (
            <Text style={styles.emptyText}>Nothing standing out around Day 1 yet. This looks at the three days either side of each logged Day 1, and at the week before each Day 1 that ends a cycle, within the range you’ve picked. It needs at least two logged Day 1s in that range, and three for the week before, so try 60 or 90 days.</Text>
          ) : (
            <View style={styles.list}>
              {cycleFindings.map(f => (
                <View key={f.id} style={styles.impactCard}>
                  <Text style={styles.impactSentence}>
                    <HighlightedSentence sentence={f.sentence} highlights={f.sentenceHighlights} />
                  </Text>
                  <Text style={styles.impactEvidence}>{f.evidenceLine} · {CONFIDENCE_COPY[f.grade].short}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}

      <AllEventsList onChanged={onEventsChanged} cycleTrackingEnabled={cycleTrackingEnabled} />

      <Text style={styles.disclaimer}>These are observations from your data, not clinical conclusions. Patterns in the period after a marker don’t imply causation.</Text>
    </ScrollView>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  content: { padding: 20, gap: 24 },
  emptyText: { fontSize: 14, color: th.colors.inkMuted, lineHeight: 20 },
  list: { gap: 10 },
  impactCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, paddingHorizontal: 16 },
  impactHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  impactLabel: { fontSize: 12, color: b.textSoft, fontWeight: '600' },
  impactDate: { fontSize: 11, color: th.colors.inkMuted },
  impactSentence: { fontSize: 13, color: th.colors.ink, marginBottom: 4, lineHeight: 19 },
  impactEvidence: { fontSize: 11, color: th.colors.inkMuted },
  section: { gap: 0 },
  sectionLabel: { fontSize: 11, color: th.colors.inkMuted, textTransform: 'uppercase', letterSpacing: 1.1, fontWeight: '600', marginBottom: 10 },
  tooEarlyList: { gap: 6 },
  tooEarlyText: { fontSize: 13, color: th.colors.inkMuted, lineHeight: 19 },
  disclaimer: { fontSize: 12, color: th.colors.inkMuted, lineHeight: 18 },
}));
