// Reads the report's font files off the device, for embedding in the PDF.
//
// The files are the ones the app already bundles for its own screens
// (assets/fonts), so this adds nothing to the app's size. expo-asset resolves
// a bundled file to a local path and expo-file-system reads it as base64.
//
// Never throws. Anything that goes wrong (a platform without a file system,
// an asset that cannot be resolved) returns no CSS, and the report is set in
// the system fonts it was laid out to fit. A report in the wrong typeface is a
// small loss; no report is not.
//
// The sample build and the layout check run under Node and swap this module
// for one that reads the same files from disk (scripts/sample-report).

import { fontFaceCss, REPORT_FONT_FACES } from '@/lib/report/report-fonts';

// Metro needs each require() spelled out; it cannot follow a computed path.
const FONT_MODULES: Record<string, number> = {
  'Figtree-Regular': require('../../../assets/fonts/Figtree-Regular.ttf'),
  'Figtree-Bold': require('../../../assets/fonts/Figtree-Bold.ttf'),
  'BricolageGrotesque-ExtraBold': require('../../../assets/fonts/BricolageGrotesque-ExtraBold.ttf'),
};

let cached: Promise<string> | null = null;

async function read(): Promise<string> {
  try {
    const [{ Asset }, { File }] = await Promise.all([import('expo-asset'), import('expo-file-system')]);
    const base64ByFile: Record<string, string> = {};
    await Promise.all(REPORT_FONT_FACES.map(async face => {
      const moduleId = FONT_MODULES[face.file];
      if (moduleId == null) return;
      const [asset] = await Asset.loadAsync(moduleId);
      if (!asset?.localUri) return;
      base64ByFile[face.file] = await new File(asset.localUri).base64();
    }));
    return fontFaceCss(base64ByFile);
  } catch (e) {
    console.warn('[report-fonts] could not embed fonts; the report will use system fonts:', e);
    return '';
  }
}

/** The @font-face CSS for the report, read once per app session. */
export function loadReportFontCss(): Promise<string> {
  cached ??= read();
  return cached;
}
