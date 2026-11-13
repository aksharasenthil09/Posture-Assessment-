// Results-only local persistence (local SQLite on this device).
//
// A saved case is a set of MINIMAL assessment records (one per view):
//   Study Case ID · Assessment Type · Physiotherapist Response · Comments
//
// Photographs, landmarks, measurements, dates, notes and any other
// identifying data are NEVER transmitted or stored.

import type { CaseState, ViewKey } from "./case-store";
import { normalizePatientReferenceId } from "./patientReference";
import {
  RECORD_TYPE_BY_VIEW,
  RESPONSE_BY_STATUS,
  saveAssessmentRecord,
  type AssessmentRecordType,
  type PhysiotherapistResponse,
} from "./assessmentRecords";
import { getPendingValidations } from "./pendingValidation";

const DEV = import.meta.env.DEV;

export type CloudWorkflow = "automatic" | "clinical_back_view";

export type CloudSaveSummary = {
  /** Study Case ID — the only key used by this results-only model. */
  caseId: string;
  assessmentType: CloudWorkflow;
  recordsSaved: number;
};

export type CloudErrorCode =
  | "unauthenticated"
  | "invalid"
  | "duplicate_id"
  | "consent_missing"
  | "database_failed"
  | "network";

/** User-facing error with a concise clinical message (never a raw DB error). */
export class CloudSaveError extends Error {
  code: CloudErrorCode;
  constructor(code: CloudErrorCode, message: string) {
    super(message);
    this.name = "CloudSaveError";
    this.code = code;
  }
}

export const GENERIC_MESSAGE =
  "Case could not be saved. Please try again.";

export function cloudErrorMessage(error: unknown): string {
  if (error instanceof CloudSaveError) return error.message;
  return GENERIC_MESSAGE;
}

function devLog(...args: unknown[]) {
  if (DEV) console.log("[cloud-save]", ...args);
}

export function devError(...args: unknown[]) {
  console.error("[cloud-save]", ...args);
}

/* ------------------------------------------------------------------ */
/* Session registry of saved Study Case IDs                            */
/* ------------------------------------------------------------------ */

const savedRegistry = new Set<string>();

const key = (workflow: CloudWorkflow, id: string) =>
  `${workflow}::${normalizePatientReferenceId(id)}`;

export function getCloudCaseId(
  workflow: CloudWorkflow,
  assessmentId: string,
): string | null {
  const id = normalizePatientReferenceId(assessmentId);
  return id && savedRegistry.has(key(workflow, id)) ? id : null;
}

export function rememberCloudCaseId(workflow: CloudWorkflow, assessmentId: string) {
  savedRegistry.add(key(workflow, assessmentId));
}

export function forgetCloudCaseId(workflow: CloudWorkflow, assessmentId: string) {
  savedRegistry.delete(key(workflow, assessmentId));
}

export function clearCloudCaseRegistry() {
  savedRegistry.clear();
}

export async function requireUserId(): Promise<string> {
  // Desktop: validation records live in local SQLite; there is no cloud
  // session to require and saving must work with the network disabled.
  return "local";
}

/* ------------------------------------------------------------------ */
/* Response resolution                                                  */
/* ------------------------------------------------------------------ */

const MARK_TO_STATUS: Record<string, string> = {
  correct: "clinically_acceptable",
  minor: "acceptable_minor_corrections",
  incorrect: "requires_reassessment",
};

/** The physiotherapist response + comments recorded for one view, if any. */
function responseForView(
  state: CaseState,
  view: ViewKey,
): { response: PhysiotherapistResponse; comments: string } | null {
  if (view === "back") {
    const status = state.backValidation.status;
    if (!status) return null;
    return {
      response: RESPONSE_BY_STATUS[status],
      comments: state.backValidation.notes ?? "",
    };
  }
  const pending = getPendingValidations()[view];
  if (pending) {
    return {
      response: RESPONSE_BY_STATUS[pending.status],
      comments: pending.notes ?? "",
    };
  }
  const mark = state.reviews[view].overall;
  const status = mark ? MARK_TO_STATUS[mark] : null;
  if (!status) return null;
  return {
    response: RESPONSE_BY_STATUS[status],
    comments: state.reviews[view].comment ?? "",
  };
}

