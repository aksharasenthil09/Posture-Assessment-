// M1 — one shared consent rule for the whole assessment workflow.
//
// The Assessment Status checklist previously used `.some()` while the report
// and save gates used `.every()`, so the checklist could show a green
// "Consent Confirmed" while View Report stayed disabled. Every consent
// decision now goes through the helpers below.

import type { CaseState, ViewKey } from "./case-store";

export const ALL_VIEW_KEYS: ViewKey[] = ["front", "side", "back"];

/** Copy shown whenever one or more uploaded photographs still lack consent. */
export const CONSENT_ALL_VIEWS_MESSAGE =
  "Confirm consent for every uploaded photograph.";

/** Every view that currently holds an uploaded photograph. */
export function uploadedViewKeys(state: CaseState): ViewKey[] {
  return ALL_VIEW_KEYS.filter((k) => Boolean(state.views[k].dataUrl));
}

/**
 * THE consent rule: every uploaded view must have consent confirmed.
 *
 * Returns false when nothing has been uploaded yet — there is nothing to
 * consent to, so the requirement cannot be complete.
 */
export function hasConsentForAllUploadedViews(state: CaseState): boolean {
  const uploaded = uploadedViewKeys(state);
  return uploaded.length > 0 && uploaded.every((k) => state.views[k].permissionConfirmed);
}

/** Uploaded views still missing consent (used for targeted messaging). */
export function viewsMissingConsent(state: CaseState): ViewKey[] {
  return uploadedViewKeys(state).filter((k) => !state.views[k].permissionConfirmed);
}
