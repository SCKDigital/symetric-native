
import Slider from '@react-native-community/slider';
import { StyleSheet, Text, View } from 'react-native';

import { useComfort } from '@/hooks/use-comfort';
import { type ComfortTokens } from '@/lib/comfort-theme';
import { SLIDER_LABELS } from '@/lib/domains';
import { DomainType } from '@/lib/supabase';
import type { AccentTokens } from '@/constants/accents';
import { makeComfortStyles } from '@/lib/accent-styles';
import { useAccent } from '@/contexts/accent-context';
import type { Theme } from '@/theme/theme';

interface DomainSliderProps {
  /** Unique id/key for this slider — a DomainType for mind, a BodyDomainType for body (once ported). */
  domain: string;
  label: string;
  value: number;
  baseline?: number;
  onChange: (value: number) => void;
  /** Domain accent color shown as a left border. */
  color?: string;
  /** Subtitle shown under the label — body domains use this, mind domains don't. */
  hint?: string;
  /** Override the low/high anchor copy. Omit to fall back to SLIDER_LABELS (every mind caller today). */
  lowLabel?: string | null;
  highLabel?: string;
  /** Optional note shown below the anchors — body's early-log editability hint. */
  note?: string;
  /** False before the user has interacted — shows the value as an unset resting position. */
  touched?: boolean;
  /** The low end of the scale. 1 for mind; body symptoms pass 0, where
   *  nothing at all is an answer. */
  min?: number;
  /** Fired on touch down/up over the track, NOT on slide start. Parents that
   *  put sliders inside a ScrollView use these to lock scrolling for the
   *  duration. It has to be touch-based: onSlidingStart only fires once the
   *  slider has already won the gesture, so hooking that did nothing to stop
   *  the ScrollView claiming it first — which made the sliders harder to use,
   *  not easier. */
  onSlidingStart?: () => void;
  onSlidingComplete?: () => void;
}

// Ported from the web app's DomainSlider.tsx. The web version layers a
// custom-drawn track + fill + baseline tick underneath a native
// <input type="range"> (transparent track, visible thumb only) for the
// interaction surface. Same structure here: @react-native-community/slider
// with both track tints set transparent, custom Views underneath for the
// fill and baseline tick. The fill is one flat colour on purpose: a gradient
// that brightens toward the thumb makes a higher score look more intense,
// which edges into judging the reading.
export default function DomainSlider({
  domain,
  label,
  value,
  baseline,
  onChange,
  color,
  hint,
  lowLabel,
  highLabel,
  note,
  touched = true,
  min = 1,
  onSlidingStart,
  onSlidingComplete,
}: DomainSliderProps) {
  const { active } = useComfort();
  const styles = useStyles(active);
  const accent = useAccent();
  const span = 10 - min;
  const fillPercent = ((value - min) / span) * 100;

  const builtIn = SLIDER_LABELS[domain as DomainType];
  const low = lowLabel !== undefined ? lowLabel : builtIn?.low;
  const high = highLabel !== undefined ? highLabel : builtIn?.high;

  return (
    <View style={styles.root}>
      <View style={styles.headerRow}>
        {/* The domain colour says which measurement this row is. A dot does
            that job; the full-height left bar it replaced read as decoration. */}
        {color && <View style={[styles.swatch, { backgroundColor: color }]} />}
        <View style={styles.headerLabels}>
          <Text style={styles.label}>{label}</Text>
          {hint && <Text style={styles.hint}>{hint}</Text>}
        </View>
        <Text style={[styles.value, !touched && styles.valueUntouched]}>{touched ? value : 'Not yet rated'}</Text>
      </View>

      <View
        style={styles.trackWrap}
        onTouchStart={onSlidingStart}
        onTouchEnd={onSlidingComplete}
        onTouchCancel={onSlidingComplete}>
        <View style={styles.trackBg} pointerEvents="none">
          {touched ? (
            <View style={[styles.trackFill, { width: `${fillPercent}%`, backgroundColor: active ? accent.quiet.text : accent.text }]} />
          ) : (
            <View style={[styles.trackFill, styles.trackFillUntouched, { width: `${fillPercent}%` }]} />
          )}
        </View>

        {baseline !== undefined && (
          <View style={[styles.baselineTick, { left: `${((baseline - min) / span) * 100}%` }]} pointerEvents="none" />
        )}

        <Slider
          style={styles.slider}
          minimumValue={min}
          maximumValue={10}
          step={1}
          value={value}
          onValueChange={onChange}
          accessibilityLabel={label}
          accessibilityValue={{ min, max: 10, now: value }}
          tapToSeek
          minimumTrackTintColor="transparent"
          maximumTrackTintColor="transparent"
          thumbTintColor={active ? accent.quiet.text : accent.text}
        />
      </View>

      {(low || high) && (
        <View style={styles.anchorRow}>
          <Text style={styles.anchorText}>{low ?? ''}</Text>
          <Text style={[styles.anchorText, styles.anchorTextRight]}>{high ?? ''}</Text>
        </View>
      )}

      {note && <Text style={styles.note}>{note}</Text>}
    </View>
  );
}

