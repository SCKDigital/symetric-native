import { useMemo, useState } from 'react';
import { DomainLabel, NAME_IN_SENTENCE } from '@/components/shared/domain-label';
import { Pressable, Text, View } from 'react-native';

import { ConfidenceMark } from '@/components/insights/finding-card';
import { CollapsibleRow } from '@/components/insights/pattern-sections';
import HighlightedSentence from '@/components/shared/highlighted-sentence';
import {
  type ConnectionRow, type CorrelationGroup, type CorrelationPair,
  groupClaimLine, groupConnections, groupEvidenceLine, groupHeadline, pairSentence,
} from '@/lib/correlation-groups';

import { CONFIDENCE_COPY, factorLabel } from '@/lib/pattern-findings';
import { makeAccentStyles } from '@/lib/accent-styles';
import { useTheme } from '@/theme/theme-context';
import { RADIUS } from '@/theme/tokens.generated';

// "What moves together" — the same-day correlations, stated as blocks rather
// than as one card per edge.
//
// See correlation-groups.ts for why. The short version: five correlated
// factors produced ten near-identical cards, four of which named the same
// domain, and the actual finding — that they all rise and fall together — was
// never written down anywhere on the screen.
//
// The pairs are not thrown away. They are one tap inside the block, with their
// own day counts, for anyone who wants to check the working.

// The measurement's colour goes on its dot only (docs/brand.md, The one rule);
// the chip itself is chrome, so its text and edge stay neutral.
function DomainChip({ factor }: { factor: string }) {
  const th = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.chip}>
      <DomainLabel color={th.dataColor(factor)} style={styles.chipText}>{factorLabel(factor)}</DomainLabel>
    </View>
  );
}

function GroupCard({ group }: { group: CorrelationGroup }) {
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Text style={styles.heading}>{groupHeadline(group)}</Text>
      <View style={styles.chips}>
        {group.members.map(m => <DomainChip key={m} factor={m} />)}
      </View>
      <Text style={styles.sub}>{groupClaimLine(group)}</Text>
      <Text style={styles.evidence}>{groupEvidenceLine(group)}</Text>
      <ConfidenceMark grade={group.grade} />

      <Pressable
        onPress={() => setOpen(o => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}>
        <Text style={styles.toggleText}>
          {open
            ? 'Hide the pairs behind this'
            : `Show the ${group.pairs.length} pair${group.pairs.length === 1 ? '' : 's'} behind this`}
        </Text>
      </Pressable>

      {open && (
        <View style={styles.detail}>
          {group.pairs.map(p => (
            <View key={`${p.a}-${p.b}`} style={styles.detailRow}>
              <Text style={styles.detailText}>
                <DomainChipInline factor={p.a} /> and <DomainChipInline factor={p.b} />
              </Text>
              <Text style={styles.detailMeta}>
                {p.sampleSize} days ({CONFIDENCE_COPY[p.grade].short})
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function DomainChipInline({ factor }: { factor: string }) {
  return <Text style={NAME_IN_SENTENCE}>{factorLabel(factor)}</Text>;
}

// Not dimmed by confidence, unlike FindingCard.
//
// That card dims everything below the section's lead so the ranking is legible
// at a glance. There is no lead here — a block and a pair are two shapes of the
// same finding, ranked against nothing — so dimming only said "this one is
// Partial" next to an equally Partial block card at full strength, which read
// as the pair being the weaker of the two when it isn't. The grade is still on
// the card, in the word, next to the day count.
function PairCard({ pair }: { pair: CorrelationPair }) {
  const styles = useStyles();
  const highlights = [
    { text: factorLabel(pair.a), factor: pair.a },
    { text: factorLabel(pair.b), factor: pair.b },
  ];
  return (
    <View style={styles.pairCard}>
      <Text style={styles.pairSentence}>
        <HighlightedSentence sentence={pairSentence(pair)} highlights={highlights} />
      </Text>
      <Text style={styles.evidence}>{pair.sampleSize} days compared</Text>
      <ConfidenceMark grade={pair.grade} />
    </View>
  );
}

export default function WhatGoesWithWhatSection({ rows, defaultOpen = false }: {
  rows: ConnectionRow[];
  defaultOpen?: boolean;
}) {
  const styles = useStyles();
  const { groups, pairs, cardCount } = useMemo(() => groupConnections(rows), [rows]);
  if (cardCount === 0) return null;

  const meta = [
    groups.length > 0 && `${groups.length} group${groups.length === 1 ? '' : 's'}`,
    pairs.length > 0 && `${pairs.length} pair${pairs.length === 1 ? '' : 's'}`,
  ].filter(Boolean).join(', ');

  return (
    <CollapsibleRow label="What moves together" meta={meta} defaultOpen={defaultOpen}>
      <Text style={styles.intro}>Things that rise and fall on the same days. Moving together is not the same as one causing the other.</Text>
      {groups.map(g => <GroupCard key={g.id} group={g} />)}
      {pairs.map(p => <PairCard key={`${p.a}-${p.b}`} pair={p} />)}
    </CollapsibleRow>
  );
}

const useStyles = makeAccentStyles((b, th) => ({
  intro: { fontSize: th.fs(13), color: th.colors.inkMuted, marginBottom: 4, lineHeight: th.fs(18) },
  card: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
     borderRadius: RADIUS.tile,
    padding: 16, paddingHorizontal: 18, gap: 8, marginBottom: 8,
  },
  heading: { fontSize: th.fs(17), fontWeight: '600', color: th.colors.ink, lineHeight: th.fs(22) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderRadius: RADIUS.pill, borderWidth: 1, borderColor: th.colors.line,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  chipText: { fontSize: th.fs(13), lineHeight: th.fs(16) },
  sub: { fontSize: th.fs(13), color: th.colors.inkMuted, lineHeight: th.fs(19) },
  evidence: { fontSize: th.fs(13), lineHeight: th.fs(18), color: th.colors.inkMuted },
  toggle: { paddingTop: 2 },
  toggleText: { fontSize: th.fs(15), fontWeight: '600', color: b.text },
  pressed: { opacity: 0.7 },
  detail: { marginTop: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: th.colors.line, gap: 8 },
  detailRow: { gap: 2 },
  detailText: { fontSize: th.fs(13), color: th.colors.ink, lineHeight: th.fs(19) },
  detailMeta: { fontSize: th.fs(13), color: th.colors.inkMuted },
  pairCard: {
    backgroundColor: th.colors.surface, borderWidth: 1, borderColor: th.colors.line,
     borderRadius: RADIUS.tile,
    padding: 14, paddingHorizontal: 16, gap: 6, marginBottom: 8,
  },
  pairSentence: { fontSize: th.fs(15), color: th.colors.ink, lineHeight: th.fs(22) },
}));
