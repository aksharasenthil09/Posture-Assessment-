import { formatToday } from "@/lib/formatDate";
import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { CaseState, ViewKey } from "@/lib/case-store";
import { viewIsUploaded } from "@/lib/case-store";
import { buildAnnotatedImage } from "@/lib/autoCompositeImage";
import {
  ReportTemplate,
  AUTO_REPORT_WIDTH,
  AUTO_REPORT_HEIGHT,
  AUTO_DISCLAIMER,
  AUTO_NOTES_MAX_HEIGHT,
} from "@/components/ReportTemplate";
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
 * Generates the Automatic Posture Assessment PDF from the dedicated report
 * template only — the Results webpage is never printed, so no browser header,
 * footer, URL, navigation or page numbering can appear in the output.
 *
 * The template is mounted off-screen at exact A4 landscape dimensions,
 * rasterised once and written to a single landscape page.
 */
export async function generateAutomaticPdf(
  state: CaseState,
  mode: PdfDeliveryMode = "save",
): Promise<PdfSaveOutcome> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const keys: ViewKey[] = ["front", "side"];
  const images: Partial<Record<ViewKey, string | null>> = {};
  for (const key of keys) {
    const view = state.views[key];
    if (!viewIsUploaded(view) || !view.dataUrl) {
      images[key] = null;
      continue;
    }
    const outcome = state.landmarks[key];
    const ai = outcome && outcome.status === "success" ? outcome.landmarks : null;
    const landmarks = state.expertEdits[key].saved ?? ai;
    try {
      images[key] = (
        await buildAnnotatedImage(
          view.dataUrl,
          landmarks,
          key === "side" ? { side: view.side } : undefined,
        )
      ).url;
    } catch {
      images[key] = view.dataUrl;
    }
  }

  const host = document.createElement("div");
  host.setAttribute("data-print-hide", "");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${AUTO_REPORT_WIDTH}px;background:#ffffff;z-index:-1;`;
  document.body.appendChild(host);
  const root = createRoot(host);

  const notes = state.details.notes.trim();

  const renderTemplate = (notesContinued: boolean) =>
    new Promise<void>((resolve) => {
      root.render(createElement(ReportTemplate, { state, images, notesContinued }));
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

    // Do the notes fit in the space reserved on page 1?
    const notesEl = host.querySelector<HTMLElement>("[data-notes-body]");
    const overflows = !!notesEl && notesEl.scrollHeight > AUTO_NOTES_MAX_HEIGHT + 1;
    if (overflows) await renderTemplate(true);

    const canvas = await html2canvas(host.firstElementChild as HTMLElement, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      width: AUTO_REPORT_WIDTH,
      height: AUTO_REPORT_HEIGHT,
      windowWidth: AUTO_REPORT_WIDTH,
      windowHeight: AUTO_REPORT_HEIGHT,
    });

    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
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
        title: `Clinical Posture Assessment Report · ${state.details.assessmentId || "—"}`,
        pageWidthPx: AUTO_REPORT_WIDTH,
        disclaimer: AUTO_DISCLAIMER,
        timestamp: formatToday(),
      });
    }

    const id = state.details.assessmentId.trim() || "case";
    return await deliverPdfDocument(pdf, reportFileName(id, "Posture-Assessment-Report"), mode);
  } finally {
    root.unmount();
    host.remove();
  }
}
