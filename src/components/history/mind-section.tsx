import { Text, View } from 'react-native';

import Sparkline from '@/components/history/sparkline';
import { ensureUTC } from '@/lib/date-utils';
import { ALL_DOMAINS, DOMAIN_NAMES } from '@/lib/domains';
import { CheckIn, DomainType, Profile } from '@/lib/supabase';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';

interface MindSectionProps {
  completedCheckIns: CheckIn[];
  profile: Profile | null | undefined;
}

function timeLabel(iso: string): string {
  return ensureUTC(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

// Ported from the web app's MindSection.tsx — same per-domain sparkline rows.
export default function MindSection({ completedCheckIns, profile }: MindSectionProps) {
  const th = useTheme();
  const styles = useStyles();
  const sorted = [...completedCheckIns].sort((a, b) => new Date(a.completed_at || a.scheduled_at).getTime() - new Date(b.completed_at || b.scheduled_at).getTime());

  const rows = ALL_DOMAINS.flatMap(domain => {
    const values = sorted.map(ci => ci[domain as keyof CheckIn] as number | null | undefined).filter((v): v is number => v !== null && v !== undefined);
    if (values.length === 0) return [];
    return [{ domain, values, min: Math.min(...values), max: Math.max(...values) }];
  });

  if (rows.length === 0) return null;

  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const firstTime = timeLabel(first.completed_at || first.scheduled_at);
  const lastTime = timeLabel(last.completed_at || last.scheduled_at);

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>Mind</Text>
        <Text style={styles.headerTime}>{firstTime === lastTime ? firstTime : `${firstTime} to ${lastTime}`}</Text>
      </View>
      <View style={styles.rows}>
        {rows.map(({ domain, values, min, max }) => (
          <View key={domain} style={styles.row}>
            <Text style={styles.rowLabel}>{DOMAIN_NAMES[domain as DomainType]}</Text>
            <Sparkline values={values} color={th.dataColor(domain)} />
            <Text style={styles.rowRange}>{min === max ? min : `${min} to ${max}`}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  headerLabel: { fontSize: 11, color: th.colors.inkMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.9 },
  headerTime: { fontSize: 13, color: th.colors.inkMuted },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Wide enough for the longest one-word name (Concentration) on one line.
  rowLabel: { fontSize: 13, color: th.colors.ink, width: 100, flexShrink: 0 },
  rowRange: { fontSize: 13, color: th.colors.inkMuted, marginLeft: 'auto', flexShrink: 0, fontVariant: ['tabular-nums'] },
}));
