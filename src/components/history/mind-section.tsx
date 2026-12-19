import { Text, View } from 'react-native';

import Sparkline from '@/components/history/sparkline';
import { ensureUTC } from '@/lib/date-utils';
import { ALL_DOMAINS, DOMAIN_NAMES } from '@/lib/domains';
import { CheckIn, DomainType, Profile } from '@/lib/supabase';
import { formatTime, type TimeFormat } from '@/lib/time-format';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';

interface MindSectionProps {
  completedCheckIns: CheckIn[];
  profile: Profile | null | undefined;
  /** Her 12/24-hour setting: the time range read "09:16 AM" whatever she chose. */
  timeFormat: TimeFormat;
  /** Current baseline per domain, for each sparkline's dashed typical line. */
  baselines?: Partial<Record<DomainType, number>>;
  /** Whether this is today, for the screen-reader summary's wording. */
  isToday: boolean;
}

function timeLabel(iso: string, timeFormat: TimeFormat): string {
  return formatTime(ensureUTC(iso).toISOString(), timeFormat);
}

// Ported from the web app's MindSection.tsx — same per-domain sparkline rows.
export default function MindSection({ completedCheckIns, profile: _profile, timeFormat, baselines, isToday }: MindSectionProps) {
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
  const firstTime = timeLabel(first.completed_at || first.scheduled_at, timeFormat);
  const lastTime = timeLabel(last.completed_at || last.scheduled_at, timeFormat);

  return (
    <View>
      <View style={styles.header}>
        <Text style={styles.headerLabel}>Mind</Text>
        <Text style={styles.headerTime}>{firstTime === lastTime ? firstTime : `${firstTime} to ${lastTime}`}</Text>
      </View>
      <View style={styles.rows}>
        {rows.map(({ domain, values, min, max }) => {
          const name = DOMAIN_NAMES[domain as DomainType];
          const typical = baselines?.[domain as DomainType];
          const range = min === max ? `${min}` : `${min} to ${max}`;
          // The chart's written summary, from the same numbers it draws:
          // "Mood, 7 to 8 today, ending at 8, typical 6".
          const summary = [
            `${name}, ${range}${isToday ? ' today' : ''}`,
            min === max ? null : `ending at ${values[values.length - 1]}`,
            typical != null ? `typical ${Math.round(typical * 10) / 10}` : null,
          ].filter(Boolean).join(', ');
          return (
            <View key={domain} style={styles.row} accessible accessibilityLabel={summary}>
              <Text style={styles.rowLabel}>{name}</Text>
              <Sparkline values={values} color={th.dataColor(domain)} typical={typical} />
              <Text style={styles.rowRange}>{range}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = makeAccentStyles((_b, th) => ({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 },
  headerLabel: { fontSize: th.fs(11), color: th.colors.inkMuted, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.9 },
  headerTime: { fontSize: th.fs(13), color: th.colors.inkMuted },
  rows: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Wide enough for the longest one-word name (Concentration) on one line,
  // grown with the type so Comfort mode doesn't wrap it.
  rowLabel: { fontSize: th.fs(13), color: th.colors.ink, width: th.fs(100), flexShrink: 0 },
  rowRange: { fontSize: th.fs(13), color: th.colors.inkMuted, marginLeft: 'auto', flexShrink: 0, fontVariant: ['tabular-nums'] },
}));
