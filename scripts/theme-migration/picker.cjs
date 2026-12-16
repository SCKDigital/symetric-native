// Swaps the accent picker for the theme picker in Settings and in the Today
// tip that offered it.
//
//   node scripts/theme-migration/picker.cjs
//
// One-off tooling for the move to themes.

const fs = require('fs');

function edit(file, steps) {
  const p = 'src/' + file;
  let s = fs.readFileSync(p, 'utf8');
  const crlf = s.includes('\r\n');
  if (crlf) s = s.replace(/\r\n/g, '\n');
  for (const [from, to] of steps) {
    const found = typeof from === 'string' ? s.includes(from) : from.test(s);
    if (!found) throw new Error(file + ': missing ' + String(from).slice(0, 70));
    s = s.replace(from, to);
  }
  fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s);
}

edit('app/settings.tsx', [
  ["import { AccentPicker } from '@/components/settings/accent-picker';", "import { ThemePicker } from '@/components/settings/theme-picker';"],
  ['restart -- see lib/accent-styles.ts for what that cost. */}\n          <AccentPicker />', 'restart -- see lib/accent-styles.ts for what that cost. */}\n          <ThemePicker />'],
]);

edit('components/today/tip-card.tsx', [
  ["import { ACCENTS, ACCENT_LABELS, ACCENT_NAMES, type AccentName } from '@/constants/accents';\n", ''],
  [/import \{ useAccent, useAccentChoice \} from '@\/contexts\/accent-context';/, "import { useAccent } from '@/contexts/accent-context';"],
  ["title: 'Pick your colour',", "title: 'Light or dark',"],
  ["body: 'Buttons, links and tabs. Tap one to see it across the app. Your charts keep their own colours.',", "body: 'Symetric is dark unless you choose otherwise. Shoreline is a light look, for daylight or if dark text is easier for you to read. Tap one to see it.',"],
  ['  const accentChoice = useAccentChoice();', '  const themeChoice = useThemeChoice();'],
  ['  // The colour they had when the tip appeared, for "Not now" to put back.\n  const [originalAccent] = useState<AccentName>(accentChoice.name);', '  // The look they had when the tip appeared, for "Not now" to put back.\n  const [originalBase] = useState<BaseThemeName>(themeChoice.base);'],
  ["if (tip === 'colour' && accentChoice.name !== originalAccent) await accentChoice.setAccent(originalAccent);", "if (tip === 'colour' && themeChoice.base !== originalBase) await themeChoice.setBase(originalBase);"],
  ["tip === 'colour' ? `Keep ${ACCENT_LABELS[accentChoice.name]}`", "tip === 'colour' ? `Keep ${THEME_LABELS[themeChoice.base]}`"],
  [/\{tip === 'colour' && \(\n        <View style=\{styles\.swatches\}>[\s\S]*?\n        <\/View>\n      \)\}/, "{tip === 'colour' && <ThemeSwatches />}"],
  ['(error || comfort.error || accentChoice.error)', '(error || comfort.error || themeChoice.error)'],
  ['{error ?? comfort.error ?? accentChoice.error}', '{error ?? comfort.error ?? themeChoice.error}'],
]);

edit('hooks/use-tip-deck.ts', [
  ["import { DEFAULT_ACCENT } from '@/constants/accents';", "import { DEFAULT_BASE_THEME, toBaseThemeName } from '@/theme/theme';"],
  ["if ((profile.accent ?? DEFAULT_ACCENT) === DEFAULT_ACCENT) set.add('colour');", "if (toBaseThemeName(profile.theme) === DEFAULT_BASE_THEME) set.add('colour');"],
]);

fs.unlinkSync('src/components/settings/accent-picker.tsx');
console.log('picker swapped');
