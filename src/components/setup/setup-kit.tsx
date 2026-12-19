import { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { brandTint } from '@/constants/brand';
import { useAccent } from '@/contexts/accent-context';
import { makeAccentStyles } from '@/lib/accent-styles';
import { approxCheckInTimes, toMinutes, type TimeRange } from '@/lib/quiet-hours';
import type { TimeFormat } from '@/lib/time-format';
import { useTheme } from '@/theme/theme-context';
import { RADIUS, SIZE } from '@/theme/tokens.generated';
import SharedPrimaryButton from '@/components/shared/primary-button';

/**
 * The pieces every first-run setup screen is built from (2026-11-14 redesign):
 * one question per screen, a plain label saying which setup this is, a Close,
 * and a footer that never scrolls away. No step counter and no progress bar:
 * the first-run guide rules out anything that counts steps left.
 *
 * SafeAreaView rather than a padded ScrollView is deliberate. The old body
 * sheet padded its ScrollView's content, so once it scrolled the content slid
 * up under the status bar and the clock sat on top of the symptom pills.
 */


export function SetupScreen({ stepLabel, title, lede, onClose, footer, children }: {
  /** Which setup this is, in words: "Body tracking", "Cycle (optional)".
   *  Never a count of steps. Omit on the consent screens. */
  stepLabel?: string;
  title: string;
  lede?: string;
  /** Omit where there is nothing to close back to (the consent screens). */
  onClose?: () => void;
  footer: ReactNode;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      {(stepLabel || onClose) && (
        <View style={styles.top}>
          <Text style={styles.stepLabel}>{stepLabel ?? ''}</Text>
          {onClose && (
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}>
              <Text style={styles.close}>Close</Text>
            </Pressable>
          )}
        </View>
      )}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {lede ? <Text style={styles.lede}>{lede}</Text> : null}
        {children}
      </ScrollView>
      <View style={styles.footer}>{footer}</View>
    </SafeAreaView>
  );
}

/** The footer's usual shape: a status line on the left, the primary button on
 *  the right. */
export function FooterRow({ note, label, onPress, disabled, busy, onBack }: {
  note?: string; label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
  /** Second screen of a two-screen flow: a Back link before the note. */
  onBack?: () => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.footerRow}>
      {onBack && (
        <Pressable onPress={onBack} hitSlop={8} accessibilityRole="button" style={({ pressed }) => pressed && styles.pressed}>
          <Text style={styles.back}>Back</Text>
        </Pressable>
      )}
      <Text style={styles.footerNote}>{note ?? ''}</Text>
      <SharedPrimaryButton large label={label} onPress={onPress} disabled={disabled} saving={busy} />
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled, wide }: {
  label: string; onPress: () => void; disabled?: boolean; wide?: boolean;
}) {
  return <SharedPrimaryButton label={label} onPress={onPress} disabled={disabled} large={wide} />;
}

/** "I don't want to track my cycle", under a screen's primary button. */
export function OptOutLink({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" hitSlop={6} style={({ pressed }) => pressed && styles.pressed}>
      <Text style={styles.optOut}>{label}</Text>
    </Pressable>
  );
}

/** "Not sure? Start with three" and a one-tap button. */
export function SuggestRow({ title, detail, onUse }: { title: string; detail: string; onUse: () => void }) {
  const styles = useStyles();
  return (
    <View style={styles.suggest}>
      <View style={styles.suggestText}>
        <Text style={styles.suggestTitle}>{title}</Text>
        <Text style={styles.suggestDetail}>{detail}</Text>
      </View>
      <Pressable onPress={onUse} accessibilityRole="button" style={({ pressed }) => [styles.mini, pressed && styles.pressed]}>
        <Text style={styles.miniText}>Use these</Text>
      </Pressable>
    </View>
  );
}

export function TileGrid({ children }: { children: ReactNode }) {
  const styles = useStyles();
  return <View style={styles.tiles}>{children}</View>;
}

/**
 * A choice tile. The item's own chart colour appears only as the small dot
 * before its name, which is how the colour key is learned while choosing.
 * Being picked is shown in chrome: a brand tick, a stronger edge and a rounder
 * corner. A data colour never fills or outlines the tile, because that would
 * make a choice look like a measurement.
 */
