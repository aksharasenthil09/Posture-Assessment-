import { createContext, useContext, useState, useEffect, useCallback, useMemo, type ReactNode } from "react";
import type { PoseDetectionOutcome, PoseLandmark } from "./poseLandmarker";
import { purgeLegacyCaseStorage } from "./browserStorageHygiene";
import {
  emptyBackValidation,
  type BackValidationState,
} from "./backValidation";
import { clearCloudCaseRegistry } from "./cloudCases";
import { clearPendingValidation } from "./pendingValidation";
import {
  getAssessmentSessionId,
  startNewAssessmentSession,
} from "./assessmentSession";
import { clearEditSession } from "./cloudEditSession";

import type { BackProtocolKey, ClinicalPoint } from "./backProtocols";
import type { SideOrientationCheck } from "./sideOrientation";

export type ExpertEdit = {
  /** Committed manual set — shown on the assessment card. */
  saved: PoseLandmark[] | null;
  /** Indices modified in the saved set (vs AI baseline). */
  savedIndices: number[];
  /** ISO timestamp of the last commit (null if never saved). */
  savedAt: string | null;
  /** Working copy — only exists while the workspace is in Expert Edit Mode. */
  draft: PoseLandmark[] | null;
  /** Indices modified in the draft (vs AI baseline). */
  draftIndices: number[];
  /** ISO timestamp of the most recent draft edit. */
  lastEditedAt: string | null;
};

export type ViewKey = "front" | "back" | "side";

export type SideOption = "left" | "right";

export type ReviewStatusPhase =
  | "not_analysed"
  | "detection_complete"
  | "reviewed"
  | "needs_correction";

export type ReviewMark = "correct" | "minor" | "incorrect" | "unable" | null;

export type LandmarkReviewData = {
  overall: ReviewMark;
  comment: string;
  perRegion: Record<string, { status: ReviewMark; comment: string }>;
  /** ISO timestamp of the physiotherapist's view-level validation, if any. */
  validatedAt?: string | null;
};

export type OverlayPrefs = {
  points: boolean;
  skeleton: boolean;
  names: boolean;
  numbers: boolean;
  lowConfidence: boolean;
  shoulderTilt: boolean;
  pelvicTilt: boolean;
  trunkShift: boolean;
  headTilt: boolean;
  shoulderPelvisAlignment: boolean;
  forwardHeadAlignment: boolean;
  torsoInclination: boolean;
};



export type ViewData = {
  dataUrl: string | null;
  fileName: string;
  permissionConfirmed: boolean;
  /** ISO timestamp of when permission was confirmed for this photograph. */
  permissionConfirmedAt: string | null;
  reviewNotes: string;
  /** Only meaningful for the "side" view. */
  side: SideOption | null;
};

export type CaseDetails = {
  assessmentId: string;
  /** Optional clinician-entered initials or short clinic reference (max 10 chars). */
  assessmentDate: string;
  notes: string;
};

export type MeasurementDirectionMark = "correct" | "incorrect" | "unable" | null;
export type MeasurementAgreementMark =
  | "agree"
  | "partial"
  | "disagree"
  | "unable"
  | null;

export type ShoulderTiltValidation = {
  directionAccuracy: MeasurementDirectionMark;
  measurementAgreement: MeasurementAgreementMark;
  referenceValue: string;
  referenceMethod: string;
  comments: string;
};

export type PelvicTiltValidation = {
  directionAccuracy: MeasurementDirectionMark;
  measurementAgreement: MeasurementAgreementMark;
  referenceValue: string;
  referenceMethod: string;
  comments: string;
};

export type TrunkShiftValidation = {
  directionAccuracy: MeasurementDirectionMark;
  measurementAgreement: MeasurementAgreementMark;
  referenceValue: string;
  referenceUnit: string;
  referenceMethod: string;
  comments: string;
};

export type HeadTiltValidation = {
  directionAccuracy: MeasurementDirectionMark;
  measurementAgreement: MeasurementAgreementMark;
  referenceValue: string;
  referenceMethod: string;
  comments: string;
};

export type ShoulderPelvisAlignmentValidation = {
  measurementAgreement: MeasurementAgreementMark;
  referenceValue: string;
  referenceMethod: string;
  comments: string;
};

export type MeasurementValidations = {
  shoulderTilt: ShoulderTiltValidation;
  pelvicTilt: PelvicTiltValidation;
  trunkShift: TrunkShiftValidation;
  headTilt: HeadTiltValidation;
  shoulderPelvisAlignment: ShoulderPelvisAlignmentValidation;
};



/**
 * Clinical Back-View Measurement — clinician-guided, coordinate-based module.
 * Completely independent from the MediaPipe-assisted pipeline.
 */
export type BackClinicalState = {
  /** Unique id of the back-view photograph these landmarks belong to. */
  imageId: string | null;
  protocol: BackProtocolKey | null;
  /** Working set placed in the measurement workspace. */
  draftPoints: ClinicalPoint[];
  /** Committed clinician-selected landmarks. */
  savedPoints: ClinicalPoint[] | null;
  savedAt: string | null;
  /** naturalWidth / naturalHeight of the photograph at save time. */
  imageAspect: number;
};

