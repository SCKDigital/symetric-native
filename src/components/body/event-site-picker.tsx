import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { ChoiceChip, RemovableChip } from '@/components/shared/choice-chip';
import { trackBodySitePickerUsed } from '@/lib/analytics';
import { EVENT_SITE_LISTS } from '@/lib/body/constants';
import type { BodyEventType, BodySide } from '@/lib/supabase';
import { makeThemeStyles } from '@/lib/accent-styles';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

export interface EventSite {
  region: string;
  side: BodySide | null;
}

interface Props {
  eventType: BodyEventType;
  sites: EventSite[];
  onChange: (sites: EventSite[]) => void;
}

function siteKey(site: EventSite): string {
  return `${site.region}:${site.side ?? ''}`;
}

const SIDE_WORD = { L: 'Left', R: 'Right' } as const;

/**
 * Where an event happened, for the two events that ask (a joint going out,
 * an injury). Optional: the event saves without one, and this only ever adds
 * to the parent's list.
 *
 * Pick a place; if it has two sides, pick the side. What has been chosen is
 * listed underneath, and tapping one takes it away again.
 */
export default function EventSitePicker({ eventType, sites, onChange }: Props) {
  const styles = useStyles();
  const [pendingRegion, setPendingRegion] = useState<string | null>(null);

  useEffect(() => {
    trackBodySitePickerUsed(eventType);
  }, [eventType]);

  const options = EVENT_SITE_LISTS[eventType] ?? [];

  const addSite = (site: EventSite) => {
    if (sites.some(s => siteKey(s) === siteKey(site))) return;
    onChange([...sites, site]);
    setPendingRegion(null);
  };

  const removeSite = (site: EventSite) => {
    onChange(sites.filter(s => siteKey(s) !== siteKey(site)));
  };

  const handleRegionTap = (region: string, midline: boolean) => {
    if (midline) {
      addSite({ region, side: null });
    } else {
      setPendingRegion(prev => (prev === region ? null : region));
    }
  };

  const pendingOption = options.find(o => o.region === pendingRegion);

  return (
    <View style={styles.root}>
      <Text style={styles.label}>Where? (optional)</Text>

      <View style={styles.chipRow}>
        {options.map(option => (
          <ChoiceChip
            key={option.region}
            label={option.label}
            role="radio"
            selected={pendingRegion === option.region}
            onPress={() => handleRegionTap(option.region, option.midline)}
          />
        ))}
      </View>

      {pendingOption && (
        <View style={styles.sideBlock}>
          <Text style={styles.label}>Which side?</Text>
          <View style={styles.chipRow}>
            {(['L', 'R'] as const).map(side => (
              <ChoiceChip
                key={side}
                label={`${SIDE_WORD[side]} ${pendingOption.label.toLowerCase()}`}
                role="radio"
                selected={false}
                onPress={() => addSite({ region: pendingOption.region, side })}
              />
            ))}
          </View>
        </View>
      )}

      {sites.length > 0 && (
        <View style={styles.sideBlock}>
          <Text style={styles.label}>Chosen. Tap one to remove it.</Text>
          <View style={styles.chipRow}>
            {sites.map(site => {
              const place = options.find(o => o.region === site.region)?.label ?? site.region;
              const label = site.side ? `${SIDE_WORD[site.side as 'L' | 'R'] ?? site.side} ${place.toLowerCase()}` : place;
              return <RemovableChip key={siteKey(site)} label={label} onRemove={() => removeSite(site)} removeLabel={`Remove ${label}`} />;
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  root: { marginTop: 12, padding: 14, borderRadius: RADIUS.field, borderWidth: 1, borderColor: th.colors.line, gap: 10 },
  label: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap },
  sideBlock: { gap: 10 },
}));
