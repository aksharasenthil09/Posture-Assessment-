/**
 * Shared A4-landscape page geometry for the generated PDF reports.
 *
 * A4 landscape = 297 x 210 mm.
 *  - 10 mm left/right/top margins
 *  - 13 mm bottom margin (safety margin below the footer)
 *
 * The printable box is therefore 277 x 187 mm. The bottom part of that box is
 * permanently reserved for the footer band, so report content is only ever
 * rendered into the remaining area.
 */

export const PAGE_MARGIN_MM = 10;
export const PAGE_BOTTOM_MARGIN_MM = 13;
export const PAGE_CONTENT_WIDTH_MM = 297 - PAGE_MARGIN_MM * 2; // 277
export const PAGE_CONTENT_HEIGHT_MM = 210 - PAGE_MARGIN_MM - PAGE_BOTTOM_MARGIN_MM; // 187

/** Printable box height in CSS px at 96 dpi, matching the mm box above. */
export const PAGE_CONTENT_WIDTH_PX = 1123 - 76; // 1047
export const PAGE_CONTENT_HEIGHT_PX = Math.round(
  (PAGE_CONTENT_HEIGHT_MM / PAGE_CONTENT_WIDTH_MM) * PAGE_CONTENT_WIDTH_PX,
); // 706

/** Convert a pixel height inside the printable box to millimetres. */
export function pxToMm(px: number): number {
  return (px / PAGE_CONTENT_WIDTH_PX) * PAGE_CONTENT_WIDTH_MM;
}