export type CaseState = {
  details: CaseDetails;
  views: Record<ViewKey, ViewData>;
  confirmed: boolean;
  landmarks: Record<ViewKey, PoseDetectionOutcome | null>;
  reviewStatus: Record<ViewKey, ReviewStatusPhase>;
  reviews: Record<ViewKey, LandmarkReviewData>;
  overlayPrefs: Record<ViewKey, OverlayPrefs>;
  expertEdits: Record<ViewKey, ExpertEdit>;
  measurementValidations: Record<ViewKey, MeasurementValidations>;
  backClinical: BackClinicalState;
  /** Optional case-level physiotherapist validation of the back-view assessment. */
  backValidation: BackValidationState;
  /**
   * Automatic side-view orientation consistency check for the current side
   * photograph. Null until the image has been analysed.
   */
  sideOrientation: SideOrientationCheck | null;
};



export const viewLabels: Record<ViewKey, string> = {
  front: "Front View Assessment",
  back: "Clinical Back-View Measurement",
  side: "Side View Assessment",
};

export const viewShortLabels: Record<ViewKey, string> = {
  front: "Front View",
  back: "Back View",
  side: "Side View",
};

export const measurementsForView: Record<ViewKey, string[]> = {
  front: [
    "Head Tilt",
    "Shoulder Tilt",
    "Pelvic Tilt",
    "Trunk Shift",
    "Shoulder–Pelvis Alignment",
  ],
  back: [
    "Head Tilt",
    "Shoulder Tilt",
    "Pelvic Tilt",
    "Trunk Shift",
    "Shoulder–Pelvis Alignment",
  ],
  side: ["Forward Head Alignment", "Torso Inclination"],
};

export const planeInfo: Record<ViewKey, string> = {
  front: "This view supports coronal-plane posture measurements.",
  back: "This view supports coronal-plane posture measurements.",
  side: "This view supports sagittal-plane posture measurements.",
};

function emptyView(): ViewData {
  return {
    dataUrl: null,
    fileName: "",
    permissionConfirmed: false,
    permissionConfirmedAt: null,
    reviewNotes: "",
    side: null,
  };
}

function emptyReview(): LandmarkReviewData {
  return { overall: null, comment: "", perRegion: {}, validatedAt: null };
}

function defaultOverlayPrefs(): OverlayPrefs {
  return {
    points: true,
    skeleton: true,
    names: false,
    numbers: false,
    lowConfidence: true,
    shoulderTilt: true,
    pelvicTilt: true,
    trunkShift: true,
    headTilt: true,
    shoulderPelvisAlignment: false,
    forwardHeadAlignment: true,
    torsoInclination: true,
  };
}



function emptyExpertEdit(): ExpertEdit {
  return {
    saved: null,
    savedIndices: [],
    savedAt: null,
    draft: null,
    draftIndices: [],
    lastEditedAt: null,
  };
}

function emptyShoulderTiltValidation(): ShoulderTiltValidation {
  return {
    directionAccuracy: null,
    measurementAgreement: null,
    referenceValue: "",
    referenceMethod: "",
    comments: "",
  };
}

function emptyPelvicTiltValidation(): PelvicTiltValidation {
  return {
    directionAccuracy: null,
    measurementAgreement: null,
    referenceValue: "",
    referenceMethod: "",
    comments: "",
  };
}

function emptyTrunkShiftValidation(): TrunkShiftValidation {
  return {
    directionAccuracy: null,
    measurementAgreement: null,
    referenceValue: "",
    referenceUnit: "",
    referenceMethod: "",
    comments: "",
  };
}

function emptyHeadTiltValidation(): HeadTiltValidation {
  return {
    directionAccuracy: null,
    measurementAgreement: null,
    referenceValue: "",
    referenceMethod: "",
    comments: "",
  };
}

function emptyShoulderPelvisAlignmentValidation(): ShoulderPelvisAlignmentValidation {
  return {
    measurementAgreement: null,
    referenceValue: "",
    referenceMethod: "",
    comments: "",
  };
}

function emptyBackClinical(imageId: string | null = null): BackClinicalState {
  return {
    imageId,
    protocol: null,
    draftPoints: [],
    savedPoints: null,
    savedAt: null,
    imageAspect: 1,
  };
}

function emptyMeasurementValidations(): MeasurementValidations {
  return {
    shoulderTilt: emptyShoulderTiltValidation(),
    pelvicTilt: emptyPelvicTiltValidation(),
    trunkShift: emptyTrunkShiftValidation(),
    headTilt: emptyHeadTiltValidation(),
    shoulderPelvisAlignment: emptyShoulderPelvisAlignmentValidation(),
  };
}



