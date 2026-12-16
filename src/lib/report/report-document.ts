import { theme } from '@/lib/report/theme';
import { esc } from '@/lib/report/esc';
import { PAGE_CSS_SIZE } from './page-geometry';
import { REPORT_DISPLAY_FAMILY, REPORT_TEXT_FAMILY } from '@/lib/report/report-fonts';

// Shared HTML/CSS scaffolding for the whole report — the RN equivalent of
// SymetricReport.tsx (the <Document>/<Page> wrapper) plus PageHeader.tsx/
// PageFooter.tsx, combined into one module since expo-print takes a single
// HTML string for the entire PDF (not a per-page component tree the way
// @react-pdf/renderer's <Document> composes <Page> children). Each
// buildPageNHtml() function returns just its own body content; this module
// wraps every page's content in a shared header/footer and page-break CSS.

export interface ReportPage {
  sectionTitle: string;
  bodyHtml: string;
}

function buildPageHeaderHtml(generationDate: string, pageNumber: number, totalPages: number, sectionTitle: string): string {
  return `<div class="page-header">
    <div class="page-header-left"><span class="logo">symetric</span><span class="header-sep">&middot;</span><span class="section-title">${esc(sectionTitle)}</span></div>
    <span class="header-meta">Page ${pageNumber} of ${totalPages} &middot; ${esc(generationDate)}</span>
  </div>
  <div class="header-rule"></div>`;
}

function buildPageFooterHtml(dateFrom: string, dateTo: string, fmtShort: (d: string) => string, rightText?: string): string {
  return `<div class="footer">
    <span>${esc(fmtShort(dateFrom))} - ${esc(fmtShort(dateTo))}</span>
    <span class="footer-right">${esc(rightText ?? 'Self-report data · on-device processing · correlation is not causation')}</span>
  </div>`;
}