async function writeRecord(
  studyCaseId: string,
  assessmentType: AssessmentRecordType,
  response: PhysiotherapistResponse,
  comments: string,
) {
  try {
    await saveAssessmentRecord({
      studyCaseId,
      assessmentType,
      response,
      comments,
    });
  } catch (error) {
    devError("record save failed", error);
    throw new CloudSaveError("database_failed", GENERIC_MESSAGE);
  }
}

/* ------------------------------------------------------------------ */
/* Workflow save: Automatic Posture Assessment (Front + Side)           */
/* ------------------------------------------------------------------ */

export async function saveAutomaticCaseToCloud(
  state: CaseState,
): Promise<CloudSaveSummary> {
  const workflow: CloudWorkflow = "automatic";
  const studyCaseId = normalizePatientReferenceId(state.details.assessmentId);
  if (!studyCaseId) {
    throw new CloudSaveError("invalid", "Enter a Study Case ID before saving.");
  }
  await requireUserId();

  const views = (["front", "side"] as const).filter((k) =>
    Boolean(state.views[k].dataUrl),
  );
  if (views.length === 0) {
    throw new CloudSaveError("invalid", "Upload at least one photograph before saving.");
  }
  if (views.some((k) => !state.views[k].permissionConfirmed)) {
    throw new CloudSaveError(
      "consent_missing",
      "Photograph permission must be confirmed for every analysed view before saving results.",
    );
  }

  // Front and Side are saved as two SEPARATE minimal records.
  let recordsSaved = 0;
  for (const view of views) {
    const outcome = responseForView(state, view);
    if (!outcome) continue;
    await writeRecord(
      studyCaseId,
      RECORD_TYPE_BY_VIEW[view],
      outcome.response,
      outcome.comments,
    );
    recordsSaved += 1;
  }

  if (recordsSaved === 0) {
    throw new CloudSaveError(
      "invalid",
      "Complete the physiotherapist review for at least one view before saving.",
    );
  }

  rememberCloudCaseId(workflow, studyCaseId);
  const summary: CloudSaveSummary = {
    caseId: studyCaseId,
    assessmentType: workflow,
    recordsSaved,
  };
  devLog("save complete", summary);
  return summary;
}

/* ------------------------------------------------------------------ */
/* Workflow save: Clinical Back-View Measurement                        */
/* ------------------------------------------------------------------ */

export async function saveClinicalBackCaseToCloud(
  state: CaseState,
): Promise<CloudSaveSummary> {
  const workflow: CloudWorkflow = "clinical_back_view";
  const studyCaseId = normalizePatientReferenceId(state.details.assessmentId);
  if (!studyCaseId) {
    throw new CloudSaveError("invalid", "Enter a Study Case ID before saving.");
  }
  await requireUserId();

  const view = state.views.back;
  if (!view.dataUrl) {
    throw new CloudSaveError("invalid", "Upload a back-view photograph before saving.");
  }
  if (!view.permissionConfirmed) {
    throw new CloudSaveError(
      "consent_missing",
      "Photograph permission must be confirmed before saving results.",
    );
  }

  const outcome = responseForView(state, "back");
  if (!outcome) {
    throw new CloudSaveError(
      "invalid",
      "Record the physiotherapist response before saving this case.",
    );
  }

  await writeRecord(
    studyCaseId,
    "Clinical Back View",
    outcome.response,
    outcome.comments,
  );

  rememberCloudCaseId(workflow, studyCaseId);
  const summary: CloudSaveSummary = {
    caseId: studyCaseId,
    assessmentType: workflow,
    recordsSaved: 1,
  };
  devLog("save complete", summary);
  return summary;
}