export function SelectTile({ label, description, color, selected, onPress }: {
  label: string; description?: string; color: string; selected: boolean; onPress: () => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      style={({ pressed }) => [styles.tile, selected && styles.tileOn, pressed && styles.pressed]}>
      <View style={styles.tileHead}>
        <View style={[styles.dotKey, { backgroundColor: color }]} />
        <Text style={styles.tileLabel}>{label}</Text>
        <View style={[styles.tick, selected && styles.tickOn]}>
          {selected && (
            <Svg width={10} height={10} viewBox="0 0 12 12" fill="none">
              <Path d="M2 6l2.5 2.5L10 3.5" stroke={th.colors.onBrand} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          )}
        </View>
      </View>
      {description ? <Text style={styles.tileDesc}>{description}</Text> : null}
    </Pressable>
  );
}

/** A row of equal buttons, one of which is chosen. */
export function Segmented<T extends string | number>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.seg}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.segBtn, on && styles.segBtnOn]}>
            <Text style={[styles.segText, on && styles.segTextOn]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Day bar ─────────────────────────────────────────────────────────────────

const BAR_START = 6 * 60;
const BAR_END = 24 * 60;
const pct = (t: string | number) => {
  const m = typeof t === 'number' ? t : toMinutes(t);
  const clamped = Math.max(BAR_START, Math.min(BAR_END, m));
  return `${((clamped - BAR_START) / (BAR_END - BAR_START)) * 100}%` as const;
};
const span = (a: string, b: string) => {
  const s = Math.max(BAR_START, toMinutes(a));
  const e = Math.min(BAR_END, toMinutes(b));
  return `${(Math.max(0, e - s) / (BAR_END - BAR_START)) * 100}%` as const;
};

/**
 * One picture of the day, 06:00 to midnight. The mind times screen lights the
 * waking window and marks check-ins; quiet hours are drawn on the same bar, so
 * the rule that they live inside waking hours needs no explaining. Body setup
 * draws the same bar with the mind window faint and its own check-ins amber.
 */
export function DayBar({ window, checkIns, quiet, body, timeFormat, children }: {
  window: TimeRange;
  checkIns: number;
  quiet?: TimeRange | null;
  /** Body mode: the mind window is drawn faint behind these. */
  body?: { eveningFrom: string; reminder: string; morning: string | null; color: string };
  timeFormat: TimeFormat;
  children?: ReactNode;
}) {
  const th = useTheme();
  const styles = useStyles();
  const accent = useAccent();
  const dots = approxCheckInTimes(window, checkIns);
  const inQuiet = (m: number) => !!quiet && m >= toMinutes(quiet.start) && m < toMinutes(quiet.end);
  const ticks = timeFormat === '24hr' ? ['06', '12', '18', '24'] : ['6am', '12pm', '6pm', '12am'];

  return (
    <View style={styles.dayCard}>
      <View style={styles.track}>
        <View style={styles.rail} />
        <View style={[styles.win, { left: pct(window.start), width: span(window.start, window.end), backgroundColor: body ? th.colors.raised : accent.fillAlt }, body && styles.winFaint]} />
        {quiet && <View style={[styles.quiet, { left: pct(quiet.start), width: span(quiet.start, quiet.end) }]} />}
        {body && (
          <View style={[styles.eve, { left: pct(body.eveningFrom), width: span(body.eveningFrom, '23:59'), backgroundColor: brandTint(body.color, 0.55) }]} />
        )}
        {!body && (
          <>
            <View style={[styles.handle, { left: pct(window.start) }]} />
            <View style={[styles.handle, { left: pct(window.end) }]} />
          </>
        )}
        {dots.map((m, i) => (
          <View
            key={i}
            style={[
              body ? styles.dotFaint : styles.dot,
              { left: pct(m) },
              !body && inQuiet(m) && styles.dotMuted,
            ]}
          />
        ))}
        {body && <View style={[styles.pin, { left: pct(body.reminder), backgroundColor: body.color }]} />}
        {body?.morning && <View style={[styles.morning, { left: pct(body.morning), backgroundColor: body.color }]} />}
      </View>
      {/* Four labels at 06, 12, 18 and 24: evenly spaced, so space-between
          puts each under its own point on the bar. */}
      <View style={styles.ticks}>
        {ticks.map(t => <Text key={t} style={styles.tickText}>{t}</Text>)}
      </View>
      {children}
    </View>
  );
}

// ── Opt-out confirmation ─────────────────────────────────────────────────────

/**
 * Confirms that something was turned off. Not an "are you sure?": the change
 * is one switch away from being undone in Settings, and saying so is the point.
 */
export function ConfirmDialog({ visible, title, body, onDone }: {
  visible: boolean; title: string; body: string; onDone: () => void;
}) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onDone}>
      <View style={styles.dim}>
        <View style={styles.dialog} accessibilityRole="alert">
          <View style={styles.dialogIcon}>
            <Svg width={16} height={16} viewBox="0 0 12 12" fill="none">
              <Path d="M2 6l2.5 2.5L10 3.5" stroke={th.colors.ink} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </View>
          <Text style={styles.dialogTitle}>{title}</Text>
          <Text style={styles.dialogBody}>{body}</Text>
          <PrimaryButton label="OK" onPress={onDone} wide />
        </View>
      </View>
    </Modal>
  );
}

