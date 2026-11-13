import { createRoot } from "react-dom/client";
import { createElement } from "react";
import type { jsPDF } from "jspdf";
import { ClinicalNotesPage } from "@/components/ClinicalNotesPage";
import { ReportFooter, REPORT_FOOTER_HEIGHT } from "@/components/ReportFooter";
import {
  PAGE_MARGIN_MM,
  PAGE_CONTENT_WIDTH_MM,
  PAGE_CONTENT_HEIGHT_PX,
  pxToMm,
} from "@/lib/reportPageGeometry";

type Html2Canvas = (el: HTMLElement, opts: Record<string, unknown>) => Promise<HTMLCanvasElement>;

function mountHost(widthPx: number) {
  const host = document.createElement("div");
  host.setAttribute("data-print-hide", "");
  host.style.cssText = `position:fixed;left:-10000px;top:0;width:${widthPx}px;background:#ffffff;z-index:-1;`;
  document.body.appendChild(host);
  return host;
}

/**
 * Renders the full Clinical Notes onto one or more additional landscape pages.
 *
 * Each continuation page uses exactly the same printable box as page 1: the
 * notes are sliced to the content height (printable height minus the reserved
 * footer band) and the footer is stamped at the identical position on every
 * page, so it can never be overlapped, split or clipped.
 */
export async function appendClinicalNotesPages({
  pdf,
  html2canvas,
  notes,
  title,
  pageWidthPx,
  disclaimer,
  timestamp,
}: {
  pdf: jsPDF;
  html2canvas: Html2Canvas;
  notes: string;
  title: string;
  pageWidthPx: number;
  disclaimer: string;
  timestamp: string;
}): Promise<void> {
  const contentHeightPx = PAGE_CONTENT_HEIGHT_PX - REPORT_FOOTER_HEIGHT;
  const contentHeightMm = pxToMm(contentHeightPx);
  const footerHeightMm = pxToMm(REPORT_FOOTER_HEIGHT);
  const footerY = PAGE_MARGIN_MM + contentHeightMm;
  const scale = 2;

  const notesHost = mountHost(pageWidthPx);
  const notesRoot = createRoot(notesHost);
  const footerHost = mountHost(pageWidthPx);
  const footerRoot = createRoot(footerHost);

  try {
    await new Promise<void>((resolve) => {
      notesRoot.render(createElement(ClinicalNotesPage, { notes, width: pageWidthPx, title }));
      footerRoot.render(createElement(ReportFooter, { disclaimer, timestamp }));
      window.setTimeout(() => resolve(), 80);
    });

    const footerCanvas = await html2canvas(footerHost.firstElementChild as HTMLElement, {
      scale,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      width: pageWidthPx,
      height: REPORT_FOOTER_HEIGHT,
      windowWidth: pageWidthPx,
    });
    const footerData = footerCanvas.toDataURL("image/jpeg", 0.92);

    const notesEl = notesHost.firstElementChild as HTMLElement;
    // Capture a couple of extra pixels so html2canvas cannot shave the last line.
    const notesHeight = Math.ceil(notesEl.getBoundingClientRect().height) + 4;
    const canvas = await html2canvas(notesEl, {
      scale,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,
      width: pageWidthPx,
      height: notesHeight,
      windowWidth: pageWidthPx,
    });

    const sliceHeight = contentHeightPx * scale;
    const total = canvas.height;
    for (let offset = 0; offset < total; offset += sliceHeight) {
      const h = Math.min(sliceHeight, total - offset);
      const slice = document.createElement("canvas");
      slice.width = canvas.width;
      slice.height = h;
      const ctx = slice.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, offset, canvas.width, h, 0, 0, canvas.width, h);

      const mmHeight = (h / sliceHeight) * contentHeightMm;
      pdf.addPage();
      pdf.addImage(
        slice.toDataURL("image/jpeg", 0.92),
        "JPEG",
        PAGE_MARGIN_MM,
        PAGE_MARGIN_MM,
        PAGE_CONTENT_WIDTH_MM,
        mmHeight,
      );
      pdf.addImage(
        footerData,
        "JPEG",
        PAGE_MARGIN_MM,
        footerY,
        PAGE_CONTENT_WIDTH_MM,
        footerHeightMm,
      );
    }
  } finally {
    notesRoot.unmount();
    notesHost.remove();
    footerRoot.unmount();
    footerHost.remove();
  }
}
