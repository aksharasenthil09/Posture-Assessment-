import { formatDisplayDate } from "@/lib/formatDate";
import { deliverPdfDocument, reportFileName, type PdfDeliveryMode } from "./savePdfFile";
// Minimal results-only saved record.
//
// A saved case is ONE row per assessment view containing only:
//   study_case_id, assessment_type, physiotherapist_response,
//   physiotherapist_comments (+ owner_id and timestamps as system metadata).
//
// No photographs, landmarks, measurements, PDFs or patient-identifying data
// are ever written from this module.

import { normalizePatientReferenceId } from "./patientReference";
import {
  deleteLocalRecord,
  listLocalRecords,
  loadLocalRecord,
  upsertLocalRecord,
  type LocalRow,
} from "./localRecords";

export type AssessmentRecordType =
  | "Front View"
  | "Side View"
  | "Clinical Back View";

export type PhysiotherapistResponse =
  | "Clinically Acceptable"
  | "Minor Corrections"
  | "Requires Reassessment";

/** In-app validation status → stored response value. */
export const RESPONSE_BY_STATUS: Record<string, PhysiotherapistResponse> = {
  clinically_acceptable: "Clinically Acceptable",
  acceptable_minor_corrections: "Minor Corrections",
  requires_reassessment: "Requires Reassessment",
};

/** Stored response value → in-app validation status. */
export const STATUS_BY_RESPONSE: Record<PhysiotherapistResponse, string> = {
  "Clinically Acceptable": "clinically_acceptable",
  "Minor Corrections": "acceptable_minor_corrections",
  "Requires Reassessment": "requires_reassessment",
};

export const RECORD_TYPE_BY_VIEW: Record<string, AssessmentRecordType> = {
  front: "Front View",
  side: "Side View",
  back: "Clinical Back View",
};

export type AssessmentRecord = {
  id: string;
  studyCaseId: string;
  assessmentType: AssessmentRecordType;
  response: PhysiotherapistResponse;
  comments: string;
  createdAt: string;
  updatedAt: string;
};

export const RECORD_SAVE_ERROR =
  "This assessment record could not be saved. Please try again.";
export const RECORD_LIST_ERROR = "Saved records could not be loaded. Please try again.";
export const RECORD_DELETE_ERROR =
  "This record could not be deleted. Please try again.";

export class RecordError extends Error {
  code: "unauthenticated" | "invalid" | "failed";
  constructor(code: RecordError["code"], message: string) {
    super(message);
    this.name = "RecordError";
    this.code = code;
  }
}

type Row = {
  id: string;
  study_case_id: string;
  assessment_type: string;
  physiotherapist_response: string;
  physiotherapist_comments: string | null;
  created_at: string;
  updated_at: string;
};

function toRecord(row: Row): AssessmentRecord {
  return {
    id: row.id,
    studyCaseId: row.study_case_id,
    assessmentType: row.assessment_type as AssessmentRecordType,
    response: row.physiotherapist_response as PhysiotherapistResponse,
    comments: row.physiotherapist_comments ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fromLocal(row: LocalRow): AssessmentRecord {
  return toRecord({ ...row, id: String(row.id) } as Row);
}

/**
 * Inserts or updates the single minimal record for a study case + view.
 * The payload contains ONLY the four approved fields (plus owner id).
 * On the desktop application the write goes to local SQLite — never the cloud.
 */
export async function saveAssessmentRecord(input: {
  studyCaseId: string;
  assessmentType: AssessmentRecordType;
  response: PhysiotherapistResponse;
  comments: string;
}): Promise<AssessmentRecord> {
  const studyCaseId = normalizePatientReferenceId(input.studyCaseId);
  if (!studyCaseId) {
    throw new RecordError("invalid", "Enter a Study Case ID before saving.");
  }
  try {
    return fromLocal(
      await upsertLocalRecord({
        studyCaseId,
        assessmentType: input.assessmentType,
        response: input.response,
        comments: input.comments.trim(),
      }),
    );
  } catch (error) {
    console.error("[assessment-records] local save failed", error);
    throw new RecordError("failed", RECORD_SAVE_ERROR);
  }
}

/** All minimal records stored on this device (local SQLite). */
export async function listAssessmentRecords(): Promise<AssessmentRecord[]> {
  try {
    return (await listLocalRecords()).map(fromLocal);
  } catch (error) {
    console.error("[assessment-records] local list failed", error);
    throw new RecordError("failed", RECORD_LIST_ERROR);
  }
}

/** Reads one record for a study case + view, if it exists. */
export async function loadAssessmentRecord(
  studyCaseId: string,
  assessmentType: AssessmentRecordType,
): Promise<AssessmentRecord | null> {
  const id = normalizePatientReferenceId(studyCaseId);
  if (!id) return null;
  try {
    const row = await loadLocalRecord(id, assessmentType);
    return row ? fromLocal(row) : null;
  } catch (error) {
    console.error("[assessment-records] local load failed", error);
    return null;
  }
}

export async function deleteAssessmentRecord(id: string): Promise<void> {
  try {
    await deleteLocalRecord(id);
  } catch (error) {
    console.error("[assessment-records] local delete failed", error);
    throw new RecordError("failed", RECORD_DELETE_ERROR);
  }
}

export function filterAssessmentRecords(
  records: AssessmentRecord[],
  query: string,
): AssessmentRecord[] {
  const q = query.trim().toLowerCase();
  if (!q) return records;
  return records.filter((r) =>
    [r.studyCaseId, r.assessmentType, r.response, r.comments]
      .join(" ")
      .toLowerCase()
      .includes(q),
  );
}

/** Minimal results-only PDF for a single saved record. */
export async function generateAssessmentRecordPdf(
  record: AssessmentRecord,
  mode: PdfDeliveryMode = "save",
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const M = 18;
  const PW = 210;
  let y = M;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor("#000000");
  doc.text("Saved Assessment Record", M, y + 6);
  y += 12;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor("#0B4F8C");
  doc.text("Posture Assessment — Physiotherapy Assessment System", M, y);
  y += 5;
  doc.setDrawColor(11, 79, 140);
  doc.line(M, y, PW - M, y);
  y += 10;

  const line = (label: string, value: string) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor("#475569");
    doc.text(label, M, y);
    doc.setFont("helvetica", "bold");
    doc.setTextColor("#000000");
    const lines = doc.splitTextToSize(value || "—", PW - M - (M + 55)) as string[];
    doc.text(lines, M + 55, y);
    y += Math.max(lines.length * 5, 7);
  };

  line("Study Case ID", record.studyCaseId);
  line("Assessment Type", record.assessmentType);
  line("Physiotherapist Response", record.response);
  line("Physiotherapist Comments", record.comments || "No comments provided.");
  line("Saved Date", formatDisplayDate(record.updatedAt));

  await deliverPdfDocument(
    doc,
    reportFileName(record.studyCaseId, `${record.assessmentType}-Record`),
    mode,
  );
}
