import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Polyline } from 'react-native-svg';

import {
  ARM_POINTS, ARM_POINTS_STR, ARM_W, BACK_LAYOUT, CENTER_X, FOOT_R, FRONT_LAYOUT, HAND_R, HEAD_R, LEG_PATH,
  LEG_POINTS, LEG_RADII, MIRROR_TRANSFORM, NECK_Y, TORSO_PATH, TORSO_POINTS, hexPoints, lateralX,
} from '@/lib/body/body-map-geometry';
import { BODY_MAP_REGIONS, type BodySiteOption } from '@/lib/body/constants';

import type { BodyAspect, BodySide } from '@/lib/supabase';
import { ChoiceChip, RemovableChip } from '@/components/shared/choice-chip';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';

export interface PainSite {
  region: string;
  side: BodySide | null;
  aspect: BodyAspect;
}

interface Props {
  sites: PainSite[];
  onChange: (sites: PainSite[]) => void;
}


// Geometry lives in lib/body/body-map-geometry.ts, shared with the PDF
// report's printed map. Re-exported so existing imports keep working.
export { BACK_LAYOUT, CENTER_X, FRONT_LAYOUT, hexPoints, lateralX, type MarkerLayout } from '@/lib/body/body-map-geometry';

function siteKey(site: PainSite): string {
  return `${site.aspect}:${site.region}:${site.side ?? ''}`;
}

export function Silhouette({ aspect }: { aspect: BodyAspect }) {
  const th = useTheme();
  const [hip, knee, ankle] = LEG_POINTS;
  const hand = ARM_POINTS[ARM_POINTS.length - 1];
  const neckHalfWidth = HEAD_R * 0.7;
  const neckBottomY = TORSO_POINTS[0].y;

  return (
    <>
      {/* legs — filled taper through hip/knee/ankle, right + mirrored left */}
      <G>
        <Path d={LEG_PATH} fill={th.colors.raised} />
        <Circle cx={hip.x} cy={hip.y} r={LEG_RADII[0]} fill={th.colors.raised} />
        <Circle cx={knee.x} cy={knee.y} r={LEG_RADII[1]} fill={th.colors.raised} />
        <Circle cx={ankle.x} cy={ankle.y + 14} r={FOOT_R} fill={th.colors.raised} />
      </G>
      <G transform={MIRROR_TRANSFORM}>
        <Path d={LEG_PATH} fill={th.colors.raised} />
        <Circle cx={hip.x} cy={hip.y} r={LEG_RADII[0]} fill={th.colors.raised} />
        <Circle cx={knee.x} cy={knee.y} r={LEG_RADII[1]} fill={th.colors.raised} />
        <Circle cx={ankle.x} cy={ankle.y + 14} r={FOOT_R} fill={th.colors.raised} />
      </G>

      {/* torso — right half authored, mirrored for left */}
      <Path d={TORSO_PATH} fill={th.colors.raised} stroke={th.colors.lineStrong} strokeWidth={1} strokeLinejoin="round" />
      <G transform={MIRROR_TRANSFORM}>
        <Path d={TORSO_PATH} fill={th.colors.raised} stroke={th.colors.lineStrong} strokeWidth={1} strokeLinejoin="round" />
      </G>

      {/* arms */}
      <Polyline points={ARM_POINTS_STR} fill="none" stroke={th.colors.raised} strokeWidth={ARM_W} strokeLinecap="round" strokeLinejoin="round" />
      <Circle cx={hand.x} cy={hand.y} r={HAND_R} fill={th.colors.raised} />
      <G transform={MIRROR_TRANSFORM}>
        <Polyline points={ARM_POINTS_STR} fill="none" stroke={th.colors.raised} strokeWidth={ARM_W} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={hand.x} cy={hand.y} r={HAND_R} fill={th.colors.raised} />
      </G>

      {/* neck + head (midline, unmirrored) */}
      <Path
        d={`M ${CENTER_X - neckHalfWidth} ${NECK_Y} L ${CENTER_X + neckHalfWidth} ${NECK_Y} L ${CENTER_X + neckHalfWidth - 2} ${neckBottomY} L ${CENTER_X - neckHalfWidth + 2} ${neckBottomY} Z`}
        fill={th.colors.raised}
      />
      <Circle cx={CENTER_X} cy={NECK_Y - HEAD_R - 2} r={HEAD_R} fill={th.colors.raised} stroke={th.colors.lineStrong} strokeWidth={1} />

      {aspect === 'back' && (
        <Line x1={CENTER_X} y1={neckBottomY + 4} x2={CENTER_X} y2={TORSO_POINTS[5].y - 5} stroke={th.colors.lineStrong} strokeWidth={1} opacity={0.5} />
      )}
    </>
  );
}

