import { Text, View } from 'react-native';

import HighlightedSentence from '@/components/shared/highlighted-sentence';

import { CONFIDENCE_COPY, type Grade, type PatternFinding } from '@/lib/pattern-findings';
import { makeThemeStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';

// One card shape for every PatternFinding, on both drill-downs.
//
// Mind and Body used to write the same fact two different ways: Body rendered
// "Your Concentration and End of day exhaustion tend to move together · 16 days
// compared · Firm" in a card with a coloured rail, while Mind's relationship
// cards used a different sentence grammar, a different evidence format, no rail
// and no confidence grade at all. Moving between the two screens read like
// moving between two apps. This is the single card both now use.
//
// Confidence is carried twice on purpose: as the word, and as the card's
// opacity via CONFIDENCE_COPY.barFraction. The dimming is what makes the
// hierarchy legible at a glance; the word is what makes it legible to someone
// who cannot perceive the dimming, and the grade is clinical information in a
// health app, so it does not get encoded in appearance alone.

interface Props {
  finding: PatternFinding;
  /** The section's top-ranked finding: larger type, heavier rail, no dimming. */
  lead?: boolean;
  /** Rail colour. Defaults to the body accent. */
  accent?: string;
}

function opacityFor(grade: Grade, lead: boolean): number {
  return lead ? 1 : CONFIDENCE_COPY[grade].barFraction;
}

export default function FindingCard({ finding, lead = false, accent: accentProp }: Props) {
  const th = useTheme();
  const accent = accentProp ?? th.data.body;
  const styles = useStyles();
  return (
    <View
      style={[
        styles.card,
        lead && styles.cardLead,
        { borderLeftColor: accent, opacity: opacityFor(finding.grade, lead) },
      ]}>
      <Text style={[styles.sentence, lead && styles.sentenceLead]}>
        <HighlightedSentence sentence={finding.sentence} highlights={finding.sentenceHighlights} />
      </Text>
      <Text style={styles.evidence}>
        {finding.evidenceLine} · {CONFIDENCE_COPY[finding.grade].short}
      </Text>
    </View>
  );
}

const useStyles = makeThemeStyles(th => ({
  card: {
    backgroundColor: th.colors.surface,
    borderWidth: 1,
    borderColor: th.colors.line,
    borderLeftWidth: 4,
    borderRadius: RADIUS.tile,
    padding: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  cardLead: { borderLeftWidth: 5, padding: 16, paddingHorizontal: 18, gap: 8 },
  sentence: { fontSize: 14, color: th.colors.ink, lineHeight: 21 },
  sentenceLead: { fontSize: 15.5, lineHeight: 23, fontWeight: '600' },
  evidence: { fontSize: 12, color: th.colors.inkMuted },
}));
