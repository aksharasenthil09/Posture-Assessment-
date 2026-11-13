// Shared copy + helpers for the mandatory Study Case ID and Patient
// Consent checks enforced across the Automatic (Front/Side) and Clinical
// Back-View workflows. Presentation-only: no measurement or persistence logic.

import { toast } from "sonner";

export const REF_REQUIRED_MESSAGE = "Study Case ID is required.";
export const CONSENT_REQUIRED_MESSAGE =
  "Please confirm that patient consent has been obtained.";
export const INCOMPLETE_MESSAGE =
  "Please complete all required assessment information before continuing.";

/** Small, non-intrusive warning shown when a blocked action is clicked. */
export function warnIncompleteAssessmentInfo() {
  toast.warning(INCOMPLETE_MESSAGE, { id: "assessment-info-required" });
}

/** Red-border classes applied to an invalid field. */
export const invalidFieldCls = "border-destructive focus:border-destructive focus:ring-destructive/20";
