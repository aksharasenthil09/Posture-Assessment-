// Case-level physiotherapist validation for the Clinical Back-View workflow.
//
// Persistence is delegated to the shared per-view validation service in
// `viewValidation.ts` (table `case_validations`, unique key case_id+view_type),
// which is also used by the Front and Side views.

import {
  loadViewValidation,
  resolveCloudCaseId,
  saveViewValidation,
  VIEW_VALIDATION_OPTIONS,
  viewValidationLabel,
  type ViewValidationState,
  type ViewValidationStatus,
} from "./viewValidation";

export type BackValidationStatus = ViewValidationStatus;
export type BackValidationState = ViewValidationState;

export const BACK_VALIDATION_OPTIONS = VIEW_VALIDATION_OPTIONS;

export function backValidationLabel(status: BackValidationStatus | null): string {
  return viewValidationLabel(status);
}

export function emptyBackValidation(): BackValidationState {
  return { status: null, notes: "", validatedAt: null };
}

export const BACK_VALIDATION_SAVED_MESSAGE = "Back View validation saved.";
export const BACK_VALIDATION_ERROR_MESSAGE =
  "Validation could not be saved. Save the case first, then try again.";

/** Reads the stored back-view validation for a cloud case, if any. */
export async function loadBackValidation(
  caseId: string,
): Promise<BackValidationState | null> {
  return loadViewValidation(caseId, "back");
}

/** Resolves the cloud UUID for the current back-view case. */
export function resolveBackCaseId(assessmentId: string): string | null {
  return resolveCloudCaseId("clinical_back_view", assessmentId);
}

/**
 * Saves (inserts or updates) the back-view validation for the current case.
 * Requires the case to exist in the cloud — the caller surfaces the error.
 */
export async function saveBackValidation(input: {
  assessmentId: string;
  status: BackValidationStatus;
  notes: string;
}): Promise<BackValidationState> {
  const caseId = resolveBackCaseId(input.assessmentId);
  if (!caseId) {
    throw new Error(BACK_VALIDATION_ERROR_MESSAGE);
  }
  try {
    return await saveViewValidation({
      caseId,
      viewType: "back",
      status: input.status,
      notes: input.notes,
    });
  } catch {
    throw new Error(BACK_VALIDATION_ERROR_MESSAGE);
  }
}
