// Phase 2C — Edit session for an opened saved case (local records).
//
// When a saved case is opened, its identifier is retained here for the
// whole edit workflow so that every subsequent save updates the SAME `cases`
// row instead of creating a new one. The session also stores a per-section
// baseline signature so unsaved changes can be detected precisely (notes only,
// case information only, or a specific view).

import type { CaseState, ViewKey } from "./case-store";
import type { CloudWorkflow } from "./cloudCases";
import { normalizePatientReferenceId } from "./patientReference";

const SESSION_KEY = "posture-assessment.cloud-edit-session.v1";

export type EditSection = "info" | "notes" | "front" | "side" | "back";

export type EditSession = {
  caseId: string;
  workflow: CloudWorkflow;
  /** Reference ID the case was opened with (uniqueness check on rename). */
  originalAssessmentId: string;
  /** Signature of each editable section at the moment of opening/last save. */
  baseline: Record<EditSection, string>;
  openedAt: string;
};

/* ------------------------------------------------------------------ */
/* Signatures                                                           */
/* ------------------------------------------------------------------ */

function hash(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i += 1) {
    h = ((h << 5) + h + value.charCodeAt(i)) | 0;
  }
  return String(h);
}

function viewSignature(state: CaseState, key: ViewKey): string {
  const view = state.views[key];
  const image = view.dataUrl ? `${view.dataUrl.length}:${hash(view.dataUrl)}` : "none";
  if (key === "back") {
    const points = (state.backClinical.savedPoints ?? [])
      .map((p) => `${p.id}:${p.x.toFixed(5)},${p.y.toFixed(5)}`)
      .join("|");
    return hash(`${image}|${points}|${state.backClinical.imageAspect}`);
  }
  const outcome = state.landmarks[key];
  const ai =
    outcome && outcome.status === "success"
      ? outcome.landmarks.map((l) => `${l.x.toFixed(5)},${l.y.toFixed(5)}`).join("|")
      : "none";
  const expert = state.expertEdits[key].saved
    ? state.expertEdits[key]
        .saved!.map((l) => `${l.x.toFixed(5)},${l.y.toFixed(5)}`)
        .join("|")
    : "none";
  return hash(`${image}#${ai}#${expert}#${view.side ?? ""}`);
}

export function sectionSignature(state: CaseState, section: EditSection): string {
  if (section === "notes") return hash(state.details.notes ?? "");
  if (section === "info") {
    return hash(
      [
        normalizePatientReferenceId(state.details.assessmentId),
        state.details.assessmentDate,
      ].join("|"),
    );
  }
  return viewSignature(state, section);
}

export function buildBaseline(state: CaseState): Record<EditSection, string> {
  return {
    info: sectionSignature(state, "info"),
    notes: sectionSignature(state, "notes"),
    front: sectionSignature(state, "front"),
    side: sectionSignature(state, "side"),
    back: sectionSignature(state, "back"),
  };
}

/* ------------------------------------------------------------------ */
/* Storage                                                              */
/* ------------------------------------------------------------------ */

export function getEditSession(): EditSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as EditSession;
    return parsed && parsed.caseId ? parsed : null;
  } catch {
    return null;
  }
}

function writeSession(session: EditSession | null) {
  if (typeof window === "undefined") return;
  try {
    if (session) {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      window.sessionStorage.removeItem(SESSION_KEY);
    }
  } catch {
    /* non-fatal */
  }
}

export function startEditSession(input: {
  caseId: string;
  workflow: CloudWorkflow;
  state: CaseState;
}): EditSession {
  const session: EditSession = {
    caseId: input.caseId,
    workflow: input.workflow,
    originalAssessmentId: input.state.details.assessmentId,
    baseline: buildBaseline(input.state),
    openedAt: new Date().toISOString(),
  };
  writeSession(session);
  return session;
}

export function clearEditSession() {
  writeSession(null);
}

/** Drops the session when it points at a case that no longer exists. */
export function clearEditSessionForCase(caseId: string) {
  const session = getEditSession();
  if (session && session.caseId === caseId) clearEditSession();
}

/** Re-baselines after a successful update so the case is no longer dirty. */
export function markEditSessionSaved(state: CaseState) {
  const session = getEditSession();
  if (!session) return;
  writeSession({
    ...session,
    originalAssessmentId: state.details.assessmentId,
    baseline: buildBaseline(state),
  });
}


/* ------------------------------------------------------------------ */
/* Dirty state                                                          */
/* ------------------------------------------------------------------ */

export type DirtyState = {
  active: boolean;
  sections: Record<EditSection, boolean>;
  any: boolean;
  /** True when only the case information / notes changed. */
  metadataOnly: boolean;
  changedViews: ViewKey[];
};

export function computeDirtyState(state: CaseState): DirtyState {
  const session = getEditSession();
  const sections: Record<EditSection, boolean> = {
    info: false,
    notes: false,
    front: false,
    side: false,
    back: false,
  };
  if (!session) {
    return {
      active: false,
      sections,
      any: false,
      metadataOnly: false,
      changedViews: [],
    };
  }
  (Object.keys(sections) as EditSection[]).forEach((section) => {
    sections[section] = sectionSignature(state, section) !== session.baseline[section];
  });
  const changedViews = (["front", "side", "back"] as ViewKey[]).filter(
    (v) => sections[v],
  );
  const any = Object.values(sections).some(Boolean);
  return {
    active: true,
    sections,
    any,
    metadataOnly: any && changedViews.length === 0,
    changedViews,
  };
}

export const UNSAVED_CHANGES_MESSAGE = "You have unsaved changes.";
export const UPDATING_MESSAGE = "Updating case…";
export const UPDATE_SUCCESS_MESSAGE = "Case updated securely.";
export const UPDATE_FAILURE_MESSAGE =
  "Case could not be updated. The previous saved version has been preserved.";
export const REPLACE_IMAGE_CONFIRM =
  "Replacing this image will remove its existing landmarks and measurements for this view.";
