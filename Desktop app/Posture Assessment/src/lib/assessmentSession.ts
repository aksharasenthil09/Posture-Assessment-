// M2 — identity of the assessment currently being worked on.
//
// Pending (not yet persisted) validation must belong to exactly one active
// assessment. Keying it by view type alone meant a Front validation recorded
// for one unsaved assessment could later be flushed into whatever cloud case
// the save happened to resolve to — for instance after the Patient Reference
// ID was changed. The id below is that binding.
//
// It lives in sessionStorage so non-React modules (the pending-validation
// store) can read it, and so a reload cannot silently reuse a stale binding
// from a different tab.

const KEY = "posture-assessment.assessment-session.v1";

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Current assessment session id, created on first use. */
export function getAssessmentSessionId(): string {
  if (typeof window === "undefined") return "ssr";
  try {
    const existing = window.sessionStorage.getItem(KEY);
    if (existing) return existing;
    const next = randomId();
    window.sessionStorage.setItem(KEY, next);
    return next;
  } catch {
    return "fallback";
  }
}

/**
 * Begins a new assessment session and returns its id. Called by every full
 * reset entry point and when a saved cloud case is opened for editing, so the
 * previous assessment's pending state can never attach to the new one.
 */
export function startNewAssessmentSession(): string {
  const next = randomId();
  if (typeof window === "undefined") return next;
  try {
    window.sessionStorage.setItem(KEY, next);
  } catch {
    /* non-fatal */
  }
  return next;
}