const initialState: CaseState = {
  details: { assessmentId: "", assessmentDate: "", notes: "" },
  views: { front: emptyView(), back: emptyView(), side: emptyView() },
  confirmed: false,
  landmarks: { front: null, back: null, side: null },
  reviewStatus: {
    front: "not_analysed",
    back: "not_analysed",
    side: "not_analysed",
  },
  reviews: { front: emptyReview(), back: emptyReview(), side: emptyReview() },
  overlayPrefs: {
    front: defaultOverlayPrefs(),
    back: defaultOverlayPrefs(),
    side: defaultOverlayPrefs(),
  },
  expertEdits: {
    front: emptyExpertEdit(),
    back: emptyExpertEdit(),
    side: emptyExpertEdit(),
  },
  measurementValidations: {
    front: emptyMeasurementValidations(),
    back: emptyMeasurementValidations(),
    side: emptyMeasurementValidations(),
  },
  backClinical: emptyBackClinical(),
  backValidation: emptyBackValidation(),
  sideOrientation: null,
};


type Ctx = {
  state: CaseState;
  setDetails: (patch: Partial<CaseDetails>) => void;
  updateView: (key: ViewKey, patch: Partial<ViewData>) => void;
  removeView: (key: ViewKey) => void;
  setConfirmed: (v: boolean) => void;
  setLandmarks: (key: ViewKey, result: PoseDetectionOutcome | null) => void;
  setSideOrientationCheck: (check: SideOrientationCheck | null) => void;
  /** Records that the clinician deliberately kept a mismatched selection. */
  confirmSideOrientation: () => void;
  setReviewStatus: (key: ViewKey, phase: ReviewStatusPhase) => void;
  setReview: (key: ViewKey, patch: Partial<LandmarkReviewData>) => void;
  setOverlayPrefs: (key: ViewKey, patch: Partial<OverlayPrefs>) => void;
  /** Initialise a working draft from saved (if any) or AI baseline. */
  beginExpertDraft: (key: ViewKey) => void;
  /** Update a landmark position in the draft (normalised 0..1). */
  editDraftLandmark: (key: ViewKey, index: number, coords: { x: number; y: number }) => void;
  /** Revert one landmark in the draft to the AI baseline. */
  restoreDraftLandmark: (key: ViewKey, index: number) => void;
  /** Reset the entire draft to the AI baseline (empty edit list). */
  restoreAllDraft: (key: ViewKey) => void;
  /** Throw away the working draft without committing. */
  discardExpertDraft: (key: ViewKey) => void;
  /** Commit the draft into the saved manual set (shown on the card). */
  commitExpertDraft: (key: ViewKey) => void;
  /** Clear any saved manual set, reverting the card to AI landmarks. */
  /** Clear any saved manual set, reverting the card to AI landmarks. */
  clearSavedExpert: (key: ViewKey) => void;
  /** Update the physiotherapist validation for the Shoulder Tilt measurement. */
  setShoulderTiltValidation: (
    key: ViewKey,
    patch: Partial<ShoulderTiltValidation>,
  ) => void;
  /** Update the physiotherapist validation for the Pelvic Tilt measurement. */
  setPelvicTiltValidation: (
    key: ViewKey,
    patch: Partial<PelvicTiltValidation>,
  ) => void;
  /** Update the physiotherapist validation for the Trunk Shift measurement. */
  setTrunkShiftValidation: (
    key: ViewKey,
    patch: Partial<TrunkShiftValidation>,
  ) => void;
  /** Update the physiotherapist validation for the Head Tilt measurement. */
  setHeadTiltValidation: (
    key: ViewKey,
    patch: Partial<HeadTiltValidation>,
  ) => void;
  /** Update the physiotherapist validation for the Shoulder–Pelvis Alignment measurement. */
  setShoulderPelvisAlignmentValidation: (
    key: ViewKey,
    patch: Partial<ShoulderPelvisAlignmentValidation>,
  ) => void;
  /** Select the clinical back-view measurement protocol. */
  setBackProtocol: (protocol: BackProtocolKey | null) => void;
  /** Restore a previously saved clinical back-view landmark record. */
  restoreBackClinical: (record: {
    imageId?: string | null;
    protocol: BackProtocolKey | null;
    savedPoints: ClinicalPoint[];
    savedAt: string;
    imageAspect: number;
  }) => void;
  /** Append a clinician-selected point to the working set. */
  addBackPoint: (
    point: Omit<ClinicalPoint, "order" | "createdAt" | "updatedAt" | "saved">,
  ) => void;
  /** Move an already-placed clinician-selected point. */
  moveBackPoint: (id: string, coords: { x: number; y: number }) => void;
  /** Delete a specific clinician-selected point. */
  deleteBackPoint: (id: string) => void;
  /** Remove the most recently placed point. */
  undoBackPoint: () => void;
  /** Clear every placed point in the working set. */
  resetBackPoints: () => void;
  /** Clear the working set and any saved landmarks, keeping the protocol. */
  restartBackProtocol: () => void;
  /** Commit the working set as the saved clinician-selected landmarks. */
  saveBackPoints: (imageAspect: number) => void;
  /** Update the case-level back-view physiotherapist validation. */
  setBackValidation: (patch: Partial<BackValidationState>) => void;
  /** Replace the entire in-memory case (used when opening a saved cloud case). */
  hydrateCase: (next: CaseState) => void;

  reset: () => void;
  /** Full reset used by every "Start New Assessment" entry point. */
  startNewAssessment: () => void;
  /**
   * Results-only privacy action: drops every in-memory photograph (data URLs,
   * object URLs, decoded pixels) once results have been saved.
   */
  clearAssessmentImages: () => void;
  /**
   * Clears the entire active Clinical Back-View assessment from memory
   * (photograph, landmarks, measurements, overlays, validation, comments).
   * Anonymous records already saved to the cloud are untouched.
   */
  finishBackAssessment: () => void;
  /** Changes on every reset; use as a React key to remount workflow UI. */
  assessmentSessionId: string;

};




