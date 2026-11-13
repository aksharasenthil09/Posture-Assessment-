import { useCase } from "@/lib/case-store";
import { getEditSession } from "@/lib/cloudEditSession";
import { usePatientRefCheck, type RefCheckStatus } from "@/lib/patientRefCheck";

/**
 * Live status of the Study Case ID currently held in shared case state.
 * When a cloud case is open for editing, its own id is excluded so the case's
 * existing reference is never reported as a duplicate.
 */
export function usePatientRefStatus(): RefCheckStatus {
  const { state } = useCase();
  const session = typeof window === "undefined" ? null : getEditSession();
  return usePatientRefCheck(state.details.assessmentId, session?.caseId ?? null);
}

/** True when continuation must be blocked because the ID is taken. */
export function useRefBlocked(): boolean {
  return usePatientRefStatus() === "duplicate";
}
