// The report's typefaces, as CSS the report document can carry inside itself.
//
// The PDF is HTML handed to the phone's print engine. That engine cannot see
// the fonts the app loaded for its own screens, so for the report to be set in
// the brand's faces the font files have to travel in the document, as base64
// @font-face rules.
//
// This also settles an old problem. Android has no Helvetica and substitutes
// Roboto, so the same report used to paginate differently on the two
// platforms, and every page budget is fitted to the wider of the two
// renderings. With the faces embedded both platforms set the same glyphs.
// The budgets stay fitted to the fallback: if the fonts cannot be read the
// report is set in the system stack exactly as before, and still fits.
//
// This file is pure, so the layout check and the sample build can use it under
// Node. Reading the font files off the device is report-font-loader.ts.

export interface ReportFontFace {
  /** The CSS family the report's stylesheet asks for. */
  family: string;
  weight: number;
  /** The file's name in assets/fonts, without its extension. */
  file: string;
}

export const REPORT_TEXT_FAMILY = 'Figtree';
export const REPORT_DISPLAY_FAMILY = 'Bricolage Grotesque';

/** Three faces. The report uses two weights of text and one display weight;
 *  each face costs its file's size, as base64, in every report. */
export const REPORT_FONT_FACES: ReportFontFace[] = [
  { family: REPORT_TEXT_FAMILY, weight: 400, file: 'Figtree-Regular' },
  { family: REPORT_TEXT_FAMILY, weight: 700, file: 'Figtree-Bold' },
  { family: REPORT_DISPLAY_FAMILY, weight: 800, file: 'BricolageGrotesque-ExtraBold' },
];

/**
 * @font-face rules for the faces whose bytes were found. A face that is
 * missing is left out, and the stylesheet's fallback stack covers it.
 */
export function fontFaceCss(base64ByFile: Record<string, string | undefined>): string {
  return REPORT_FONT_FACES
    .filter(face => base64ByFile[face.file])
    .map(face => `@font-face { font-family: '${face.family}'; font-weight: ${face.weight}; font-style: normal; src: url(data:font/ttf;base64,${base64ByFile[face.file]}) format('truetype'); }`)
    .join('\n');
}
