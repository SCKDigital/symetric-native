import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import HighlightedSentence from '@/components/shared/highlighted-sentence';

import { CONFIDENCE_COPY, type EvidenceRow, type Grade, type PatternFinding } from '@/lib/pattern-findings';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';

// One card shape for every PatternFinding, on both drill-downs.
//
// Mind and Body used to write the same fact two different ways: Body rendered
// "Your Concentration and End of day exhaustion tend to move together. 16 days
// compared (Clear)" in a card with a coloured rail, while Mind's relationship
// cards used a different sentence grammar, a different evidence format, no rail
// and no confidence grade at all. Moving between the two screens read like
// moving between two apps. This is the single card both now use.
//
// Confidence is carried twice on purpose: as the word, and as one to three
// filled dots beside it (the design system's FindingCard: "a confidence word
// with a shape", never a colour or a percentage). The card used to dim with
// lower confidence instead, which took its text under the contrast floor, and
// carried a coloured left edge, which the design system rules out. The
// measurement's colour is now the small dot before the sentence.

interface Props {
  finding: PatternFinding;
  /** The section's top-ranked finding: larger type. */
  lead?: boolean;
  /** The measurement's data colour, shown as a dot. Defaults to body. */
  accent?: string;
  /** A sentence to show in place of finding.sentence, for the sections whose
   *  own wording says more (which way a lag runs, which day stands out). */
  children?: ReactNode;
  /** Stands in for the whole sentence row, when the finding is better shown
   *  than said (a lag relationship as two steps). Must label itself. */
  body?: ReactNode;
  /** A small picture of the finding, between the sentence and the evidence. */
  visual?: ReactNode;
}

const DOTS: Record<Grade, number> = { solid: 3, partial: 2, limited: 1 };

export default function FindingCard({ finding, lead = false, accent: accentProp, children, body, visual }: Props) {
  const th = useTheme();
  const accent = accentProp ?? th.data.body;
  const styles = useStyles();
  return (
    <View style={[styles.card, lead && styles.cardLead]}>
      {body ?? <View style={styles.sentenceRow}>
        <View style={[styles.dot, lead && styles.dotLead, { backgroundColor: accent }]} />
        <Text style={[styles.sentence, lead && styles.sentenceLead]}>
          {children ?? <HighlightedSentence sentence={finding.sentence} highlights={finding.sentenceHighlights} />}
        </Text>
      </View>}
      {visual}
      <Text style={styles.evidence}>{finding.evidenceLine}</Text>
      <ConfidenceMark grade={finding.grade} />
      {finding.evidenceRows && finding.evidenceRows.length > 0 && (
        <EvidenceRows rows={finding.evidenceRows} unit={finding.evidenceUnit ?? 'days'} />
      )}
    </View>
  );
}

// The count, opened up. "21 of 22 days" is a claim; this is the 22 days, each
// with what was recorded and whether it went the way the finding says. Closed
// until asked for, so a card stays one sentence and a count by default.
//
// A row that didn't hold says so in words. It is never dimmed or coloured: the
// days that go against a finding are the ones worth being able to read.
function EvidenceRows({ rows, unit }: { rows: EvidenceRow[]; unit: 'days' | 'weeks' }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        onPress={() => setOpen(o => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.rowsToggle}>
        <Text style={styles.rowsToggleText}>{open ? `Hide the ${unit}` : `Show the ${rows.length} ${unit}`}</Text>
      </Pressable>
      {open && (
        <View style={styles.rows}>
          {rows.map((r, i) => (
            <View key={i} style={styles.evidenceRow}>
              <Text style={styles.rowWhen}>{r.when}</Text>
              <Text style={styles.rowDetail}>{r.detail}{r.holds ? '' : ' (didn’t hold)'}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** The confidence word and its one to three dots. Also used by Insights'
 *  "What stands out", so a finding is graded the same way wherever it shows. */
export function ConfidenceMark({ grade }: { grade: Grade }) {
  const styles = useStyles();
  return (
    <View style={styles.confidence} accessible accessibilityLabel={'Confidence: ' + CONFIDENCE_COPY[grade].short}>
      <View style={styles.dots}>
        {[1, 2, 3].map(n => (
          <View key={n} style={[styles.confidenceDot, n <= DOTS[grade] && styles.confidenceDotOn]} />
        ))}
      </View>
      <Text style={styles.evidence}>{CONFIDENCE_COPY[grade].short}</Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  card: {
    backgroundColor: th.colors.surface,
    borderWidth: 1,
    borderColor: th.colors.line,
    borderRadius: RADIUS.tile,
    padding: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  cardLead: { padding: 16, paddingHorizontal: 18, gap: 8 },
  sentenceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  dot: { width: 9, height: 9, borderRadius: 4.5, marginTop: 7 },
  dotLead: { marginTop: 8 },
  sentence: { flex: 1, fontSize: th.fs(15), color: th.colors.ink, lineHeight: th.fs(22) },
  sentenceLead: { fontSize: th.fs(17), lineHeight: th.fs(22), fontWeight: '600' },
  evidence: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  confidence: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dots: { flexDirection: 'row', gap: 3 },
  confidenceDot: { width: 7, height: 7, borderRadius: 3.5, borderWidth: 1, borderColor: th.colors.inkMuted },
  confidenceDotOn: { backgroundColor: th.colors.inkMuted },
  // 44 high so the words are a full touch target, pulled back up by the same
  // amount it adds so the card doesn't grow a gap under the confidence mark.
  rowsToggle: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: -6, marginBottom: -10 },
  rowsToggleText: { fontSize: th.fs(14), lineHeight: th.fs(20), color: th.colors.link, textDecorationLine: 'underline' },
  rows: { marginTop: 12, gap: 6, borderTopWidth: 1, borderTopColor: th.colors.line, paddingTop: 10 },
  evidenceRow: { flexDirection: 'row', gap: 10 },
  rowWhen: { width: th.fs(104), fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  rowDetail: { flex: 1, fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.ink },
}));