function SiteChip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return <ChoiceChip label={label} selected={selected} onPress={onPress} />;
}

// Ported from the web app's BodyMap.tsx — the interactive front/back
// pain-site diagram, chunk 3 of the body-tracking port (closes the last
// gap in the evening check-in form: pain_diffuse and body_pain_sites,
// deferred since chunk 1). Silhouette geometry (Catmull-Rom curves,
// tapered-limb paths, hex tap targets) is pure math, unchanged from the
// web version — only the JSX layer swaps <svg>/<path>/... for
// react-native-svg's Svg/Path/Polygon/etc., which support onPress
// directly on shape elements the same way the web version uses onClick.
export default function BodyMap({ sites, onChange }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const [aspect, setAspect] = useState<BodyAspect>('front');
  const [mode, setMode] = useState<'map' | 'list'>('map');
  const [listSide, setListSide] = useState<BodySide>('L');
  const [otherExpanded, setOtherExpanded] = useState(false);
  const [otherSide, setOtherSide] = useState<BodySide | null>(null);
  const [otherText, setOtherText] = useState('');

  const layout = aspect === 'front' ? FRONT_LAYOUT : BACK_LAYOUT;
  const regionOptions = BODY_MAP_REGIONS[aspect];
  const midlineOptions = regionOptions.filter(o => o.midline);
  const sideOptions = regionOptions.filter(o => !o.midline);

  const isSelected = (region: string, side: BodySide | null) =>
    sites.some(s => s.aspect === aspect && s.region === region && s.side === side);

  const toggle = (region: string, side: BodySide | null) => {
    const key = siteKey({ region, side, aspect });
    if (sites.some(s => siteKey(s) === key)) {
      onChange(sites.filter(s => siteKey(s) !== key));
    } else {
      onChange([...sites, { region, side, aspect }]);
    }
  };

  // Unlike toggle(), this removes by the site's own aspect rather than the
  // currently-viewed tab — needed for the summary list, which shows sites
  // from both front and back regardless of which tab is active.
  const removeSite = (site: PainSite) => {
    const key = siteKey(site);
    onChange(sites.filter(s => siteKey(s) !== key));
  };

  // Free-text fallback for anywhere not on the fixed region list. region is
  // plain text in the DB (no CHECK constraint) so custom values round-trip
  // through History the same way as the fixed regions — formatPainSiteLabel()
  // already falls back to the raw region string when it isn't found in
  // BODY_MAP_REGIONS.
  const addOtherSite = () => {
    const region = otherText.trim();
    if (!region) return;
    const site: PainSite = { region, side: otherSide, aspect };
    if (sites.some(s => siteKey(s) === siteKey(site))) return;
    onChange([...sites, site]);
    setOtherText('');
    setOtherSide(null);
  };

  return (
    <View>
      {/* Two two-way switches: which side of the body, and whether to pick
          from the drawing or from a list of words. The list does everything
          the drawing does, for anyone the small shapes are hard to hit. */}
      <View style={styles.tabRow}>
        <View style={styles.tabGroup} accessibilityRole="radiogroup">
          {(['front', 'back'] as const).map(a => (
            <ChoiceChip key={a} role="radio" label={a === 'front' ? 'Front' : 'Back'} selected={aspect === a} onPress={() => setAspect(a)} />
          ))}
        </View>
        <View style={styles.tabGroup} accessibilityRole="radiogroup">
          {(['map', 'list'] as const).map(m => (
            <ChoiceChip key={m} role="radio" label={m === 'map' ? 'Map' : 'List'} selected={mode === m} onPress={() => setMode(m)} />
          ))}
        </View>
      </View>

      {mode === 'map' ? (
        <View>
          <Svg viewBox="0 0 240 470" width="100%" height={280} style={styles.svg}>
            <Silhouette aspect={aspect} />
            {layout.map(({ region, y, offset }) => {
              if (offset === 0) {
                const selected = isSelected(region, null);
                return (
                  <Polygon
                    key={region}
                    points={hexPoints(CENTER_X, y, 15)}
                    onPress={() => toggle(region, null)}
                    fill={selected ? `${th.data.body}66` : th.colors.raised}
                    stroke={selected ? th.data.body : th.colors.lineStrong}
                    strokeWidth={selected ? 2 : 1}
                  />
                );
              }
              return (
                <G key={region}>
                  {(['L', 'R'] as const).map(side => {
                    const selected = isSelected(region, side);
                    const x = lateralX(side, offset);
                    return (
                      <Polygon
                        key={side}
                        points={hexPoints(x, y, 15)}
                        onPress={() => toggle(region, side)}
                        fill={selected ? `${th.data.body}66` : th.colors.raised}
                        stroke={selected ? th.data.body : th.colors.lineStrong}
                        strokeWidth={selected ? 2 : 1}
                      />
                    );
                  })}
                </G>
              );
            })}
          </Svg>
          <View style={styles.sideLabelRow}>
            <Text style={styles.sideLabelText}>YOUR LEFT</Text>
            <Text style={styles.sideLabelText}>YOUR RIGHT</Text>
          </View>
        </View>
      ) : (
        <View>
          {midlineOptions.length > 0 && (
            <View style={[styles.chipRow, sideOptions.length > 0 && styles.chipRowSpaced]}>
              {midlineOptions.map((option: BodySiteOption) => (
                <SiteChip key={option.region} label={option.label} selected={isSelected(option.region, null)} onPress={() => toggle(option.region, null)} />
              ))}
            </View>
          )}

          {sideOptions.length > 0 && (
            <>
              <View style={styles.sideSelectRow} accessibilityRole="radiogroup">
                {(['L', 'R'] as const).map(side => (
                  <ChoiceChip key={side} role="radio" label={side === 'L' ? 'Left' : 'Right'} selected={listSide === side} onPress={() => setListSide(side)} />
                ))}
              </View>
              <View style={styles.chipRow}>
                {sideOptions.map((option: BodySiteOption) => (
                  <SiteChip key={option.region} label={option.label} selected={isSelected(option.region, listSide)} onPress={() => toggle(option.region, listSide)} />
                ))}
              </View>
            </>
          )}
        </View>
      )}

      <View style={styles.otherBlock}>
        {otherExpanded ? (
          <View style={styles.otherForm}>
            <TextInput
              value={otherText}
              onChangeText={setOtherText}
              onSubmitEditing={addOtherSite}
              placeholder="Describe where"
              placeholderTextColor={th.colors.inkMuted}
              accessibilityLabel="Somewhere else: describe where"
              maxLength={60}
              style={styles.otherInput}
            />
            <View style={styles.otherRow}>
              {(['L', 'R'] as const).map(side => (
                <ChoiceChip key={side} label={side === 'L' ? 'Left' : 'Right'} selected={otherSide === side} onPress={() => setOtherSide(prev => (prev === side ? null : side))} />
              ))}
              <View style={styles.otherSpacer} />
              <ChoiceChip label="Add" role="radio" selected={false} disabled={!otherText.trim()} onPress={addOtherSite} accessibilityLabel="Add this place" />
            </View>
          </View>
        ) : (
          <Pressable onPress={() => setOtherExpanded(true)} accessibilityRole="button" style={({ pressed }) => [styles.otherToggle, pressed && styles.pressed]}>
            <Text style={styles.otherToggleText}>Somewhere else</Text>
          </Pressable>
        )}
      </View>

      {sites.length > 0 && (
        <View style={styles.selectedBlock}>
          <Text style={styles.selectedLabel}>Chosen. Tap one to remove it.</Text>
          <View style={styles.chipRow}>
            {sites.map(site => {
              const optLabel = BODY_MAP_REGIONS[site.aspect].find(r => r.region === site.region)?.label ?? site.region;
              const label = site.side ? `${site.side === 'L' ? 'Left' : 'Right'} ${optLabel.toLowerCase()}` : optLabel;
              return (
                <RemovableChip
                  key={`${site.aspect}-${site.region}-${site.side ?? ''}`}
                  label={label}
                  detail={site.aspect}
                  onRemove={() => removeSite(site)}
                  removeLabel={`Remove ${label}, ${site.aspect}`}
                />
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: SIZE.gap, marginBottom: 12 },
  tabGroup: { flexDirection: 'row', gap: SIZE.gap },
  svg: { alignSelf: 'center', maxWidth: 260 },
  sideLabelRow: { flexDirection: 'row', justifyContent: 'space-between', maxWidth: 260, alignSelf: 'center', width: '100%', marginTop: 6, paddingHorizontal: 4 },
  sideLabelText: { fontSize: th.fs(12), color: th.colors.inkMuted, letterSpacing: 0.4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap },
  chipRowSpaced: { marginBottom: 14 },
  sideSelectRow: { flexDirection: 'row', gap: SIZE.gap, marginBottom: 12 },
  otherBlock: { marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: th.colors.line },
  otherForm: { gap: 10, paddingTop: 4 },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: SIZE.gap },
  otherSpacer: { flex: 1 },
  otherInput: { minHeight: SIZE.control, backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingVertical: 10, paddingHorizontal: 14, color: th.colors.ink, fontSize: th.fs(15) },
  otherToggle: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start' },
  otherToggleText: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.link },
  selectedBlock: { marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 10 },
  selectedLabel: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  pressed: { opacity: 0.6 },
}));