const CaseContext = createContext<Ctx | null>(null);


function todayIsoDate(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/**
 * Transient, assessment-scoped sessionStorage keys. Authentication and
 * Authentication state lives in memory only and is never touched here.
 */
const TRANSIENT_SESSION_KEYS = [
  "posture-assessment.cloud-edit-session.v1",
  "posture-assessment.cloud-case-registry.v1",
  "backLandmarksJustSaved",
  "backPrintOnOpen",
  "backCoordsPanelOpen",
];

function clearTransientAssessmentStorage() {
  if (typeof window === "undefined") return;
  try {
    TRANSIENT_SESSION_KEYS.forEach((k) => window.sessionStorage.removeItem(k));
    // Any other assessment-scoped key, never authentication state.
    Object.keys(window.sessionStorage)
      .filter((k) => k.startsWith("posture-assessment.") && !k.startsWith("sb-"))
      .forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    /* non-fatal */
  }
}

export function CaseProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CaseState>(initialState);
  // Shared with the pending-validation store, so validation recorded here can
  // only ever be flushed for this exact assessment (M2).
  const [assessmentSessionId, setAssessmentSessionId] = useState<string>(() =>
    getAssessmentSessionId(),
  );

  // C3 — one-time (idempotent) removal of legacy localStorage case records.
  useEffect(() => {
    purgeLegacyCaseStorage();
  }, []);



  const setDetails = useCallback((patch: Partial<CaseDetails>) => {
    setState((s) => ({ ...s, details: { ...s.details, ...patch } }));
  }, []);

  const updateView = useCallback((key: ViewKey, patch: Partial<ViewData>) => {
    setState((s) => {
      const dataUrlChanged =
        "dataUrl" in patch && patch.dataUrl !== s.views[key].dataUrl;
      const mergedView: ViewData = {
        ...s.views[key],
        ...patch,
      };
      if ("permissionConfirmed" in patch) {
        mergedView.permissionConfirmedAt = patch.permissionConfirmed
          ? new Date().toISOString()
          : null;
      }
      if (dataUrlChanged) {
        mergedView.permissionConfirmed = patch.permissionConfirmed ?? false;
        mergedView.permissionConfirmedAt = null;
        // Replacing (or clearing) a photograph must release the previous
        // object URL so no decoded pixel data survives in memory.
        const previousUrl = s.views[key].dataUrl;
        if (previousUrl && previousUrl.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(previousUrl);
          } catch {
            /* non-fatal */
          }
        }
      }
      const sideChanged =
        key === "side" && "side" in patch && patch.side !== s.views[key].side;
      return {
        ...s,
        views: { ...s.views, [key]: mergedView },
        // A new side photograph always invalidates the previous inferred
        // orientation; changing the selection clears any manual confirmation.
        sideOrientation:
          key === "side" && dataUrlChanged
            ? null
            : sideChanged && s.sideOrientation
              ? { ...s.sideOrientation, manuallyConfirmed: false, confirmedAt: null }
              : s.sideOrientation,
        landmarks: dataUrlChanged ? { ...s.landmarks, [key]: null } : s.landmarks,
        reviewStatus: dataUrlChanged
          ? { ...s.reviewStatus, [key]: "not_analysed" }
          : s.reviewStatus,
        reviews: dataUrlChanged
          ? { ...s.reviews, [key]: emptyReview() }
          : s.reviews,
        expertEdits: dataUrlChanged
          ? { ...s.expertEdits, [key]: emptyExpertEdit() }
          : s.expertEdits,
        measurementValidations: dataUrlChanged
          ? { ...s.measurementValidations, [key]: emptyMeasurementValidations() }
          : s.measurementValidations,
        backClinical: (() => {
          if (!(dataUrlChanged && key === "back")) return s.backClinical;
          const nextImageId = patch.dataUrl
            ? `img_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
            : null;
          if (import.meta.env.DEV) {
            console.info("[back-clinical] new image — resetting state", {
              previousImageId: s.backClinical.imageId,
              newImageId: nextImageId,
              resetTriggered: true,
              landmarkCountBeforeReset: s.backClinical.draftPoints.length,
              landmarkCountAfterReset: 0,
            });
          }
          return { ...emptyBackClinical(nextImageId), protocol: s.backClinical.protocol };
        })(),
        // A replaced back photograph invalidates the previous back-view
        // validation response and comments held in memory.
        backValidation:
          dataUrlChanged && key === "back" ? emptyBackValidation() : s.backValidation,
      };
    });
  }, []);


  const removeView = useCallback((key: ViewKey) => {
    setState((s) => ({
      ...s,
      views: { ...s.views, [key]: emptyView() },
      sideOrientation: key === "side" ? null : s.sideOrientation,
      landmarks: { ...s.landmarks, [key]: null },
      reviewStatus: { ...s.reviewStatus, [key]: "not_analysed" },
      reviews: { ...s.reviews, [key]: emptyReview() },
      expertEdits: { ...s.expertEdits, [key]: emptyExpertEdit() },
      measurementValidations: {
        ...s.measurementValidations,
        [key]: emptyMeasurementValidations(),
      },
      backClinical: key === "back" ? emptyBackClinical() : s.backClinical,
    }));
  }, []);


  const setConfirmed = useCallback((v: boolean) => {
    setState((s) => ({ ...s, confirmed: v }));
  }, []);

  const setLandmarks = useCallback(
    (key: ViewKey, result: PoseDetectionOutcome | null) => {
      setState((s) => {
        const cur = s.reviewStatus[key];
        let nextStatus = cur;
        if (result?.status === "success") {
          if (cur !== "reviewed" && cur !== "needs_correction") {
            nextStatus = "detection_complete";
          }
        } else if (result === null) {
          nextStatus = "not_analysed";
        }
        return {
          ...s,
          // Re-detection never reuses the previous image's inferred orientation.
          sideOrientation: key === "side" ? null : s.sideOrientation,
          landmarks: { ...s.landmarks, [key]: result },
          reviewStatus: { ...s.reviewStatus, [key]: nextStatus },
          // Any change to AI landmarks invalidates the expert edits.
          expertEdits: { ...s.expertEdits, [key]: emptyExpertEdit() },
        };
      });
    },
    [],
  );

  const setSideOrientationCheck = useCallback(
    (check: SideOrientationCheck | null) => {
      setState((s) => ({ ...s, sideOrientation: check }));
    },
    [],
  );

  const confirmSideOrientation = useCallback(() => {
    setState((s) =>
      s.sideOrientation
        ? {
            ...s,
            sideOrientation: {
              ...s.sideOrientation,
              manuallyConfirmed: true,
              confirmedAt: new Date().toISOString(),
            },
          }
        : s,
    );
  }, []);

  const beginExpertDraft = useCallback((key: ViewKey) => {
    setState((s) => {
      const outcome = s.landmarks[key];
      if (!outcome || outcome.status !== "success") return s;
      const cur = s.expertEdits[key];
      const source = cur.saved ?? outcome.landmarks;
      const draft = source.map((l) => ({ ...l }));
      return {
        ...s,
        expertEdits: {
          ...s.expertEdits,
          [key]: {
            ...cur,
            draft,
            draftIndices: [...cur.savedIndices],
          },
        },
      };
    });
  }, []);

  const editDraftLandmark = useCallback(
    (key: ViewKey, index: number, coords: { x: number; y: number }) => {
      setState((s) => {
        const outcome = s.landmarks[key];
        if (!outcome || outcome.status !== "success") return s;
        const cur = s.expertEdits[key];
        if (!cur.draft) return s;
        const nextDraft = cur.draft.map((l, i) =>
          i === index ? { ...l, x: coords.x, y: coords.y } : l,
        );
        const indices = cur.draftIndices.includes(index)
          ? cur.draftIndices
          : [...cur.draftIndices, index].sort((a, b) => a - b);
        return {
          ...s,
          expertEdits: {
            ...s.expertEdits,
            [key]: {
              ...cur,
              draft: nextDraft,
              draftIndices: indices,
              lastEditedAt: new Date().toISOString(),
            },
          },
        };
      });
    },
    [],
  );

  const restoreDraftLandmark = useCallback((key: ViewKey, index: number) => {
    setState((s) => {
      const outcome = s.landmarks[key];
      if (!outcome || outcome.status !== "success") return s;
      const cur = s.expertEdits[key];
      if (!cur.draft) return s;
      const ai = outcome.landmarks;
      const nextDraft = cur.draft.map((l, i) => (i === index ? { ...ai[i] } : l));
      const remaining = cur.draftIndices.filter((i) => i !== index);
      return {
        ...s,
        expertEdits: {
          ...s.expertEdits,
          [key]: {
            ...cur,
            draft: nextDraft,
            draftIndices: remaining,
            lastEditedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const restoreAllDraft = useCallback((key: ViewKey) => {
    setState((s) => {
      const outcome = s.landmarks[key];
      if (!outcome || outcome.status !== "success") return s;
      const cur = s.expertEdits[key];
      if (!cur.draft) return s;
      const ai = outcome.landmarks;
      return {
        ...s,
        expertEdits: {
          ...s.expertEdits,
          [key]: {
            ...cur,
            draft: ai.map((l) => ({ ...l })),
            draftIndices: [],
            lastEditedAt: new Date().toISOString(),
          },
        },
      };
    });
  }, []);

  const discardExpertDraft = useCallback((key: ViewKey) => {
    setState((s) => ({
      ...s,
      expertEdits: {
        ...s.expertEdits,
        [key]: { ...s.expertEdits[key], draft: null, draftIndices: [] },
      },
    }));
  }, []);

  const commitExpertDraft = useCallback((key: ViewKey) => {
    setState((s) => {
      const cur = s.expertEdits[key];
      if (!cur.draft) return s;
      return {
        ...s,
        expertEdits: {
          ...s.expertEdits,
          [key]: {
            ...cur,
            saved: cur.draft.map((l) => ({ ...l })),
            savedIndices: [...cur.draftIndices],
            savedAt: new Date().toISOString(),
            draft: null,
            draftIndices: [],
          },
        },
      };
    });
  }, []);

  const clearSavedExpert = useCallback((key: ViewKey) => {
    setState((s) => ({
      ...s,
      expertEdits: {
        ...s.expertEdits,
        [key]: {
          ...s.expertEdits[key],
          saved: null,
          savedIndices: [],
          savedAt: null,
        },
      },
    }));
  }, []);

  const setReviewStatus = useCallback(
    (key: ViewKey, phase: ReviewStatusPhase) => {
      setState((s) => ({ ...s, reviewStatus: { ...s.reviewStatus, [key]: phase } }));
    },
    [],
  );

  const setReview = useCallback(
    (key: ViewKey, patch: Partial<LandmarkReviewData>) => {
      setState((s) => ({
        ...s,
        reviews: { ...s.reviews, [key]: { ...s.reviews[key], ...patch } },
      }));
    },
    [],
  );

  const setOverlayPrefs = useCallback(
    (key: ViewKey, patch: Partial<OverlayPrefs>) => {
      setState((s) => ({
        ...s,
        overlayPrefs: {
          ...s.overlayPrefs,
          [key]: { ...s.overlayPrefs[key], ...patch },
        },
      }));
    },
    [],
  );

  const setShoulderTiltValidation = useCallback(
    (key: ViewKey, patch: Partial<ShoulderTiltValidation>) => {
      setState((s) => ({
        ...s,
        measurementValidations: {
          ...s.measurementValidations,
          [key]: {
            ...s.measurementValidations[key],
            shoulderTilt: {
              ...s.measurementValidations[key].shoulderTilt,
              ...patch,
            },
          },
        },
      }));
    },
    [],
  );

  const setPelvicTiltValidation = useCallback(
    (key: ViewKey, patch: Partial<PelvicTiltValidation>) => {
      setState((s) => ({
        ...s,
        measurementValidations: {
          ...s.measurementValidations,
          [key]: {
            ...s.measurementValidations[key],
            pelvicTilt: {
              ...s.measurementValidations[key].pelvicTilt,
              ...patch,
            },
          },
        },
      }));
    },
    [],
  );

  const setTrunkShiftValidation = useCallback(
    (key: ViewKey, patch: Partial<TrunkShiftValidation>) => {
      setState((s) => ({
        ...s,
        measurementValidations: {
          ...s.measurementValidations,
          [key]: {
            ...s.measurementValidations[key],
            trunkShift: {
              ...s.measurementValidations[key].trunkShift,
              ...patch,
            },
          },
        },
      }));
    },
    [],
  );

  const setHeadTiltValidation = useCallback(
    (key: ViewKey, patch: Partial<HeadTiltValidation>) => {
      setState((s) => ({
        ...s,
        measurementValidations: {
          ...s.measurementValidations,
          [key]: {
            ...s.measurementValidations[key],
            headTilt: {
              ...s.measurementValidations[key].headTilt,
              ...patch,
            },
          },
        },
      }));
    },
    [],
  );

  const setShoulderPelvisAlignmentValidation = useCallback(
    (key: ViewKey, patch: Partial<ShoulderPelvisAlignmentValidation>) => {
      setState((s) => ({
        ...s,
        measurementValidations: {
          ...s.measurementValidations,
          [key]: {
            ...s.measurementValidations[key],
            shoulderPelvisAlignment: {
              ...s.measurementValidations[key].shoulderPelvisAlignment,
              ...patch,
            },
          },
        },
      }));
    },
    [],
  );

  const setBackProtocol = useCallback((protocol: BackProtocolKey | null) => {
    setState((s) => ({
      ...s,
      backClinical: {
        ...s.backClinical,
        protocol,
        draftPoints: [],
        savedPoints: null,
        savedAt: null,
      },
    }));
  }, []);

  const addBackPoint = useCallback(
    (point: Omit<ClinicalPoint, "order" | "createdAt" | "updatedAt" | "saved">) => {
      setState((s) => {
        const now = new Date().toISOString();
        return {
          ...s,
          backClinical: {
            ...s.backClinical,
            draftPoints: [
              ...s.backClinical.draftPoints,
              {
                ...point,
                order: s.backClinical.draftPoints.length + 1,
                createdAt: now,
                updatedAt: now,
                saved: false,
              },
            ],
          },
        };
      });
    },
    [],
  );

  const moveBackPoint = useCallback(
    (id: string, coords: { x: number; y: number }) => {
      setState((s) => ({
        ...s,
        backClinical: {
          ...s.backClinical,
          draftPoints: s.backClinical.draftPoints.map((p) =>
            p.id === id
              ? {
                  ...p,
                  x: coords.x,
                  y: coords.y,
                  saved: false,
                  updatedAt: new Date().toISOString(),
                }
              : p,
          ),
        },
      }));
    },
    [],
  );

  const deleteBackPoint = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      backClinical: {
        ...s.backClinical,
        draftPoints: s.backClinical.draftPoints
          .filter((p) => p.id !== id)
          .map((p, i) => ({ ...p, order: i + 1 })),
      },
    }));
  }, []);

  const undoBackPoint = useCallback(() => {
    setState((s) => ({
      ...s,
      backClinical: {
        ...s.backClinical,
        draftPoints: s.backClinical.draftPoints.slice(0, -1),
      },
    }));
  }, []);

  const resetBackPoints = useCallback(() => {
    setState((s) => ({
      ...s,
      backClinical: { ...s.backClinical, draftPoints: [] },
    }));
  }, []);

  const restartBackProtocol = useCallback(() => {
    setState((s) => ({
      ...s,
      backClinical: {
        ...s.backClinical,
        draftPoints: [],
        savedPoints: null,
        savedAt: null,
      },
    }));
  }, []);

  const restoreBackClinical = useCallback(
    (record: {
      imageId?: string | null;
      protocol: BackProtocolKey | null;
      savedPoints: ClinicalPoint[];
      savedAt: string;
      imageAspect: number;
    }) => {
      setState((s) => ({
        ...s,
        backClinical: {
          imageId: record.imageId ?? s.backClinical.imageId,
          protocol: record.protocol ?? s.backClinical.protocol,
          draftPoints: record.savedPoints.map((p) => ({ ...p, saved: true })),
          savedPoints: record.savedPoints.map((p) => ({ ...p, saved: true })),
          savedAt: record.savedAt,
          imageAspect: record.imageAspect,
        },
      }));
    },
    [],
  );

  const saveBackPoints = useCallback((imageAspect: number) => {

    setState((s) => {
      const now = new Date().toISOString();
      const saved = s.backClinical.draftPoints.map((p) => ({
        ...p,
        saved: true,
        updatedAt: p.saved ? p.updatedAt : now,
      }));
      return {
        ...s,
        backClinical: {
          ...s.backClinical,
          draftPoints: saved,
          savedPoints: saved.map((p) => ({ ...p })),
          savedAt: now,
          imageAspect,
        },
      };
    });
  }, []);


  const setBackValidation = useCallback((patch: Partial<BackValidationState>) => {
    setState((s) => ({ ...s, backValidation: { ...s.backValidation, ...patch } }));
  }, []);

  const hydrateCase = useCallback((next: CaseState) => {
    // Replaces the whole in-memory case (used when opening a cloud case).
    purgeLegacyCaseStorage();
    setState(next);
  }, []);

  /**
   * The single full-reset entry point. Replaces the whole active case with a
   * pristine `createEmptyCaseState()`, clears the cloud edit session, the
   * reference-ID → UUID registry and transient assessment storage, and issues
   * a fresh session id so workflow components remount.
   */
  const startNewAssessment = useCallback(() => {
    clearCloudCaseRegistry();
    clearEditSession();
    // Drop only the abandoned assessment's pending validation, then bind the
    // fresh assessment to a brand-new session id.
    clearPendingValidation();
    purgeLegacyCaseStorage();
    clearTransientAssessmentStorage();
    const fresh = createEmptyCaseState();
    fresh.details.assessmentDate = todayIsoDate();
    setState((s) => {
      // Release every photograph object URL from the abandoned assessment.
      (["front", "side", "back"] as ViewKey[]).forEach((key) => {
        const url = s.views[key].dataUrl;
        if (url && url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            /* non-fatal */
          }
        }
      });
      return fresh;
    });
    setAssessmentSessionId(startNewAssessmentSession());
  }, []);


  /**
   * "Finish & Clear Assessment". Releases every photograph held in memory and
   * purges all landmark data — MediaPipe (AI) landmark sets, expert draft and
   * saved corrections, and Clinical Back-View clicked/saved points — together
   * with the geometry derived from them. Only the anonymous saved record and
   * any PDF the clinician already downloaded survive.
   */
  const clearAssessmentImages = useCallback(() => {
    setState((s) => {
      (["front", "side", "back"] as ViewKey[]).forEach((key) => {
        const url = s.views[key].dataUrl;
        if (url && url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(url);
          } catch {
            /* non-fatal */
          }
        }
      });
      return {
        ...s,
        views: {
          front: { ...s.views.front, dataUrl: null },
          side: { ...s.views.side, dataUrl: null },
          back: { ...s.views.back, dataUrl: null },
        },
        landmarks: { front: null, side: null, back: null },
        expertEdits: {
          front: emptyExpertEdit(),
          side: emptyExpertEdit(),
          back: emptyExpertEdit(),
        },
        backClinical: emptyBackClinical(),
      };
    });
  }, []);


  /**
   * "Finish Assessment" for the Clinical Back-View module. Releases the
   * photograph's object URL and resets every back-view slice of state:
   * image, placed/edited landmarks, measurements, overlay preferences,
   * validation response and comments. Saved anonymous cloud records and any
   * PDF the clinician already downloaded are unaffected.
   */
  const finishBackAssessment = useCallback(() => {
    clearPendingValidation("back");
    setState((s) => {
      const url = s.views.back.dataUrl;
      if (url && url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          /* non-fatal */
        }
      }
      return {
        ...s,
        views: { ...s.views, back: emptyView() },
        landmarks: { ...s.landmarks, back: null },
        reviewStatus: { ...s.reviewStatus, back: "not_analysed" },
        reviews: { ...s.reviews, back: emptyReview() },
        overlayPrefs: { ...s.overlayPrefs, back: defaultOverlayPrefs() },
        expertEdits: { ...s.expertEdits, back: emptyExpertEdit() },
        measurementValidations: {
          ...s.measurementValidations,
          back: emptyMeasurementValidations(),
        },
        backClinical: emptyBackClinical(),
        backValidation: emptyBackValidation(),
      };
    });
  }, []);

  const reset = startNewAssessment;



  const value = useMemo(
    () => ({
      state,
      setDetails,
      updateView,
      removeView,
      setConfirmed,
      setLandmarks,
      setSideOrientationCheck,
      confirmSideOrientation,
      setReviewStatus,
      setReview,
      setOverlayPrefs,
      beginExpertDraft,
      editDraftLandmark,
      restoreDraftLandmark,
      restoreAllDraft,
      discardExpertDraft,
      commitExpertDraft,
      clearSavedExpert,
      setShoulderTiltValidation,
      setPelvicTiltValidation,
      setTrunkShiftValidation,
      setHeadTiltValidation,
      setShoulderPelvisAlignmentValidation,
      setBackProtocol,
      restoreBackClinical,
      addBackPoint,
      moveBackPoint,
      deleteBackPoint,
      undoBackPoint,
      resetBackPoints,
      restartBackProtocol,
      saveBackPoints,
      setBackValidation,
      hydrateCase,
      reset,
      startNewAssessment,
      clearAssessmentImages,
      finishBackAssessment,
      assessmentSessionId,
    }),

    [
      state,
      setDetails,
      updateView,
      removeView,
      setConfirmed,
      setLandmarks,
      setSideOrientationCheck,
      confirmSideOrientation,
      setReviewStatus,
      setReview,
      setOverlayPrefs,
      beginExpertDraft,
      editDraftLandmark,
      restoreDraftLandmark,
      restoreAllDraft,
      discardExpertDraft,
      commitExpertDraft,
      clearSavedExpert,
      setShoulderTiltValidation,
      setPelvicTiltValidation,
      setTrunkShiftValidation,
      setHeadTiltValidation,
      setShoulderPelvisAlignmentValidation,
      setBackProtocol,
      restoreBackClinical,
      addBackPoint,
      moveBackPoint,
      deleteBackPoint,
      undoBackPoint,
      resetBackPoints,
      restartBackProtocol,
      saveBackPoints,
      setBackValidation,
      hydrateCase,
      reset,
      startNewAssessment,
      clearAssessmentImages,
      finishBackAssessment,
      assessmentSessionId,
    ],
  );



  return <CaseContext.Provider value={value}>{children}</CaseContext.Provider>;
}

/** A pristine case state — used as the base when reconstructing a cloud case. */
export function createEmptyCaseState(): CaseState {
  return {
    details: { assessmentId: "", assessmentDate: "", notes: "" },
    views: { front: emptyView(), back: emptyView(), side: emptyView() },
    confirmed: false,
    landmarks: { front: null, back: null, side: null },
    reviewStatus: { front: "not_analysed", back: "not_analysed", side: "not_analysed" },
    reviews: { front: emptyReview(), back: emptyReview(), side: emptyReview() },
    overlayPrefs: {
      front: defaultOverlayPrefs(),
      back: defaultOverlayPrefs(),
      side: defaultOverlayPrefs(),
    },
    expertEdits: {
      front: emptyExpertEdit(),
      back: emptyExpertEdit(),
      side: emptyExpertEdit(),
    },
    measurementValidations: {
      front: emptyMeasurementValidations(),
      back: emptyMeasurementValidations(),
      side: emptyMeasurementValidations(),
    },
    backClinical: emptyBackClinical(),
    backValidation: emptyBackValidation(),
    sideOrientation: null,
  };
}

export function useCase() {
  const ctx = useContext(CaseContext);
  if (!ctx) throw new Error("useCase must be used within CaseProvider");
  return ctx;
}

export const reviewPhaseLabel: Record<ReviewStatusPhase, string> = {
  not_analysed: "Not Analysed",
  detection_complete: "Detection Complete",
  reviewed: "Reviewed",
  needs_correction: "Needs Correction",
};

/**
 * A view is analysable if it has an uploaded image, permission confirmed,
 * and (for the side view) a side selection.
 */
export function viewIsAnalysable(key: ViewKey, v: ViewData): boolean {
  if (!v.dataUrl) return false;
  if (!v.permissionConfirmed) return false;
  if (key === "side" && !v.side) return false;
  return true;
}

export function viewIsUploaded(v: ViewData): boolean {
  return Boolean(v.dataUrl);
}
