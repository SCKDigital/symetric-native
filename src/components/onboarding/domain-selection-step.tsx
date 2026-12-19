import { GroupedPicker, TextAction, type PickerGroup } from '@/components/setup/grouped-picker';
import { FooterRow, SetupScreen, Note } from '@/components/setup/setup-kit';
import { DomainType } from '@/lib/supabase';
import { useTheme } from '@/theme/theme-context';

interface DomainSelectionStepProps {
  selectedDomains: DomainType[];
  onUpdate: (domains: DomainType[]) => void;
  onNext: () => void;
  onClose: () => void;
  /** A save failure from the caller. */
  error?: string | null;
  saving?: boolean;
}

const MIN_DOMAINS = 2;

/** Picked to start with, so the screen opens as a choice to adjust rather
 *  than a blank form (first-run guide: "a sensible few preselected"). */
export const STARTING_DOMAINS: DomainType[] = ['mood', 'energy', 'anxiety'];

/**
 * The eight, under the three headings chosen on 2026-12-19. Short copy for
 * this screen only: the full sentences in DOMAIN_COPY stay for Settings and
 * the check-in form.
 */
const GROUPS: { title: string; items: { key: DomainType; label: string; description: string }[] }[] = [
  {
    title: 'How you feel',
    items: [
      { key: 'mood', label: 'Mood', description: 'Your overall emotional tone' },
      { key: 'anxiety', label: 'Anxiety', description: 'Tension, worry or unease' },
      { key: 'irritability', label: 'Irritability', description: 'How on edge you feel' },
    ],
  },
  {
    title: 'What you have in the tank',
    items: [
      { key: 'energy', label: 'Energy', description: 'How much fuel you have' },
      { key: 'concentration', label: 'Concentration', description: 'How easy it is to focus' },
      { key: 'motivation', label: 'Motivation', description: 'Drive to do things' },
      { key: 'social_battery', label: 'Social battery', description: 'How much you have left for people' },
    ],
  },
  {
    title: 'What wears you down',
    items: [
      { key: 'sensory_sensitivity', label: 'Sensory overwhelm', description: 'Noise, light and touch' },
    ],
  },
];

/**
 * What to track. Redesigned 2026-12-19 from the two-column tile grid to a
 * grouped list (see grouped-picker.tsx for why).
 *
 * It opens with Mood, Energy and Anxiety picked, and while those three are
 * untouched the button says "Use these three": the lowest-effort route is one
 * tap, and it says what it will do. Change anything and it becomes "Continue"
 * with a count, plus a way back to the three.
 *
 * Each row's dot is the domain's own chart colour, so the key that History
 * and Insights use is learned here.
 */
export default function DomainSelectionStep({ selectedDomains, onUpdate, onNext, onClose, error, saving }: DomainSelectionStepProps) {
  const th = useTheme();
  const toggle = (domain: DomainType) => {
    onUpdate(selectedDomains.includes(domain)
      ? selectedDomains.filter(d => d !== domain)
      : [...selectedDomains, domain]);
  };

  const groups: PickerGroup<DomainType>[] = GROUPS.map(g => ({
    title: g.title,
    items: g.items.map(it => ({ ...it, color: th.dataColor(it.key) })),
  }));

  const n = selectedDomains.length;
  const unchanged = n === STARTING_DOMAINS.length && STARTING_DOMAINS.every(d => selectedDomains.includes(d));
  const note = unchanged ? '' : n < MIN_DOMAINS ? 'Pick at least 2' : `${n} picked`;

  return (
    <SetupScreen
      stepLabel="Setting up"
      title="What do you want to keep an eye on?"
      lede="We've picked three to start. Use them as they are, or change any. You can pick up to 8."
      onClose={onClose}
      footer={<FooterRow note={note} label={unchanged ? 'Use these three' : 'Continue'} onPress={onNext} disabled={n < MIN_DOMAINS} busy={saving} />}>
      {!unchanged && <TextAction label="Go back to the three" onPress={() => onUpdate([...STARTING_DOMAINS])} />}
      <GroupedPicker groups={groups} picked={selectedDomains} onToggle={toggle} />
      {error ? <Note tone="error">{error}</Note> : null}
    </SetupScreen>
  );
}
