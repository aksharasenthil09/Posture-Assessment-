import { formatToday } from "@/lib/formatDate";
// Consolidated physiotherapist validation summary (PDF).
//
// Reads the minimal saved records (RLS scopes rows to the signed-in clinician)
// and renders an A4 portrait summary: statistics on page 1, then a compact
// table of Study Case ID · Assessment Type · Response · Comments.
// No photographs, landmarks or measurements exist in this model.

import {
  listAssessmentRecords,
  type AssessmentRecord,
  type PhysiotherapistResponse,
} from "./assessmentRecords";
import { deliverPdfDocument, type PdfDeliveryMode } from "./savePdfFile";

export const VALIDATION_REPORT_EMPTY_MESSAGE =
  "No saved assessment records are available for this report.";
export const VALIDATION_REPORT_ERROR_MESSAGE =
  "Validation report could not be generated. Please try again.";
export const VALIDATION_REPORT_SUCCESS_MESSAGE = "Validation report generated.";

export class ValidationReportEmptyError extends Error {
  constructor() {
    super(VALIDATION_REPORT_EMPTY_MESSAGE);
    this.name = "ValidationReportEmptyError";
  }
}

const RESPONSES: PhysiotherapistResponse[] = [
  "Clinically Acceptable",
  "Minor Corrections",
  "Requires Reassessment",
];

const TYPES = ["Front View", "Side View", "Clinical Back View"] as const;

export async function generateValidationReportPdf(
  mode: PdfDeliveryMode = "save",
): Promise<void> {
  let records: AssessmentRecord[];
  try {
    records = await listAssessmentRecords();
  } catch {
    throw new Error(VALIDATION_REPORT_ERROR_MESSAGE);
  }
  if (records.length === 0) throw new ValidationReportEmptyError();

  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const M = 15;
  const PW = 210;
  const PH = 297;
  let y = M;

  const heading = () => {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor("#000000");
    doc.text("Physiotherapist Validation Summary", M, y + 5);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor("#0B4F8C");
    doc.text(
      "Posture Assessment — Physiotherapy Assessment System",
      M,
      y + 11,
    );
    doc.setTextColor("#475569");
    doc.text(`Generated ${formatToday()}`, M, y + 16);
    doc.setDrawColor(11, 79, 140);
    doc.line(M, y + 20, PW - M, y + 20);
    y += 28;
  };

  heading();

  const uniqueCases = new Set(records.map((r) => r.studyCaseId)).size;

  const stat = (label: string, value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor("#475569");
    doc.text(label, M, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor("#000000");
    doc.text(value, PW - M, y, { align: "right" });
    y += 7;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor("#0B4F8C");
  doc.text("Overview", M, y);
  y += 7;
  stat("Total Study Cases", String(uniqueCases));
  stat("Total Assessment Records", String(records.length));

  doc.setDrawColor(11, 79, 140);
  doc.line(M, y, PW - M, y);
  y += 8;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor("#0B4F8C");
  doc.text("Records by Assessment Type", M, y);
  y += 7;
  for (const type of TYPES) {
    stat(type, String(records.filter((r) => r.assessmentType === type).length));
  }

  y += 3;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor("#0B4F8C");
  doc.text("Physiotherapist Responses", M, y);
  y += 7;
  for (const response of RESPONSES) {
    stat(response, String(records.filter((r) => r.response === response).length));
  }

  // ------------------------------------------------------------------
  // Records table
  // ------------------------------------------------------------------
  const COLS = [
    { label: "Study Case ID", x: M, w: 34 },
    { label: "Assessment Type", x: M + 36, w: 34 },
    { label: "Response", x: M + 72, w: 36 },
    { label: "Comments", x: M + 110, w: PW - M - (M + 110) + M - 2 },
  ];

  const tableHeader = () => {
    doc.setFillColor(232, 250, 248);
    doc.rect(M, y - 5, PW - M * 2, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.setTextColor("#0B4F8C");
    for (const c of COLS) doc.text(c.label, c.x, y);
    y += 7;
  };

  doc.addPage();
  y = M + 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor("#000000");
  doc.text("Saved Assessment Records", M, y);
  y += 10;
  tableHeader();

  const sorted = [...records].sort(
    (a, b) =>
      a.studyCaseId.localeCompare(b.studyCaseId) ||
      a.assessmentType.localeCompare(b.assessmentType),
  );

  for (const record of sorted) {
    const cells = [
      doc.splitTextToSize(record.studyCaseId, COLS[0].w) as string[],
      doc.splitTextToSize(record.assessmentType, COLS[1].w) as string[],
      doc.splitTextToSize(record.response, COLS[2].w) as string[],
      doc.splitTextToSize(record.comments || "—", COLS[3].w) as string[],
    ];
    const rowH = Math.max(...cells.map((c) => c.length)) * 4.4 + 3;
    if (y + rowH > PH - M) {
      doc.addPage();
      y = M + 6;
      tableHeader();
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor("#000000");
    cells.forEach((lines, i) => doc.text(lines, COLS[i].x, y));
    y += rowH;
    doc.setDrawColor(226, 232, 240);
    doc.line(M, y - 2.5, PW - M, y - 2.5);
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor("#64748B");
    doc.text(
      "Anonymous results only — no photographs or patient-identifying data are stored.",
      M,
      PH - 8,
    );
    doc.text(`Page ${p} of ${pages}`, PW - M, PH - 8, { align: "right" });
  }

  await deliverPdfDocument(
    doc,
    `Validation-Summary-${new Date().toISOString().slice(0, 10)}.pdf`,
    mode,
  );
}
