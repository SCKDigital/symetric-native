import { ScrollView, Text, View } from 'react-native';

import BackRow from '@/components/insights/back-row';
import FindingCard from '@/components/insights/finding-card';
import type { PatternFinding } from '@/lib/pattern-findings';
import { useTheme } from '@/theme/theme-context';
import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, TYPE } from '@/theme/tokens.generated';

// Ported from the web app's components/insights/SleepAreaDetail.tsx, with one
// deliberate data-shape difference: the web version takes raw
// SleepSymptomConnection[] and turns them into sentences itself, while this
// screen takes PatternFinding[] already shaped by pattern-findings.ts.
//
// The substance is the same either way now. detection/sleep-connections.ts is
// ported and scheduled, so insights.tsx's sleepFindings carries real
// sleepConnectionFindings alongside the sleep-tagged lag relationships —
// where it used to carry only the latter, because the detector didn't exist
// here at all.

interface Props {
  onBack: () => void;
  findings: PatternFinding[];
  avgSleepScore: number | null;
  nightsLogged: number;
  medianHours: number | null;
  hoursNightsLogged: number;
}

export default function SleepAreaDetail({ onBack, findings, avgSleepScore, nightsLogged, medianHours, hoursNightsLogged }: Props) {
  const styles = useStyles();
  const th = useTheme();
  const shown = findings.filter(f => f.grade !== 'limited');

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <BackRow label="Sleep" onBack={onBack} />

      {/* Quality and duration side by side, as on the report's Sleep page:
          two measurements on two scales, which can move apart. */}
      <View style={styles.statRow}>
        <View style={[styles.statCard, styles.statCardHalf]}>
          <Text style={styles.statLabel}>Average sleep score</Text>
          <Text style={styles.statValue}>{avgSleepScore != null ? `${avgSleepScore.toFixed(1)} / 5` : '-'}</Text>
          <Text style={styles.statMeta}>{nightsLogged} night{nightsLogged !== 1 ? 's' : ''} rated</Text>
        </View>
        <View style={[styles.statCard, styles.statCardHalf]}>
          <Text style={styles.statLabel}>Median hours slept</Text>
          <Text style={styles.statValue}>{medianHours != null ? `${(Math.round(medianHours * 10) / 10).toFixed(1)} h` : '-'}</Text>
          <Text style={styles.statMeta}>{hoursNightsLogged} night{hoursNightsLogged !== 1 ? 's' : ''} with hours</Text>
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Connections</Text>
        {shown.length === 0 ? (
          <Text style={styles.emptyText}>No clear sleep connections yet. This usually needs a few weeks of both sleep and check-in data, and hours slept recorded on most nights.</Text>
        ) : (
          <View style={styles.list}>
            {/* The same card as Mind and Body, with the strongest connection
                leading in larger type. */}
            {shown.map((f, i) => (
              <FindingCard key={`${f.patternSource ?? 'x'}-${f.id}`} finding={f} lead={i === 0} accent={th.data.sleep} />
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const useStyles = makeThemeStyles(th => ({
  content: { padding: 20, gap: 24 },
  statRow: { flexDirection: 'row', gap: 10 },
  statCardHalf: { flex: 1, padding: 14 },
  statCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 18 },
  statLabel: { fontSize: 11, color: th.colors.inkMuted, textTransform: 'uppercase', letterSpacing: 1.1, fontWeight: '600', marginBottom: 6 },
  // The `stat` style: these two figures are what the screen is about.
  statValue: { fontSize: th.fs(TYPE.stat.fontSize), lineHeight: th.fs(TYPE.stat.lineHeight + 4), fontWeight: '800', letterSpacing: TYPE.stat.letterSpacing, color: th.colors.ink, marginBottom: 4, fontVariant: ['tabular-nums'] },
  statMeta: { fontSize: 13, color: th.colors.inkMuted },
  section: { gap: 0 },
  sectionLabel: { fontSize: 11, color: th.colors.inkMuted, textTransform: 'uppercase', letterSpacing: 1.1, fontWeight: '600', marginBottom: 12 },
  emptyText: { fontSize: 14, color: th.colors.inkMuted, lineHeight: 20 },
  list: { gap: 10 },
}));
