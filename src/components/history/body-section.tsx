import { Text, View } from 'react-native';

import { BODY_DOMAIN_ORDER, BODY_DOMAINS, MORNING_READABLE_DOMAIN_ORDER } from '@/lib/body/constants';

import type { BodyColumnMode } from '@/lib/history/day-card-helpers';
import type { BodyCheckIn as BodyCheckInRow, BodyDomainType } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';

interface Props {
  bodyEntry?: BodyCheckInRow;
  columnMode: Exclude<BodyColumnMode, 'off'>;
  /** Formatted pain/injury site list, or "diffuse" — undefined when none. */
  sitesLabel?: string;
  /** Body event labels logged that day, e.g. "A joint went out". */
  eventLabels: string[];
}

const morningCapable = new Set(MORNING_READABLE_DOMAIN_ORDER);

const spoken = (v: number | null) => (v === null ? 'no reading' : `${v}`);

// Ported from the web app's BodySection.tsx — an HTML <table> there,
// View/Text rows here since RN has no table primitive.
export default function BodySection({ bodyEntry, columnMode, sitesLabel, eventLabels }: Props) {
  const styles = useStyles();
  const rows = BODY_DOMAIN_ORDER.flatMap(domain => {
    const pm = bodyEntry?.[domain] ?? null;
    const am = columnMode === 'twice' && morningCapable.has(domain)
      ? (bodyEntry?.[`morning_${domain}` as keyof BodyCheckInRow] as number | null | undefined) ?? null
      : null;
    if (pm === null && am === null) return [];
    return [{ domain, am, pm }];
  });

  // Sites, event labels, and any free-text note all fold into one muted line
  // beneath the rows — e.g. "Neck, painful flush around 3pm" — rather than
  // each getting their own row or paragraph.
  const muted = [sitesLabel, ...eventLabels, bodyEntry?.note].filter(Boolean).join(', ');

  if (rows.length === 0 && !muted) return null;

  return (
    <View>
      <Text style={styles.heading}>Body</Text>

      {rows.length > 0 && (
        <View>
          {/* Without a table primitive a screen reader can't tie a cell to its
              column, so the header row is hidden from it and each row reads
              as one line that names its columns: "Fatigue, am 4, pm 6". */}
          <View style={styles.headerRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={styles.labelCol} />
            {columnMode === 'twice' ? (
              <>
                <Text style={styles.headerCell}>am</Text>
                <Text style={styles.headerCell}>pm</Text>
              </>
            ) : (
              <Text style={styles.headerCell}>value</Text>
            )}
          </View>
          {rows.map(({ domain, am, pm }) => {
            const label = BODY_DOMAINS[domain as BodyDomainType].label;
            const summary = columnMode === 'twice' ? `${label}, am ${spoken(am)}, pm ${spoken(pm)}` : `${label}, ${spoken(pm)}`;
            return (
              <View key={domain} style={styles.row} accessible accessibilityLabel={summary}>
                <Text style={styles.rowLabel}>{label}</Text>
                {columnMode === 'twice' && <Text style={styles.cell}>{am === null ? '-' : am}</Text>}
                <Text style={styles.cell}>{pm === null ? '-' : pm}</Text>
              </View>
            );
          })}
        </View>
      )}

      {muted && <Text style={[styles.mutedText, rows.length > 0 && styles.mutedTextSpaced]}>{muted}</Text>}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  heading: { fontSize: th.fs(11), fontWeight: '600', color: th.colors.inkMuted, textTransform: 'uppercase', letterSpacing: 0.9, marginBottom: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  labelCol: { flex: 1 },
  // Column width grows with the type so a Comfort-mode "10" still fits.
  headerCell: { fontSize: th.fs(11), fontWeight: '600', color: th.colors.inkMuted, textTransform: 'uppercase', textAlign: 'right', width: th.fs(44), paddingVertical: 5 },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowLabel: { flex: 1, fontSize: th.fs(13), color: th.colors.ink, paddingVertical: 5 },
  cell: { fontSize: th.fs(13), color: th.colors.inkMuted, textAlign: 'right', width: th.fs(44), paddingVertical: 5 },
  mutedText: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18) },
  mutedTextSpaced: { marginTop: 8 },
}));
