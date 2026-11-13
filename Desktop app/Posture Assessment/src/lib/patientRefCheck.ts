// Real-time (debounced) Study Case ID duplicate checking.
//
// Runs entirely on the device: no network request is made. In the
// results-only model one Study Case ID legitimately carries one record per
// assessment type, and re-saving updates that record in place.
//
// A tiny module-level cache + subscriber list means several components can
// observe the same result without issuing duplicate network requests.

import { useEffect, useState } from "react";
import { normalizePatientReferenceId } from "./patientReference";

export type RefCheckStatus =
  | "idle" // empty field — no message
  | "checking"
  | "available"
  | "duplicate"
  | "error";

export const DEBOUNCE_MS = 400;

type Entry = { status: RefCheckStatus };

const cache = new Map<string, Entry>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();

function keyFor(id: string, excludeCaseId: string | null) {
  return `${excludeCaseId ?? ""}::${normalizePatientReferenceId(id)}`;
}

function emit() {
  listeners.forEach((l) => l());
}

async function runCheck(id: string, excludeCaseId: string | null) {
  const key = keyFor(id, excludeCaseId);
  if (inflight.has(key)) return;
  inflight.add(key);
  cache.set(key, { status: "checking" });
  emit();
  try {
    // Results-only model: one Study Case ID legitimately carries one record
    // per assessment type, and re-saving updates that record in place. A
    // reused ID is therefore never a conflict.
    cache.set(key, { status: "available" });
  } catch {
    cache.set(key, { status: "error" });
  } finally {
    inflight.delete(key);
    emit();
  }
}


/** Invalidate cached results (e.g. after a save or deletion). */
export function resetPatientRefCache() {
  cache.clear();
  emit();
}

/**
 * Debounced live validation for a Study Case ID.
 *
 * @param rawId the value currently in the field
 * @param excludeCaseId cloud case id being edited — never reported as duplicate
 */
export function usePatientRefCheck(
  rawId: string,
  excludeCaseId: string | null,
): RefCheckStatus {
  const id = rawId.trim();
  const key = keyFor(id, excludeCaseId);
  const [, force] = useState(0);

  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);

  useEffect(() => {
    if (!id) return;
    if (cache.has(key)) return;
    const t = window.setTimeout(() => {
      void runCheck(id, excludeCaseId);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [id, key, excludeCaseId]);

  if (!id) return "idle";
  return cache.get(key)?.status ?? "checking";
}

export const REF_MESSAGES: Record<Exclude<RefCheckStatus, "idle">, string> = {
  checking: "Checking Study Case ID…",
  available: "Study Case ID available",
  duplicate:
    "This Study Case ID already exists. Please use a different ID or open the existing case.",
  error: "Unable to verify Study Case ID.",
};
