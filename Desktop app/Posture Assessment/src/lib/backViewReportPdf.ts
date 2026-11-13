import { formatToday } from "@/lib/formatDate";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { CaseState } from "@/lib/case-store";
import { buildBackCompositeImage } from "@/lib/backCompositeImage";
import {
  BackViewReportTemplate,
  REPORT_WIDTH,
  REPORT_HEIGHT,
  BACK_DISCLAIMER,
  BACK_NOTES_MAX_HEIGHT,
} from "@/components/BackViewReportTemplate";
import { appendClinicalNotesPages } from "@/lib/reportNotesPages";
import {
  PAGE_MARGIN_MM,
  PAGE_CONTENT_WIDTH_MM,
  PAGE_CONTENT_HEIGHT_MM,
} from "@/lib/reportPageGeometry";
import {
  deliverPdfDocument,
  reportFileName,
  type PdfSaveOutcome,
  type PdfDeliveryMode,
} from "@/lib/savePdfFile";

/**
 * Generates the Clinical Back-View PDF from the dedicated report template only.
 *
 * The Results page is never printed: the template is mounted off-screen, the
 * photograph and saved geometry are flattened into one composite image, the
 * template is rasterised and placed on a single A4 landscape page.
 */
export async function generateBackViewPdf(
  state: CaseState,
  mode: PdfDeliveryMode = "save",
): Promise<PdfSaveOutcome> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const points = state.backClinical.savedPoints ?? [];
  const dataUrl = state.views.back.dataUrl;
  let compositeUrl: string | null = null;
  if (dataUrl && points.length > 0) {
    try {
      compositeUrl = (await buildBackCompositeImage(dataUrl, points)).url;
    } catch {
      compositeUrl = dataUrl;
    }
  }

  const host = document.createElement("div");
  host.setAttribute("data-print-hide", "");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${REPORT_WIDTH}px;background:#ffffff;z-index:-1;`;
  document.body.appendChild(host);
  const root = createRoot(host);

  const notes = state.details.notes.trim();

  const renderTemplate = (notesContinued: boolean) =>
    new Promise<void>((resolve) => {
      root.render(createElement(BackViewReportTemplate, { state, compositeUrl, notesContinued }));
      // Allow React to commit and the images to decode.
      window.setTimeout(async () => {
        const imgs = Array.from(host.querySelectorAll("img"));
        await Promise.all(
          imgs.map((img) =>
            img.complete
              ? Promise.resolve()
              : new Promise<void>((r) => {
                  img.onload = () => r();
                  img.onerror = () => r();
                }),
          ),
        );
        resolve();
      }, 120);
    });

  try {
    await renderTemplate(false);

    const notesEl = host.querySelector<HTMLElement>("[data-notes-body]");
    const overflows = !!notesEl && notesEl.scrollHeight > BACK_NOTES_MAX_HEIGHT + 1;
    if (overflows) await renderTemplate(true);

    const canvas = await html2canvas(host.firstElementChild as HTMLElement, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      width: REPORT_WIDTH,
      height: REPORT_HEIGHT,
      windowWidth: REPORT_WIDTH,
      windowHeight: REPORT_HEIGHT,
    });

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    // A4 landscape = 297 x 210 mm; 10 mm side/top margins, 13 mm bottom margin.
    pdf.addImage(
      canvas.toDataURL("image/jpeg", 0.92),
      "JPEG",
      PAGE_MARGIN_MM,
      PAGE_MARGIN_MM,
      PAGE_CONTENT_WIDTH_MM,
      PAGE_CONTENT_HEIGHT_MM,
    );

    if (overflows) {
      await appendClinicalNotesPages({
        pdf,
        html2canvas: html2canvas as never,
        notes,
        title: `Clinical Back-View Measurement Report · ${state.details.assessmentId || "—"}`,
        pageWidthPx: REPORT_WIDTH,
        disclaimer: BACK_DISCLAIMER,
        timestamp: formatToday(),
      });
    }

    const id = state.details.assessmentId.trim() || "case";
    return await deliverPdfDocument(pdf, reportFileName(id, "Clinical-Back-View-Report"), mode);
  } finally {
    root.unmount();
    host.remove();
  }
}
