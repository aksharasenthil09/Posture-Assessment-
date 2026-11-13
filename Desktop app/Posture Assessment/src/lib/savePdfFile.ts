import { toast } from "sonner";
import type { jsPDF } from "jspdf";
import { isDesktopRuntime } from "@/lib/localAuth";

export type PdfSaveOutcome = "saved" | "cancelled" | "failed";
/** "save" = native Save As. "print" = temporary file opened for printing. */
export type PdfDeliveryMode = "save" | "print";

/** Temporary print copies created in this session, removed on exit. */
const tempPrintFiles = new Set<string>();
let exitCleanupBound = false;

/** How long the temporary print copy stays on disk before removal (ms). */
const TEMP_PRINT_TTL_MS = 120_000;

async function removeTempPrintFile(path: string): Promise<void> {
  if (!tempPrintFiles.has(path)) return;
  tempPrintFiles.delete(path);
  try {
    const { remove } = await import("@tauri-apps/plugin-fs");
    await remove(path);
  } catch {
    // Best-effort cleanup only — never surface or log the path.
  }
}

function bindExitCleanup() {
  if (exitCleanupBound || typeof window === "undefined") return;
  exitCleanupBound = true;
  window.addEventListener("beforeunload", () => {
    for (const path of Array.from(tempPrintFiles)) void removeTempPrintFile(path);
  });
}

/**
 * Writes a generated jsPDF document to disk.
 *
 * Desktop (Tauri): opens the native Save As dialog and writes the bytes to the
 * exact path the clinician chooses. Nothing is uploaded, queued or copied
 * anywhere else, and the byte buffer is released as soon as the write finishes
 * or the dialog is cancelled.
 *
 * Browser: falls back to the standard jsPDF download.
 */
export async function savePdfDocument(
  doc: jsPDF,
  defaultFileName: string,
): Promise<PdfSaveOutcome> {
  const fileName = defaultFileName.endsWith(".pdf") ? defaultFileName : `${defaultFileName}.pdf`;

  if (!isDesktopRuntime()) {
    doc.save(fileName);
    return "saved";
  }

  let bytes: Uint8Array | null = null;
  try {
    const [{ save }, { writeFile }] = await Promise.all([
      import("@tauri-apps/plugin-dialog"),
      import("@tauri-apps/plugin-fs"),
    ]);

    const path = await save({
      defaultPath: fileName,
      filters: [{ name: "PDF Document", extensions: ["pdf"] }],
    });

    if (!path) {
      toast.message("PDF save cancelled.");
      return "cancelled";
    }

    bytes = new Uint8Array(doc.output("arraybuffer") as ArrayBuffer);
    await writeFile(path, bytes);
    toast.success("PDF saved successfully.");
    return "saved";
  } catch (error) {
    toast.error(
      `PDF could not be saved. ${error instanceof Error ? error.message : "Please try again."}`,
    );
    return "failed";
  } finally {
    // Release the temporary PDF byte buffer.
    bytes = null;
    void bytes;
  }
}

/**
 * Opens the generated PDF in the printing workflow.
 *
 * Desktop (Tauri): writes a temporary copy into the OS temp directory, opens it
 * with the system's default PDF handler so the clinician can choose a printer
 * and print settings, then deletes the temporary copy shortly afterwards and
 * again when the application closes. The file is never uploaded and its path is
 * never logged.
 *
 * Browser: renders the document into a hidden frame and calls the browser print
 * dialog; the object URL is revoked immediately afterwards.
 */
export async function printPdfDocument(
  doc: jsPDF,
  defaultFileName: string,
): Promise<PdfSaveOutcome> {
  const fileName = defaultFileName.endsWith(".pdf") ? defaultFileName : `${defaultFileName}.pdf`;

  if (!isDesktopRuntime()) {
    try {
      const url = doc.output("bloburl") as unknown as string;
      const frame = document.createElement("iframe");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
      frame.src = url;
      document.body.appendChild(frame);
      frame.onload = () => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          window.open(url, "_blank", "noopener");
        }
        window.setTimeout(() => {
          frame.remove();
          URL.revokeObjectURL(url);
        }, 60_000);
      };
      return "saved";
    } catch {
      toast.error("PDF could not be prepared for printing. Please try again.");
      return "failed";
    }
  }

  let bytes: Uint8Array | null = null;
  let tempPath: string | null = null;
  try {
    const [{ writeFile, BaseDirectory }, { tempDir, join }, { openPath }] = await Promise.all([
      import("@tauri-apps/plugin-fs"),
      import("@tauri-apps/api/path"),
      import("@tauri-apps/plugin-opener"),
    ]);

    const safeName = fileName.replace(/[^A-Za-z0-9-_.]+/g, "-");
    const tempName = `print-${Date.now()}-${safeName}`;
    bytes = new Uint8Array(doc.output("arraybuffer") as ArrayBuffer);
    await writeFile(tempName, bytes, { baseDir: BaseDirectory.Temp });
    tempPath = await join(await tempDir(), tempName);

    bindExitCleanup();
    tempPrintFiles.add(tempPath);

    await openPath(tempPath);
    toast.success("PDF opened for printing. Choose your printer to continue.");

    const path = tempPath;
    window.setTimeout(() => void removeTempPrintFile(path), TEMP_PRINT_TTL_MS);
    return "saved";
  } catch (error) {
    if (tempPath) await removeTempPrintFile(tempPath);
    toast.error(
      `PDF could not be printed. ${error instanceof Error ? error.message : "Please try again."}`,
    );
    return "failed";
  } finally {
    bytes = null;
    void bytes;
  }
}

/** Saves or prints the document depending on the requested delivery mode. */
export async function deliverPdfDocument(
  doc: jsPDF,
  defaultFileName: string,
  mode: PdfDeliveryMode = "save",
): Promise<PdfSaveOutcome> {
  return mode === "print"
    ? printPdfDocument(doc, defaultFileName)
    : savePdfDocument(doc, defaultFileName);
}

/** Builds a clinician-friendly default file name, e.g. SC-001-Front-View-Report.pdf */
export function reportFileName(studyCaseId: string, label: string): string {
  const id = (studyCaseId || "case").trim().replace(/[^A-Za-z0-9-_]+/g, "-");
  return `${id}-${label.trim().replace(/\s+/g, "-")}.pdf`;
}