export function buildReportDocument(params: {
  pages: ReportPage[];
  generationDate: string;
  dateFrom: string;
  dateTo: string;
  /** @font-face rules for the report's typefaces (report-fonts.ts). Without
   *  them the report is set in the system stack it was laid out to fit. */
  fontCss?: string;
}): string {
  const { pages, generationDate, dateFrom, dateTo, fontCss = '' } = params;
  // Named first, so they are used when the document carries them and skipped
  // when it does not.
  const SYSTEM_STACK = 'Roboto, "Noto Sans", Helvetica, Arial, sans-serif';
  const textStack = `'${REPORT_TEXT_FAMILY}', ${SYSTEM_STACK}`;
  const displayStack = `'${REPORT_DISPLAY_FAMILY}', ${textStack}`;
  const totalPages = pages.length;
  const fmtShort = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  const { colors, fontSize } = theme;

  const pagesHtml = pages.map((p, i) => `
    <div class="page">
      ${buildPageHeaderHtml(generationDate, i + 1, totalPages, p.sectionTitle)}
      ${p.bodyHtml}
      ${buildPageFooterHtml(dateFrom, dateTo, fmtShort)}
    </div>`).join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { size: ${PAGE_CSS_SIZE}; margin: ${theme.spacing.page.top}pt ${theme.spacing.page.right}pt ${theme.spacing.page.bottom}pt ${theme.spacing.page.left}pt; }
  * { box-sizing: border-box; }
  ${fontCss}
  /* The brand's faces when the document carries them (fontCss above), and the
     system stack when it does not.

     The system stack is what every page budget is fitted to. Android has no
     Helvetica and no Arial and falls back to Roboto, whose metrics are wider,
     so the same document used to paginate differently on the two platforms;
     naming Roboto first made that substitution explicit, and the budgets are
     fitted to the WIDER rendering (scripts/report-layout). With the faces
     embedded both platforms set the same glyphs, and they are narrower than
     the fallback, so a report that fits without them fits with them. */
  body { font-family: ${textStack}; font-size: ${fontSize.body}pt; color: ${colors.body}; margin: 0; }
  .patient-name, .page-headline, .logo, .coverage-pct, .pattern-card-num { font-family: ${displayStack}; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }

  .page-header { display: flex; justify-content: space-between; align-items: baseline; }
  .page-header-left { display: flex; align-items: baseline; gap: 6pt; }
  .logo { font-weight: bold; font-size: ${fontSize.pageTitle + 2}pt; color: ${colors.brand}; letter-spacing: -0.3pt; }
  .header-sep { color: ${colors.border}; }
  .section-title { font-size: ${fontSize.pageTitle}pt; color: ${colors.muted}; }
  .header-meta { font-size: ${fontSize.small}pt; color: ${colors.muted}; }
  .header-rule { border-bottom: 1pt solid ${colors.heading}; margin: 5pt 0 12pt; }

  .footer { display: flex; justify-content: space-between; align-items: center; border-top: 0.5pt solid ${colors.border}; padding-top: 5pt; margin-top: 24pt; font-size: ${fontSize.footer}pt; color: ${colors.muted}; }
  .footer-right { font-style: italic; text-align: right; }

  .name-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2pt; }
  .patient-name { font-weight: bold; font-size: ${fontSize.patientName}pt; color: ${colors.heading}; }
  .subtitle { font-size: ${fontSize.body + 1}pt; color: ${colors.heading}; margin: 2pt 0 3pt; }
  .report-period { font-size: ${fontSize.small}pt; color: ${colors.muted}; margin: 0 0 8pt; }
  .section-label { font-weight: bold; font-size: ${fontSize.sectionHeading}pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.7pt; padding-bottom: 3pt; margin: 0 0 3pt; border-bottom: 0.5pt solid ${colors.border}; }
  .section-label-row { display: flex; justify-content: space-between; align-items: baseline; padding-bottom: 3pt; margin: 0 0 3pt; border-bottom: 0.5pt solid ${colors.border}; }
  .section-label-row .section-label { padding-bottom: 0; margin: 0; border-bottom: none; }
  .section-label-dates { font-size: ${fontSize.small}pt; font-weight: normal; text-transform: none; letter-spacing: normal; color: ${colors.muted}; }
  .section-gap { margin-bottom: 9pt; }
  .empty-muted { font-style: italic; font-size: ${fontSize.small}pt; color: ${colors.muted}; margin: 0 0 6pt; }
  .overflow-note { font-style: italic; font-size: ${fontSize.small}pt; color: ${colors.muted}; margin: 1pt 0 4pt; }
  .completion-line { display: flex; justify-content: space-between; padding-bottom: 4pt; margin-bottom: 6pt; border-bottom: 0.5pt solid ${colors.border}; font-size: ${fontSize.small}pt; color: ${colors.muted}; }

  .domain-table { width: 100%; border-collapse: collapse; }
  .domain-table th { text-align: left; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; border-bottom: 1pt solid ${colors.heading}; padding-bottom: 2pt; }
  .domain-table td { font-size: ${fontSize.small}pt; padding: 1.5pt 4pt 1.5pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .domain-table tr.stable td { color: ${colors.muted}; }
  .trend-cell { white-space: nowrap; }
  .spark-direction { font-weight: normal; color: ${colors.muted}; margin-left: 4pt; }
  .center { text-align: center; }

  .confidence-key { display: flex; flex-wrap: wrap; gap: 2pt 14pt; margin-bottom: 4pt; font-size: ${fontSize.tiny}pt; color: ${colors.muted}; }
  .confidence-key > span { white-space: nowrap; }
  .confidence-key .dot { display: inline-block; width: 7pt; height: 7pt; border-radius: 1.5pt; margin-right: 4pt; }
  .pattern-card { display: flex; margin-bottom: 5pt; }
  .pattern-card-border { width: 3pt; flex-shrink: 0; }
  .pattern-card-body { flex: 1; padding: 6pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .pattern-card-title-row { display: flex; justify-content: space-between; align-items: flex-start; gap: 6pt; margin-bottom: 2pt; }
  .pattern-card-title { font-weight: bold; font-size: ${fontSize.body + 1}pt; line-height: 1.3; color: ${colors.heading}; }
  .pattern-card-tier { font-weight: bold; font-size: 9pt; flex-shrink: 0; white-space: nowrap; }
  .tier-glyph { vertical-align: -0.5pt; margin-right: 4pt; }
  .pattern-card-stat { font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.35; }
  .finding-row { display: flex; align-items: baseline; gap: 6pt; padding: 1.5pt 0; border-bottom: 0.5pt solid ${colors.border}; font-size: ${fontSize.small}pt; }
  .finding-row .dot { display: inline-block; width: 6pt; height: 6pt; border-radius: 1.5pt; flex-shrink: 0; }
  .finding-text { flex: 1; color: ${colors.heading}; line-height: 1.35; }
  .finding-stat { color: ${colors.muted}; }
  .finding-tier { font-weight: bold; font-size: 9pt; flex-shrink: 0; white-space: nowrap; }

  .kicker { font-size: ${fontSize.tiny}pt; font-weight: bold; letter-spacing: 0.6pt; text-transform: uppercase; color: ${colors.muted}; margin: 0 0 3pt; }
  .discuss-box { background: ${colors.lemon}; border-radius: 8pt; padding: 9pt 11pt 7pt; margin-bottom: 4pt; }
  .pattern-card-num { font-weight: bold; font-size: ${fontSize.body + 5}pt; line-height: 1.1; width: 20pt; flex-shrink: 0; padding-top: 5pt; color: ${colors.heading}; }
  .number-line-key { display: flex; flex-wrap: wrap; gap: 2pt 16pt; margin-top: 5pt; font-size: ${fontSize.tiny}pt; color: ${colors.muted}; }
  .number-line-key > span { white-space: nowrap; }
  .coverage-row { display: flex; align-items: center; gap: 10pt; margin: 2pt 0 10pt; }
  .coverage-pct { font-weight: bold; font-size: ${fontSize.patientName - 12}pt; color: ${colors.heading}; width: 50pt; flex-shrink: 0; }
  .coverage-main { flex: 1; }
  .coverage-bar { height: 7pt; background: ${colors.band}; }
  .coverage-fill { height: 7pt; background: ${colors.brand}; }
  .coverage-text { font-size: ${fontSize.tiny}pt; color: ${colors.muted}; line-height: 1.3; margin: 3pt 0 0; }
  .page-headline-block { margin: 0 0 12pt; }
  .feature-chart { margin-top: 10pt; }
  .page-headline { font-weight: bold; font-size: 17pt; line-height: 1.2; letter-spacing: -0.2pt; color: ${colors.heading}; margin: 0 0 4pt; }
  .page-headline-basis { font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.4; margin: 0; }
  .page-headline-tier { font-weight: bold; color: ${colors.heading}; margin-right: 8pt; white-space: nowrap; }
  .discuss-item { display: flex; align-items: flex-start; gap: 8pt; margin-bottom: 2pt; }
  .discuss-bullet { display: inline-flex; align-items: center; justify-content: center; width: 16pt; height: 16pt; border-radius: 8pt; background: ${colors.heading}; color: #fff; font-weight: bold; font-size: 9pt; flex-shrink: 0; }
  .discuss-text { flex: 1; font-size: ${fontSize.body}pt; color: ${colors.heading}; line-height: 1.4; }

  .sleep-row { display: flex; gap: 8pt; margin-bottom: 4pt; }
  .sleep-label { width: 120pt; font-weight: bold; font-size: ${fontSize.small}pt; color: ${colors.heading}; flex-shrink: 0; }
  .sleep-value { font-size: ${fontSize.small}pt; color: ${colors.body}; flex: 1; }
  .sleep-note { font-style: italic; font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.4; margin-top: 2pt; }
  /* Page 2 already runs long for a user tracking many domains (each sparkline
     is ~105pt), so this block is kept whole rather than being split in half
     across a page boundary: half a chart with no axis is worse than the chart
     starting on the next page. */
  .sleep-chart { margin: 6pt 0 2pt; page-break-inside: avoid; }
  .sleep-chart-title { font-weight: bold; font-size: ${fontSize.small}pt; color: ${colors.heading}; margin: 0 0 2pt; }
  .deferred-note { font-size: ${fontSize.small}pt; color: ${colors.muted}; font-style: italic; line-height: 1.4; margin: 4pt 0 0; }
  .sleep-chart-caption { font-size: 9pt; color: ${colors.muted}; line-height: 1.35; margin: 1pt 0 0; }

  .group-block { border: 0.75pt solid ${colors.typical}; border-radius: 6pt; padding: 7pt 10pt; margin-bottom: 8pt; page-break-inside: avoid; }
  .group-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 3pt; }
  .group-title { font-weight: bold; font-size: ${fontSize.label}pt; color: ${colors.heading}; }
  .group-grade { font-weight: bold; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.4pt; color: ${colors.muted}; }
  .group-members { font-size: ${fontSize.small}pt; color: ${colors.heading}; line-height: 1.4; margin: 0 0 3pt; }
  .group-claim { font-size: ${fontSize.small}pt; color: ${colors.body}; margin: 0 0 2pt; }
  .group-evidence { font-size: 9pt; color: ${colors.muted}; margin: 0 0 4pt; }
  .group-standalone-label { font-weight: bold; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.5pt; color: ${colors.muted}; margin: 8pt 0 3pt; }
  .group-standalone { display: flex; justify-content: space-between; gap: 8pt; font-size: ${fontSize.small}pt; padding: 1.5pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .standalone-text { color: ${colors.body}; }
  .standalone-meta { color: ${colors.muted}; flex-shrink: 0; }

  .note-row { display: flex; gap: 8pt; font-size: ${fontSize.small}pt; padding: 2pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .note-date { width: 48pt; color: ${colors.muted}; flex-shrink: 0; }
  .note-text { flex: 1; color: ${colors.body}; line-height: 1.4; }

  .character-row { display: flex; gap: 8pt; font-size: ${fontSize.small}pt; padding: 1.5pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .character-date { width: 44pt; color: ${colors.muted}; flex-shrink: 0; }
  .character-symptom { width: 205pt; color: ${colors.heading}; flex-shrink: 0; }
  .character-tags { flex: 1; color: ${colors.body}; }

  .spark-stack { position: relative; margin-bottom: 2pt; }
  .spark-cell { margin-bottom: 2pt; }
  .spark-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 1pt; font-size: ${fontSize.label}pt; }
  .spark-meta { font-size: 9pt; color: ${colors.muted}; }
  /* Above the marker lines, which run the full height of the stack and
     otherwise strike through the domain name and its figures. */
  .spark-header > span { position: relative; z-index: 1; background: #fff; }
  .spark-no-data { width: 100%; height: 18pt; background: ${colors.subtle}; display: flex; align-items: center; justify-content: center; font-style: italic; font-size: 9pt; color: ${colors.muted}; }
  .spark-axis { display: flex; justify-content: space-between; font-size: 9pt; color: ${colors.muted}; margin-top: 8pt; }
  .marker-line { position: absolute; top: 0; bottom: 0; width: 0.75pt; background: ${colors.marker}; opacity: 0.5; }
  .marker-number { position: absolute; bottom: -8pt; width: 11pt; margin-left: -5.5pt; text-align: center; font-weight: bold; font-size: 9pt; color: ${colors.marker}; }
  .marker-key { display: flex; flex-wrap: wrap; column-gap: 14pt; row-gap: 2pt; margin-top: 6pt; padding-top: 4pt; border-top: 0.5pt solid ${colors.border}; font-size: 9pt; color: ${colors.muted}; }
  .marker-key-item { display: inline-flex; align-items: baseline; gap: 4pt; white-space: nowrap; }
  .marker-key-num { font-weight: bold; color: ${colors.marker}; }

  .timeline-row { display: flex; align-items: flex-start; margin-bottom: 2pt; }
  .timeline-dot-square { width: 8pt; height: 8pt; border-radius: 1pt; opacity: 0.7; margin-top: 1pt; margin-right: 6pt; flex-shrink: 0; display: inline-block; }
  .timeline-dot-circle { width: 8pt; height: 8pt; border-radius: 4pt; background: ${colors.marker}; opacity: 0.7; margin-top: 1pt; margin-right: 6pt; flex-shrink: 0; display: inline-block; }
  .timeline-dot-numbered { min-width: 10pt; height: 10pt; padding: 0 2.5pt; border-radius: 5pt; background: ${colors.marker}; color: #fff; display: inline-flex; align-items: center; justify-content: center; margin-right: 6pt; flex-shrink: 0; font-weight: bold; font-size: 9pt; }
  .timeline-text { font-size: ${fontSize.small}pt; color: ${colors.body}; flex: 1; }
  .impact-line { font-style: italic; font-size: ${fontSize.small}pt; color: ${colors.muted}; margin: 0 0 3pt 14pt; }

  .rare-row { border-bottom: 0.5pt solid ${colors.border}; padding: 2pt 0; }
  .rare-header { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 2pt; }
  .rare-title { font-weight: bold; font-size: ${fontSize.label}pt; color: ${colors.heading}; }
  .rare-meta { font-size: ${fontSize.small}pt; color: ${colors.muted}; }
  .rare-body { font-size: ${fontSize.small}pt; color: ${colors.body}; line-height: 1.4; margin: 0 0 2pt; }
  .rare-occurred { font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.4; margin: 0 0 2pt; }

  .event-table-header-row { display: flex; border-bottom: 1pt solid ${colors.heading}; padding-bottom: 2pt; margin-bottom: 1pt; }
  .event-table-row { display: flex; border-bottom: 0.5pt solid ${colors.border}; padding: 3pt 0; }
  .event-col-date { width: 56pt; font-size: ${fontSize.small}pt; color: ${colors.muted}; }
  .event-col-date-h { width: 56pt; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; }
  .event-col-type { width: 130pt; font-size: ${fontSize.small}pt; color: ${colors.heading}; }
  .event-col-type-h { width: 130pt; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; }
  .event-col-detail { flex: 1; font-size: ${fontSize.small}pt; color: ${colors.muted}; }
  .event-col-detail-h { flex: 1; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; }

  .body-map-row { display: flex; align-items: flex-start; gap: 22pt; page-break-inside: avoid; }
  .body-map-fig { display: flex; flex-direction: column; align-items: center; gap: 2pt; }
  .body-map-caption { margin: 0; font-weight: bold; font-size: 9pt; text-transform: uppercase; letter-spacing: 0.5pt; color: ${colors.muted}; }
  .body-map-sides { display: flex; justify-content: space-between; width: 100%; font-size: 9pt; color: ${colors.muted}; letter-spacing: 0.3pt; }
  .body-map-notes { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6pt; padding-top: 14pt; }
  .body-map-note { margin: 0; font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.45; }
  .body-map-key { display: flex; flex-wrap: wrap; gap: 4pt 12pt; font-size: 9pt; color: ${colors.muted}; }
  .body-map-key-item { display: inline-flex; align-items: center; gap: 4pt; }
  .body-map-swatch { display: inline-block; width: 9pt; height: 9pt; border: 1pt solid; }
  .site-row { display: flex; justify-content: space-between; padding: 3pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .site-label { font-size: ${fontSize.small}pt; color: ${colors.body}; flex: 1; }
  .site-dates { font-size: 9pt; color: ${colors.muted}; margin-right: 10pt; }
  .site-count { font-weight: bold; font-size: ${fontSize.small}pt; color: ${colors.body}; }

  .explainer-box { border-top: 0.5pt solid ${colors.border}; padding: 6pt 0 0; margin-top: 8pt; }
  .explainer-title { font-weight: bold; font-size: ${fontSize.small}pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; margin: 0 0 3pt; }
  .explainer-text { font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.45; margin: 0; }

  .completion-table { width: 100%; border-collapse: collapse; }
  .completion-table th { text-align: left; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; border-bottom: 1pt solid ${colors.heading}; padding-bottom: 3pt; }
  .completion-table td { font-size: ${fontSize.small}pt; padding: 4pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .col-week { width: 100pt; color: ${colors.heading}; }
  .col-sched, .col-comp { width: 70pt; text-align: center; color: ${colors.muted}; }
  .completion-table td.col-comp { color: ${colors.body}; }
  .col-pct { width: 60pt; text-align: right; font-weight: bold; }
  .col-note { font-style: italic; font-size: 9pt; color: ${colors.muted}; padding-left: 8pt; }

  .callout-box { background: ${colors.subtle}; border-radius: 4pt; padding: 6pt 9pt; margin-bottom: 12pt; }
  .callout-text { font-size: ${fontSize.small}pt; color: ${colors.heading}; line-height: 1.4; margin: 0; }

  .meth-text { font-size: ${fontSize.small}pt; color: ${colors.muted}; line-height: 1.55; margin: 0 0 8pt; }

  .two-col { display: flex; gap: 12pt; margin-bottom: 4pt; }
  .chart-block { margin-bottom: 10pt; page-break-inside: avoid; }
  .chart-col { flex: 1; }
  .chart-title { font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.4pt; margin: 0 0 3pt; }
  .chart-note { margin-top: 3pt; }
  .chart-empty { display: flex; align-items: center; justify-content: center; height: 80pt; }

  .connections-table { width: 100%; border-collapse: collapse; }
  .connections-table th { text-align: left; font-weight: bold; font-size: 9pt; color: ${colors.muted}; text-transform: uppercase; letter-spacing: 0.5pt; border-bottom: 1pt solid ${colors.heading}; padding-bottom: 3pt; }
  .connections-table td { font-size: ${fontSize.small}pt; padding: 4pt 0; border-bottom: 0.5pt solid ${colors.border}; }
  .col-pair { width: 200pt; color: ${colors.heading}; }
  .col-dir { color: ${colors.body}; }
  .col-n { width: 60pt; text-align: right; color: ${colors.muted}; }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
}