/** Small uppercase label above a group of controls. */
export function FieldLabel({ children }: { children: string }) {
  const styles = useStyles();
  return <Text style={styles.fieldLabel}>{children}</Text>;
}

export function Note({ children, tone = 'plain' }: { children: ReactNode; tone?: 'plain' | 'error' }) {
  const styles = useStyles();
  return <Text style={[styles.note, tone === 'error' && styles.noteError]}>{children}</Text>;
}

/**
 * A statement to agree to: a tick box and the words, as one 48px-or-taller
 * target. Used by the consent screens, where the wording is the legal text.
 */
export function ConsentRow({ checked, onToggle, children }: { checked: boolean; onToggle: () => void; children: string }) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      style={({ pressed }) => [styles.consent, checked && styles.consentOn, pressed && styles.pressed]}>
      <View style={[styles.tick, styles.consentTick, checked && styles.tickOn]}>
        {checked && (
          <Svg width={10} height={10} viewBox="0 0 12 12" fill="none">
            <Path d="M2 6l2.5 2.5L10 3.5" stroke={th.colors.onBrand} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
      </View>
      <Text style={styles.consentText}>{children}</Text>
    </Pressable>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  consent: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: SIZE.control, padding: 14, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field },
  consentOn: { backgroundColor: th.colors.raised, borderColor: th.colors.lineStrong, borderRadius: RADIUS.tile },
  consentTick: { marginTop: 1 },
  consentText: { flex: 1, fontSize: th.fs(15), lineHeight: th.fs(22), color: th.colors.ink },
  root: { flex: 1, backgroundColor: th.colors.ground },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 4, minHeight: SIZE.target },
  stepLabel: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  closeBtn: { minHeight: SIZE.target, minWidth: SIZE.target, justifyContent: 'center', alignItems: 'flex-end' },
  close: { fontSize: th.fs(15), fontWeight: '600', color: th.colors.link },
  content: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 24, gap: 14 },
  title: { fontSize: th.fs(24), fontWeight: '800', color: th.colors.ink, lineHeight: th.fs(28), letterSpacing: -0.24 },
  lede: { fontSize: th.fs(15), color: th.colors.inkMuted, lineHeight: th.fs(22), marginTop: -6 },

  footer: { borderTopWidth: 1, borderTopColor: th.colors.line, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, gap: 6 },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  footerNote: { flex: 1, fontSize: th.fs(13), color: th.colors.inkMuted },
  back: { fontSize: th.fs(15), color: th.colors.link, fontWeight: '600', paddingVertical: 12 },
  optOut: { fontSize: th.fs(14), color: th.colors.link, textAlign: 'center', paddingVertical: 13 },
  pressed: { opacity: 0.7 },

  suggest: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 12 },
  suggestText: { flex: 1, gap: 2 },
  suggestTitle: { fontSize: th.fs(14), fontWeight: '600', color: th.colors.ink },
  suggestDetail: { fontSize: th.fs(13), color: th.colors.inkMuted },
  mini: { borderWidth: 1, borderColor: th.colors.lineStrong, borderRadius: RADIUS.pill, minHeight: SIZE.target, justifyContent: 'center', paddingHorizontal: 16 },
  miniText: { fontSize: th.fs(14), fontWeight: '700', color: th.colors.ink },

  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexBasis: '47%', flexGrow: 1, minHeight: SIZE.control, backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
  tileOn: { backgroundColor: th.colors.raised, borderColor: th.colors.lineStrong, borderRadius: RADIUS.tile },
  tileHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dotKey: { width: 9, height: 9, borderRadius: 4.5 },
  tick: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: th.colors.lineStrong, alignItems: 'center', justifyContent: 'center' },
  tickOn: { backgroundColor: th.colors.brand, borderColor: th.colors.brand },
  tileLabel: { flex: 1, fontSize: th.fs(15), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(20) },
  tileDesc: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(18), paddingLeft: 17 },

  seg: { flexDirection: 'row', gap: 8 },
  segBtn: { flex: 1, borderWidth: 1, borderColor: th.colors.line, backgroundColor: th.colors.surface, borderRadius: RADIUS.pill, minHeight: SIZE.control, justifyContent: 'center', paddingVertical: 11, alignItems: 'center' },
  segBtnOn: { backgroundColor: b.fill, borderColor: b.fillAlt },
  segText: { fontSize: th.fs(15), color: th.colors.inkMuted },
  segTextOn: { color: b.onFill, fontWeight: '600' },

  dayCard: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 14, gap: 10 },
  track: { height: 34 },
  rail: { position: 'absolute', left: 0, right: 0, top: 14, height: 6, borderRadius: 3, backgroundColor: th.colors.raised },
  win: { position: 'absolute', top: 12, height: 10, borderRadius: 5 },
  winFaint: { top: 14, height: 6, borderRadius: 3 },
  quiet: { position: 'absolute', top: 12, height: 10, backgroundColor: th.colors.ground, borderWidth: 1, borderStyle: 'dashed', borderColor: th.colors.lineStrong, borderRadius: RADIUS.pill },
  eve: { position: 'absolute', top: 11, height: 12, borderRadius: 6 },
  handle: { position: 'absolute', top: 5, width: 4, height: 24, marginLeft: -2, borderRadius: 2, backgroundColor: b.onFill },
  dot: { position: 'absolute', top: 9, width: 16, height: 16, marginLeft: -8, borderRadius: 8, backgroundColor: th.colors.ink, borderWidth: 3, borderColor: th.colors.surface },
  dotMuted: { backgroundColor: th.colors.inkMuted },
  dotFaint: { position: 'absolute', top: 13, width: 8, height: 8, marginLeft: -4, borderRadius: 4, backgroundColor: th.colors.lineStrong },
  pin: { position: 'absolute', top: 2, width: 2, height: 30, marginLeft: -1 },
  morning: { position: 'absolute', top: 10, width: 14, height: 14, marginLeft: -7, borderRadius: 7, borderWidth: 2, borderColor: th.colors.surface },
  ticks: { flexDirection: 'row', justifyContent: 'space-between' },
  tickText: { fontSize: th.fs(13), color: th.colors.inkMuted },

  dim: { flex: 1, backgroundColor: 'rgba(5,6,10,0.72)', justifyContent: 'center', paddingHorizontal: 28 },
  dialog: { backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line, borderRadius: RADIUS.tile, padding: 22, gap: 10, alignItems: 'center' },
  dialogIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: th.colors.raised, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  dialogTitle: { fontSize: 17, fontWeight: '600', color: th.colors.ink, textAlign: 'center', lineHeight: 23 },
  dialogBody: { fontSize: 14, color: th.colors.inkMuted, textAlign: 'center', lineHeight: 20, marginBottom: 6 },

  fieldLabel: { fontSize: 15, fontWeight: '600', color: th.colors.ink, marginTop: 4 },
  note: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  noteError: { color: th.colors.danger, backgroundColor: th.colors.raised, borderRadius: RADIUS.field, paddingVertical: 12, paddingHorizontal: 14, overflow: 'hidden' },
}));
