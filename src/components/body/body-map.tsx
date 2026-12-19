import { useState } from 'react';
import { Pressable, Text, TextInput, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, G, Line, Path, Polyline } from 'react-native-svg';

import {
  ARM_POINTS, ARM_POINTS_STR, ARM_W, BACK_LAYOUT, CENTER_X, FOOT_R, FRONT_LAYOUT, HAND_R, HEAD_R, LEG_PATH,
  LEG_POINTS, LEG_RADII, MIRROR_TRANSFORM, NECK_Y, TORSO_PATH, TORSO_POINTS, VIEW_H, VIEW_W, lateralX,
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

/** One place on the drawing, in the silhouette's own units. */
interface Marker {
  region: string;
  side: BodySide | null;
  x: number;
  y: number;
}

function markersFor(aspect: BodyAspect): Marker[] {
  const layout = aspect === 'front' ? FRONT_LAYOUT : BACK_LAYOUT;
  return layout.flatMap(({ region, y, offset }): Marker[] =>
    offset === 0
      ? [{ region, side: null, x: CENTER_X, y }]
      : (['L', 'R'] as const).map(side => ({ region, side, x: lateralX(side, offset), y })),
  );
}

function siteLabel(aspect: BodyAspect, region: string, side: BodySide | null): string {
  const place = BODY_MAP_REGIONS[aspect].find(r => r.region === region)?.label ?? region;
  return side ? `${side === 'L' ? 'Left' : 'Right'} ${place.toLowerCase()}` : place;
}

const ASPECTS = ['front', 'back'] as const;
const ASPECT_WORD: Record<BodyAspect, string> = { front: 'Front', back: 'Back' };

/** The two small figures' column, and the gap to the large one. */
const THUMB_W = 76;
const STAGE_GAP = 12;
/** The large figure is never drawn wider than this, however wide the screen. */
const STAGE_MAX = 264;
/** A place's ring, across, in the silhouette's units. The closest two places
 *  (low back and SI joint) sit 25.5 units apart, so rings this size never
 *  overlap. */
const RING_UNITS = 25;
/** A tap that misses every ring still counts for the nearest place, if it
 *  landed within this many points of it. */
const NEAR_PX = 40;

// The body, front and back (chosen 2026-12-19 from ten concepts).
//
// Both sides are always in view as two small figures down the left, each
// showing what is marked on it and how many. The one that is picked is drawn
// large beside them, with a ring on every place. A tap does not have to land
// on a ring: anywhere on the large figure marks the nearest place, because
// the rings cannot be 44px (the places are too close together on a phone) and
// a hand that shakes should not have to be exact.
//
// "Choose from list" is always on screen under the drawing. The list does
// everything the drawing does, in words, with full-size chips, and is the
// route for anyone the drawing does not suit.
//
// Every ring is its own labelled checkbox for VoiceOver and TalkBack ("Left
// knee", ticked or not). A marked place is filled and ticked, so the state
// never rests on colour alone.
export default function BodyMap({ sites, onChange }: Props) {
  const th = useTheme();
  const styles = useStyles();
  const [aspect, setAspect] = useState<BodyAspect>('front');
  const [mode, setMode] = useState<'map' | 'list'>('map');
  const [listSide, setListSide] = useState<BodySide>('L');
  const [otherExpanded, setOtherExpanded] = useState(false);
  const [otherSide, setOtherSide] = useState<BodySide | null>(null);
  const [otherText, setOtherText] = useState('');
  // Measured, so the large figure takes what the phone has.
  const [rowWidth, setRowWidth] = useState(0);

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
  // currently-viewed side — needed for the summary list, which shows sites
  // from both front and back regardless of which is on show.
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

  const stageW = rowWidth > 0 ? Math.max(150, Math.min(rowWidth - THUMB_W - STAGE_GAP, STAGE_MAX)) : 0;
  const scale = stageW / VIEW_W;
  const stageH = VIEW_H * scale;
  const ring = Math.round(RING_UNITS * scale);
  const markers = markersFor(aspect);

  const pressNear = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    let best: Marker | null = null;
    let bestDistance = NEAR_PX;
    for (const m of markers) {
      const distance = Math.hypot(m.x * scale - locationX, m.y * scale - locationY);
      if (distance <= bestDistance) {
        best = m;
        bestDistance = distance;
      }
    }
    if (best) toggle(best.region, best.side);
  };

  return (
    <View>
      {mode === 'map' ? (
        <View>
          <View style={styles.stageRow} onLayout={e => setRowWidth(e.nativeEvent.layout.width)}>
            <View style={styles.thumbs} accessibilityRole="radiogroup">
              {ASPECTS.map(a => {
                const on = aspect === a;
                // A site typed into "Somewhere else" has no place on the
                // drawing, but still counts for its side.
                const chosen = sites.filter(s => s.aspect === a);
                const marks = markersFor(a).filter(m => chosen.some(s => s.region === m.region && s.side === m.side));
                const count = chosen.length === 0 ? 'None chosen' : `${chosen.length} chosen`;
                return (
                  <Pressable
                    key={a}
                    onPress={() => setAspect(a)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={`${ASPECT_WORD[a]}, ${count.toLowerCase()}`}
                    style={({ pressed }) => [styles.thumb, on && styles.thumbOn, pressed && !on && styles.pressed]}>
                    <View pointerEvents="none">
                      <Svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} width={48} height={94}>
                        <Silhouette aspect={a} />
                        {marks.map(m => (
                          <Circle key={`${m.region}-${m.side ?? ''}`} cx={m.x} cy={m.y} r={20} fill={th.data.body} stroke={th.colors.ink} strokeWidth={5} />
                        ))}
                      </Svg>
                    </View>
                    <Text style={on ? styles.thumbNameOn : styles.thumbName}>{ASPECT_WORD[a]}</Text>
                    <Text style={styles.thumbCount}>{count}</Text>
                  </Pressable>
                );
              })}
            </View>

            {stageW > 0 && (
              <View style={{ width: stageW, height: stageH }}>
                <View pointerEvents="none" style={styles.fill}>
                  <Svg viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} width={stageW} height={stageH}>
                    <Silhouette aspect={aspect} />
                  </Svg>
                </View>
                {/* Catches a tap that misses the rings. Not offered to screen
                    readers, which reach each place by its own ring below. */}
                <Pressable
                  onPress={pressNear}
                  accessible={false}
                  importantForAccessibility="no"
                  style={styles.fill}
                />
                {markers.map(m => {
                  const selected = isSelected(m.region, m.side);
                  return (
                    <Pressable
                      key={`${m.region}-${m.side ?? ''}`}
                      onPress={() => toggle(m.region, m.side)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`${siteLabel(aspect, m.region, m.side)}, ${aspect}`}
                      style={[
                        styles.ring,
                        { left: m.x * scale - ring / 2, top: m.y * scale - ring / 2, width: ring, height: ring, borderRadius: ring / 2 },
                        selected && styles.ringOn,
                      ]}>
                      {selected && (
                        <Svg width={ring * 0.56} height={ring * 0.56} viewBox="0 0 14 14" fill="none">
                          <Polyline points="2.5 7.5 5.8 10.5 11.5 3.5" stroke={th.colors.ground} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                        </Svg>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
          <Text style={styles.caption}>Your left is on the left, in both views. Tap on or near a place.</Text>
        </View>
      ) : (
        <View>
          <View style={styles.tabGroup} accessibilityRole="radiogroup">
            {ASPECTS.map(a => (
              <ChoiceChip key={a} role="radio" label={ASPECT_WORD[a]} selected={aspect === a} onPress={() => setAspect(a)} />
            ))}
          </View>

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

      {/* Always on screen, whichever is showing: the way to the other one. */}
      <Pressable
        onPress={() => setMode(prev => (prev === 'map' ? 'list' : 'map'))}
        accessibilityRole="button"
        style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
        <Text style={styles.textActionLabel}>{mode === 'map' ? 'Choose from list' : 'Use the drawing'}</Text>
      </Pressable>

      <View style={styles.otherBlock}>
        {otherExpanded ? (
          <View style={styles.otherForm}>
            <TextInput
              value={otherText}
              onChangeText={setOtherText}
              onSubmitEditing={addOtherSite}
              placeholder="Describe where"
              placeholderTextColor={th.colors.inkMuted}
              accessibilityLabel={`Somewhere else on the ${aspect}: describe where`}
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
          <Pressable onPress={() => setOtherExpanded(true)} accessibilityRole="button" style={({ pressed }) => [styles.textAction, pressed && styles.pressed]}>
            <Text style={styles.textActionLabel}>Somewhere else</Text>
          </Pressable>
        )}
      </View>

      {sites.length > 0 && (
        <View style={styles.selectedBlock}>
          <Text style={styles.selectedLabel}>Chosen. Tap one to remove it.</Text>
          <View style={styles.chipRow}>
            {sites.map(site => {
              const label = siteLabel(site.aspect, site.region, site.side);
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
  stageRow: { flexDirection: 'row', justifyContent: 'center', gap: STAGE_GAP },
  thumbs: { width: THUMB_W, gap: SIZE.gap },
  // Unpicked: an outlined box. Picked: a heavier brand outline and rounder
  // corners, so which side is on show does not rest on colour alone.
  thumb: {
    alignItems: 'center', gap: 2, paddingVertical: 8, paddingHorizontal: 2,
    backgroundColor: th.colors.ground, borderWidth: 1.5, borderColor: th.colors.lineStrong, borderRadius: RADIUS.chip,
  },
  thumbOn: { borderWidth: 2.5, borderColor: th.colors.brand, borderRadius: RADIUS.chipOn },
  thumbName: { fontSize: th.fs(13), lineHeight: th.fs(18), fontWeight: '500', color: th.colors.ink },
  thumbNameOn: { fontSize: th.fs(13), lineHeight: th.fs(18), fontWeight: '700', color: th.colors.ink },
  thumbCount: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, textAlign: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
  ring: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1.5, borderColor: th.colors.lineStrong, backgroundColor: th.colors.raised,
  },
  // The body colour here is the record itself: this place, marked.
  ringOn: { borderWidth: 2, borderColor: th.colors.ink, backgroundColor: th.data.body },
  caption: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted, marginTop: 10 },
  tabGroup: { flexDirection: 'row', gap: SIZE.gap, marginBottom: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: SIZE.gap },
  chipRowSpaced: { marginBottom: 14 },
  sideSelectRow: { flexDirection: 'row', gap: SIZE.gap, marginBottom: 12 },
  textAction: { minHeight: SIZE.target, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 },
  textActionLabel: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  otherBlock: { marginTop: 4, paddingTop: 4, borderTopWidth: 1, borderTopColor: th.colors.line },
  otherForm: { gap: 10, paddingTop: 8, paddingBottom: 4 },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: SIZE.gap },
  otherSpacer: { flex: 1 },
  otherInput: { minHeight: SIZE.control, backgroundColor: th.colors.ground, borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.field, paddingVertical: 10, paddingHorizontal: 14, color: th.colors.ink, fontSize: th.fs(15) },
  selectedBlock: { marginTop: 10, paddingTop: 14, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 10 },
  selectedLabel: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  pressed: { opacity: 0.6 },
}));
