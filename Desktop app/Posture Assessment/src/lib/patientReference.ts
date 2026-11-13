// Single canonical representation for Study Case IDs.
//
// The database uniqueness rule is case-insensitive (unique index on
// owner_id, upper(trim(anonymous_case_id))), so every client-side path —
// duplicate checking, the session registry, inserts, updates and searching —
// must use exactly this normalisation.

/**
 * Trims surrounding whitespace and uppercases a Study Case ID.
 * Internal characters and spacing are preserved.
 */
export function normalizePatientReferenceId(value: string | null | undefined): string {
  return (value ?? "").trim().toUpperCase();
}

/** True when two references refer to the same case (case-insensitive). */
export function samePatientReferenceId(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  return normalizePatientReferenceId(a) === normalizePatientReferenceId(b);
}

/**
 * Escapes PostgREST `ilike` wildcards so a reference containing `%` or `_`
 * matches literally instead of behaving as a pattern.
 */
export function patientReferenceIlikePattern(value: string | null | undefined): string {
  return normalizePatientReferenceId(value).replace(/([\\%_])/g, "\\$1");
}

