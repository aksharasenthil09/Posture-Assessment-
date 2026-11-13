// Session-scoped pending validation for Front/Side views.
//
// A physiotherapist validates while inspecting landmarks, which can happen
// before the assessment has ever been saved to the cloud. Validation is
// therefore recorded locally in sessionStorage and flushed to
// `case_validations` the moment the case is saved and a cloud UUID exists.
// Because the store is session-scoped, closing the browser discards pending
// validation together with the unsaved assessment — no orphan rows.
//
// M2: every entry is bound to the assessment session that produced it. A
// validation recorded for one assessment can never be flushed into a case
// belonging to a different assessment, no matter how the Study Case ID
// changes before saving.

import {
  saveViewValidation,
  type ValidationViewType,
  type ViewValidationStatus,
} from "./viewValidation";
import { devError } from "./cloudCases";
import { getAssessmentSessionId } from "./assessmentSession";

const KEY = "posture-assessment.pending-validation.v2";

export type PendingValidation = {
  /** Assessment this validation belongs to. */
  assessmentSessionId: string;
  viewType: ValidationViewType;
  status: ViewValidationStatus;
  notes: string;
  validatedAt: string;
};

/** Stored as a flat list; the (session + view) pair is the logical key. */
type PendingStore = PendingValidation[];

export type PendingMap = Partial<Record<ValidationViewType, PendingValidation>>;

export const PENDING_VALIDATION_MESSAGE =
  "Validation recorded. It will be saved automatically when the assessment is saved.";
export const PENDING_VALIDATION_HINT =
  "Validation will be saved automatically when this assessment is saved.";
/** Shown when the case row was written but its validation rows were not. */
export const VALIDATION_FLUSH_PARTIAL_MESSAGE =
  "Case saved, but validation could not be recorded. Please retry validation.";

function read(): PendingStore {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PendingStore) : [];
  } catch {
    return [];
  }
}

function write(entries: PendingStore) {
  if (typeof window === "undefined") return;
  try {
    if (entries.length === 0) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, JSON.stringify(entries));
  } catch {
    /* non-fatal */
  }
}

/** Pending validations for the active assessment only, keyed by view. */
export function getPendingValidations(sessionId?: string): PendingMap {
  const active = sessionId ?? getAssessmentSessionId();
  const out: PendingMap = {};
  for (const entry of read()) {
    if (entry.assessmentSessionId === active) out[entry.viewType] = entry;
  }
  return out;
}

/** Records (or replaces) the pending validation for a view of this assessment. */
export function setPendingValidation(
  view: ValidationViewType,
  value: { status: ViewValidationStatus; notes: string; validatedAt: string },
) {
  const active = getAssessmentSessionId();
  const entries = read().filter(
    (e) => !(e.assessmentSessionId === active && e.viewType === view),
  );
  entries.push({ ...value, assessmentSessionId: active, viewType: view });
  write(entries);
}

/**
 * Clears pending validation for the active assessment: one view when given,
 * otherwise every view of that assessment. Other assessments are untouched.
 */
export function clearPendingValidation(view?: ValidationViewType) {
  const active = getAssessmentSessionId();
  write(
    read().filter((e) => {
      if (e.assessmentSessionId !== active) return true;
      return view ? e.viewType !== view : false;
    }),
  );
}

/** Drops every entry belonging to one abandoned assessment session. */
export function clearPendingValidationsForSession(sessionId: string) {
  write(read().filter((e) => e.assessmentSessionId !== sessionId));
}

/** Drops everything (sign-out). */
export function clearAllPendingValidations() {
  write([]);
}

export type FlushResult = {
  /** Entries successfully written to `case_validations`. */
  flushed: ValidationViewType[];
  /** Entries that failed and remain pending for retry. */
  failed: ValidationViewType[];
};

/**
 * Persists the pending validations of ONE assessment session against a
 * now-known cloud case UUID.
 *
 * Never throws — a failed validation write must not fail the case save. Failed
 * entries stay pending and are reported back so the caller can show partial
 * success instead of an unconditional "saved" message.
 */
export async function flushPendingValidations(
  caseId: string,
  sessionId?: string,
): Promise<FlushResult> {
  const active = sessionId ?? getAssessmentSessionId();
  const entries = read();
  const mine = entries.filter((e) => e.assessmentSessionId === active);
  const result: FlushResult = { flushed: [], failed: [] };
  if (mine.length === 0) return result;

  const persisted = new Set<PendingValidation>();
  for (const entry of mine) {
    try {
      // Upserted on (case_id, view_type) — retrying never duplicates a row.
      await saveViewValidation({
        caseId,
        viewType: entry.viewType,
        status: entry.status,
        notes: entry.notes,
      });
      persisted.add(entry);
      result.flushed.push(entry.viewType);
    } catch (error) {
      devError("pending validation flush failed", error);
      result.failed.push(entry.viewType);
    }
  }
  // Only successfully persisted entries are removed.
  write(entries.filter((e) => !persisted.has(e)));
  return result;
}
