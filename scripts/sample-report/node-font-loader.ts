// Stands in for src/lib/report/report-font-loader.ts when the report is built
// under Node (the sample report, the layout check). The app reads its bundled
// fonts through expo-asset and expo-file-system; here they are read straight
// from assets/fonts, so the PDF this builds carries the same faces a phone's
// would.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { fontFaceCss, REPORT_FONT_FACES } from '@/lib/report/report-fonts';

// esbuild bundles this to CommonJS, where __dirname is the output folder, so
// the fonts are found from the working directory: both callers run from the
// app's root.
const FONTS = join(process.cwd(), 'assets', 'fonts');

export function loadReportFontCss(): Promise<string> {
  const base64ByFile: Record<string, string> = {};
  for (const face of REPORT_FONT_FACES) {
    try {
      base64ByFile[face.file] = readFileSync(join(FONTS, `${face.file}.ttf`)).toString('base64');
    } catch {
      // Left out; the stylesheet's fallback stack covers it.
    }
  }
  return Promise.resolve(fontFaceCss(base64ByFile));
}
