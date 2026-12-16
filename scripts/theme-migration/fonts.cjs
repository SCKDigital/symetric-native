// Wires the typefaces in: every sheet built by the style factories runs its
// text styles through withTypeface, and the root layout loads the font files
// before anything draws.
//
//   node scripts/theme-migration/fonts.cjs
//
// One-off tooling for the move to themes.

const fs = require('fs');

function edit(file, steps) {
  const p = 'src/' + file;
  let s = fs.readFileSync(p, 'utf8');
  const crlf = s.includes('\r\n');
  if (crlf) s = s.replace(/\r\n/g, '\n');
  for (const [from, to] of steps) {
    if (!s.includes(from)) throw new Error(file + ': missing ' + from.slice(0, 70));
    s = s.replace(from, to);
  }
  fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s);
}

edit('lib/accent-styles.ts', [
  ["import { THEMES, type Theme } from '@/theme/theme';", "import { withTypeface } from '@/theme/fonts';\nimport { THEMES, type Theme } from '@/theme/theme';"],
  [
    "  for (const name of THEME_NAMES) byTheme[name] = StyleSheet.create(build(THEMES[name]));",
    "  for (const name of THEME_NAMES) {\n    const theme = THEMES[name];\n    const sheet = build(theme) as Styles;\n    // Every text style gets its typeface here, once, instead of at each use.\n    // See withTypeface in theme/fonts.ts.\n    for (const key of Object.keys(sheet)) sheet[key] = withTypeface(sheet[key], theme.typeScale);\n    byTheme[name] = StyleSheet.create(sheet as T);\n  }",
  ],
]);

edit('app/_layout.tsx', [
  ["import * as SplashScreen from 'expo-splash-screen';", "import { useFonts } from 'expo-font';\nimport * as SplashScreen from 'expo-splash-screen';"],
  ["import { AppThemeProvider, useTheme } from '@/theme/theme-context';", "import { FONT_FILES } from '@/theme/fonts';\nimport { AppThemeProvider, useTheme } from '@/theme/theme-context';"],
  [
    "export default function RootLayout() {\n  return (",
    "export default function RootLayout() {\n  // Nothing draws until the typefaces are in, so text never appears in the\n  // system font and then jumps. The splash screen is still up: it is hidden\n  // by AuthGate, which has not mounted yet. If loading fails the app carries\n  // on in the system font rather than staying on the splash.\n  const [fontsLoaded, fontError] = useFonts(FONT_FILES);\n  if (!fontsLoaded && !fontError) return null;\n\n  return (",
  ],
]);
console.log('fonts wired');