const TRACK_HEIGHT = 6;

const useStyles = makeComfortStyles(makeStyles);

// The value is the one thing being set, so it is the largest text in the row.
// The anchors used to be fontSize 10 at 70% opacity on #4a5568 — about 2:1,
// unreadable for the person the words are there to help. They are now 12.5 at
// about 6:1. The "1" and "10" that sat above them are gone: the track already
// shows the ends. Comfort mode scales the anchors like everything else, so the
// width cap lifts to 48% and the line height is derived rather than fixed,
// letting a scaled anchor wrap to a second line instead of clipping.
function makeStyles(t: ComfortTokens, b: AccentTokens, th: Theme) {
  return StyleSheet.create({
  root: {},
  // Top-aligned: with a hint under the label, centring pushed the dot and the
  // number down to the middle of two or three lines, away from the title.
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 6 },
  // Nudged down to sit on the label's first line.
  swatch: { width: 9, height: 9, borderRadius: 4.5, marginTop: t.fs(6) },
  headerLabels: { flex: 1 },
  // No textTransform: the labels are authored with their own capitalisation
  // ('End of day exhaustion', 'Joint & muscle pain'), and 'capitalize' turned
  // those into 'End Of Day Exhaustion'.
  label: { fontSize: t.fs(16), color: th.colors.ink, fontWeight: '500' },
  hint: { fontSize: t.fs(13), color: th.colors.inkMuted, marginTop: 2, lineHeight: t.fs(18) },
  value: { fontSize: t.fs(22), color: th.colors.ink, fontWeight: '600', fontVariant: ['tabular-nums'], minWidth: 28, textAlign: 'right' },
  valueUntouched: { fontSize: t.fs(13), fontWeight: '400', color: th.colors.inkMuted },
  trackWrap: { justifyContent: 'center', paddingVertical: 8, height: 40 },
  trackBg: { position: 'absolute', left: 0, right: 0, height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT / 2, backgroundColor: th.colors.raised, overflow: 'hidden' },
  trackFill: { height: '100%', borderRadius: TRACK_HEIGHT / 2 },
  trackFillUntouched: { backgroundColor: th.colors.raised },
  // No zIndex: drawn under the thumb. Above it, the tick sat across the thumb
  // whenever the value matched the baseline and read as a glyph on the knob.
  baselineTick: { position: 'absolute', top: '50%', width: 2, height: 14, marginTop: -7, marginLeft: -1, backgroundColor: th.colors.lineStrong, borderRadius: 1 },
  // The fill and baseline tick sit under this and are decorative
  // only; both are pointerEvents="none" so nothing competes with the thumb.
  // The thumb still has to win against the enclosing ScrollView, which is what
  // onSlidingStart/Complete are for — without that, a drag with any vertical
  // component gets claimed by the scroll and the slider feels sticky.
  slider: { width: '100%', height: 40 },
  anchorRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 },
  anchorText: { fontSize: t.fs(13), color: th.colors.inkMuted, maxWidth: t.scale > 1 ? '48%' : '45%', lineHeight: t.fs(18) },
  anchorTextRight: { textAlign: 'right' },
  note: { fontSize: t.fs(13), color: th.colors.inkMuted, marginTop: 8 },
  });
}
