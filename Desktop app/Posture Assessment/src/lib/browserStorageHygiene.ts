// Browser storage hygiene — C3.
//
// Completed validation records live ONLY in the local SQLite database on this
// device. No patient photograph, initials, landmark set, measurement or
// completed case record may persist in localStorage or sessionStorage.
//
// This module owns:
//  1. the one-time removal of the legacy localStorage case keys, and
//  2. the sign-out purge of all assessment-scoped browser state.
//
// Unrelated user preferences are never touched.

/** Legacy localStorage keys that once held completed cases and photographs. */
export const LEGACY_CASE_STORAGE_KEYS = [
  "posture-assessment.saved-cases.v1",
  "posture-assessment.back-cases.v1",
  "posture-assessment.back-clinical.v1",
] as const;

/** Transient, assessment-scoped sessionStorage keys. */
export const ASSESSMENT_SESSION_KEYS = [
  "posture-assessment.cloud-edit-session.v1",
  "posture-assessment.cloud-case-registry.v1",
  "posture-assessment.pending-validation.v2",
  "posture-assessment.assessment-session.v1",
  "backLandmarksJustSaved",
  "backPrintOnOpen",
  "backCoordsPanelOpen",
  "backDisplayPanelOpen",
] as const;

function safeRemoveLocal(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* private mode / quota — non-fatal */
  }
}

function safeRemoveSession(key: string) {
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    /* non-fatal */
  }
}

/**
 * Idempotent cleanup of the legacy localStorage case records. Safe to call on
 * every startup: absent keys are ignored and nothing else is removed.
 */
export function purgeLegacyCaseStorage(): void {
  if (typeof window === "undefined") return;
  LEGACY_CASE_STORAGE_KEYS.forEach(safeRemoveLocal);
  // Defensive sweep: any other legacy assessment key, never `sb-*` auth keys.
  try {
    Object.keys(window.localStorage)
      .filter((k) => k.startsWith("posture-assessment.") && !k.startsWith("sb-"))
      .forEach(safeRemoveLocal);
  } catch {
    /* non-fatal */
  }
}

/**
 * Removes every assessment-scoped browser value: legacy localStorage records,
 * pending validation drafts, the cloud edit session and the case registry.
 * Called on sign-out, after the local sign-out has completed.
 */
export function clearAssessmentBrowserState(): void {
  if (typeof window === "undefined") return;
  purgeLegacyCaseStorage();
  ASSESSMENT_SESSION_KEYS.forEach(safeRemoveSession);
  try {
    Object.keys(window.sessionStorage)
      .filter((k) => k.startsWith("posture-assessment.") && !k.startsWith("sb-"))
      .forEach(safeRemoveSession);
  } catch {
    /* non-fatal */
  }
}
