// The sheet of paper the report is laid out on. One place, read by the
// document shell, the flow engine, the print call and the layout check
// (scripts/report-layout/measure-report.mjs imports this file directly, so it
// stays free of '@/…' imports).
//
// A4 portrait. The report is handed to a clinician, most of them in Australia,
// where the printer holds A4 and letters are filed upright. It was US Letter
// landscape until December 2026, which printed scaled or clipped there.

/** A4 at 72pt to the inch, rounded to whole points as PDF writers do. */
export const PAGE_WIDTH_PT = 595;
export const PAGE_HEIGHT_PT = 842;

export const PAGE_MARGIN_PT = { top: 48, right: 54, bottom: 60, left: 54 } as const;

/** The printable area inside the margins. */
export const CONTENT_WIDTH_PT = PAGE_WIDTH_PT - PAGE_MARGIN_PT.left - PAGE_MARGIN_PT.right; // 487
export const CONTENT_HEIGHT_PT = PAGE_HEIGHT_PT - PAGE_MARGIN_PT.top - PAGE_MARGIN_PT.bottom; // 734

/** For the CSS @page rule. */
export const PAGE_CSS_SIZE = 'A4 portrait';

/**
 * How much bigger the report's small text is than the text its row heights
 * were first measured with.
 *
 * Every hard-coded height in the report (a table row is 15pt, a section
 * heading 18pt) was fitted when small text was 8pt. It is 10pt now, so those
 * heights go through fitted() rather than being re-typed one by one. Heights
 * computed from the text itself (textHeightPt) follow the font size already.
 */
export const TYPE_FIT = 10 / 8;

export function fitted(pt: number): number {
  return Math.round(pt * TYPE_FIT * 10) / 10;
}
