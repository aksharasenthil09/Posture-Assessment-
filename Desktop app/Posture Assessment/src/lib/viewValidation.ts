// Shared persistence for per-view physiotherapist validation.
//
// Results-only model: a validation IS the saved record. Rows live in
// `assessment_records`, keyed by (owner, Study Case ID, assessment type),
// and contain only the response and the comments.

import {
  RECORD_TYPE_BY_VIEW,
  RESPONSE_BY_STATUS,
  STATUS_BY_RESPONSE,
  loadAssessmentRecord,
  listAssessmentRecords,
  saveAssessmentRecord,
} from "./assessmentRecords";
import { normalizePatientReferenceId } from "./patientReference";
import { devError, type CloudWorkflow } from "./cloudCases";

export type ValidationViewType = "front" | "side" | "back";

export type ViewValidationStatus =
  | "clinically_acceptable"
  | "acceptable_minor_corrections"
  | "requires_reassessment";

export type ViewValidationState = {
  status: ViewValidationStatus | null;
  notes: string;
  validatedAt: string | null;
};

export const VIEW_VALIDATION_OPTIONS: Array<{
  value: ViewValidationStatus;
  label: string;
}> = [
  { value: "clinically_acceptable", label: "Clinically Acceptable" },
  { value: "acceptable_minor_corrections", label: "Minor Corrections" },
  { value: "requires_reassessment", label: "Requires Reassessment" },
];

export const VALIDATION_SAVE_ERROR_MESSAGE =
  "Validation could not be saved. Please try again.";
export const VALIDATION_UNSAVED_CASE_MESSAGE =
  "Enter a Study Case ID before recording validation.";

export function viewValidationLabel(status: ViewValidationStatus | null): string {
  return VIEW_VALIDATION_OPTIONS.find((o) => o.value === status)?.label ?? "—";
}

export function parseValidationStatus(
  value: string | null,
): ViewValidationStatus | null {
  return VIEW_VALIDATION_OPTIONS.some((o) => o.value === value)
    ? (value as ViewValidationStatus)
    : null;
}

/**
 * The Study Case ID is the only key in the results-only model.
 * Returns null when no usable ID has been entered yet.
 */
export function resolveCloudCaseId(
  _workflow: CloudWorkflow,
  assessmentId: string,
): string | null {
  return normalizePatientReferenceId(assessmentId) || null;
}

/** Reads the stored record for one study case + view, if any. */
export async function loadViewValidation(
  studyCaseId: string,
  viewType: ValidationViewType,
): Promise<ViewValidationState | null> {
  try {
    const record = await loadAssessmentRecord(
      studyCaseId,
      RECORD_TYPE_BY_VIEW[viewType],
    );
    if (!record) return null;
    return {
      status: parseValidationStatus(STATUS_BY_RESPONSE[record.response]),
      notes: record.comments,
      validatedAt: record.updatedAt,
    };
  } catch (error) {
    devError("view validation load failed", error);
    return null;
  }
}

/** Reads every stored record for a study case, keyed by view type. */
export async function loadCaseValidations(
  studyCaseId: string,
): Promise<Partial<Record<ValidationViewType, ViewValidationState>>> {
  const id = normalizePatientReferenceId(studyCaseId);
  const out: Partial<Record<ValidationViewType, ViewValidationState>> = {};
  if (!id) return out;
  try {
    const records = (await listAssessmentRecords()).filter(
      (r) => r.studyCaseId === id,
    );
    for (const record of records) {
      const view = (Object.keys(RECORD_TYPE_BY_VIEW) as ValidationViewType[]).find(
        (v) => RECORD_TYPE_BY_VIEW[v] === record.assessmentType,
      );
      if (!view) continue;
      out[view] = {
        status: parseValidationStatus(STATUS_BY_RESPONSE[record.response]),
        notes: record.comments,
        validatedAt: record.updatedAt,
      };
    }
  } catch (error) {
    devError("case validations load failed", error);
  }
  return out;
}

/**
 * Inserts or updates the minimal record for one study case + view and returns
 * the state confirmed by the database. Throws on failure so callers never show
 * a false success.
 */
export async function saveViewValidation(input: {
  /** Study Case ID. */
  caseId: string;
  viewType: ValidationViewType;
  status: ViewValidationStatus;
  notes: string;
}): Promise<ViewValidationState> {
  try {
    const record = await saveAssessmentRecord({
      studyCaseId: input.caseId,
      assessmentType: RECORD_TYPE_BY_VIEW[input.viewType],
      response: RESPONSE_BY_STATUS[input.status],
      comments: input.notes,
    });
    return {
      status: parseValidationStatus(STATUS_BY_RESPONSE[record.response]),
      notes: record.comments,
      validatedAt: record.updatedAt,
    };
  } catch (error) {
    devError("view validation save failed", error);
    throw new Error(VALIDATION_SAVE_ERROR_MESSAGE);
  }
}
