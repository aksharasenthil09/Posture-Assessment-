import { formatDisplayDate } from "@/lib/formatDate";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import {
  useTransitionState,
  ANALYSIS_ERROR_MESSAGES,
  analysisErrorMessage,
} from "@/lib/transition-store";
import {
  resolveCloudCaseId,
  type ViewValidationStatus,
} from "@/lib/viewValidation";
import {
  setPendingValidation,
  clearPendingValidation,
} from "@/lib/pendingValidation";
import {
  RECORD_TYPE_BY_VIEW,
  RESPONSE_BY_STATUS,
  saveAssessmentRecord,
} from "@/lib/assessmentRecords";
import { LOCAL_SAVE_MESSAGE } from "@/lib/localRecords";




const MARK_TO_VALIDATION: Partial<
  Record<NonNullable<ReviewMark>, ViewValidationStatus>
> = {
  correct: "clinically_acceptable",
  minor: "acceptable_minor_corrections",
  incorrect: "requires_reassessment",
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ChevronDown,
  ChevronRight,
  ZoomIn,
  ZoomOut,
  Maximize2,
  RefreshCcw,
  Save,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Activity,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Undo2,
  History,
  X,
  SquarePen,
} from "lucide-react";
import {
  useCase,
  viewLabels,
  viewShortLabels,
  reviewPhaseLabel,
  type ViewKey,
  type ReviewMark,
  type ShoulderTiltValidation,
  type PelvicTiltValidation,
  type TrunkShiftValidation,
  type HeadTiltValidation,
  type ShoulderPelvisAlignmentValidation,
  type SideOption,
} from "@/lib/case-store";
import {
  CLINICAL_HIGHLIGHT_COLOR,
  SIDE_LABELS,
  SIDE_NOT_SELECTED_MESSAGE,
  highlightLandmarkSet,
  sideConnections,
  sideLandmarkSet,
} from "@/lib/sideOverlay";


import {
  detectPoseFromDataUrl,
  assessRegions,
  regionLabels,
  regionStatusLabel,
  estimateView,
  selectedAsDetectedView,
  detectedViewLabels,
  type PoseLandmark,
  type RegionKey,
  type RegionStatus,
  type DetectionConfidence,
} from "@/lib/poseLandmarker";
import {
  elevatedShoulderLabel,
  shoulderTiltUnavailableMessage,
  absoluteAngleDifference,
  SHOULDER_TILT_REFERENCE_METHODS,
  type ShoulderTiltOutcome,
  type ShoulderTiltResult,
} from "@/lib/postureMeasurements/shoulderTilt";
import {
  elevatedPelvisLabel,
  pelvicTiltUnavailableMessage,
  absolutePelvicAngleDifference,
  PELVIC_TILT_REFERENCE_METHODS,
  type PelvicTiltOutcome,
  type PelvicTiltResult,
} from "@/lib/postureMeasurements/pelvicTilt";
import {
  trunkShiftDirectionLabel,
  trunkShiftUnavailableMessage,
  absoluteTrunkShiftDifference,
  TRUNK_SHIFT_REFERENCE_METHODS,
  TRUNK_SHIFT_REFERENCE_UNITS,
  type TrunkShiftOutcome,
  type TrunkShiftResult,
} from "@/lib/postureMeasurements/trunkShift";
import {
  headTiltDirectionLabel,
  headTiltMethodLabel,
  headTiltUnavailableMessage,
  absoluteHeadTiltDifference,
  HEAD_TILT_REFERENCE_METHODS,
  HEAD_TILT_MIN_VISIBILITY,
  type HeadTiltOutcome,
  type HeadTiltResult,
} from "@/lib/postureMeasurements/headTilt";
import {
  shoulderPelvisAlignmentUnavailableMessage,
  absoluteShoulderPelvisDifference,
  type ShoulderPelvisAlignmentOutcome,
  type ShoulderPelvisAlignmentResult,
} from "@/lib/postureMeasurements/shoulderPelvisAlignment";
import {
  forwardHeadDirectionLabel,
  forwardHeadAlignmentUnavailableMessage,
  absoluteForwardHeadDifference,
  type ForwardHeadAlignmentOutcome,
  type ForwardHeadAlignmentResult,
} from "@/lib/postureMeasurements/forwardHeadAlignment";
import {
  torsoInclinationDirectionLabel,
  torsoInclinationUnavailableMessage,
  absoluteTorsoInclinationDifference,
  type TorsoInclinationOutcome,
  type TorsoInclinationResult,
} from "@/lib/postureMeasurements/torsoInclination";
import { getViewMeasurements } from "@/lib/postureMeasurements";




export const Route = createFileRoute("/landmark-review/$view")({
  head: () => ({
    meta: [
      { title: "Landmark Review — Posture Assessment Portal" },
      {
        name: "description",
        content:
          "Full-screen landmark review workspace: inspect MediaPipe pose landmarks over the uploaded photograph with zoom, pan, and per-region review.",
      },
      { property: "og:title", content: "Landmark Review — Posture Assessment Portal" },
      {
        property: "og:description",
        content: "Full-screen landmark review workspace for physiotherapist validation.",
      },
    ],
  }),
  component: LandmarkReviewPage,
});

const POSE_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10],
  [11, 12],
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
];

const KEY_LANDMARKS = new Set<number>([0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28]);
const FACE_INDICES = new Set<number>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
const HIGH = 0.6;
const LOW = 0.3;

const LANDMARK_NAMES: Record<number, string> = {
  0: "Nose", 7: "L Ear", 8: "R Ear",
  11: "L Shoulder", 12: "R Shoulder",
  13: "L Elbow", 14: "R Elbow",
  15: "L Wrist", 16: "R Wrist",
  23: "L Hip", 24: "R Hip",
  25: "L Knee", 26: "R Knee",
  27: "L Ankle", 28: "R Ankle",
  29: "L Heel", 30: "R Heel",
  31: "L Foot", 32: "R Foot",
};

const REVIEW_OPTIONS: { value: NonNullable<ReviewMark>; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "minor", label: "Minor correction required" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unable", label: "Unable to assess" },
];

const REGION_ROWS: Record<ViewKey, string[]> = {
  front: ["Head", "Shoulders", "Hips", "Knees", "Ankles"],
  back: ["Shoulders", "Hips", "Knees", "Ankles", "Head (if visible)"],
  side: ["Ear", "Shoulder", "Hip", "Knee", "Ankle"],
};

/** Front View: which anatomical landmarks feed each measurement (display only). */
const FRONT_LANDMARKS_USED: { label: string; landmarks: string }[] = [
  { label: "Head Tilt", landmarks: "LE, RE" },
  { label: "Shoulder Tilt", landmarks: "LS, RS" },
  { label: "Pelvic Tilt", landmarks: "LH, RH" },
  { label: "Trunk Shift", landmarks: "LS, RS, LH, RH" },
  { label: "Shoulder–Pelvis Alignment", landmarks: "LS, RS, LH, RH" },
];

function isViewKey(v: string): v is ViewKey {
  return v === "front" || v === "back" || v === "side";
}

function currentViewTitle(key: ViewKey, side: string | null): string {
  if (key === "side") {
    if (side === "left") return "Left Side";
    if (side === "right") return "Right Side";
    return "Side";
  }
  return key === "front" ? "Front" : "Back";
}

function LandmarkReviewPage() {
  const { view: viewParam } = Route.useParams();
  if (!isViewKey(viewParam)) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <h1 className="text-lg font-semibold text-heading">Unknown view</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The requested review view is not valid.
        </p>
        <Link to="/automatic-assessment" className="mt-4 inline-block text-sm text-primary underline">
          Back to Assessment
        </Link>
      </div>
    );
  }

  return <LandmarkReviewWorkspace viewKey={viewParam} />;
}

function LandmarkReviewWorkspace({ viewKey }: { viewKey: ViewKey }) {
  const navigate = useNavigate();
  const {
    state,
    setLandmarks,
    setOverlayPrefs,
    setReview,
    setReviewStatus,
    beginExpertDraft,
    editDraftLandmark,
    restoreDraftLandmark,
    restoreAllDraft,
    discardExpertDraft,
    commitExpertDraft,
    updateView,
    setShoulderTiltValidation,
    setPelvicTiltValidation,
    setTrunkShiftValidation,
    setHeadTiltValidation,
    setShoulderPelvisAlignmentValidation,
  } = useCase();




  const view = state.views[viewKey];
  const landmarksOutcome = state.landmarks[viewKey];
  const prefs = state.overlayPrefs[viewKey];
  const review = state.reviews[viewKey];
  const phase = state.reviewStatus[viewKey];
  const expertEdit = state.expertEdits[viewKey];

  const [analysing, setAnalysing] = useState(false);
  const transition = useTransitionState();

  const [devOpen, setDevOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // Expert Edit Mode
  const [editMode, setEditMode] = useState(false);
  const [showEditWarning, setShowEditWarning] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [dragInfo, setDragInfo] = useState<{
    index: number;
    x: number;
    y: number;
    dx: number;
  } | null>(null);
  const [confirmRestoreAll, setConfirmRestoreAll] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  // Deferred navigation intent when a confirm-discard modal is showing.
  const [pendingAction, setPendingAction] = useState<null | (() => void)>(null);
  // Redesigned right panel UI state
  const [activeTab, setActiveTab] = useState<"display" | "measurements">(
    "measurements",
  );
  const [expertOpen, setExpertOpen] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  // Front/Side panel: clinical validation is completed LOCALLY (memory) and is
  // never gated on a successful cloud write. The minimal anonymous record is
  // synced best-effort; failures become "Pending Sync".
  const [frontValidationSaved, setFrontValidationSaved] = useState(false);
  const [validationPending, setValidationPending] = useState(false);
  const [validationSaving, setValidationSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<
    "idle" | "syncing" | "synced" | "pending"
  >("idle");
  const cloudCaseId = resolveCloudCaseId("automatic", state.details.assessmentId);
  /**
   * Save Review is gated on a completed LOCAL validation in this session.
   * Any landmark edit clears it and forces re-validation.
   */
  const validationCompleted = validationPending || frontValidationSaved;

  const pendingRecordFor = useCallback(
    (key: ViewKey, status: ViewValidationStatus, notes: string) => ({
      studyCaseId: cloudCaseId ?? "",
      assessmentType: RECORD_TYPE_BY_VIEW[key],
      response: RESPONSE_BY_STATUS[status],
      comments: notes,
    }),
    [cloudCaseId],
  );

  async function handleValidateView(key: ViewKey) {
    if (key === "back") return;
    const mark = state.reviews[key].overall;
    const status = MARK_TO_VALIDATION[mark ?? "correct"];
    if (!status) return;
    const notes = state.reviews[key].comment;
    setValidationError(null);

    // 1. LOCAL validation — always succeeds, works fully offline.
    const validatedAt = new Date().toISOString();
    setPendingValidation(key, { status, notes, validatedAt });
    setReview(key, { validatedAt });
    setValidationPending(true);
    setFrontValidationSaved(true);

    // 2. Best-effort cloud sync of the minimal anonymous record.
    if (!cloudCaseId) {
      setSyncState("idle");
      return;
    }
    setValidationSaving(true);
    setSyncState("syncing");
    let ok = true;
    try {
      await saveAssessmentRecord(pendingRecordFor(key, status, notes));
    } catch (error) {
      console.error("[landmark-review] local record save failed", error);
      ok = false;
    }
    setValidationSaving(false);
    if (ok) {
      clearPendingValidation(key);
      setValidationPending(false);
      setSyncState("synced");
    } else {
      setSyncState("pending");
    }
  }






  // Enter/leave edit mode: create or discard the working draft.
  useEffect(() => {
    if (editMode) {
      beginExpertDraft(viewKey);
      setUnsavedChanges(false);
    } else {
      setSelectedIndex(null);
      setDragInfo(null);
      setUnsavedChanges(false);
      discardExpertDraft(viewKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editMode]);

  // Turn edit mode off automatically when analysis is cleared or view changes.
  useEffect(() => {
    setEditMode(false);
  }, [viewKey, landmarksOutcome?.status]);

  // Destination-ready signal: clear the shared transition overlay only once
  // the image has decoded and a usable landmark set is present for this view.
  useEffect(() => {
    if (!transition.busy) return;
    // Nothing usable to show: release the overlay rather than hanging.
    if (!view.dataUrl) {
      transition.finish();
      return;
    }
    if (landmarksOutcome && landmarksOutcome.status !== "success") {
      transition.finish();
      return;
    }
    if (landmarksOutcome?.status !== "success") return;

    let cancelled = false;
    const img = new Image();
    img.src = view.dataUrl;
    const done = () => {
      if (cancelled) return;
      // Let the overlay renderer paint one frame before revealing the page.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!cancelled) transition.finish();
      }));
    };
    if (img.decode) {
      img.decode().then(done, done);
    } else {
      img.onload = done;
      img.onerror = done;
    }
    return () => {
      cancelled = true;
    };
  }, [transition, view.dataUrl, landmarksOutcome?.status]);

  // H1 — auto-analysis must run once PER VIEW. The route component is reused
  // when the `view` param changes, so a single boolean ref would let the Front
  // view's trigger block an unanalysed Side view.
  const autoTriggeredViews = useRef<Set<ViewKey>>(new Set());


  const runAnalyse = useCallback(async () => {
    if (!view.dataUrl) return;
    setAnalysing(true);
    setLandmarks(viewKey, null);
    try {
      const result = await detectPoseFromDataUrl(view.dataUrl);
      setLandmarks(viewKey, result);
      if (result.status !== "success") {
        transition.fail({
          title: `${viewKey === "front" ? "Front" : viewKey === "side" ? "Side" : "Back"} view analysis could not be completed`,
          message:
            result.status === "multiple"
              ? ANALYSIS_ERROR_MESSAGES.multiple
              : result.status === "error"
                ? analysisErrorMessage(result.message)
                : ANALYSIS_ERROR_MESSAGES.no_pose,
          retry: () => {
            autoTriggeredViews.current.delete(viewKey);
            void runAnalyse();
          },
        });
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error(
          "[analysis]",
          viewKey,
          err instanceof Error ? err.message : "failed",
        );
      }
      setLandmarks(viewKey, {
        status: "error",
        message: err instanceof Error ? err.message : "Unknown error",
      });
      transition.fail({
        title: "Analysis could not be completed",
        message: analysisErrorMessage(err),
        retry: () => {
          autoTriggeredViews.current.delete(viewKey);
          void runAnalyse();
        },
      });
    } finally {
      setAnalysing(false);
    }
    // `transition` is stable enough for this callback; excluded to avoid re-creating it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.dataUrl, viewKey, setLandmarks]);

  // Deterministic auto-analysis.
  //
  // Previously this effect only depended on [viewKey, view.dataUrl]. Switching
  // from Front to Side while the Front detection was still running made the
  // guard see `analysing === true`, bail out, and never re-run — the Side view
  // then sat at "Ready for Analysis". Depending on `analysing` and
  // `landmarksOutcome` re-evaluates the guard when detection settles, while the
  // per-view ref guarantees exactly one run per view and never re-runs a view
  // that already has landmarks.
  useEffect(() => {
    if (autoTriggeredViews.current.has(viewKey)) return;
    if (!view.dataUrl) return;
    // Already analysed (or expert-corrected) — reuse the stored state.
    if (landmarksOutcome) {
      autoTriggeredViews.current.add(viewKey);
      return;
    }
    // A detection for another view is still in flight; retry once it settles.
    if (analysing) return;
    autoTriggeredViews.current.add(viewKey);
    void runAnalyse();
  }, [viewKey, view.dataUrl, landmarksOutcome, analysing, runAnalyse]);


  const uploadedViews = (["front", "back", "side"] as ViewKey[]).filter(
    (k) => Boolean(state.views[k].dataUrl),
  );
  const currentIdx = uploadedViews.indexOf(viewKey);
  const prev = currentIdx > 0 ? uploadedViews[currentIdx - 1] : null;
  const next =
    currentIdx >= 0 && currentIdx < uploadedViews.length - 1
      ? uploadedViews[currentIdx + 1]
      : null;

  const guard = (action: () => void) => {
    if (editMode && unsavedChanges) {
      setPendingAction(() => action);
      return;
    }
    action();
  };

  const handleSave = () => {
    // Any of the three clinical outcomes completes the review workflow.
    setReviewStatus(viewKey, "reviewed");
    navigate({ to: "/automatic-assessment" });
  };

  const aiLandmarks =
    landmarksOutcome?.status === "success" ? landmarksOutcome.landmarks : null;
  // In edit mode, the workspace shows the live draft (falling back to the
  // committed saved set or the AI baseline). Outside edit mode, we show the
  // saved set if present, otherwise AI.
  const landmarks = editMode
    ? (expertEdit.draft ?? expertEdit.saved ?? aiLandmarks)
    : (expertEdit.saved ?? aiLandmarks);
  const editedIndicesArr = editMode ? expertEdit.draftIndices : expertEdit.savedIndices;
  const editedSet = useMemo<Set<number>>(
    () => new Set<number>(editedIndicesArr),
    [editedIndicesArr],
  );

  // -----------------------------------------------------------------------
  // Shoulder Tilt (Phase 4A) — read through the shared measurement selector
  // so this workspace and the Results Preview cannot display different values.
  // The selector deliberately ignores unsaved draft edits.
  // -----------------------------------------------------------------------
  const shoulderTiltSupported = viewKey === "front" || viewKey === "back";
  const pelvicTiltSupported = viewKey === "front" || viewKey === "back";
  const trunkShiftSupported = viewKey === "front" || viewKey === "back";
  const headTiltSupported = viewKey === "front" || viewKey === "back";
  const shoulderPelvisAlignmentSupported = viewKey === "front" || viewKey === "back";
  const forwardHeadAlignmentSupported = viewKey === "side";
  const torsoInclinationSupported = viewKey === "side";
  const coronalMeasurementsSupported = viewKey !== "side";

  const shoulderValidation = state.measurementValidations[viewKey].shoulderTilt;
  const pelvicValidation = state.measurementValidations[viewKey].pelvicTilt;
  const trunkShiftValidation = state.measurementValidations[viewKey].trunkShift;
  const headTiltValidation = state.measurementValidations[viewKey].headTilt;
  const shoulderPelvisAlignmentValidation =
    state.measurementValidations[viewKey].shoulderPelvisAlignment;


  
  const sharedMeasurements = useMemo(
    () => getViewMeasurements(state, viewKey),
    [state, viewKey],
  );
  const aiShoulderTilt: ShoulderTiltOutcome =
    sharedMeasurements.shoulderTilt?.ai ?? { available: false, reason: "view_not_supported" };
  const expertShoulderTilt: ShoulderTiltOutcome | null =
    sharedMeasurements.shoulderTilt?.expert ?? null;
  // Which shoulder tilt outcome to draw as the primary overlay: prefer the
  // expert-corrected result when it exists and is available, else AI.
  const activeShoulderTilt: ShoulderTiltResult | null =
    expertShoulderTilt && expertShoulderTilt.available
      ? expertShoulderTilt
      : aiShoulderTilt.available
        ? aiShoulderTilt
        : null;
  const aiPelvicTilt: PelvicTiltOutcome =
    sharedMeasurements.pelvicTilt?.ai ?? { available: false, reason: "view_not_supported" };
  const expertPelvicTilt: PelvicTiltOutcome | null =
    sharedMeasurements.pelvicTilt?.expert ?? null;
  const activePelvicTilt: PelvicTiltResult | null =
    expertPelvicTilt && expertPelvicTilt.available
      ? expertPelvicTilt
      : aiPelvicTilt.available
        ? aiPelvicTilt
        : null;
  const aiTrunkShift: TrunkShiftOutcome =
    sharedMeasurements.trunkShift?.ai ?? { available: false, reason: "view_not_supported" };
  const expertTrunkShift: TrunkShiftOutcome | null =
    sharedMeasurements.trunkShift?.expert ?? null;
  const activeTrunkShift: TrunkShiftResult | null =
    expertTrunkShift && expertTrunkShift.available
      ? expertTrunkShift
      : aiTrunkShift.available
        ? aiTrunkShift
        : null;
  const aiHeadTilt: HeadTiltOutcome =
    sharedMeasurements.headTilt?.ai ?? { available: false, reason: "view_not_supported" };
  const expertHeadTilt: HeadTiltOutcome | null =
    sharedMeasurements.headTilt?.expert ?? null;
  const activeHeadTilt: HeadTiltResult | null =
    expertHeadTilt && expertHeadTilt.available
      ? expertHeadTilt
      : aiHeadTilt.available
        ? aiHeadTilt
        : null;
  const aiShoulderPelvisAlignment: ShoulderPelvisAlignmentOutcome =
    sharedMeasurements.shoulderPelvisAlignment?.ai ?? {
      available: false,
      reason: "view_not_supported",
    };
  const expertShoulderPelvisAlignment: ShoulderPelvisAlignmentOutcome | null =
    sharedMeasurements.shoulderPelvisAlignment?.expert ?? null;
  const activeShoulderPelvisAlignment: ShoulderPelvisAlignmentResult | null =
    expertShoulderPelvisAlignment && expertShoulderPelvisAlignment.available
      ? expertShoulderPelvisAlignment
      : aiShoulderPelvisAlignment.available
        ? aiShoulderPelvisAlignment
        : null;
  const aiTorsoInclination: TorsoInclinationOutcome =
    sharedMeasurements.torsoInclination?.ai ?? {
      available: false,
      reason: "view_not_supported",
    };
  const expertTorsoInclination: TorsoInclinationOutcome | null =
    sharedMeasurements.torsoInclination?.expert ?? null;
  const activeTorsoInclination: TorsoInclinationResult | null =
    expertTorsoInclination && expertTorsoInclination.available
      ? expertTorsoInclination
      : aiTorsoInclination.available
        ? aiTorsoInclination
        : null;
  const aiForwardHeadAlignment: ForwardHeadAlignmentOutcome =
    sharedMeasurements.forwardHeadAlignment?.ai ?? {
      available: false,
      reason: "view_not_supported",
    };
  const expertForwardHeadAlignment: ForwardHeadAlignmentOutcome | null =
    sharedMeasurements.forwardHeadAlignment?.expert ?? null;
  const activeForwardHeadAlignment: ForwardHeadAlignmentResult | null =
    expertForwardHeadAlignment && expertForwardHeadAlignment.available
      ? expertForwardHeadAlignment
      : aiForwardHeadAlignment.available
        ? aiForwardHeadAlignment
        : null;

  // ---------------------------------------------------------------------
  // Compact measurement rows for the redesigned right panel.
  // Display-only: values come straight from the shared measurement selector.
  // ---------------------------------------------------------------------
  const isValidated = (v: {
    directionAccuracy?: string | null;
    measurementAgreement?: string | null;
  }) => Boolean(v.directionAccuracy || v.measurementAgreement);

  type PanelRow = {
    key: string;
    label: string;
    value: string;
    interpretation: string;
    validated: boolean | null;
    details: React.ReactNode;
  };

  const measurementRows: PanelRow[] = coronalMeasurementsSupported
    ? [
        {
          key: "headTilt",
          label: "Head Tilt",
          value: activeHeadTilt ? `${activeHeadTilt.angleDegreesRounded.toFixed(1)}°` : "—",
          interpretation: activeHeadTilt
            ? headTiltDirectionLabel(activeHeadTilt.direction)
            : !aiHeadTilt.available
              ? headTiltUnavailableMessage(aiHeadTilt.reason)
              : "Not available",
          validated: isValidated(headTiltValidation),
          details: (
            <div className="space-y-1.5 text-[11px] text-foreground">
              <p className="text-muted-foreground">
                Landmarks: eyes / ears (whichever pair is visible). Source:{" "}
                <span className="font-medium text-heading">
                  {activeHeadTilt?.source === "expert" ? "Expert Corrected" : "AI Analysis"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Direction uses the patient's anatomical perspective (
                {viewKey === "back" ? "Back" : "Front"} view). Minimum landmark
                visibility {HEAD_TILT_MIN_VISIBILITY}.
              </p>
              {aiHeadTilt.available && <HeadTiltDevRows label="AI" tilt={aiHeadTilt} />}
              {expertHeadTilt && expertHeadTilt.available && (
                <HeadTiltDevRows label="Expert" tilt={expertHeadTilt} />
              )}
              {expertHeadTilt && expertHeadTilt.available && aiHeadTilt.available && (
                <p className="font-medium text-heading">
                  Absolute difference:{" "}
                  {absoluteHeadTiltDifference(
                    aiHeadTilt.angleDegrees,
                    expertHeadTilt.angleDegrees,
                  ).toFixed(1)}
                  °
                </p>
              )}
            </div>
          ),
        },
        {
          key: "shoulderTilt",
          label: "Shoulder Tilt",
          value: activeShoulderTilt
            ? `${activeShoulderTilt.angleDegreesRounded.toFixed(1)}°`
            : "—",
          interpretation: activeShoulderTilt
            ? elevatedShoulderLabel(activeShoulderTilt.elevated)
            : !aiShoulderTilt.available
              ? shoulderTiltUnavailableMessage(aiShoulderTilt.reason)
              : "Not available",
          validated: isValidated(shoulderValidation),
          details: (
            <div className="space-y-1.5 text-[11px] text-foreground">
              <p className="text-muted-foreground">
                Landmarks: Left Shoulder, Right Shoulder. Source:{" "}
                <span className="font-medium text-heading">
                  {activeShoulderTilt?.source === "expert" ? "Expert Corrected" : "AI Analysis"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Direction uses the patient's anatomical perspective (
                {viewKey === "back" ? "Back" : "Front"} view).
              </p>
              {aiShoulderTilt.available && <ShoulderTiltDevRows label="AI" tilt={aiShoulderTilt} />}
              {expertShoulderTilt && expertShoulderTilt.available && (
                <ShoulderTiltDevRows label="Expert" tilt={expertShoulderTilt} />
              )}
              {expertShoulderTilt && expertShoulderTilt.available && aiShoulderTilt.available && (
                <p className="font-medium text-heading">
                  Absolute difference:{" "}
                  {absoluteAngleDifference(
                    aiShoulderTilt.angleDegrees,
                    expertShoulderTilt.angleDegrees,
                  ).toFixed(1)}
                  °
                </p>
              )}
            </div>
          ),
        },
        {
          key: "pelvicTilt",
          label: "Pelvic Tilt",
          value: activePelvicTilt ? `${activePelvicTilt.angleDegreesRounded.toFixed(1)}°` : "—",
          interpretation: activePelvicTilt
            ? elevatedPelvisLabel(activePelvicTilt.elevated)
            : !aiPelvicTilt.available
              ? pelvicTiltUnavailableMessage(aiPelvicTilt.reason)
              : "Not available",
          validated: isValidated(pelvicValidation),
          details: (
            <div className="space-y-1.5 text-[11px] text-foreground">
              <p className="text-muted-foreground">
                Landmarks: Left Hip, Right Hip. Source:{" "}
                <span className="font-medium text-heading">
                  {activePelvicTilt?.source === "expert" ? "Expert Corrected" : "AI Analysis"}
                </span>
              </p>
              <p className="text-muted-foreground">
                Direction uses the patient's anatomical perspective (
                {viewKey === "back" ? "Back" : "Front"} view).
              </p>
              {aiPelvicTilt.available && <PelvicTiltDevRows label="AI" tilt={aiPelvicTilt} />}
              {expertPelvicTilt && expertPelvicTilt.available && (
                <PelvicTiltDevRows label="Expert" tilt={expertPelvicTilt} />
              )}
              {expertPelvicTilt && expertPelvicTilt.available && aiPelvicTilt.available && (
                <p className="font-medium text-heading">
                  Absolute difference:{" "}
                  {absolutePelvicAngleDifference(
                    aiPelvicTilt.angleDegrees,
                    expertPelvicTilt.angleDegrees,
                  ).toFixed(1)}
                  °
                </p>
              )}
            </div>
          ),
        },
        {
          key: "trunkShift",
          label: "Trunk Shift",
          value: activeTrunkShift ? `${activeTrunkShift.shiftPercentRounded.toFixed(1)}%` : "—",
          interpretation: activeTrunkShift
            ? trunkShiftDirectionLabel(activeTrunkShift.direction)
            : !aiTrunkShift.available
              ? trunkShiftUnavailableMessage(aiTrunkShift.reason)
              : "Not available",
          validated: isValidated(trunkShiftValidation),
          details: (
            <div className="space-y-1.5 text-[11px] text-foreground">
              <p className="text-muted-foreground">
                Landmarks: shoulder midpoint and pelvis midpoint, normalised to
                shoulder width. Source:{" "}
                <span className="font-medium text-heading">
                  {activeTrunkShift?.source === "expert" ? "Expert Corrected" : "AI Analysis"}
                </span>
              </p>
              {aiTrunkShift.available && <TrunkShiftDevRows label="AI" shift={aiTrunkShift} />}
              {expertTrunkShift && expertTrunkShift.available && (
                <TrunkShiftDevRows label="Expert" shift={expertTrunkShift} />
              )}
              {expertTrunkShift && expertTrunkShift.available && aiTrunkShift.available && (
                <p className="font-medium text-heading">
                  Absolute difference:{" "}
                  {absoluteTrunkShiftDifference(
                    aiTrunkShift.shiftPercent,
                    expertTrunkShift.shiftPercent,
                  ).toFixed(1)}
                  %
                </p>
              )}
            </div>
          ),
        },
        {
          key: "shoulderPelvisAlignment",
          label: "Shoulder–Pelvis Alignment",
          value: activeShoulderPelvisAlignment
            ? `${activeShoulderPelvisAlignment.differenceRounded.toFixed(1)}°`
            : "—",
          interpretation: activeShoulderPelvisAlignment
            ? `Shoulder ${activeShoulderPelvisAlignment.shoulderAngleDegrees.toFixed(1)}° · Pelvic ${activeShoulderPelvisAlignment.pelvicAngleDegrees.toFixed(1)}°`
            : !aiShoulderPelvisAlignment.available
              ? shoulderPelvisAlignmentUnavailableMessage(aiShoulderPelvisAlignment.reason)
              : "Not available",
          validated: Boolean(shoulderPelvisAlignmentValidation.measurementAgreement),
          details: (
            <div className="space-y-1.5 text-[11px] text-foreground">
              <p className="text-muted-foreground">
                Reference method: absolute difference between the shoulder-line
                and pelvic-line angles. Source:{" "}
                <span className="font-medium text-heading">
                  {activeShoulderPelvisAlignment?.source === "expert"
                    ? "Expert Corrected"
                    : "AI Analysis"}
                </span>
              </p>
              {activeShoulderPelvisAlignment && (
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
                  <span>Shoulder angle (°)</span>
                  <span>{activeShoulderPelvisAlignment.shoulderAngleDegrees.toFixed(3)}</span>
                  <span>Pelvic angle (°)</span>
                  <span>{activeShoulderPelvisAlignment.pelvicAngleDegrees.toFixed(3)}</span>
                  <span>Difference (°)</span>
                  <span>{activeShoulderPelvisAlignment.differenceDegrees.toFixed(3)}</span>
                  <span>Rounded (°)</span>
                  <span>{activeShoulderPelvisAlignment.differenceRounded.toFixed(1)}</span>
                </div>
              )}
              {expertShoulderPelvisAlignment &&
                expertShoulderPelvisAlignment.available &&
                aiShoulderPelvisAlignment.available && (
                  <p className="font-medium text-heading">
                    Absolute difference:{" "}
                    {absoluteShoulderPelvisDifference(
                      aiShoulderPelvisAlignment.differenceDegrees,
                      expertShoulderPelvisAlignment.differenceDegrees,
                    ).toFixed(1)}
                    °
                  </p>
                )}
            </div>
          ),
        },
      ]
    : [
        {
          key: "forwardHeadAlignment",
          label: "Forward Head Alignment",
          value: activeForwardHeadAlignment
            ? `${activeForwardHeadAlignment.displayedPercent.toFixed(1)}%`
            : "—",
          interpretation: activeForwardHeadAlignment
            ? forwardHeadDirectionLabel(activeForwardHeadAlignment.direction)
            : !aiForwardHeadAlignment.available
              ? forwardHeadAlignmentUnavailableMessage(aiForwardHeadAlignment.reason)
              : "Not available",
          validated: null,
          details: (
            <ForwardHeadAlignmentPanel
              side={view.side}
              aiOutcome={aiForwardHeadAlignment}
              expertOutcome={expertForwardHeadAlignment}
            />
          ),
        },
        {
          key: "torsoInclination",
          label: "Torso Inclination",
          value: activeTorsoInclination
            ? `${activeTorsoInclination.displayedAngle.toFixed(1)}°`
            : "—",
          interpretation: activeTorsoInclination
            ? torsoInclinationDirectionLabel(activeTorsoInclination.direction)
            : !aiTorsoInclination.available
              ? torsoInclinationUnavailableMessage(aiTorsoInclination.reason)
              : "Not available",
          validated: null,
          details: (
            <TorsoInclinationPanel
              side={view.side}
              aiOutcome={aiTorsoInclination}
              expertOutcome={expertTorsoInclination}
            />
          ),
        },
      ];

  // Side View: landmarks used per measurement, driven by the selected side
  // orientation only (never the opposite side).
  const sideAbbr = view.side === "right" ? "R" : "L";
  const sideLandmarksUsed: { label: string; landmarks: string }[] = [
    { label: "Forward Head Alignment", landmarks: `${sideAbbr}E, ${sideAbbr}S` },
    { label: "Torso Inclination", landmarks: `${sideAbbr}S, ${sideAbbr}H` },
  ];
  const sideLegend =
    view.side === "right"
      ? "RE Right Ear · RS Right Shoulder · RH Right Hip"
      : "LE Left Ear · LS Left Shoulder · LH Left Hip";

  // The unified single-screen review panel is used for Front and Side views.
  const unifiedPanel = viewKey === "front" || viewKey === "side";
  const panelViewLabel = viewKey === "side" ? "Side View" : "Front View";
  const landmarksUsedRows = viewKey === "side" ? sideLandmarksUsed : FRONT_LANDMARKS_USED;
  const landmarksLegend =
    viewKey === "side"
      ? sideLegend
      : "LE Left Eye · RE Right Eye · LS Left Shoulder · RS Right Shoulder · LH Left Hip · RH Right Hip";


  const setAllOverlays = (v: boolean) =>
    setOverlayPrefs(viewKey, {
      points: v,
      skeleton: v,
      names: v,
      numbers: v,
      lowConfidence: v,
      shoulderTilt: v,
      pelvicTilt: v,
      trunkShift: v,
      headTilt: v,
      shoulderPelvisAlignment: v,
      forwardHeadAlignment: v,
      torsoInclination: v,
    });

  const detectionSummary = landmarks ? estimateView(landmarks) : null;
  const detectionMatches = (() => {
    if (!detectionSummary) return false;
    const selected = selectedAsDetectedView(viewKey, view.side);
    return (
      selected !== null &&
      detectionSummary.view !== "oblique" &&
      selected === detectionSummary.view
    );
  })();

  const expertStatus: { label: string; className: string } =
    editMode && unsavedChanges
      ? { label: "Unsaved Changes", className: "bg-amber-200 text-amber-900" }
      : editMode
        ? { label: "Editing", className: "bg-blue-100 text-blue-800" }
        : expertEdit.saved
          ? { label: "Expert-Corrected", className: "bg-emerald-100 text-emerald-800" }
          : { label: "AI Landmarks", className: "bg-blue-100 text-blue-800" };



  const handleDragUpdate = useCallback(
    (index: number, coords: { x: number; y: number } | null) => {
      if (coords === null) {
        setDragInfo(null);
        return;
      }
      if (!aiLandmarks) return;
      editDraftLandmark(viewKey, index, coords);
      setUnsavedChanges(true);
      setFrontValidationSaved(false);
                                setSyncState("idle");
      setValidationPending(false);

      const orig = aiLandmarks[index];
      const dx = (coords.x - orig.x);
      const dy = (coords.y - orig.y);
      const dist = Math.sqrt(dx * dx + dy * dy);
      setDragInfo({ index, x: coords.x, y: coords.y, dx: dist });
    },
    [aiLandmarks, editDraftLandmark, viewKey],
  );

  const detectionStatusLabel = analysing
    ? "Detecting…"
    : landmarksOutcome?.status === "success"
      ? "Detection Complete"
      : landmarksOutcome?.status === "no_pose"
        ? "No Pose Detected"
        : landmarksOutcome?.status === "multiple"
          ? "Multiple People"
          : landmarksOutcome?.status === "error"
            ? "Detection Error"
            : view.dataUrl
              ? "Not Analysed"
              : "No Image";

  if (!view.dataUrl) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-center">
        <h1 className="text-lg font-semibold text-heading">No image for {viewShortLabels[viewKey]}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Upload an image on the assessment page before opening landmark review.
        </p>
        <Link
          to="/automatic-assessment"
          className="mt-4 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Assessment
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col" style={{ minHeight: "calc(100vh - 4rem)" }}>
      {/* Top header */}
      <div className="border-b bg-background/95 px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => guard(() => navigate({ to: "/automatic-assessment" }))}
              className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium text-heading hover:bg-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Assessment
            </button>
            <div className="flex flex-col leading-tight">
              <h1 className="text-base font-semibold text-heading">Landmark Review</h1>
              <p className="text-[11px] text-muted-foreground">
                {state.details.assessmentId ? `ID ${state.details.assessmentId} · ` : ""}
                {currentViewTitle(viewKey, view.side)} View
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {aiLandmarks && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                  expertEdit.saved
                    ? "bg-orange-100 text-orange-700"
                    : "bg-blue-100 text-blue-700"
                }`}
              >
                {expertEdit.saved ? "Expert Corrected Landmarks" : "AI Landmarks"}
              </span>
            )}
            {editMode && unsavedChanges && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                Unsaved Edits
              </span>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/50 px-2.5 py-1 text-[11px] font-medium text-heading">
              {analysing && <Loader2 className="h-3 w-3 animate-spin" />}
              {detectionStatusLabel}
            </span>
            {/* View navigation */}
            {uploadedViews.length > 1 && (
              <div className="flex items-center gap-1 rounded-md border border-input bg-background p-0.5">
                <button
                  type="button"
                  disabled={!prev}
                  onClick={() =>
                    prev && guard(() => navigate({ to: "/landmark-review/$view", params: { view: prev } }))
                  }
                  className="rounded px-2 py-1 text-xs font-medium text-heading hover:bg-accent disabled:opacity-40"
                >
                  ← Prev
                </button>
                {uploadedViews.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      k !== viewKey &&
                      guard(() =>
                        navigate({ to: "/landmark-review/$view", params: { view: k } }),
                      )
                    }
                    className={`rounded px-2 py-1 text-xs font-medium ${
                      k === viewKey ? "bg-primary text-primary-foreground" : "text-heading hover:bg-accent"
                    }`}
                  >
                    {viewShortLabels[k].replace(" View", "")}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={!next}
                  onClick={() =>
                    next && guard(() => navigate({ to: "/landmark-review/$view", params: { view: next } }))
                  }
                  className="rounded px-2 py-1 text-xs font-medium text-heading hover:bg-accent disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              className="inline-flex items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-heading hover:bg-accent lg:hidden"
            >
              {sidebarOpen ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {sidebarOpen ? "Hide" : "Show"} panel
            </button>
            {viewKey === "back" && (
              <button
                type="button"
                onClick={() => guard(handleSave)}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Save className="h-3.5 w-3.5" />
                Save Review
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main split */}
      <div className="flex flex-1 flex-col lg:flex-row">
        <div className="flex-1 min-w-0 bg-slate-100">
          <ZoomableWorkspace
            src={view.dataUrl}
            landmarks={landmarks}
            aiLandmarks={aiLandmarks}
            editedSet={editedSet}
            prefs={prefs}
            hideLowConfidenceFace={viewKey === "back"}
            sideView={viewKey === "side"}
            side={view.side}
            editMode={editMode}
            selectedIndex={selectedIndex}
            onSelect={setSelectedIndex}
            onEdit={handleDragUpdate}
            shoulderTilt={activeShoulderTilt}
            pelvicTilt={activePelvicTilt}
            trunkShift={activeTrunkShift}
            headTilt={activeHeadTilt}
            shoulderPelvisAlignment={activeShoulderPelvisAlignment}
            forwardHeadAlignment={activeForwardHeadAlignment}
            torsoInclination={activeTorsoInclination}
          />



        </div>
        {sidebarOpen && (
          <aside
            className={`w-full shrink-0 border-t bg-background lg:border-l lg:border-t-0 ${
              unifiedPanel
                ? "lg:w-[440px] xl:w-[560px] 2xl:w-[640px]"
                : "lg:w-[340px] xl:w-[380px]"
            }`}
          >
            <div className="flex flex-col lg:h-[calc(100vh-4rem-58px)]">
              {/* ====== FRONT / SIDE VIEW: single unified review panel ====== */}
              {unifiedPanel && (
                <>
                  {/* 1. Compact status + Edit Landmarks toolbar */}
                  <div className="shrink-0 border-b border-border bg-background p-3">
                    <div className="flex flex-wrap items-center gap-2 rounded-md border border-teal-200 bg-teal-50/70 px-2.5 py-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-900">
                        {analysing ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {landmarksOutcome?.status === "success"
                          ? "Detection Complete"
                          : detectionStatusLabel}
                      </span>
                      <span className="h-3 w-px bg-teal-300" aria-hidden />
                      <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                        {expertEdit.saved ? "Expert Corrected" : "AI Landmarks"}
                      </span>
                      <span className="ml-auto flex items-center gap-1.5">
                        {!editMode ? (
                          <button
                            type="button"
                            disabled={!landmarks}
                            onClick={() => setShowEditWarning(true)}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <SquarePen className="h-3.5 w-3.5" /> Edit Landmarks
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={editedIndicesArr.length === 0}
                              onClick={() => {
                                commitExpertDraft(viewKey);
                                setUnsavedChanges(false);
                                setEditMode(false);
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                            >
                              <Save className="h-3.5 w-3.5" /> Save
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (unsavedChanges) {
                                  setPendingAction(() => () => setEditMode(false));
                                } else {
                                  setEditMode(false);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100"
                            >
                              <X className="h-3.5 w-3.5" /> Cancel
                            </button>
                          </>
                        )}
                      </span>
                    </div>
                    {editMode && (
                      <p className="mt-1.5 text-[11px] text-amber-900">
                        Drag any landmark on the image to reposition it ·{" "}
                        <span className="font-semibold">{editedIndicesArr.length} adjusted</span>
                      </p>
                    )}
                  </div>

                  {/* Single vertical scroll area */}
                  <div className="min-h-0 flex-1 overflow-y-auto p-3">
                    <div className="grid items-start gap-x-4 gap-y-3 xl:grid-cols-[minmax(0,45fr)_minmax(0,55fr)]">
                      {/* Right column (measurements) — first on mobile */}
                      <div className="xl:order-2">
                    {/* 2. Measurements */}
                    <section>

                      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-heading">
                        {panelViewLabel} Measurements
                      </h2>
                      <div className="divide-y divide-border rounded-md border border-border">
                        {measurementRows.map((row) => (
                          <div
                            key={row.key}
                            className="flex items-start justify-between gap-2 px-2.5 py-1"
                          >
                            <span className="min-w-0">
                              <span className="block text-[12px] font-semibold leading-tight text-heading">
                                {row.label}
                              </span>
                              <span className="block text-[11px] leading-tight text-muted-foreground">
                                {row.interpretation}
                              </span>
                            </span>
                            <span className="shrink-0 text-right text-[15px] font-bold leading-tight tabular-nums text-heading">
                              {row.value}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="pt-1 text-[10px] italic leading-tight text-muted-foreground">
                        These are image-based posture observations for validation and are
                        not a clinical diagnosis.
                      </p>
                    </section>
                      </div>

                      {/* Left column: landmarks + validation */}
                      <div className="space-y-3 xl:order-1">
                    {/* 3. Landmarks Used */}

                    <section>
                      <h2 className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-heading">
                        Landmarks Used
                      </h2>
                      <table className="w-full table-fixed text-left text-[11px] leading-tight">
                        <thead className="text-[10px] uppercase tracking-wide text-muted-foreground">
                          <tr>
                            <th className="w-[58%] px-1 pb-0.5 font-semibold">Measurement</th>
                            <th className="px-1 pb-0.5 font-semibold">Landmarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {landmarksUsedRows.map((r) => (
                            <tr key={r.label} className="border-t border-border/70">
                              <td className="px-1 py-0.5 text-heading">{r.label}</td>
                              <td className="px-1 py-0.5 font-medium tabular-nums text-foreground">
                                {r.landmarks}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="mt-1 text-[10px] leading-snug text-muted-foreground">
                        {landmarksLegend}
                      </p>
                    </section>

                    {/* 4. Physiotherapist Validation */}
                    <section>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <h2 className="text-[11px] font-semibold uppercase tracking-wide text-heading">
                          Physiotherapist Validation
                        </h2>
                        {review.validatedAt && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" /> Validated
                          </span>
                        )}
                      </div>
                      <div className="divide-y divide-border overflow-hidden rounded-md border border-border">
                        {(
                          [
                            { value: "correct", label: "Clinically Acceptable" },
                            { value: "minor", label: "Minor Corrections" },
                            { value: "incorrect", label: "Requires Reassessment" },
                          ] as const
                        ).map((opt) => (
                          <label
                            key={opt.value}
                            className={`flex cursor-pointer items-center gap-2 px-2.5 py-1 text-[12px] leading-tight ${
                              review.overall === opt.value
                                ? "bg-primary/5 font-semibold text-heading"
                                : "text-foreground hover:bg-accent"
                            }`}
                          >
                            <input
                              type="radio"
                              name={`${viewKey}-view-validation`}
                              className="h-3.5 w-3.5 accent-[--color-primary]"
                              checked={review.overall === opt.value}
                              onChange={() => {
                                setReview(viewKey, { overall: opt.value });
                                setFrontValidationSaved(false);
                                setSyncState("idle");
                                setValidationPending(false);
                              }}
                            />
                            {opt.label}
                          </label>
                        ))}
                      </div>
                    </section>

                    {/* 5. Validation Notes */}
                    <section>
                      <label
                        htmlFor={`${viewKey}-validation-notes`}
                        className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-heading"
                      >
                        Validation Notes (Optional)
                      </label>
                      <textarea
                        id={`${viewKey}-validation-notes`}
                        rows={2}
                        value={review.comment}
                        onChange={(e) => {
                          setReview(viewKey, { comment: e.target.value });
                          setFrontValidationSaved(false);
                                setSyncState("idle");
                          setValidationPending(false);
                        }}
                        placeholder="Optional comments on landmarks or measurements."
                        className="w-full resize-y rounded-md border border-input bg-background px-2 py-1 text-[12px] leading-snug text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
                      />
                    </section>
                      </div>
                    </div>
                  </div>

                  {/* 6. Sticky Validate footer */}
                  <div className="sticky bottom-0 shrink-0 space-y-1 border-t border-border bg-background p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
                    <button
                      type="button"
                      disabled={!review.overall || validationSaving}
                      onClick={() => void handleValidateView(viewKey)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-[13px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 sm:w-[60%]"
                    >
                      {validationSaving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" /> Saving validation…
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-4 w-4" /> Validate {panelViewLabel}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => guard(handleSave)}
                      disabled={!validationCompleted}
                      title={
                        validationCompleted
                          ? undefined
                          : "Validate this view before saving the review."
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3 py-2 text-[13px] font-semibold text-white hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-emerald-600 sm:w-[40%]"
                    >
                      <Save className="h-4 w-4" />
                      Save Review
                    </button>
                    </div>
                    {validationCompleted && !validationError && (
                      <p role="status" className="text-[11px] font-semibold text-emerald-700">
                        {panelViewLabel} validated on this device. You can save the
                        review, generate the PDF and finish the assessment.
                      </p>
                    )}

                    {syncState === "synced" && (
                      <p role="status" className="text-[11px] font-medium text-emerald-700">
                        {LOCAL_SAVE_MESSAGE}
                      </p>
                    )}
                    {syncState === "pending" && (
                      <p role="alert" className="text-[11px] font-medium text-destructive">
                        This validation record could not be saved to the local
                        database. Please try again.
                      </p>
                    )}
                    {validationError && (
                      <p role="alert" className="text-[11px] font-medium text-destructive">
                        {validationError}
                      </p>
                    )}
                    {review.validatedAt && !validationCompleted && (
                      <p className="text-[10px] text-muted-foreground">
                        Last validated {formatDisplayDate(review.validatedAt)}
                      </p>
                    )}


                  </div>



                </>
              )}

              {!unifiedPanel && (
              <>
              {/* ---- Sticky panel header: status + expert edit + tabs ---- */}
              <div className="shrink-0 space-y-2 border-b border-border bg-background p-3">
                {/* Analysis status */}
                <div className="rounded-md border border-teal-200 bg-teal-50/70 px-2.5 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-900">
                      Analysis Status
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                      {analysing && <Loader2 className="h-3 w-3 animate-spin" />}
                      {detectionStatusLabel}
                    </span>
                  </div>
                  {landmarksOutcome?.status === "success" ? (
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-teal-900">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Pose detected
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" /> Overlay generated
                      </span>
                      <span className="inline-flex items-center gap-1">
                        {detectionMatches ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" />
                        )}
                        {detectionMatches ? "View verified" : "Check view"}
                      </span>
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-teal-900">
                      Run the analysis to generate landmarks for this view.
                    </p>
                  )}
                </div>

                {/* Expert Edit Mode — prominent */}
                {landmarks && (
                  <div className="rounded-md border-2 border-amber-300 bg-amber-50 p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <SquarePen className="h-4 w-4" /> Expert Edit Mode
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${expertStatus.className}`}
                      >
                        {expertStatus.label}
                      </span>
                    </div>

                    {!expertOpen ? (
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <p className="text-[11px] text-amber-900">
                          Current source:{" "}
                          <span className="font-semibold">
                            {expertEdit.saved ? "Expert-Corrected Landmarks" : "AI Landmarks"}
                          </span>
                        </p>
                        <button
                          type="button"
                          onClick={() => setExpertOpen(true)}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <SquarePen className="h-3.5 w-3.5" /> Edit Landmarks
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2 space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            disabled={editMode}
                            onClick={() => setShowEditWarning(true)}
                            className="inline-flex items-center justify-center gap-1 rounded-md bg-amber-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                          >
                            <Unlock className="h-3.5 w-3.5" /> Enter Edit Mode
                          </button>
                          <button
                            type="button"
                            disabled={!editMode || editedIndicesArr.length === 0}
                            onClick={() => {
                              commitExpertDraft(viewKey);
                              setUnsavedChanges(false);
                              setEditMode(false);
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-md bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" /> Save Changes
                          </button>
                          <button
                            type="button"
                            disabled={!editMode}
                            onClick={() => {
                              if (unsavedChanges) {
                                setPendingAction(() => () => setEditMode(false));
                              } else {
                                setEditMode(false);
                              }
                            }}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <X className="h-3.5 w-3.5" /> Cancel Changes
                          </button>
                          <button
                            type="button"
                            disabled={!editMode || editedIndicesArr.length === 0}
                            onClick={() => setConfirmRestoreAll(true)}
                            className="inline-flex items-center justify-center gap-1 rounded-md border border-amber-400 bg-white px-2 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                          >
                            <RefreshCcw className="h-3.5 w-3.5" /> Reset to AI
                          </button>
                        </div>

                        <p className="text-[11px] text-amber-900">
                          {editMode
                            ? "Drag any landmark on the image to reposition it."
                            : "AI landmarks are always preserved; manual edits are stored separately."}{" "}
                          <span className="font-semibold">
                            {editedIndicesArr.length} adjusted
                          </span>
                          {expertEdit.savedAt && !editMode
                            ? ` · saved ${formatDisplayDate(expertEdit.savedAt)}`
                            : ""}
                        </p>

                        {editMode && selectedIndex !== null && landmarks[selectedIndex] && aiLandmarks && (
                          <div className="rounded-md border border-amber-200 bg-white p-2 text-[11px] tabular-nums">
                            <p className="font-semibold text-heading">
                              #{selectedIndex} {LANDMARK_NAMES[selectedIndex] ?? ""}{" "}
                              <span
                                className={`ml-1 rounded px-1 py-[1px] text-[10px] ${
                                  editedSet.has(selectedIndex)
                                    ? "bg-orange-100 text-orange-700"
                                    : "bg-blue-100 text-blue-700"
                                }`}
                              >
                                {editedSet.has(selectedIndex) ? "Edited" : "AI"}
                              </span>
                            </p>
                            <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-foreground">
                              <span>Current</span>
                              <span>
                                {landmarks[selectedIndex].x.toFixed(3)},{" "}
                                {landmarks[selectedIndex].y.toFixed(3)}
                              </span>
                              <span>Original</span>
                              <span>
                                {aiLandmarks[selectedIndex].x.toFixed(3)},{" "}
                                {aiLandmarks[selectedIndex].y.toFixed(3)}
                              </span>
                              <span>Movement</span>
                              <span>
                                {formatMoveDistance(
                                  aiLandmarks[selectedIndex],
                                  landmarks[selectedIndex],
                                )}
                              </span>
                            </div>
                            {editedSet.has(selectedIndex) && (
                              <button
                                type="button"
                                onClick={() => restoreDraftLandmark(viewKey, selectedIndex)}
                                className="mt-1.5 inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-0.5 text-[11px] font-medium text-heading hover:bg-accent"
                              >
                                <Undo2 className="h-3 w-3" /> Restore this landmark
                              </button>
                            )}
                          </div>
                        )}

                        {dragInfo && landmarks[dragInfo.index] && (
                          <p className="text-[11px] text-amber-900">
                            Dragging #{dragInfo.index} · Δ {(dragInfo.dx * 100).toFixed(1)}% of image
                          </p>
                        )}

                        {editedIndicesArr.length > 0 && aiLandmarks && (
                          <div className="rounded-md border border-amber-200 bg-white">
                            <button
                              type="button"
                              onClick={() => setHistoryOpen((s) => !s)}
                              className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-heading"
                            >
                              <span className="inline-flex items-center gap-1">
                                {historyOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                                <History className="h-3.5 w-3.5" /> Adjusted landmarks
                              </span>
                              <span className="text-muted-foreground">
                                {editedIndicesArr.length}
                              </span>
                            </button>
                            {historyOpen && (
                              <ul className="max-h-40 overflow-auto border-t border-border p-1 text-[11px] tabular-nums">
                                {editedIndicesArr.map((i) => (
                                  <li
                                    key={i}
                                    className="flex items-start justify-between gap-2 border-b border-border/60 px-1 py-1 last:border-b-0"
                                  >
                                    <div>
                                      <p className="font-semibold text-heading">
                                        #{i} {LANDMARK_NAMES[i] ?? ""}
                                      </p>
                                      <p className="text-orange-600">
                                        {formatMoveDistance(aiLandmarks[i], landmarks[i])}
                                      </p>
                                    </div>
                                    {editMode && (
                                      <button
                                        type="button"
                                        onClick={() => restoreDraftLandmark(viewKey, i)}
                                        className="rounded-md border border-input bg-background p-1 text-heading hover:bg-accent"
                                        aria-label={`Restore landmark ${i}`}
                                      >
                                        <Undo2 className="h-3 w-3" />
                                      </button>
                                    )}
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => setExpertOpen(false)}
                          className="text-[11px] font-medium text-amber-900 underline"
                        >
                          Hide edit controls
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Tabs */}
                <div className="grid grid-cols-2 gap-1 rounded-md border border-border bg-muted/60 p-0.5">
                  {(
                    [
                      { key: "display", label: "Display" },
                      { key: "measurements", label: "Measurements" },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => setActiveTab(t.key)}
                      className={`rounded px-2 py-1 text-[11px] font-semibold transition ${
                        activeTab === t.key
                          ? "bg-background text-heading shadow-sm"
                          : "text-muted-foreground hover:text-heading"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* ---- Scrollable tab content ---- */}
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {/* ============ DISPLAY TAB ============ */}
                {activeTab === "display" && (
                  <div className="space-y-2">
                    <PanelCollapse
                      title="Overlay Controls"
                      subtitle="Landmarks and measurement overlays"
                      tone="neutral"
                    >
                      <div className="mb-2 flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setAllOverlays(true)}
                          className="rounded-md border border-input bg-background px-2 py-0.5 text-[11px] font-medium text-heading hover:bg-accent"
                        >
                          Show All
                        </button>
                        <button
                          type="button"
                          onClick={() => setAllOverlays(false)}
                          className="rounded-md border border-input bg-background px-2 py-0.5 text-[11px] font-medium text-heading hover:bg-accent"
                        >
                          Hide All
                        </button>
                      </div>
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Landmark display
                      </p>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                        <PrefToggle
                          label="Points"
                          checked={prefs.points}
                          onChange={(v) => setOverlayPrefs(viewKey, { points: v })}
                        />
                        <PrefToggle
                          label="Skeleton"
                          checked={prefs.skeleton}
                          onChange={(v) => setOverlayPrefs(viewKey, { skeleton: v })}
                        />
                        <PrefToggle
                          label="Names"
                          checked={prefs.names}
                          onChange={(v) => setOverlayPrefs(viewKey, { names: v })}
                        />
                        <PrefToggle
                          label="Numbers"
                          checked={prefs.numbers}
                          onChange={(v) => setOverlayPrefs(viewKey, { numbers: v })}
                        />
                        <PrefToggle
                          label="Low confidence"
                          checked={prefs.lowConfidence}
                          onChange={(v) => setOverlayPrefs(viewKey, { lowConfidence: v })}
                        />
                      </div>
                      <p className="mb-1 mt-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Measurement overlays
                      </p>
                      <div className="grid grid-cols-2 gap-x-2 gap-y-1">
                        {coronalMeasurementsSupported ? (
                          <>
                            <PrefToggle
                              label="Head Tilt"
                              checked={prefs.headTilt}
                              onChange={(v) => setOverlayPrefs(viewKey, { headTilt: v })}
                            />
                            <PrefToggle
                              label="Shoulder Tilt"
                              checked={prefs.shoulderTilt}
                              onChange={(v) => setOverlayPrefs(viewKey, { shoulderTilt: v })}
                            />
                            <PrefToggle
                              label="Pelvic Tilt"
                              checked={prefs.pelvicTilt}
                              onChange={(v) => setOverlayPrefs(viewKey, { pelvicTilt: v })}
                            />
                            <PrefToggle
                              label="Trunk Shift"
                              checked={prefs.trunkShift}
                              onChange={(v) => setOverlayPrefs(viewKey, { trunkShift: v })}
                            />
                            <PrefToggle
                              label="Shoulder–Pelvis"
                              checked={prefs.shoulderPelvisAlignment}
                              onChange={(v) =>
                                setOverlayPrefs(viewKey, { shoulderPelvisAlignment: v })
                              }
                            />
                          </>
                        ) : (
                          <>
                            <PrefToggle
                              label="Forward Head"
                              checked={prefs.forwardHeadAlignment}
                              onChange={(v) =>
                                setOverlayPrefs(viewKey, { forwardHeadAlignment: v })
                              }
                            />
                            <PrefToggle
                              label="Torso Inclination"
                              checked={prefs.torsoInclination}
                              onChange={(v) => setOverlayPrefs(viewKey, { torsoInclination: v })}
                            />
                          </>
                        )}
                      </div>
                    </PanelCollapse>

                    <PanelCollapse
                      title="Detection Information"
                      tone="teal"
                      subtitle={
                        landmarks
                          ? `${detectionMatches ? "View verified" : "Check view"} · Confidence: ${
                              detectionSummary
                                ? detectionSummary.confidence.charAt(0).toUpperCase() +
                                  detectionSummary.confidence.slice(1)
                                : "—"
                            }`
                          : "Not analysed"
                      }
                    >
                      <DetectionInfo
                        viewKey={viewKey}
                        view={view}
                        landmarks={landmarks}
                        outcomeStatus={landmarksOutcome?.status ?? null}
                      />
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={runAnalyse}
                          disabled={analysing}
                          className="inline-flex items-center gap-1.5 rounded-md border border-primary bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                        >
                          <Activity className="h-3.5 w-3.5" />
                          {landmarks ? "Re-run Analysis" : "Analyse"}
                        </button>
                        {landmarks && (
                          <button
                            type="button"
                            onClick={() => setLandmarks(viewKey, null)}
                            className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-heading hover:bg-accent"
                          >
                            Clear Analysis
                          </button>
                        )}
                      </div>
                    </PanelCollapse>




                    {/* Developer / verification data */}
                    <PanelCollapse
                      title="Developer Data"
                      tone="neutral"
                      subtitle={landmarks ? `${landmarks.length} points` : "No landmarks"}
                    >
                      {landmarks && aiLandmarks && (
                        <div className="max-h-64 overflow-auto">
                          <table className="w-full text-left text-[10px] tabular-nums">
                            <thead className="text-muted-foreground">
                              <tr>
                                <th className="px-1">#</th>
                                <th className="px-1">Name</th>
                                <th className="px-1">AI (x,y)</th>
                                <th className="px-1">Edit (x,y)</th>
                                <th className="px-1">Δ</th>
                                <th className="px-1">vis</th>
                              </tr>
                            </thead>
                            <tbody>
                              {landmarks.map((l, i) => {
                                const ai = aiLandmarks[i];
                                const edited = editedSet.has(i);
                                const dxn = l.x - ai.x;
                                const dyn = l.y - ai.y;
                                const dist = Math.sqrt(dxn * dxn + dyn * dyn);
                                return (
                                  <tr
                                    key={i}
                                    className={`border-t border-border/60 ${
                                      edited ? "bg-orange-50" : ""
                                    }`}
                                  >
                                    <td className="px-1 py-0.5">{i}</td>
                                    <td className="px-1 py-0.5">{LANDMARK_NAMES[i] ?? ""}</td>
                                    <td className="px-1 py-0.5">
                                      {ai.x.toFixed(3)}, {ai.y.toFixed(3)}
                                    </td>
                                    <td className="px-1 py-0.5">
                                      {edited ? `${l.x.toFixed(3)}, ${l.y.toFixed(3)}` : "—"}
                                    </td>
                                    <td className="px-1 py-0.5">
                                      {edited ? (dist * 100).toFixed(1) + "%" : "—"}
                                    </td>
                                    <td className="px-1 py-0.5">
                                      {typeof l.visibility === "number"
                                        ? l.visibility.toFixed(2)
                                        : "—"}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                      <div className="mt-2 space-y-2">
                        {trunkShiftSupported && (
                          <PanelCollapse title="Trunk Shift Measurement Check" tone="neutral">
                            <TrunkShiftMeasurementCheck
                              aiOutcome={aiTrunkShift}
                              expertOutcome={expertTrunkShift}
                            />
                          </PanelCollapse>
                        )}
                        {trunkShiftSupported && (
                          <PanelCollapse title="Trunk Shift Validation" tone="neutral">
                            <TrunkShiftValidationSection
                              viewKey={viewKey}
                              aiOutcome={aiTrunkShift}
                              expertOutcome={expertTrunkShift}
                            />
                          </PanelCollapse>
                        )}
                        {headTiltSupported && (
                          <PanelCollapse title="Head Tilt Measurement Check" tone="neutral">
                            <HeadTiltMeasurementCheck
                              aiOutcome={aiHeadTilt}
                              expertOutcome={expertHeadTilt}
                            />
                          </PanelCollapse>
                        )}
                        {shoulderPelvisAlignmentSupported && (
                          <PanelCollapse
                            title="Shoulder–Pelvis Alignment Check"
                            tone="neutral"
                          >
                            <ShoulderPelvisAlignmentMeasurementCheck
                              aiOutcome={aiShoulderPelvisAlignment}
                              expertOutcome={expertShoulderPelvisAlignment}
                            />
                          </PanelCollapse>
                        )}
                        {forwardHeadAlignmentSupported && (
                          <PanelCollapse
                            title="Forward Head Alignment Check"
                            tone="neutral"
                          >
                            <ForwardHeadAlignmentMeasurementCheck
                              aiOutcome={aiForwardHeadAlignment}
                              expertOutcome={expertForwardHeadAlignment}
                            />
                          </PanelCollapse>
                        )}
                        {torsoInclinationSupported && (
                          <PanelCollapse title="Torso Inclination Check" tone="neutral">
                            <TorsoInclinationMeasurementCheck
                              aiOutcome={aiTorsoInclination}
                              expertOutcome={expertTorsoInclination}
                            />
                          </PanelCollapse>
                        )}
                      </div>
                    </PanelCollapse>
                  </div>
                )}

                {/* ============ MEASUREMENTS TAB ============ */}
                {activeTab === "measurements" && (
                  <div className="space-y-1.5">
                    {measurementRows.map((row) => {
                      const open = openRow === row.key;
                      return (
                        <div
                          key={row.key}
                          className="rounded-md border border-border border-l-4 border-l-primary bg-background"
                        >
                          <button
                            type="button"
                            onClick={() => setOpenRow(open ? null : row.key)}
                            className="flex w-full items-start justify-between gap-2 px-2.5 py-2 text-left"
                          >
                            <span className="min-w-0">
                              <span className="block text-[12px] font-semibold text-heading">
                                {row.label}
                              </span>
                              <span className="block truncate text-[11px] text-muted-foreground">
                                {row.interpretation}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1">
                              <span className="text-base font-bold tabular-nums text-heading">
                                {row.value}
                              </span>
                              {open ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              )}
                            </span>
                          </button>
                          {open && (
                            <div className="border-t border-border p-2">
                              <PanelCollapse title="View Technical Details" tone="neutral">
                                {row.details}
                              </PanelCollapse>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <p className="pt-1 text-[10px] italic text-muted-foreground">
                      These are image-based posture observations for validation and are
                      not a clinical diagnosis.
                    </p>
                  </div>
                )}

              </div>
              </>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Expert Edit Mode enable-confirmation modal */}
      {showEditWarning && (
        <Modal
          onClose={() => setShowEditWarning(false)}
          title="Expert Edit Mode"
          icon={<AlertTriangle className="h-5 w-5 text-orange-500" />}
        >
          <p className="text-sm text-foreground">
            This mode allows qualified clinicians to manually adjust AI-generated
            landmark positions.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>The original AI landmarks will always be preserved.</li>
            <li>Edited landmarks will be stored separately for research purposes.</li>
            <li>Manual edits do not overwrite the original AI output.</li>
          </ul>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditWarning(false)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-heading hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setEditMode(true);
                setShowEditWarning(false);
              }}
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Enable Expert Edit Mode
            </button>
          </div>
        </Modal>
      )}

      {/* Restore-all confirmation modal */}
      {confirmRestoreAll && (
        <Modal
          onClose={() => setConfirmRestoreAll(false)}
          title="Restore all AI landmarks?"
          icon={<RefreshCcw className="h-5 w-5 text-primary" />}
        >
          <p className="text-sm text-foreground">
            This discards every manual edit for the {currentViewTitle(viewKey, view.side)}{" "}
            view and reverts the display to the original AI landmarks.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmRestoreAll(false)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-heading hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                restoreAllDraft(viewKey);
                setUnsavedChanges(true);
                setFrontValidationSaved(false);
                                setSyncState("idle");
                setValidationPending(false);

                setConfirmRestoreAll(false);
              }}
              className="rounded-md bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Restore AI landmarks
            </button>
          </div>
        </Modal>
      )}

      {pendingAction && (
        <Modal
          onClose={() => setPendingAction(null)}
          title="Discard unsaved landmark edits?"
          icon={<Unlock className="h-5 w-5 text-orange-500" />}
        >
          <p className="text-sm text-foreground">
            You have unsaved landmark edits in Expert Edit Mode. Leaving now will
            discard them. The saved AI or previously-committed expert landmarks
            will remain unchanged.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingAction(null)}
              className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-heading hover:bg-accent"
            >
              Keep editing
            </button>
            <button
              type="button"
              onClick={() => {
                const action = pendingAction;
                setPendingAction(null);
                setUnsavedChanges(false);
                setEditMode(false);
                // Run after edit-mode teardown flushes.
                setTimeout(() => action?.(), 0);
              }}
              className="rounded-md bg-orange-500 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-600"
            >
              Discard and continue
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}


function Modal({
  title,
  icon,
  onClose,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-background p-4 shadow-xl">
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 text-base font-semibold text-heading">
            {icon}
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function formatMoveDistance(a: PoseLandmark, b: PoseLandmark): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.sqrt(dx * dx + dy * dy);
  return `${(dist * 100).toFixed(2)}% of image`;
}

/**
 * Compact collapsible card used by the redesigned right panel.
 * Collapsed state shows only the title and a one-line summary.
 */
function PanelCollapse({
  title,
  subtitle,
  tone = "neutral",
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  tone?: "neutral" | "teal";
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const toneClass =
    tone === "teal" ? "border-teal-200 bg-teal-50/50" : "border-border bg-muted/30";
  return (
    <div className={`rounded-md border ${toneClass}`}>
      <button
        type="button"
        onClick={() => setOpen((s) => !s)}
        className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"
      >
        <span className="min-w-0">
          <span className="block text-[11px] font-semibold text-heading">{title}</span>
          {subtitle && !open && (
            <span className="block truncate text-[10px] text-muted-foreground">
              {subtitle}
            </span>
          )}
        </span>
        {open ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        )}
      </button>
      {open && (
        <div className="border-t border-border bg-background p-2">{children}</div>
      )}
    </div>
  );
}

function SidebarSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="mb-3 rounded-md border border-border">
      <button
        type="button"
        onClick={() => setOpen((s) => !s)}
        className="flex w-full items-center justify-between px-2 py-1.5 text-xs font-semibold text-heading"
      >
        <span>{title}</span>
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>
      {open && <div className="space-y-1.5 border-t border-border p-2">{children}</div>}
    </div>
  );
}

function PrefToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-heading">
      <input
        type="checkbox"
        className="h-3.5 w-3.5 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

function DetectionInfo({
  viewKey,
  view,
  landmarks,
  outcomeStatus,
}: {
  viewKey: ViewKey;
  view: { side: "left" | "right" | null };
  landmarks: PoseLandmark[] | null;
  outcomeStatus: string | null;
}) {
  if (!landmarks) {
    return (
      <div className="text-xs text-muted-foreground">
        {outcomeStatus === "no_pose" && (
          <p className="flex items-start gap-1.5 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5" />
            No human pose detected in this image.
          </p>
        )}
        {outcomeStatus === "multiple" && (
          <p className="flex items-start gap-1.5 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5" />
            More than one person detected — not suitable.
          </p>
        )}
        {outcomeStatus === "error" && (
          <p className="flex items-start gap-1.5 text-destructive">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5" />
            Detection failed. Try re-running the analysis.
          </p>
        )}
        {!outcomeStatus && <p>Analysis has not been run yet.</p>}
      </div>
    );
  }

  const { regions, isPartialBody } = assessRegions(landmarks);
  const orderedKeys: RegionKey[] =
    viewKey === "side"
      ? ["head", "shoulders", "pelvis", "knees", "ankles"]
      : ["head", "shoulders", "pelvis", "knees", "ankles", "feet"];
  const estimation = estimateView(landmarks);
  const selected = selectedAsDetectedView(viewKey, view.side);
  const matches =
    selected !== null && estimation.view !== "oblique" && selected === estimation.view;
  const statusStyle: Record<RegionStatus, string> = {
    available: "text-green border-green/40 bg-green/10",
    low: "text-amber-700 border-amber-400/60 bg-amber-50",
    missing: "text-destructive border-destructive/30 bg-destructive/5",
  };
  const confStyle: Record<DetectionConfidence, string> = {
    high: "text-green border-green/40 bg-green/10",
    medium: "text-amber-700 border-amber-400/60 bg-amber-50",
    low: "text-muted-foreground border-border bg-muted/50",
  };

  return (
    <div className="space-y-2 text-xs">
      <div className={`rounded-md border p-2 ${matches ? "border-green/40 bg-green/10" : "border-amber-400/60 bg-amber-50"}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 font-semibold text-heading">
            {matches ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "#16A34A" }} />
                View verified
              </>
            ) : (
              <>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-800" />
                <span className="text-amber-800">Possible view mismatch</span>
              </>
            )}
          </span>
          <span className={`rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${confStyle[estimation.confidence]}`}>
            {estimation.confidence.charAt(0).toUpperCase() + estimation.confidence.slice(1)}
          </span>
        </div>
        <div className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
          <div className="flex justify-between gap-2">
            <span>Selected</span>
            <span className="font-medium text-heading">
              {detectedViewLabels[selected ?? "oblique"]}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Detected</span>
            <span className="font-medium text-heading">
              {detectedViewLabels[estimation.view]}
            </span>
          </div>
        </div>
      </div>

      {isPartialBody && (
        <p className="flex items-start gap-1.5 rounded-md border border-amber-400/60 bg-amber-50 p-2 text-[11px] text-amber-800">
          <AlertTriangle className="mt-0.5 h-3 w-3 flex-shrink-0" />
          Partial-body pose detected. Full-body posture measurements are not available.
        </p>
      )}

      <div>
        <p className="mb-1 text-[11px] font-semibold text-heading">Visible body regions</p>
        <div className="flex flex-wrap gap-1">
          {orderedKeys.map((k) => (
            <span
              key={k}
              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${statusStyle[regions[k]]}`}
              title={regionStatusLabel[regions[k]]}
            >
              {regionLabels[k]}
              {regions[k] === "available" ? " ✓" : regions[k] === "low" ? " ~" : " ✕"}
            </span>
          ))}
        </div>

      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Zoomable workspace: image + SVG overlay in a shared transform container
// ---------------------------------------------------------------------------

type Prefs = {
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



function ZoomableWorkspace({
  src,
  landmarks,
  aiLandmarks,
  editedSet,
  prefs,
  hideLowConfidenceFace,
  sideView,
  side,
  editMode,
  selectedIndex,
  onSelect,
  onEdit,
  shoulderTilt,
  pelvicTilt,
  trunkShift,
  headTilt,
  shoulderPelvisAlignment,
  forwardHeadAlignment,
  torsoInclination,
}: {
  src: string;
  landmarks: PoseLandmark[] | null;
  aiLandmarks: PoseLandmark[] | null;
  editedSet: Set<number>;
  prefs: Prefs;
  hideLowConfidenceFace: boolean;
  sideView: boolean;
  side: SideOption | null;
  editMode: boolean;
  selectedIndex: number | null;
  onSelect: (i: number | null) => void;
  onEdit: (index: number, coords: { x: number; y: number } | null) => void;
  shoulderTilt: ShoulderTiltResult | null;
  pelvicTilt: PelvicTiltResult | null;
  trunkShift: TrunkShiftResult | null;
  headTilt: HeadTiltResult | null;
  shoulderPelvisAlignment: ShoulderPelvisAlignmentResult | null;
  forwardHeadAlignment: ForwardHeadAlignmentResult | null;
  torsoInclination: TorsoInclinationResult | null;
}) {



  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);

  // Observe viewport size.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      setViewport({ w: el.clientWidth, h: el.clientHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit-to-screen base size (before zoom).
  const fit = useMemo(() => {
    if (!natural || !viewport) return null;
    const scale = Math.min(viewport.w / natural.w, viewport.h / natural.h);
    return { w: natural.w * scale, h: natural.h * scale };
  }, [natural, viewport]);

  const resetView = useCallback(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  }, []);

  // Reset when image changes.
  useEffect(() => {
    resetView();
  }, [src, resetView]);

  const clampOffset = (o: { x: number; y: number }, z: number) => {
    if (!fit || !viewport) return o;
    const w = fit.w * z;
    const h = fit.h * z;
    const maxX = Math.max(0, (w - viewport.w) / 2);
    const maxY = Math.max(0, (h - viewport.h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, o.x)),
      y: Math.max(-maxY, Math.min(maxY, o.y)),
    };
  };

  const zoomBy = (factor: number) => {
    setZoom((z) => {
      const nz = Math.max(0.5, Math.min(3, z * factor));
      setOffset((o) => clampOffset(o, nz));
      return nz;
    });
  };

  const onWheel: React.WheelEventHandler<HTMLDivElement> = (e) => {
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1);
    }
  };

  const onMouseDown: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (dragIndex !== null) return; // landmark drag in progress
    if (zoom <= 1) return;
    setDragging(true);
    dragRef.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onMouseMove: React.MouseEventHandler<HTMLDivElement> = (e) => {
    if (!dragging || !dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setOffset(clampOffset({ x: dragRef.current.ox + dx, y: dragRef.current.oy + dy }, zoom));
  };
  const stopDrag = () => setDragging(false);

  // Convert a client pointer position into normalised landmark coords (0..1).
  const clientToNormalised = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg || !natural) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      return { x: Math.max(0, Math.min(1, nx)), y: Math.max(0, Math.min(1, ny)) };
    },
    [natural],
  );

  // Landmark drag handlers (attached at document level while active).
  useEffect(() => {
    if (dragIndex === null) return;
    const onMove = (ev: PointerEvent) => {
      const c = clientToNormalised(ev.clientX, ev.clientY);
      if (c) onEdit(dragIndex, c);
    };
    const onUp = () => {
      setDragIndex(null);
      onEdit(-1, null); // clear readout
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp, { once: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [dragIndex, clientToNormalised, onEdit]);

  const beginLandmarkDrag = (index: number) => {
    onSelect(index);
    setDragIndex(index);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Controls bar */}
      <div className="flex items-center justify-between gap-2 border-b bg-background px-3 py-2">
        <div className="flex items-center gap-1">
          <IconBtn label="Zoom out" onClick={() => zoomBy(1 / 1.2)}>
            <ZoomOut className="h-3.5 w-3.5" />
          </IconBtn>
          <span className="min-w-[3rem] text-center text-xs font-medium text-heading tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <IconBtn label="Zoom in" onClick={() => zoomBy(1.2)}>
            <ZoomIn className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label="Fit to screen" onClick={resetView}>
            <Maximize2 className="h-3.5 w-3.5" />
          </IconBtn>
          <IconBtn label="Reset view" onClick={resetView}>
            <RefreshCcw className="h-3.5 w-3.5" />
          </IconBtn>
        </div>
        <p className="text-[11px] text-muted-foreground">
          {editMode
            ? "Expert Edit Mode · drag any landmark to reposition"
            : "Scroll to zoom · Drag to pan · Double-click to fit"}
        </p>
      </div>

      <div
        ref={viewportRef}
        className="relative flex-1 overflow-hidden bg-slate-200"
        style={{
          minHeight: "calc(100vh - 180px)",
          cursor:
            dragIndex !== null
              ? "grabbing"
              : zoom > 1
                ? dragging
                  ? "grabbing"
                  : "grab"
                : "default",
        }}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={stopDrag}
        onMouseLeave={stopDrag}
        onDoubleClick={resetView}
      >
        {fit && (
          <div
            className="absolute left-1/2 top-1/2 select-none"
            style={{
              width: fit.w,
              height: fit.h,
              transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
              transformOrigin: "center center",
              willChange: "transform",
            }}
          >
            <img
              src={src}
              alt="Uploaded posture photograph"
              draggable={false}
              className="block h-full w-full object-contain"
              onLoad={(e) => {
                const img = e.currentTarget;
                setNatural({ w: img.naturalWidth, h: img.naturalHeight });
              }}
            />
            {sideView && !side && (
              <div className="pointer-events-none absolute inset-x-4 bottom-4 rounded-md bg-amber-50/95 px-3 py-1.5 text-center text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                {SIDE_NOT_SELECTED_MESSAGE}
              </div>
            )}
            {landmarks && natural && (
              <LandmarkSvg
                svgRef={svgRef}
                landmarks={landmarks}
                aiLandmarks={aiLandmarks}
                editedSet={editedSet}
                natural={natural}
                prefs={prefs}
                hideLowConfidenceFace={hideLowConfidenceFace}
                sideView={sideView}
                side={side}
                editMode={editMode}
                selectedIndex={selectedIndex}
                onLandmarkPointerDown={beginLandmarkDrag}
                shoulderTilt={shoulderTilt}
                pelvicTilt={pelvicTilt}
                trunkShift={trunkShift}
                headTilt={headTilt}
                shoulderPelvisAlignment={shoulderPelvisAlignment}
                forwardHeadAlignment={forwardHeadAlignment}
                torsoInclination={torsoInclination}
              />



            )}
          </div>
        )}
        {/* Hidden image sizer used until natural loaded */}
        {!natural && (
          <img
            src={src}
            alt=""
            className="invisible absolute"
            onLoad={(e) => {
              const img = e.currentTarget;
              setNatural({ w: img.naturalWidth, h: img.naturalHeight });
            }}
          />
        )}
      </div>
    </div>
  );
}

function IconBtn({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-input bg-background text-heading hover:bg-accent"
    >
      {children}
    </button>
  );
}

function LandmarkSvg({
  svgRef,
  landmarks,
  aiLandmarks,
  editedSet,
  natural,
  prefs,
  hideLowConfidenceFace,
  sideView,
  side,
  editMode,
  selectedIndex,
  onLandmarkPointerDown,
  shoulderTilt,
  pelvicTilt,
  trunkShift,
  headTilt,
  shoulderPelvisAlignment,
  forwardHeadAlignment,
  torsoInclination,
}: {
  svgRef: React.RefObject<SVGSVGElement | null>;
  landmarks: PoseLandmark[];
  aiLandmarks: PoseLandmark[] | null;
  editedSet: Set<number>;
  natural: { w: number; h: number };
  prefs: Prefs;
  hideLowConfidenceFace: boolean;
  sideView: boolean;
  side: SideOption | null;
  editMode: boolean;
  selectedIndex: number | null;
  onLandmarkPointerDown: (index: number) => void;
  shoulderTilt: ShoulderTiltResult | null;
  pelvicTilt: PelvicTiltResult | null;
  trunkShift: TrunkShiftResult | null;
  headTilt: HeadTiltResult | null;
  shoulderPelvisAlignment: ShoulderPelvisAlignmentResult | null;
  forwardHeadAlignment: ForwardHeadAlignmentResult | null;
  torsoInclination: TorsoInclinationResult | null;
}) {



  const allowedSide = sideLandmarkSet(side);
  const sideLabels = side ? SIDE_LABELS[side] : null;

  const usable = landmarks.map((l, i) => {
    const v = typeof l.visibility === "number" ? l.visibility : 0;
    const inFrame = l.x >= -0.02 && l.x <= 1.02 && l.y >= -0.02 && l.y <= 1.02;
    if (!inFrame) return "hidden" as const;
    if (hideLowConfidenceFace && FACE_INDICES.has(i) && v < HIGH) return "hidden" as const;
    if (sideView && (!allowedSide || !allowedSide.has(i))) return "hidden" as const;
    if (v >= HIGH) return "high" as const;
    if (v >= LOW) return "med" as const;
    return "low" as const;
  });
  const base = Math.max(natural.w, natural.h);

  return (
    <svg
      ref={svgRef}
      className={`absolute inset-0 h-full w-full ${editMode ? "" : "pointer-events-none"}`}
      viewBox={`0 0 ${natural.w} ${natural.h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {prefs.skeleton && !(sideView && !side) && (
        <g stroke="#14B8A6" strokeOpacity={0.6} strokeWidth={base * 0.004} strokeLinecap="round" fill="none">
          {(sideView ? sideConnections(side) : POSE_CONNECTIONS).map(([a, b], i) => {
            const la = landmarks[a];
            const lb = landmarks[b];
            const ua = usable[a];
            const ub = usable[b];
            if (!la || !lb) return null;
            if (ua === "hidden" || ub === "hidden") return null;
            if (!prefs.lowConfidence && (ua === "low" || ub === "low")) return null;
            return (
              <line
                key={i}
                x1={la.x * natural.w}
                y1={la.y * natural.h}
                x2={lb.x * natural.w}
                y2={lb.y * natural.h}
              />
            );
          })}
        </g>
      )}
      {/* AI ghost markers when editing, to show the original position of edited landmarks */}
      {editMode && aiLandmarks && (
        <g>
          {aiLandmarks.map((l, i) => {
            if (!editedSet.has(i)) return null;
            const r = base * 0.006;
            return (
              <circle
                key={`ghost-${i}`}
                cx={l.x * natural.w}
                cy={l.y * natural.h}
                r={r}
                fill="none"
                stroke="#1E90FF"
                strokeOpacity={0.6}
                strokeDasharray={`${base * 0.006} ${base * 0.004}`}
                strokeWidth={base * 0.002}
              />
            );
          })}
        </g>
      )}
      {prefs.points && (
        <g>
          {landmarks.map((l, i) => {
            const u = usable[i];
            if (u === "hidden") return null;
            if (!prefs.lowConfidence && u === "low") return null;
            const isKey = KEY_LANDMARKS.has(i);
            const isEdited = editedSet.has(i);
            const isSelected = selectedIndex === i;
            const r = (isKey ? base * 0.008 : base * 0.005) * (isSelected ? 1.35 : 1);
            const isClinical = highlightLandmarkSet(sideView, side).has(i);
            let fill = isClinical ? CLINICAL_HIGHLIGHT_COLOR : "#1E90FF";
            let opacity = 1;
            if (u === "med") opacity = 0.6;
            if (u === "low") {
              fill = "#9CA3AF";
              opacity = 0.7;
            }
            if (isEdited) fill = "#F97316"; // orange
            if (isSelected) fill = "#FACC15"; // yellow
            const strokeCol = isSelected ? "#EAB308" : "#FFFFFF";
            const pulse = isClinical && u !== "low" && !isSelected && !editMode;
            return (
              <g key={i} opacity={opacity}>
                <circle
                  className={pulse ? "landmark-pulse" : undefined}
                  cx={l.x * natural.w}
                  cy={l.y * natural.h}
                  r={r}
                  fill={fill}
                  stroke={strokeCol}
                  strokeWidth={base * (isSelected ? 0.003 : 0.0015)}
                  style={{
                    cursor: editMode ? "grab" : "default",
                    pointerEvents: editMode ? "auto" : "none",
                  }}
                  onPointerDown={(ev) => {
                    if (!editMode) return;
                    ev.stopPropagation();
                    ev.preventDefault();
                    onLandmarkPointerDown(i);
                  }}
                />
                {sideView && sideLabels?.[i] && (
                  <text
                    x={l.x * natural.w + (side === "right" ? -(r + base * 0.006) : r + base * 0.006)}
                    y={l.y * natural.h - r - base * 0.004}
                    fontSize={base * 0.022}
                    fill="#0B4F8C"
                    stroke="#FFFFFF"
                    strokeWidth={base * 0.003}
                    paintOrder="stroke"
                    textAnchor={side === "right" ? "end" : "start"}
                    style={{ fontWeight: 700, pointerEvents: "none" }}
                  >
                    {sideLabels[i]}
                  </text>
                )}
                {(prefs.numbers || prefs.names) && (
                  <text
                    x={l.x * natural.w + r + base * 0.004}
                    y={l.y * natural.h + r * 0.4}
                    fontSize={base * 0.018}
                    fill="#0B4F8C"
                    stroke="#FFFFFF"
                    strokeWidth={base * 0.0025}
                    paintOrder="stroke"
                    style={{ fontWeight: 600, pointerEvents: "none" }}
                  >
                    {prefs.numbers ? i : ""}
                    {prefs.numbers && prefs.names && LANDMARK_NAMES[i] ? " " : ""}
                    {prefs.names && LANDMARK_NAMES[i] ? LANDMARK_NAMES[i] : ""}
                  </text>
                )}
              </g>
            );
          })}
        </g>
      )}
      {prefs.shoulderTilt && shoulderTilt && (
        <ShoulderTiltOverlay tilt={shoulderTilt} natural={natural} />
      )}
      {prefs.pelvicTilt && pelvicTilt && (
        <PelvicTiltOverlay tilt={pelvicTilt} natural={natural} />
      )}
      {prefs.trunkShift && trunkShift && (
        <TrunkShiftOverlay shift={trunkShift} natural={natural} />
      )}
      {prefs.headTilt && headTilt && (
        <HeadTiltOverlay tilt={headTilt} natural={natural} />
      )}
      {prefs.shoulderPelvisAlignment && shoulderPelvisAlignment && (
        <ShoulderPelvisAlignmentOverlay
          alignment={shoulderPelvisAlignment}
          natural={natural}
        />
      )}
      {prefs.forwardHeadAlignment && forwardHeadAlignment && (
        <ForwardHeadAlignmentOverlay
          result={forwardHeadAlignment}
          natural={natural}
        />
      )}
      {prefs.torsoInclination && torsoInclination && (
        <TorsoInclinationOverlay
          result={torsoInclination}
          natural={natural}
        />
      )}



    </svg>
  );

}

// ---------------------------------------------------------------------------
// Shoulder Tilt sidebar panel & measurement overlay
// ---------------------------------------------------------------------------

const DIRECTION_OPTIONS: { value: NonNullable<ShoulderTiltValidation["directionAccuracy"]>; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unable", label: "Unable to assess" },
];

const AGREEMENT_OPTIONS: { value: NonNullable<ShoulderTiltValidation["measurementAgreement"]>; label: string }[] = [
  { value: "agree", label: "Agree" },
  { value: "partial", label: "Partially Agree" },
  { value: "disagree", label: "Disagree" },
  { value: "unable", label: "Unable to assess" },
];

function ShoulderTiltPanel({
  viewKey,
  supported,
  aiOutcome,
  expertOutcome,
  validation,
  onValidationChange,
}: {
  viewKey: ViewKey;
  supported: boolean;
  aiOutcome: ShoulderTiltOutcome;
  expertOutcome: ShoulderTiltOutcome | null;
  validation: ShoulderTiltValidation;
  onValidationChange: (patch: Partial<ShoulderTiltValidation>) => void;
}) {
  const [devOpen, setDevOpen] = useState(false);

  if (!supported) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Shoulder Tilt is not applicable to this view.
      </p>
    );
  }

  const hasReferenceValue = validation.referenceValue.trim().length > 0;
  const reviewLabel = hasReferenceValue
    ? "Independent reference recorded"
    : "Expert visual assessment";

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {shoulderTiltUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : (
        <>
          <MeasurementCard
            label="AI Shoulder Tilt"
            tilt={aiOutcome}
            tone="ai"
          />
          {expertOutcome && expertOutcome.available && (
            <MeasurementCard
              label="Expert-Corrected Shoulder Tilt"
              tilt={expertOutcome}
              tone="expert"
            />
          )}
          {expertOutcome && !expertOutcome.available && (
            <p className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-[11px] text-amber-800">
              Expert-corrected result unavailable:{" "}
              {shoulderTiltUnavailableMessage(expertOutcome.reason).toLowerCase()}
            </p>
          )}
          {expertOutcome && expertOutcome.available && aiOutcome.available && (
            <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
              Absolute Difference:{" "}
              {absoluteAngleDifference(
                aiOutcome.angleDegrees,
                expertOutcome.angleDegrees,
              ).toFixed(1)}
              °
            </p>
          )}
          <p className="text-[13px] italic text-muted-foreground">
            This is an image-based posture measurement and not a diagnosis.
            Shoulder asymmetry may be influenced by patient positioning, camera
            tilt, clothing, landmark placement, and image perspective.
          </p>

          <p className="text-[10px] text-muted-foreground">
            Direction is reported from the patient's anatomical perspective,
            based on the selected view ({viewKey === "back" ? "Back" : "Front"}).
          </p>
        </>
      )}

      {/* Physiotherapist validation */}
      <div className="mt-3 rounded-md border border-border p-2">
        <p className="mb-1 text-[11px] font-semibold text-heading">
          Physiotherapist Validation
        </p>
        <p className="text-[11px] font-medium text-heading">Direction Accuracy</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {DIRECTION_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.directionAccuracy === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`st-dir-${viewKey}`}
                className="sr-only"
                checked={validation.directionAccuracy === opt.value}
                onChange={() => onValidationChange({ directionAccuracy: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-medium text-heading">
          Measurement Agreement
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {AGREEMENT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.measurementAgreement === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`st-agree-${viewKey}`}
                className="sr-only"
                checked={validation.measurementAgreement === opt.value}
                onChange={() => onValidationChange({ measurementAgreement: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference (°)
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={validation.referenceValue}
              onChange={(e) => onValidationChange({ referenceValue: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
              placeholder="—"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference method
            <select
              value={validation.referenceMethod}
              onChange={(e) => onValidationChange({ referenceMethod: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            >
              <option value="">Select…</option>
              {SHOULDER_TILT_REFERENCE_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <textarea
          rows={2}
          className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          placeholder="Comments…"
          value={validation.comments}
          onChange={(e) => onValidationChange({ comments: e.target.value })}
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Review label: <span className="font-medium text-heading">{reviewLabel}</span>
        </p>
      </div>

      {/* Developer calculation details */}
      {aiOutcome.available && (
        <div className="rounded-md border border-border">
          <button
            type="button"
            onClick={() => setDevOpen((s) => !s)}
            className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-heading"
          >
            <span className="inline-flex items-center gap-1">
              {devOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Shoulder Tilt Calculation Details
            </span>
          </button>
          {devOpen && (
            <div className="border-t border-border p-2 text-[11px] tabular-nums text-foreground">
              <ShoulderTiltDevRows label="AI" tilt={aiOutcome} />
              {expertOutcome && expertOutcome.available && (
                <ShoulderTiltDevRows label="Expert" tilt={expertOutcome} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MeasurementCard({
  label,
  tilt,
  tone,
}: {
  label: string;
  tilt: ShoulderTiltResult;
  tone: "ai" | "expert";
}) {
  const border =
    tone === "expert"
      ? "border-orange-300 bg-orange-50/60"
      : "border-primary/30 bg-accent/40";
  return (
    <div className={`rounded-md border p-3 ${border}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-heading">
        {label}
      </p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-heading leading-none">
        {tilt.angleDegreesRounded.toFixed(1)}°
      </p>
      <p className="mt-2 text-base font-semibold text-heading">
        {elevatedShoulderLabel(tilt.elevated)}
      </p>
      <div className="mt-2 text-[11px] text-[#4A4A4A]">
        <p className="font-semibold text-heading">Landmarks</p>
        <ul className="ml-3 list-disc">
          <li>Left Shoulder</li>
          <li>Right Shoulder</li>
        </ul>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Source:{" "}
        <span className="font-semibold text-heading">
          {tilt.source === "ai" ? "AI Analysis" : "Expert Corrected"}
        </span>
      </p>
    </div>
  );
}


function ShoulderTiltDevRows({
  label,
  tilt,
}: {
  label: string;
  tilt: ShoulderTiltResult;
}) {
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-[11px] font-semibold text-heading">{label}</p>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        <span>Left shoulder (x, y)</span>
        <span>
          {tilt.leftShoulder.x.toFixed(4)}, {tilt.leftShoulder.y.toFixed(4)}
        </span>
        <span>Right shoulder (x, y)</span>
        <span>
          {tilt.rightShoulder.x.toFixed(4)}, {tilt.rightShoulder.y.toFixed(4)}
        </span>
        <span>ΔX</span>
        <span>{tilt.deltaX.toFixed(4)}</span>
        <span>ΔY</span>
        <span>{tilt.deltaY.toFixed(4)}</span>
        <span>Raw angle (°)</span>
        <span>{tilt.rawAngleDegrees.toFixed(3)}</span>
        <span>Normalised (°)</span>
        <span>{tilt.angleDegrees.toFixed(3)}</span>
        <span>Rounded (°)</span>
        <span>{tilt.angleDegreesRounded.toFixed(1)}</span>
        <span>Elevated shoulder</span>
        <span>{tilt.elevated}</span>
        <span>View</span>
        <span>{tilt.view}</span>
      </div>
    </div>
  );
}

function ShoulderTiltOverlay({
  tilt,
  natural,
}: {
  tilt: ShoulderTiltResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const lx = tilt.leftShoulder.x * natural.w;
  const ly = tilt.leftShoulder.y * natural.h;
  const rx = tilt.rightShoulder.x * natural.w;
  const ry = tilt.rightShoulder.y * natural.h;
  // Horizontal reference through the left shoulder, matching the span
  // of the shoulder line so it stays visually anchored.
  const hx = rx;
  const hy = ly;
  // Label position: midpoint, offset upward.
  const mx = (lx + rx) / 2;
  const my = (ly + ry) / 2 - base * 0.03;
  const color = "#D946EF"; // measurement colour distinct from skeleton/landmarks
  return (
    <g pointerEvents="none">
      {/* Horizontal reference */}
      <line
        x1={lx}
        y1={ly}
        x2={hx}
        y2={hy}
        stroke={color}
        strokeOpacity={0.7}
        strokeDasharray={`${base * 0.008} ${base * 0.006}`}
        strokeWidth={stroke * 0.7}
      />
      {/* Shoulder connection */}
      <line
        x1={lx}
        y1={ly}
        x2={rx}
        y2={ry}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {/* Anatomical abbreviations (no numeric values on the image) */}
      <text
        x={lx + (lx <= rx ? -base * 0.011 : base * 0.011)}
        y={ly - base * 0.0088}
        textAnchor={lx <= rx ? "end" : "start"}
        fontSize={base * 0.022}
        fill="#D946A6"
        stroke="#FFFFFF"
        strokeWidth={base * 0.003}
        paintOrder="stroke"
        style={{ fontWeight: 700 }}
      >
        LS
      </text>
      <text
        x={rx + (lx <= rx ? base * 0.011 : -base * 0.011)}
        y={ry - base * 0.0088}
        textAnchor={lx <= rx ? "start" : "end"}
        fontSize={base * 0.022}
        fill="#D946A6"
        stroke="#FFFFFF"
        strokeWidth={base * 0.003}
        paintOrder="stroke"
        style={{ fontWeight: 700 }}
      >
        RS
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Pelvic Tilt (Phase 4B) sidebar panel & measurement overlay
// ---------------------------------------------------------------------------

const PELVIC_DIRECTION_OPTIONS: { value: NonNullable<PelvicTiltValidation["directionAccuracy"]>; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unable", label: "Unable to assess" },
];

const PELVIC_AGREEMENT_OPTIONS: { value: NonNullable<PelvicTiltValidation["measurementAgreement"]>; label: string }[] = [
  { value: "agree", label: "Agree" },
  { value: "partial", label: "Partially Agree" },
  { value: "disagree", label: "Disagree" },
  { value: "unable", label: "Unable to assess" },
];

function PelvicTiltPanel({
  viewKey,
  supported,
  aiOutcome,
  expertOutcome,
  validation,
  onValidationChange,
}: {
  viewKey: ViewKey;
  supported: boolean;
  aiOutcome: PelvicTiltOutcome;
  expertOutcome: PelvicTiltOutcome | null;
  validation: PelvicTiltValidation;
  onValidationChange: (patch: Partial<PelvicTiltValidation>) => void;
}) {
  const [devOpen, setDevOpen] = useState(false);

  if (!supported) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Pelvic Tilt is not applicable to this view.
      </p>
    );
  }

  const hasReferenceValue = validation.referenceValue.trim().length > 0;
  const reviewLabel = hasReferenceValue
    ? "Independent reference recorded"
    : "Expert visual assessment";

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {pelvicTiltUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : (
        <>
          <PelvicMeasurementCard
            label="AI Pelvic Tilt"
            tilt={aiOutcome}
            tone="ai"
          />
          {expertOutcome && expertOutcome.available && (
            <PelvicMeasurementCard
              label="Expert-Corrected Pelvic Tilt"
              tilt={expertOutcome}
              tone="expert"
            />
          )}
          {expertOutcome && !expertOutcome.available && (
            <p className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-[11px] text-amber-800">
              Expert-corrected result unavailable:{" "}
              {pelvicTiltUnavailableMessage(expertOutcome.reason).toLowerCase()}
            </p>
          )}
          {expertOutcome && expertOutcome.available && aiOutcome.available && (
            <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
              Absolute Difference:{" "}
              {absolutePelvicAngleDifference(
                aiOutcome.angleDegrees,
                expertOutcome.angleDegrees,
              ).toFixed(1)}
              °
            </p>
          )}
          <p className="text-[13px] italic text-muted-foreground">
            This is an image-based posture measurement and not a diagnosis.
            Pelvic asymmetry may be influenced by patient positioning, camera
            tilt, clothing, landmark placement, and image perspective.
          </p>
          <p className="text-[10px] text-muted-foreground">
            Direction is reported from the patient's anatomical perspective,
            based on the selected view ({viewKey === "back" ? "Back" : "Front"}).
          </p>
        </>
      )}

      {/* Physiotherapist validation */}
      <div className="mt-3 rounded-md border border-border p-2">
        <p className="mb-1 text-[11px] font-semibold text-heading">
          Physiotherapist Validation
        </p>
        <p className="text-[11px] font-medium text-heading">Direction Accuracy</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {PELVIC_DIRECTION_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.directionAccuracy === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`pt-dir-${viewKey}`}
                className="sr-only"
                checked={validation.directionAccuracy === opt.value}
                onChange={() => onValidationChange({ directionAccuracy: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-medium text-heading">
          Measurement Agreement
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {PELVIC_AGREEMENT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.measurementAgreement === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`pt-agree-${viewKey}`}
                className="sr-only"
                checked={validation.measurementAgreement === opt.value}
                onChange={() => onValidationChange({ measurementAgreement: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference (°)
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={validation.referenceValue}
              onChange={(e) => onValidationChange({ referenceValue: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
              placeholder="—"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference method
            <select
              value={validation.referenceMethod}
              onChange={(e) => onValidationChange({ referenceMethod: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            >
              <option value="">Select…</option>
              {PELVIC_TILT_REFERENCE_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <textarea
          rows={2}
          className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          placeholder="Comments…"
          value={validation.comments}
          onChange={(e) => onValidationChange({ comments: e.target.value })}
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Review label: <span className="font-medium text-heading">{reviewLabel}</span>
        </p>
      </div>

      {/* Developer calculation details */}
      {aiOutcome.available && (
        <div className="rounded-md border border-border">
          <button
            type="button"
            onClick={() => setDevOpen((s) => !s)}
            className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-heading"
          >
            <span className="inline-flex items-center gap-1">
              {devOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Pelvic Tilt Calculation Details
            </span>
          </button>
          {devOpen && (
            <div className="border-t border-border p-2 text-[11px] tabular-nums text-foreground">
              <PelvicTiltDevRows label="AI" tilt={aiOutcome} />
              {expertOutcome && expertOutcome.available && (
                <PelvicTiltDevRows label="Expert" tilt={expertOutcome} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function PelvicMeasurementCard({
  label,
  tilt,
  tone,
}: {
  label: string;
  tilt: PelvicTiltResult;
  tone: "ai" | "expert";
}) {
  const border =
    tone === "expert"
      ? "border-orange-300 bg-orange-50/60"
      : "border-primary/30 bg-accent/40";
  return (
    <div className={`rounded-md border p-3 ${border}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-heading">
        {label}
      </p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-heading leading-none">
        {tilt.angleDegreesRounded.toFixed(1)}°
      </p>
      <p className="mt-2 text-base font-semibold text-heading">
        {elevatedPelvisLabel(tilt.elevated)}
      </p>
      <div className="mt-2 text-[11px] text-[#4A4A4A]">
        <p className="font-semibold text-heading">Landmarks</p>
        <ul className="ml-3 list-disc">
          <li>Left Hip</li>
          <li>Right Hip</li>
        </ul>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Source:{" "}
        <span className="font-semibold text-heading">
          {tilt.source === "ai" ? "AI Analysis" : "Expert Corrected"}
        </span>
      </p>
    </div>
  );
}

function PelvicTiltDevRows({
  label,
  tilt,
}: {
  label: string;
  tilt: PelvicTiltResult;
}) {
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-[11px] font-semibold text-heading">{label}</p>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        <span>Left hip (x, y)</span>
        <span>
          {tilt.leftHip.x.toFixed(4)}, {tilt.leftHip.y.toFixed(4)}
        </span>
        <span>Right hip (x, y)</span>
        <span>
          {tilt.rightHip.x.toFixed(4)}, {tilt.rightHip.y.toFixed(4)}
        </span>
        <span>ΔX</span>
        <span>{tilt.deltaX.toFixed(4)}</span>
        <span>ΔY</span>
        <span>{tilt.deltaY.toFixed(4)}</span>
        <span>Raw angle (°)</span>
        <span>{tilt.rawAngleDegrees.toFixed(3)}</span>
        <span>Normalised (°)</span>
        <span>{tilt.angleDegrees.toFixed(3)}</span>
        <span>Rounded (°)</span>
        <span>{tilt.angleDegreesRounded.toFixed(1)}</span>
        <span>Direction</span>
        <span>{tilt.elevated}</span>
        <span>L visibility</span>
        <span>{(tilt.leftHip.visibility ?? 0).toFixed(3)}</span>
        <span>R visibility</span>
        <span>{(tilt.rightHip.visibility ?? 0).toFixed(3)}</span>
        <span>View</span>
        <span>{tilt.view}</span>
      </div>
    </div>
  );
}

function PelvicTiltOverlay({
  tilt,
  natural,
}: {
  tilt: PelvicTiltResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const lx = tilt.leftHip.x * natural.w;
  const ly = tilt.leftHip.y * natural.h;
  const rx = tilt.rightHip.x * natural.w;
  const ry = tilt.rightHip.y * natural.h;
  const hx = rx;
  const hy = ly;
  const mx = (lx + rx) / 2;
  const my = (ly + ry) / 2 + base * 0.04;
  // Distinct measurement colour from shoulder tilt (magenta) — use cyan.
  const color = "#06B6D4";
  return (
    <g pointerEvents="none">
      <line
        x1={lx}
        y1={ly}
        x2={hx}
        y2={hy}
        stroke={color}
        strokeOpacity={0.7}
        strokeDasharray={`${base * 0.008} ${base * 0.006}`}
        strokeWidth={stroke * 0.7}
      />
      <line
        x1={lx}
        y1={ly}
        x2={rx}
        y2={ry}
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {/* Anatomical abbreviations (no numeric values on the image) */}
      <text
        x={lx + (lx <= rx ? -base * 0.011 : base * 0.011)}
        y={ly - base * 0.0088}
        textAnchor={lx <= rx ? "end" : "start"}
        fontSize={base * 0.022}
        fill="#D946A6"
        stroke="#FFFFFF"
        strokeWidth={base * 0.003}
        paintOrder="stroke"
        style={{ fontWeight: 700 }}
      >
        LH
      </text>
      <text
        x={rx + (lx <= rx ? base * 0.011 : -base * 0.011)}
        y={ry - base * 0.0088}
        textAnchor={lx <= rx ? "start" : "end"}
        fontSize={base * 0.022}
        fill="#D946A6"
        stroke="#FFFFFF"
        strokeWidth={base * 0.003}
        paintOrder="stroke"
        style={{ fontWeight: 700 }}
      >
        RH
      </text>
    </g>
  );
}

// ---------------------------------------------------------------------------
// Trunk Shift (Phase 4C) sidebar panel & measurement overlay
// ---------------------------------------------------------------------------

const TRUNK_DIRECTION_OPTIONS: { value: NonNullable<TrunkShiftValidation["directionAccuracy"]>; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unable", label: "Unable to assess" },
];

const TRUNK_AGREEMENT_OPTIONS: { value: NonNullable<TrunkShiftValidation["measurementAgreement"]>; label: string }[] = [
  { value: "agree", label: "Agree" },
  { value: "partial", label: "Partially Agree" },
  { value: "disagree", label: "Disagree" },
  { value: "unable", label: "Unable to assess" },
];

function TrunkShiftPanel({
  viewKey,
  supported,
  aiOutcome,
  expertOutcome,
  validation,
  onValidationChange,
}: {
  viewKey: ViewKey;
  supported: boolean;
  aiOutcome: TrunkShiftOutcome;
  expertOutcome: TrunkShiftOutcome | null;
  validation: TrunkShiftValidation;
  onValidationChange: (patch: Partial<TrunkShiftValidation>) => void;
}) {
  const [devOpen, setDevOpen] = useState(false);

  if (!supported) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Trunk Shift is not applicable to this view.
      </p>
    );
  }

  const hasReferenceValue = validation.referenceValue.trim().length > 0;
  const reviewLabel = hasReferenceValue
    ? "Independent reference recorded"
    : "Expert visual assessment";

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {trunkShiftUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : (
        <>
          <TrunkShiftMeasurementCard
            label="AI Trunk Shift"
            shift={aiOutcome}
            tone="ai"
          />
          {expertOutcome && expertOutcome.available && (
            <TrunkShiftMeasurementCard
              label="Expert-Corrected Trunk Shift"
              shift={expertOutcome}
              tone="expert"
            />
          )}
          {expertOutcome && !expertOutcome.available && (
            <p className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-[11px] text-amber-800">
              Expert-corrected result unavailable:{" "}
              {trunkShiftUnavailableMessage(expertOutcome.reason).toLowerCase()}
            </p>
          )}
          {expertOutcome && expertOutcome.available && aiOutcome.available && (
            <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
              Absolute Difference:{" "}
              {absoluteTrunkShiftDifference(
                aiOutcome.shiftPercent,
                expertOutcome.shiftPercent,
              ).toFixed(1)}
              % of shoulder width
            </p>
          )}
          <p className="text-[13px] italic text-muted-foreground">
            Trunk Shift is a relative photographic measurement — expressed as a
            percentage of shoulder width — and is not a diagnosis. Apparent
            shift may be influenced by patient positioning, camera tilt,
            clothing, landmark placement, and image perspective.
          </p>
          <p className="text-[10px] text-muted-foreground">
            Direction is reported from the patient's anatomical perspective,
            based on the selected view ({viewKey === "back" ? "Back" : "Front"}).
          </p>
        </>
      )}

      {/* Physiotherapist validation */}
      <div className="mt-3 rounded-md border border-border p-2">
        <p className="mb-1 text-[11px] font-semibold text-heading">
          Physiotherapist Validation
        </p>
        <p className="text-[11px] font-medium text-heading">Direction Accuracy</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {TRUNK_DIRECTION_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.directionAccuracy === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`ts-dir-${viewKey}`}
                className="sr-only"
                checked={validation.directionAccuracy === opt.value}
                onChange={() => onValidationChange({ directionAccuracy: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-medium text-heading">
          Measurement Agreement
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {TRUNK_AGREEMENT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.measurementAgreement === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`ts-agree-${viewKey}`}
                className="sr-only"
                checked={validation.measurementAgreement === opt.value}
                onChange={() => onValidationChange({ measurementAgreement: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference value
            <input
              type="text"
              inputMode="decimal"
              value={validation.referenceValue}
              onChange={(e) => onValidationChange({ referenceValue: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
              placeholder="—"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[11px] text-heading">
            Reference unit
            <select
              value={validation.referenceUnit}
              onChange={(e) => onValidationChange({ referenceUnit: e.target.value })}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            >
              <option value="">Select…</option>
              {TRUNK_SHIFT_REFERENCE_UNITS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="mt-2 flex flex-col gap-0.5 text-[11px] text-heading">
          Reference method
          <select
            value={validation.referenceMethod}
            onChange={(e) => onValidationChange({ referenceMethod: e.target.value })}
            className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          >
            <option value="">Select…</option>
            {TRUNK_SHIFT_REFERENCE_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <textarea
          rows={2}
          className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          placeholder="Comments…"
          value={validation.comments}
          onChange={(e) => onValidationChange({ comments: e.target.value })}
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Review label: <span className="font-medium text-heading">{reviewLabel}</span>
        </p>
      </div>

      {/* Developer calculation details */}
      {aiOutcome.available && (
        <div className="rounded-md border border-border">
          <button
            type="button"
            onClick={() => setDevOpen((s) => !s)}
            className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-heading"
          >
            <span className="inline-flex items-center gap-1">
              {devOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Trunk Shift Calculation Details
            </span>
          </button>
          {devOpen && (
            <div className="border-t border-border p-2 text-[11px] tabular-nums text-foreground">
              <TrunkShiftDevRows label="AI" shift={aiOutcome} />
              {expertOutcome && expertOutcome.available && (
                <TrunkShiftDevRows label="Expert" shift={expertOutcome} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TrunkShiftMeasurementCard({
  label,
  shift,
  tone,
}: {
  label: string;
  shift: TrunkShiftResult;
  tone: "ai" | "expert";
}) {
  const border =
    tone === "expert"
      ? "border-orange-300 bg-orange-50/60"
      : "border-primary/30 bg-accent/40";
  return (
    <div className={`rounded-md border p-3 ${border}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-heading">
        {label}
      </p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-heading leading-none">
        {shift.shiftPercentRounded.toFixed(1)}%
      </p>
      <p className="mt-2 text-base font-semibold text-heading">
        {trunkShiftDirectionLabel(shift.direction)}
      </p>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Normalized displacement:{" "}
        <span className="font-semibold text-heading tabular-nums">
          {shift.shiftPercentRounded.toFixed(1)}%
        </span>
      </p>
      <div className="mt-2 text-[11px] text-[#4A4A4A]">
        <p className="font-semibold text-heading">Landmarks</p>
        <ul className="ml-3 list-disc">
          <li>Left Shoulder</li>
          <li>Right Shoulder</li>
          <li>Left Hip</li>
          <li>Right Hip</li>
        </ul>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Source:{" "}
        <span className="font-semibold text-heading">
          {shift.source === "ai" ? "AI Analysis" : "Expert Corrected"}
        </span>
      </p>
    </div>
  );
}

function TrunkShiftDevRows({
  label,
  shift,
}: {
  label: string;
  shift: TrunkShiftResult;
}) {
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-[11px] font-semibold text-heading">{label}</p>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        <span>Shoulder mid (x, y)</span>
        <span>
          {shift.shoulderMid.x.toFixed(4)}, {shift.shoulderMid.y.toFixed(4)}
        </span>
        <span>Pelvis mid (x, y)</span>
        <span>
          {shift.pelvisMid.x.toFixed(4)}, {shift.pelvisMid.y.toFixed(4)}
        </span>
        <span>Shoulder width</span>
        <span>{shift.shoulderWidth.toFixed(4)}</span>
        <span>Raw shift (image-x)</span>
        <span>{shift.rawShift.toFixed(4)}</span>
        <span>Shift %</span>
        <span>{shift.shiftPercent.toFixed(3)}</span>
        <span>Rounded %</span>
        <span>{shift.shiftPercentRounded.toFixed(1)}</span>
        <span>Direction</span>
        <span>{shift.direction}</span>
        <span>View</span>
        <span>{shift.view}</span>
      </div>
    </div>
  );
}

function TrunkShiftOverlay({
  shift,
  natural,
}: {
  shift: TrunkShiftResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const sx = shift.shoulderMid.x * natural.w;
  const sy = shift.shoulderMid.y * natural.h;
  const px = shift.pelvisMid.x * natural.w;
  const py = shift.pelvisMid.y * natural.h;
  // Per validation spec: grey vertical ref, blue shoulder mid, green pelvic
  // mid, orange arrow + label.
  const refColor = "#4B5563";
  const shoulderColor = "#1E90FF";
  const pelvisColor = "#22C55E";
  const arrowColor = "#F97316";
  const topY = Math.min(sy, py) - base * 0.05;
  const bottomY = Math.max(sy, py) + base * 0.02;
  const arrowY = sy;
  const arrowStartX = px;
  const arrowEndX = sx;
  const arrowDir = arrowEndX >= arrowStartX ? 1 : -1;
  const head = base * 0.012;
  return (
    <g pointerEvents="none">
      {/* Vertical reference through pelvic midpoint */}
      <line
        x1={px}
        y1={topY}
        x2={px}
        y2={bottomY}
        stroke={refColor}
        strokeOpacity={0.85}
        strokeDasharray={`${base * 0.008} ${base * 0.006}`}
        strokeWidth={stroke * 0.7}
      />
      {/* Shoulder midpoint (blue) */}
      <circle cx={sx} cy={sy} r={base * 0.009} fill={shoulderColor} stroke="#FFFFFF" strokeWidth={base * 0.0018} />
      {/* Pelvic midpoint (green) */}
      <circle cx={px} cy={py} r={base * 0.009} fill={pelvisColor} stroke="#FFFFFF" strokeWidth={base * 0.0018} />
      {/* Horizontal arrow from pelvic reference to shoulder midpoint (orange) */}
      <line
        x1={arrowStartX}
        y1={arrowY}
        x2={arrowEndX}
        y2={arrowY}
        stroke={arrowColor}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      <polyline
        points={`${arrowEndX - head * arrowDir},${arrowY - head * 0.6} ${arrowEndX},${arrowY} ${arrowEndX - head * arrowDir},${arrowY + head * 0.6}`}
        fill="none"
        stroke={arrowColor}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Numeric values are intentionally not drawn on the image */}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Trunk Shift Validation (inspection-only) — surfaces raw landmark data,
// midpoints, calculation intermediates, direction decision logic, a clinical
// spot-check panel, automatic consistency warnings, and a dev "test mode"
// comparison against operator-entered expected values. Does NOT modify the
// Trunk Shift algorithm.
// ---------------------------------------------------------------------------

type PhysioAssessment =
  | "yes"
  | "over"
  | "under"
  | "wrong_direction"
  | "unable"
  | "";

const PHYSIO_OPTIONS: { value: Exclude<PhysioAssessment, "">; label: string }[] = [
  { value: "yes", label: "Yes" },
  { value: "over", label: "Slightly Overestimated" },
  { value: "under", label: "Slightly Underestimated" },
  { value: "wrong_direction", label: "Incorrect Direction" },
  { value: "unable", label: "Unable to Assess" },
];

type ExpectedDirection = "left" | "right" | "centred" | "";

function TrunkShiftValidationSection({
  viewKey,
  aiOutcome,
  expertOutcome,
}: {
  viewKey: ViewKey;
  aiOutcome: TrunkShiftOutcome;
  expertOutcome: TrunkShiftOutcome | null;
}) {
  const active: TrunkShiftResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  const [physio, setPhysio] = useState<PhysioAssessment>("");
  const [physioComments, setPhysioComments] = useState("");
  const [expectedDir, setExpectedDir] = useState<ExpectedDirection>("");
  const [expectedPct, setExpectedPct] = useState("");

  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        {aiOutcome.available === false
          ? trunkShiftUnavailableMessage(aiOutcome.reason)
          : "Trunk Shift result not yet available."}
      </p>
    );
  }

  const source: "AI" | "Expert" = active.source === "expert" ? "Expert" : "AI";

  // Warnings.
  const warnings: string[] = [];
  if (active.shoulderWidth < 0.05) {
    warnings.push("Shoulder width is extremely small (< 5% of image).");
  }
  const outOfFrame = (p: { x: number; y: number }) =>
    p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1;
  if (outOfFrame(active.shoulderMid) || outOfFrame(active.pelvisMid)) {
    warnings.push("A computed midpoint lies outside the image frame.");
  }
  if (active.shiftPercent > 30) {
    warnings.push("Shift percentage exceeds 30% — verify landmark placement.");
  }
  const lms = [active.leftShoulder, active.rightShoulder, active.leftHip, active.rightHip];
  if (lms.some((l) => (typeof l.visibility === "number" ? l.visibility : 0) < 0.6)) {
    warnings.push("One or more source landmarks have low visibility (< 0.6).");
  }
  const sMinX = Math.min(active.leftShoulder.x, active.rightShoulder.x);
  const sMaxX = Math.max(active.leftShoulder.x, active.rightShoulder.x);
  if (active.shoulderMid.x < sMinX || active.shoulderMid.x > sMaxX) {
    warnings.push("Shoulder midpoint lies outside the shoulder line.");
  }
  const pMinX = Math.min(active.leftHip.x, active.rightHip.x);
  const pMaxX = Math.max(active.leftHip.x, active.rightHip.x);
  if (active.pelvisMid.x < pMinX || active.pelvisMid.x > pMaxX) {
    warnings.push("Pelvic midpoint lies outside the pelvis line.");
  }

  // Direction reasoning.
  const diff = active.shoulderMid.x - active.pelvisMid.x;
  const directionReason =
    active.direction === "centred"
      ? `|shift%| (${active.shiftPercent.toFixed(2)}) < centred tolerance — reported as centred.`
      : active.view === "front"
        ? `Front view: image-x diff ${diff >= 0 ? "positive" : "negative"} → patient ${diff > 0 ? "LEFT" : "RIGHT"} (camera-facing mirror).`
        : `Back view: image-x diff ${diff >= 0 ? "positive" : "negative"} → patient ${diff > 0 ? "RIGHT" : "LEFT"} (patient facing away).`;

  const expectedPctNum = expectedPct.trim() === "" ? null : Number(expectedPct);
  const testModeReady =
    expectedDir !== "" &&
    expectedPctNum !== null &&
    Number.isFinite(expectedPctNum);
  const directionMatch = expectedDir !== "" && expectedDir === active.direction;
  const absDiff =
    expectedPctNum !== null && Number.isFinite(expectedPctNum)
      ? Math.round(Math.abs(expectedPctNum - active.shiftPercent) * 10) / 10
      : null;

  const kv = (k: string, v: React.ReactNode) => (
    <>
      <span className="text-muted-foreground">{k}</span>
      <span className="text-heading">{v}</span>
    </>
  );

  const lmBlock = (title: string, id: number, l: { x: number; y: number; visibility?: number }) => (
    <div className="rounded border border-border/70 p-1.5">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">{title}</p>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
        {kv("ID", id)}
        {kv("X", l.x.toFixed(4))}
        {kv("Y", l.y.toFixed(4))}
        {kv("Vis", (typeof l.visibility === "number" ? l.visibility : 0).toFixed(3))}
      </div>
    </div>
  );

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="text-[10px] text-muted-foreground">
        Source: <span className="font-semibold text-heading">{source}</span> · View:{" "}
        <span className="font-semibold text-heading">{viewKey}</span>
      </p>

      {/* Landmarks */}
      <div className="grid grid-cols-2 gap-1.5">
        {lmBlock("Left Shoulder", 11, active.leftShoulder)}
        {lmBlock("Right Shoulder", 12, active.rightShoulder)}
        {lmBlock("Left Hip", 23, active.leftHip)}
        {lmBlock("Right Hip", 24, active.rightHip)}
      </div>

      {/* Midpoints */}
      <div className="rounded border border-border/70 p-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">Midpoints</p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
          {kv("Shoulder X", active.shoulderMid.x.toFixed(4))}
          {kv("Shoulder Y", active.shoulderMid.y.toFixed(4))}
          {kv("Pelvic X", active.pelvisMid.x.toFixed(4))}
          {kv("Pelvic Y", active.pelvisMid.y.toFixed(4))}
        </div>
      </div>

      {/* Calculation */}
      <div className="rounded border border-border/70 p-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">Calculation</p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
          {kv("Horizontal Δ (raw)", (active.shoulderMid.x - active.pelvisMid.x).toFixed(4))}
          {kv("Shoulder Width", active.shoulderWidth.toFixed(4))}
          {kv("Normalized Shift", (Math.abs(active.rawShift) / (active.shoulderWidth || 1)).toFixed(4))}
          {kv("Displayed %", `${active.shiftPercent.toFixed(3)}%`)}
          {kv("Rounded %", `${active.shiftPercentRounded.toFixed(1)}%`)}
        </div>
      </div>

      {/* Direction validation */}
      <div className="rounded border border-border/70 p-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">Direction Decision</p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
          {kv("Shoulder mid X", active.shoulderMid.x.toFixed(4))}
          {kv("Pelvic mid X", active.pelvisMid.x.toFixed(4))}
          {kv("Difference", `${diff >= 0 ? "+" : ""}${diff.toFixed(4)}`)}
          {kv("Detected", trunkShiftDirectionLabel(active.direction))}
        </div>
        <p className="mt-1 text-[10px] italic text-muted-foreground">{directionReason}</p>
      </div>

      {/* Consistency warnings */}
      {warnings.length > 0 && (
        <div className="rounded border border-amber-400/70 bg-amber-50 p-1.5">
          <p className="text-[10px] font-semibold text-amber-800">Measurement may be unreliable.</p>
          <ul className="ml-3 list-disc text-[10px] text-amber-800">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Clinical spot-check */}
      <div className="rounded border border-border/70 p-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">
          Physiotherapist Assessment
        </p>
        <p className="mt-0.5 text-[10px] text-muted-foreground">
          Does the displayed trunk shift match the image?
        </p>
        <div className="mt-1 flex flex-col gap-0.5">
          {PHYSIO_OPTIONS.map((opt) => (
            <label key={opt.value} className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-foreground">
              <input
                type="radio"
                name={`ts-physio-${viewKey}`}
                checked={physio === opt.value}
                onChange={() => setPhysio(opt.value)}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <textarea
          rows={2}
          className="mt-1 w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          placeholder="Optional comments…"
          value={physioComments}
          onChange={(e) => setPhysioComments(e.target.value)}
        />
      </div>

      {/* Test mode */}
      <div className="rounded border border-dashed border-border p-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-heading">
          Test Mode (dev)
        </p>
        <div className="mt-1 grid grid-cols-2 gap-1.5">
          <label className="flex flex-col gap-0.5 text-[10px] text-heading">
            Expected direction
            <select
              value={expectedDir}
              onChange={(e) => setExpectedDir(e.target.value as ExpectedDirection)}
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            >
              <option value="">—</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="centred">Centred</option>
            </select>
          </label>
          <label className="flex flex-col gap-0.5 text-[10px] text-heading">
            Expected %
            <input
              type="text"
              inputMode="decimal"
              value={expectedPct}
              onChange={(e) => setExpectedPct(e.target.value)}
              placeholder="e.g. 3.5"
              className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            />
          </label>
        </div>
        {testModeReady && (
          <div className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
            {kv("Expected direction", expectedDir)}
            {kv("Calculated direction", active.direction)}
            {kv(
              "Direction match",
              <span className={directionMatch ? "text-emerald-700" : "text-red-700"}>
                {directionMatch ? "✓ Match" : "✗ Mismatch"}
              </span>,
            )}
            {kv("Expected %", `${Number(expectedPct).toFixed(1)}%`)}
            {kv("Calculated %", `${active.shiftPercent.toFixed(2)}%`)}
            {kv("Absolute diff", absDiff !== null ? `${absDiff.toFixed(1)}%` : "—")}
          </div>
        )}
      </div>

      <p className="text-[10px] italic text-muted-foreground">
        Inspection only — no changes are made to the Trunk Shift algorithm.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Trunk Shift Measurement Check — development-only verification panel.
// Exposes the exact landmark coordinates and calculation substitution so the
// Trunk Shift result can be independently verified. Does NOT alter the
// algorithm and is NOT shown in clinician-facing reports/PDFs.
// ---------------------------------------------------------------------------

function TrunkShiftMeasurementCheck({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: TrunkShiftOutcome;
  expertOutcome: TrunkShiftOutcome | null;
}) {
  const [copied, setCopied] = useState(false);

  const active: TrunkShiftResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        {aiOutcome.available === false
          ? trunkShiftUnavailableMessage(aiOutcome.reason)
          : "Trunk Shift result not yet available."}
      </p>
    );
  }

  const sourceLabel =
    active.source === "expert" ? "Expert Corrected Landmarks" : "AI Landmarks";

  const isUsable = (l: { x: number; y: number; visibility?: number }) => {
    const v = typeof l.visibility === "number" ? l.visibility : 0;
    const inFrame = l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1;
    return inFrame && v >= 0.6;
  };

  const inputs = [
    { name: "Left Shoulder", id: 11, lm: active.leftShoulder },
    { name: "Right Shoulder", id: 12, lm: active.rightShoulder },
    { name: "Left Hip", id: 23, lm: active.leftHip },
    { name: "Right Hip", id: 24, lm: active.rightHip },
  ];

  const ls = active.leftShoulder;
  const rs = active.rightShoulder;
  const lh = active.leftHip;
  const rh = active.rightHip;

  const shoulderMidX = (ls.x + rs.x) / 2;
  const shoulderMidY = (ls.y + rs.y) / 2;
  const pelvisMidX = (lh.x + rh.x) / 2;
  const pelvisMidY = (lh.y + rh.y) / 2;
  const shoulderWidth = Math.abs(rs.x - ls.x);
  const rawShift = shoulderMidX - pelvisMidX;
  const normalized = shoulderWidth > 0 ? rawShift / shoulderWidth : 0;
  const displayedPct = Math.abs(normalized) * 100;

  const f = (n: number, d = 4) => n.toFixed(d);

  const formula = [
    `Shoulder midpoint X`,
    `  = (${f(ls.x)} + ${f(rs.x)}) / 2`,
    `  = ${f(shoulderMidX)}`,
    ``,
    `Shoulder midpoint Y`,
    `  = (${f(ls.y)} + ${f(rs.y)}) / 2`,
    `  = ${f(shoulderMidY)}`,
    ``,
    `Pelvic midpoint X`,
    `  = (${f(lh.x)} + ${f(rh.x)}) / 2`,
    `  = ${f(pelvisMidX)}`,
    ``,
    `Pelvic midpoint Y`,
    `  = (${f(lh.y)} + ${f(rh.y)}) / 2`,
    `  = ${f(pelvisMidY)}`,
    ``,
    `Shoulder width`,
    `  = |${f(rs.x)} - ${f(ls.x)}|`,
    `  = ${f(shoulderWidth)}`,
    ``,
    `Raw horizontal displacement`,
    `  = ${f(shoulderMidX)} - ${f(pelvisMidX)}`,
    `  = ${f(rawShift)}`,
    ``,
    `Normalized displacement`,
    `  = ${f(rawShift)} / ${f(shoulderWidth)}`,
    `  = ${f(normalized)}`,
    ``,
    `Trunk Shift (displayed %)`,
    `  = |${f(normalized)}| × 100`,
    `  = ${displayedPct.toFixed(2)}%`,
  ].join("\n");

  const plainText = [
    `Trunk Shift Measurement Check`,
    `View: ${active.view}`,
    `Active landmark source: ${sourceLabel}`,
    ``,
    `INPUT LANDMARKS`,
    ...inputs.map(
      ({ name, id, lm }) =>
        `  ${name} (${id}): x=${f(lm.x)}, y=${f(lm.y)}, visibility=${(
          typeof lm.visibility === "number" ? lm.visibility : 0
        ).toFixed(3)}, usable=${isUsable(lm) ? "Yes" : "No"}`,
    ),
    ``,
    `DERIVED MEASUREMENTS`,
    `  Shoulder midpoint X: ${f(shoulderMidX)}`,
    `  Shoulder midpoint Y: ${f(shoulderMidY)}`,
    `  Pelvic midpoint X:   ${f(pelvisMidX)}`,
    `  Pelvic midpoint Y:   ${f(pelvisMidY)}`,
    `  Shoulder width:      ${f(shoulderWidth)}`,
    `  Raw displacement:    ${f(rawShift)}`,
    `  Normalized:          ${f(normalized)}`,
    `  Displayed %:         ${displayedPct.toFixed(2)}%`,
    ``,
    `OUTPUT`,
    `  Unrounded percentage: ${active.shiftPercent.toFixed(4)}%`,
    `  Rounded percentage:   ${active.shiftPercentRounded.toFixed(1)}%`,
    `  Calculated direction: ${active.direction}`,
    `  Displayed wording:    ${trunkShiftDirectionLabel(active.direction)}`,
    ``,
    `FORMULA WITH VALUES`,
    formula,
  ].join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const kv = (k: string, v: React.ReactNode) => (
    <>
      <span className="text-muted-foreground">{k}</span>
      <span className="text-heading">{v}</span>
    </>
  );

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="rounded border border-amber-400/60 bg-amber-50 p-1.5 text-[10px] text-heading">
        For development and measurement verification only.
      </p>

      <div className="space-y-1.5">
        {/* Column 1: Input landmarks */}
        <div className="rounded border border-border/70 p-1.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
            Input Landmarks
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {inputs.map(({ name, id, lm }) => {
              const usable = isUsable(lm);
              return (
                <div key={id} className="rounded border border-border/50 p-1">
                  <p className="text-[10px] font-semibold text-heading">
                    {name} ({id})
                  </p>
                  <div className="grid grid-cols-2 gap-x-1 gap-y-0.5 text-[10px] tabular-nums">
                    {kv("X", f(lm.x))}
                    {kv("Y", f(lm.y))}
                    {kv(
                      "Vis",
                      (typeof lm.visibility === "number"
                        ? lm.visibility
                        : 0
                      ).toFixed(3),
                    )}
                    {kv(
                      "Usable",
                      <span className={usable ? "text-green-700" : "text-red-700"}>
                        {usable ? "Yes" : "No"}
                      </span>,
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Column 2: Derived */}
        <div className="rounded border border-border/70 p-1.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
            Derived Measurements
          </p>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
            {kv("Shoulder mid X", f(shoulderMidX))}
            {kv("Shoulder mid Y", f(shoulderMidY))}
            {kv("Pelvic mid X", f(pelvisMidX))}
            {kv("Pelvic mid Y", f(pelvisMidY))}
            {kv("Shoulder width", f(shoulderWidth))}
            {kv("Raw Δ", f(rawShift))}
            {kv("Normalized", f(normalized))}
            {kv("Displayed %", `${displayedPct.toFixed(2)}%`)}
          </div>
        </div>

        {/* Column 3: Output */}
        <div className="rounded border border-border/70 p-1.5">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
            Output
          </p>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
            {kv("Unrounded %", `${active.shiftPercent.toFixed(4)}%`)}
            {kv("Rounded %", `${active.shiftPercentRounded.toFixed(1)}%`)}
            {kv("Direction", active.direction)}
            {kv("Wording", trunkShiftDirectionLabel(active.direction))}
            {kv("Source", sourceLabel)}
          </div>
        </div>
      </div>

      {/* Formula with substituted values */}
      <div className="rounded border border-border/70 p-1.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
          Formula with current values
        </p>
        <pre className="whitespace-pre-wrap font-mono text-[10px] leading-snug text-foreground">
{formula}
        </pre>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-[11px] font-medium text-heading hover:bg-accent"
      >
        {copied ? "Copied ✓" : "Copy Calculation Data"}
      </button>
    </div>
  );
}


// ---------------------------------------------------------------------------
// Head Tilt (Phase 4D) — panel, measurement card, dev rows, SVG overlay,
// and dev-only Measurement Check panel.
// ---------------------------------------------------------------------------

const HEAD_TILT_DIRECTION_OPTIONS: { value: NonNullable<HeadTiltValidation["directionAccuracy"]>; label: string }[] = [
  { value: "correct", label: "Correct" },
  { value: "incorrect", label: "Incorrect" },
  { value: "unable", label: "Unable to assess" },
];

const HEAD_TILT_AGREEMENT_OPTIONS: { value: NonNullable<HeadTiltValidation["measurementAgreement"]>; label: string }[] = [
  { value: "agree", label: "Agree" },
  { value: "partial", label: "Partially Agree" },
  { value: "disagree", label: "Disagree" },
  { value: "unable", label: "Unable to assess" },
];

function HeadTiltPanel({
  viewKey,
  supported,
  aiOutcome,
  expertOutcome,
  validation,
  onValidationChange,
}: {
  viewKey: ViewKey;
  supported: boolean;
  aiOutcome: HeadTiltOutcome;
  expertOutcome: HeadTiltOutcome | null;
  validation: HeadTiltValidation;
  onValidationChange: (patch: Partial<HeadTiltValidation>) => void;
}) {
  const [devOpen, setDevOpen] = useState(false);

  if (!supported) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Head Tilt is not applicable to this view.
      </p>
    );
  }

  const view: "front" | "back" = viewKey === "back" ? "back" : "front";
  const hasReferenceValue = validation.referenceValue.trim().length > 0;
  const reviewLabel = hasReferenceValue
    ? "Independent reference recorded"
    : "Expert visual assessment";

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {headTiltUnavailableMessage(aiOutcome.reason, view)}
        </div>
      ) : (
        <>
          {view === "back" && (
            <p className="rounded-md border border-primary/30 bg-accent/40 p-2 text-[11px] text-heading">
              Calculated from ear landmarks — review required.
            </p>
          )}
          <HeadTiltMeasurementCard label="AI Head Tilt" tilt={aiOutcome} tone="ai" />
          {expertOutcome && expertOutcome.available && (
            <HeadTiltMeasurementCard
              label="Expert-Corrected Head Tilt"
              tilt={expertOutcome}
              tone="expert"
            />
          )}
          {expertOutcome && !expertOutcome.available && (
            <p className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-[11px] text-amber-800">
              Expert-corrected result unavailable:{" "}
              {headTiltUnavailableMessage(expertOutcome.reason, view).toLowerCase()}
            </p>
          )}
          {expertOutcome && expertOutcome.available && aiOutcome.available && (
            <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
              Absolute Difference:{" "}
              {absoluteHeadTiltDifference(
                aiOutcome.angleDegrees,
                expertOutcome.angleDegrees,
              ).toFixed(1)}
              °
            </p>
          )}
          <p className="text-[13px] italic text-muted-foreground">
            Head Tilt may be affected by facial rotation, camera tilt, landmark
            visibility, hair coverage and patient positioning.
          </p>
          <p className="text-[10px] text-muted-foreground">
            Direction is reported from the patient's anatomical perspective.
          </p>
        </>
      )}

      {/* Physiotherapist validation */}
      <div className="mt-3 rounded-md border border-border p-2">
        <p className="mb-1 text-[11px] font-semibold text-heading">
          Physiotherapist Validation
        </p>
        <p className="text-[11px] font-medium text-heading">Direction Accuracy</p>
        <div className="mt-1 flex flex-wrap gap-1">
          {HEAD_TILT_DIRECTION_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.directionAccuracy === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`ht-dir-${viewKey}`}
                className="sr-only"
                checked={validation.directionAccuracy === opt.value}
                onChange={() => onValidationChange({ directionAccuracy: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <p className="mt-2 text-[11px] font-medium text-heading">
          Measurement Agreement
        </p>
        <div className="mt-1 flex flex-wrap gap-1">
          {HEAD_TILT_AGREEMENT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`cursor-pointer rounded-full border px-1.5 py-0.5 text-[10px] ${
                validation.measurementAgreement === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-muted-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name={`ht-agree-${viewKey}`}
                className="sr-only"
                checked={validation.measurementAgreement === opt.value}
                onChange={() => onValidationChange({ measurementAgreement: opt.value })}
              />
              {opt.label}
            </label>
          ))}
        </div>
        <label className="mt-2 flex flex-col gap-0.5 text-[11px] text-heading">
          Reference value (degrees)
          <input
            type="text"
            inputMode="decimal"
            value={validation.referenceValue}
            onChange={(e) => onValidationChange({ referenceValue: e.target.value })}
            className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
            placeholder="—"
          />
        </label>
        <label className="mt-2 flex flex-col gap-0.5 text-[11px] text-heading">
          Reference method
          <select
            value={validation.referenceMethod}
            onChange={(e) => onValidationChange({ referenceMethod: e.target.value })}
            className="rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          >
            <option value="">Select…</option>
            {HEAD_TILT_REFERENCE_METHODS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <textarea
          rows={2}
          className="mt-2 w-full rounded-md border border-input bg-background px-2 py-1 text-[11px] text-foreground outline-none focus:border-primary"
          placeholder="Comments…"
          value={validation.comments}
          onChange={(e) => onValidationChange({ comments: e.target.value })}
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          Review label: <span className="font-medium text-heading">{reviewLabel}</span>
        </p>
      </div>

      {/* Developer calculation details */}
      {aiOutcome.available && (
        <div className="rounded-md border border-border">
          <button
            type="button"
            onClick={() => setDevOpen((s) => !s)}
            className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] font-semibold text-heading"
          >
            <span className="inline-flex items-center gap-1">
              {devOpen ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              Head Tilt Calculation Details
            </span>
          </button>
          {devOpen && (
            <div className="border-t border-border p-2 text-[11px] tabular-nums text-foreground">
              <HeadTiltDevRows label="AI" tilt={aiOutcome} />
              {expertOutcome && expertOutcome.available && (
                <HeadTiltDevRows label="Expert" tilt={expertOutcome} />
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function HeadTiltMeasurementCard({
  label,
  tilt,
  tone,
}: {
  label: string;
  tilt: HeadTiltResult;
  tone: "ai" | "expert";
}) {
  const border =
    tone === "expert"
      ? "border-orange-300 bg-orange-50/60"
      : "border-primary/30 bg-accent/40";
  return (
    <div className={`rounded-md border p-3 ${border}`}>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-heading">
        {label}
      </p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-heading leading-none">
        {tilt.angleDegreesRounded.toFixed(1)}°
      </p>
      <p className="mt-2 text-base font-semibold text-heading">
        {headTiltDirectionLabel(tilt.direction)}
      </p>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Reference:{" "}
        <span className="font-semibold text-heading">
          {headTiltMethodLabel(tilt.method)}
        </span>
      </p>
      <div className="mt-2 text-[11px] text-[#4A4A4A]">
        <p className="font-semibold text-heading">Landmarks</p>
        <ul className="ml-3 list-disc">
          {tilt.method === "eye_centres" ? (
            <>
              <li>Left Eye</li>
              <li>Right Eye</li>
            </>
          ) : (
            <>
              <li>Left Ear</li>
              <li>Right Ear</li>
            </>
          )}
        </ul>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">
        Source:{" "}
        <span className="font-semibold text-heading">
          {tilt.source === "ai" ? "AI Analysis" : "Expert Corrected"}
        </span>
      </p>
    </div>
  );
}

function HeadTiltDevRows({
  label,
  tilt,
}: {
  label: string;
  tilt: HeadTiltResult;
}) {
  return (
    <div className="mb-2 last:mb-0">
      <p className="text-[11px] font-semibold text-heading">{label}</p>
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px]">
        <span>Method</span>
        <span>{tilt.method}</span>
        <span>Left point (x, y)</span>
        <span>
          {tilt.leftPoint.x.toFixed(4)}, {tilt.leftPoint.y.toFixed(4)}
        </span>
        <span>Right point (x, y)</span>
        <span>
          {tilt.rightPoint.x.toFixed(4)}, {tilt.rightPoint.y.toFixed(4)}
        </span>
        <span>Δx</span>
        <span>{tilt.deltaX.toFixed(4)}</span>
        <span>Δy</span>
        <span>{tilt.deltaY.toFixed(4)}</span>
        <span>Angle (unrounded)</span>
        <span>{tilt.angleDegrees.toFixed(4)}°</span>
        <span>Angle (rounded)</span>
        <span>{tilt.angleDegreesRounded.toFixed(1)}°</span>
        <span>Direction</span>
        <span>{tilt.direction}</span>
        <span>Landmark IDs</span>
        <span>{tilt.landmarkIndices.join(", ")}</span>
      </div>
    </div>
  );
}

function HeadTiltOverlay({
  tilt,
  natural,
}: {
  tilt: HeadTiltResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const lx = tilt.leftPoint.x * natural.w;
  const ly = tilt.leftPoint.y * natural.h;
  const rx = tilt.rightPoint.x * natural.w;
  const ry = tilt.rightPoint.y * natural.h;
  // Distinct measurement colour (magenta family for tilt lines is already
  // used by Shoulder Tilt; use cyan/teal for Head Tilt to remain distinct).
  const lineColor = "#0EA5E9";
  const refColor = "#94A3B8";
  const midX = (lx + rx) / 2;
  const midY = (ly + ry) / 2;
  const halfLen = Math.hypot(rx - lx, ry - ly) * 0.7;
  const refX1 = midX - halfLen;
  const refX2 = midX + halfLen;
  return (
    <g pointerEvents="none">
      {/* Horizontal reference through midpoint */}
      <line
        x1={refX1}
        y1={midY}
        x2={refX2}
        y2={midY}
        stroke={refColor}
        strokeOpacity={0.9}
        strokeDasharray={`${base * 0.008} ${base * 0.006}`}
        strokeWidth={stroke * 0.7}
      />
      {/* Line between the two head reference points */}
      <line
        x1={lx}
        y1={ly}
        x2={rx}
        y2={ry}
        stroke={lineColor}
        strokeWidth={stroke}
        strokeLinecap="round"
      />
      {/* Landmark dots are drawn once by the shared landmark renderer
          (red for measurement landmarks) so they are not repeated here. */}

      {/* Anatomical abbreviations (eye centres only) */}
      {tilt.method === "eye_centres" && (
        <>
          <text
            x={lx + (lx <= rx ? -base * 0.011 : base * 0.011)}
            y={ly - base * 0.0088}
            textAnchor={lx <= rx ? "end" : "start"}
            fontSize={base * 0.022}
            fill="#7C3AED"
            stroke="#FFFFFF"
            strokeWidth={base * 0.003}
            paintOrder="stroke"
            style={{ fontWeight: 700 }}
          >
            LE
          </text>
          <text
            x={rx + (lx <= rx ? base * 0.011 : -base * 0.011)}
            y={ry - base * 0.0088}
            textAnchor={lx <= rx ? "start" : "end"}
            fontSize={base * 0.022}
            fill="#7C3AED"
            stroke="#FFFFFF"
            strokeWidth={base * 0.003}
            paintOrder="stroke"
            style={{ fontWeight: 700 }}
          >
            RE
          </text>
        </>
      )}
    </g>
  );
}

// ---------------------------------------------------------------------------
// Head Tilt Measurement Check — development-only verification panel.
// ---------------------------------------------------------------------------

function HeadTiltMeasurementCheck({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: HeadTiltOutcome;
  expertOutcome: HeadTiltOutcome | null;
}) {
  const [copied, setCopied] = useState(false);

  const active: HeadTiltResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        {aiOutcome.available === false
          ? headTiltUnavailableMessage(aiOutcome.reason)
          : "Head Tilt result not yet available."}
      </p>
    );
  }

  const sourceLabel =
    active.source === "expert" ? "Expert Corrected Landmarks" : "AI Landmarks";

  const f = (n: number, d = 4) => n.toFixed(d);

  const formula = [
    `Δx = rightPoint.x - leftPoint.x`,
    `   = ${f(active.rightPoint.x)} - ${f(active.leftPoint.x)}`,
    `   = ${f(active.deltaX)}`,
    ``,
    `Δy = rightPoint.y - leftPoint.y`,
    `   = ${f(active.rightPoint.y)} - ${f(active.leftPoint.y)}`,
    `   = ${f(active.deltaY)}`,
    ``,
    `angle = atan2(|Δy|, |Δx|) × 180 / π`,
    `      = atan2(${f(Math.abs(active.deltaY))}, ${f(Math.abs(active.deltaX))}) × 180 / π`,
    `      = ${active.angleDegrees.toFixed(4)}°`,
    ``,
    `Rounded: ${active.angleDegreesRounded.toFixed(1)}°`,
    `Direction: ${active.direction} (${headTiltDirectionLabel(active.direction)})`,
  ].join("\n");

  const visibilityLines = active.landmarkIndices.map((id, i) => {
    const v = active.landmarkVisibilities[i] ?? 0;
    return `  Landmark ${id}: visibility=${v.toFixed(3)} (min ${HEAD_TILT_MIN_VISIBILITY})`;
  });

  const plainText = [
    `Head Tilt Measurement Check`,
    `View: ${active.view}`,
    `Method: ${active.method}`,
    `Active landmark source: ${sourceLabel}`,
    ``,
    `REFERENCE POINTS`,
    `  Left  (patient anatomical): x=${f(active.leftPoint.x)}, y=${f(active.leftPoint.y)}`,
    `  Right (patient anatomical): x=${f(active.rightPoint.x)}, y=${f(active.rightPoint.y)}`,
    ``,
    `REQUIRED LANDMARK VISIBILITY`,
    ...visibilityLines,
    ``,
    `FORMULA WITH VALUES`,
    formula,
  ].join("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plainText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };

  const kv = (k: string, v: React.ReactNode) => (
    <>
      <span className="text-muted-foreground">{k}</span>
      <span className="text-heading">{v}</span>
    </>
  );

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="rounded border border-amber-400/60 bg-amber-50 p-1.5 text-[10px] text-heading">
        For development and measurement verification only.
      </p>

      <div className="rounded border border-border/70 p-1.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
          Reference Points
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
          {kv("Method", active.method)}
          {kv("View", active.view)}
          {kv("Left  X", f(active.leftPoint.x))}
          {kv("Left  Y", f(active.leftPoint.y))}
          {kv("Right X", f(active.rightPoint.x))}
          {kv("Right Y", f(active.rightPoint.y))}
          {kv("Δx", f(active.deltaX))}
          {kv("Δy", f(active.deltaY))}
          {kv("Unrounded angle", `${active.angleDegrees.toFixed(4)}°`)}
          {kv("Rounded angle", `${active.angleDegreesRounded.toFixed(1)}°`)}
          {kv("Direction", active.direction)}
          {kv("Source", sourceLabel)}
        </div>
      </div>

      <div className="rounded border border-border/70 p-1.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
          Landmark Visibility
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[10px] tabular-nums">
          {active.landmarkIndices.map((id, i) => (
            <React.Fragment key={id}>
              <span className="text-muted-foreground">Landmark {id}</span>
              <span className="text-heading">
                {(active.landmarkVisibilities[i] ?? 0).toFixed(3)}
              </span>
            </React.Fragment>
          ))}
        </div>
      </div>

      <div className="rounded border border-border/70 p-1.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
          Formula with current values
        </p>
        <pre className="whitespace-pre-wrap font-mono text-[10px] leading-snug text-foreground">
{formula}
        </pre>
      </div>

      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-[11px] font-medium text-heading hover:bg-accent"
      >
        {copied ? "Copied ✓" : "Copy Calculation Data"}
      </button>
    </div>
  );
}


// ---------------------------------------------------------------------------
// Shoulder–Pelvis Alignment — sidebar panel, SVG overlay, and dev check.
// Reuses the existing Shoulder Tilt and Pelvic Tilt calculations.
// ---------------------------------------------------------------------------

const SP_AGREEMENT_OPTIONS: {
  value: NonNullable<ShoulderPelvisAlignmentValidation["measurementAgreement"]>;
  label: string;
}[] = [
  { value: "agree", label: "Agree" },
  { value: "partial", label: "Partially Agree" },
  { value: "disagree", label: "Disagree" },
  { value: "unable", label: "Unable to assess" },
];

function ShoulderPelvisAlignmentPanel({
  supported,
  aiOutcome,
  expertOutcome,
  validation,
  onValidationChange,
}: {
  supported: boolean;
  aiOutcome: ShoulderPelvisAlignmentOutcome;
  expertOutcome: ShoulderPelvisAlignmentOutcome | null;
  validation: ShoulderPelvisAlignmentValidation;
  onValidationChange: (patch: Partial<ShoulderPelvisAlignmentValidation>) => void;
}) {
  if (!supported) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Shoulder–Pelvis Alignment is not applicable to this view.
      </p>
    );
  }

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {shoulderPelvisAlignmentUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : (
        <>
          <SPAlignmentValueRow label="AI" outcome={aiOutcome} />
          {expertOutcome && expertOutcome.available && (
            <SPAlignmentValueRow label="Expert Corrected" outcome={expertOutcome} />
          )}
          {expertOutcome && expertOutcome.available && aiOutcome.available && (
            <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
              Absolute Difference:{" "}
              {absoluteShoulderPelvisDifference(
                aiOutcome.differenceDegrees,
                expertOutcome.differenceDegrees,
              ).toFixed(1)}
              °
            </p>
          )}
        </>
      )}

      <div className="pt-1">
        <p className="mb-1 text-[11px] font-semibold text-heading">
          Physiotherapist agreement
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {SP_AGREEMENT_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] transition ${
                validation.measurementAgreement === opt.value
                  ? "border-primary bg-accent text-heading"
                  : "border-input bg-background text-foreground hover:border-primary/40"
              }`}
            >
              <input
                type="radio"
                name="sp-alignment-agreement"
                value={opt.value}
                checked={validation.measurementAgreement === opt.value}
                onChange={() =>
                  onValidationChange({ measurementAgreement: opt.value })
                }
                className="h-3 w-3"
              />
              {opt.label}
            </label>
          ))}
        </div>
      </div>

      <label className="block text-[11px] font-medium text-heading">
        Comments
        <textarea
          value={validation.comments}
          onChange={(e) => onValidationChange({ comments: e.target.value })}
          rows={3}
          className="mt-1 w-full rounded-md border border-input bg-background p-2 text-[11px] text-foreground"
          placeholder="Optional notes…"
        />
      </label>
    </div>
  );
}

function SPAlignmentValueRow({
  label,
  outcome,
}: {
  label: string;
  outcome: ShoulderPelvisAlignmentResult;
}) {
  return (
    <div className="rounded-md border border-input bg-background p-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-lg font-bold tabular-nums text-heading">
        {outcome.differenceRounded.toFixed(1)}°
      </p>
      <p className="text-[10px] text-muted-foreground">
        Shoulder {outcome.shoulder.angleDegreesRounded.toFixed(1)}° · Pelvic{" "}
        {outcome.pelvic.angleDegreesRounded.toFixed(1)}°
      </p>
    </div>
  );
}

function ShoulderPelvisAlignmentOverlay({
  alignment,
  natural,
}: {
  alignment: ShoulderPelvisAlignmentResult;
  natural: { w: number; h: number };
}) {
  const ls = alignment.shoulder.leftShoulder;
  const rs = alignment.shoulder.rightShoulder;
  const lh = alignment.pelvic.leftHip;
  const rh = alignment.pelvic.rightHip;
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const color = "#F97316"; // orange – distinct from shoulder/pelvic/trunk overlays
  const shoulderMidX = ((ls.x + rs.x) / 2) * natural.w;
  const shoulderMidY = ((ls.y + rs.y) / 2) * natural.h;
  const pelvicMidY = ((lh.y + rh.y) / 2) * natural.h;
  const labelY = (shoulderMidY + pelvicMidY) / 2;
  return (
    <g style={{ pointerEvents: "none" }}>
      <line
        x1={ls.x * natural.w}
        y1={ls.y * natural.h}
        x2={rs.x * natural.w}
        y2={rs.y * natural.h}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={`${base * 0.012} ${base * 0.008}`}
      />
      <line
        x1={lh.x * natural.w}
        y1={lh.y * natural.h}
        x2={rh.x * natural.w}
        y2={rh.y * natural.h}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={`${base * 0.012} ${base * 0.008}`}
      />
      {/* Numeric values are intentionally not drawn on the image */}
    </g>
  );
}

function ShoulderPelvisAlignmentMeasurementCheck({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: ShoulderPelvisAlignmentOutcome;
  expertOutcome: ShoulderPelvisAlignmentOutcome | null;
}) {
  const active: ShoulderPelvisAlignmentResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;
  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Alignment not available for this image.
      </p>
    );
  }
  const formula =
    `|${active.shoulderAngleDegrees.toFixed(3)}° − ${active.pelvicAngleDegrees.toFixed(3)}°| ` +
    `= ${active.differenceDegrees.toFixed(3)}° → rounded ${active.differenceRounded.toFixed(1)}°`;
  return (
    <div className="space-y-1.5 text-[11px] text-foreground">
      <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums">
        <span className="text-muted-foreground">Shoulder Angle</span>
        <span className="text-right">
          {active.shoulderAngleDegrees.toFixed(3)}°
        </span>
        <span className="text-muted-foreground">Pelvic Angle</span>
        <span className="text-right">
          {active.pelvicAngleDegrees.toFixed(3)}°
        </span>
        <span className="text-muted-foreground">Angular Difference</span>
        <span className="text-right font-semibold text-heading">
          {active.differenceRounded.toFixed(1)}°
        </span>
        <span className="text-muted-foreground">Source</span>
        <span className="text-right">
          {active.source === "ai" ? "AI Analysis" : "Expert Corrected"}
        </span>
      </div>
      <div className="rounded border border-border/70 p-1.5">
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-heading">
          Formula
        </p>
        <pre className="whitespace-pre-wrap font-mono text-[10px] leading-snug text-foreground">
{formula}
        </pre>
      </div>
    </div>
  );
}


// ---------------------------------------------------------------------------
// Side-View Landmark Check (Phase 5A)
// Shows the visibility of the key sagittal landmarks for the selected side
// (Left = 7/11/23/25/27, Right = 8/12/24/26/28) so the physiotherapist can
// verify the sagittal chain before Forward Head / Torso Inclination
// calculations (added in a later phase).
// ---------------------------------------------------------------------------

const SIDE_LANDMARK_INDICES: Record<"left" | "right", number[]> = {
  left: [7, 11, 23, 25, 27],
  right: [8, 12, 24, 26, 28],
};

function sideVisStatus(v: number | undefined): {
  label: string;
  cls: string;
} {
  const value = typeof v === "number" ? v : 0;
  if (value >= HIGH)
    return { label: "Available", cls: "text-green border-green/40 bg-green/10" };
  if (value >= LOW)
    return {
      label: "Low confidence",
      cls: "text-amber-700 border-amber-400/60 bg-amber-50",
    };
  return {
    label: "Not visible",
    cls: "text-destructive border-destructive/30 bg-destructive/5",
  };
}

function SideViewLandmarkCheck({
  side,
  landmarks,
}: {
  side: "left" | "right" | null;
  landmarks: PoseLandmark[];
}) {
  if (!side) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Select Left Side or Right Side on the assessment page to see per-side
        landmark readiness.
      </p>
    );
  }
  const indices = SIDE_LANDMARK_INDICES[side];
  const rows = indices.map((i) => {
    const l = landmarks[i];
    return {
      i,
      name: LANDMARK_NAMES[i] ?? `#${i}`,
      x: l?.x ?? 0,
      y: l?.y ?? 0,
      visibility: l?.visibility,
      status: sideVisStatus(l?.visibility),
    };
  });
  const available = rows.filter((r) => r.status.label === "Available").length;
  const copyPayload = JSON.stringify(
    {
      side,
      landmarks: rows.map((r) => ({
        index: r.i,
        name: r.name,
        x: Number(r.x.toFixed(4)),
        y: Number(r.y.toFixed(4)),
        visibility:
          typeof r.visibility === "number"
            ? Number(r.visibility.toFixed(3))
            : null,
        status: r.status.label,
      })),
    },
    null,
    2,
  );
  const onCopy = () => {
    try {
      void navigator.clipboard?.writeText(copyPayload);
    } catch {
      /* clipboard unavailable — ignore */
    }
  };
  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="text-[11px] text-muted-foreground">
        {side === "left" ? "Left" : "Right"}-side sagittal chain — required for
        Forward Head Alignment and Torso Inclination.
      </p>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li
            key={r.i}
            className="flex items-center justify-between gap-2 rounded-md border border-input bg-background px-2 py-1"
          >
            <div className="min-w-0">
              <p className="truncate text-[11px] font-semibold text-heading">
                #{r.i} {r.name}
              </p>
              <p className="text-[10px] tabular-nums text-muted-foreground">
                x {r.x.toFixed(3)} · y {r.y.toFixed(3)} · vis{" "}
                {typeof r.visibility === "number"
                  ? r.visibility.toFixed(2)
                  : "—"}
              </p>
            </div>
            <span
              className={`shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${r.status.cls}`}
            >
              {r.status.label}
            </span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-2 pt-1">
        <p className="text-[11px] text-muted-foreground">
          {available} of {rows.length} landmarks available
        </p>
        <button
          type="button"
          onClick={onCopy}
          className="inline-flex items-center gap-1 rounded-md border border-input bg-background px-2 py-1 text-[11px] font-medium text-heading hover:bg-accent"
        >
          Copy Side Landmark Data
        </button>
      </div>
    </div>
  );
}






// ---------------------------------------------------------------------------
// Forward Head Alignment (Phase 5B)
// ---------------------------------------------------------------------------

function ForwardHeadAlignmentPanel({
  side,
  aiOutcome,
  expertOutcome,
}: {
  side: "left" | "right" | null;
  aiOutcome: ForwardHeadAlignmentOutcome;
  expertOutcome: ForwardHeadAlignmentOutcome | null;
}) {
  const active: ForwardHeadAlignmentResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available && !active ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {forwardHeadAlignmentUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : null}

      {active && <ForwardHeadValueRow label="AI Analysis" outcome={aiOutcome.available ? aiOutcome : active} />}
      {expertOutcome && expertOutcome.available && (
        <ForwardHeadValueRow label="Expert Corrected" outcome={expertOutcome} />
      )}
      {expertOutcome && expertOutcome.available && aiOutcome.available && (
        <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
          Absolute Difference:{" "}
          {absoluteForwardHeadDifference(
            aiOutcome.forwardHeadPercent,
            expertOutcome.forwardHeadPercent,
          ).toFixed(1)}
          %
        </p>
      )}

      <div className="rounded-md border border-border/70 bg-muted/30 p-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
          <dt className="text-muted-foreground">Reference</dt>
          <dd className="text-heading">Ear relative to shoulder</dd>
          <dt className="text-muted-foreground">Normalization</dt>
          <dd className="text-heading">Torso length (shoulder → hip)</dd>
          <dt className="text-muted-foreground">Selected side</dt>
          <dd className="text-heading">
            {side === "left" ? "Left Side" : side === "right" ? "Right Side" : "Not selected"}
          </dd>
        </dl>
      </div>

      <p className="rounded-md border border-border/60 bg-background px-2 py-1.5 text-[10px] leading-snug text-muted-foreground">
        Forward Head Alignment is an image-based sagittal posture measurement
        and should not be interpreted as a clinical diagnosis.
      </p>
    </div>
  );
}

function ForwardHeadValueRow({
  label,
  outcome,
}: {
  label: string;
  outcome: ForwardHeadAlignmentResult;
}) {
  return (
    <div className="rounded-md border border-input bg-background p-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-lg font-bold tabular-nums text-heading">
        {outcome.displayedPercent.toFixed(1)}%
      </p>
      <p className="text-[10px] text-muted-foreground">of torso length</p>
      <p className="text-[10px] text-heading">
        {forwardHeadDirectionLabel(outcome.direction)}
      </p>
      <p className="text-[10px] text-muted-foreground">
        {outcome.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"} · Source:{" "}
        {outcome.source === "ai" ? "AI Analysis" : "Expert Corrected"}
      </p>
    </div>
  );
}

function ForwardHeadAlignmentOverlay({
  result,
  natural,
}: {
  result: ForwardHeadAlignmentResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const color = "#F97316"; // orange – distinct from the coronal overlays

  const earX = result.ear.x * natural.w;
  const earY = result.ear.y * natural.h;
  const shX = result.shoulder.x * natural.w;
  const shY = result.shoulder.y * natural.h;
  const hipX = result.hip.x * natural.w;
  const hipY = result.hip.y * natural.h;

  // Horizontal reference line from the shoulder toward the ear, extended.
  const dir = result.horizontalOffset >= 0 ? 1 : -1;
  const refLen = base * 0.15;
  const refX2 = shX + dir * refLen;

  // Horizontal offset arrow: from shoulder (x) to ear (x) at ear.y.
  const arrowY = earY;
  const arrowX1 = shX;
  const arrowX2 = earX;
  const arrowHead = base * 0.012;

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Body chain: ear → shoulder → hip (thin guideline) */}
      <line
        x1={earX}
        y1={earY}
        x2={shX}
        y2={shY}
        stroke={color}
        strokeWidth={stroke * 0.6}
        strokeOpacity={0.7}
      />
      <line
        x1={shX}
        y1={shY}
        x2={hipX}
        y2={hipY}
        stroke={color}
        strokeWidth={stroke * 0.6}
        strokeOpacity={0.7}
      />

      {/* Horizontal reference from the shoulder */}
      <line
        x1={shX}
        y1={shY}
        x2={refX2}
        y2={shY}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={`${base * 0.012} ${base * 0.008}`}
      />

      {/* Horizontal offset arrow at ear height */}
      <line
        x1={arrowX1}
        y1={arrowY}
        x2={arrowX2}
        y2={arrowY}
        stroke={color}
        strokeWidth={stroke}
      />
      <polygon
        points={`${arrowX2},${arrowY} ${arrowX2 - dir * arrowHead},${arrowY - arrowHead * 0.6} ${arrowX2 - dir * arrowHead},${arrowY + arrowHead * 0.6}`}
        fill={color}
      />

      {/* Landmark dots are drawn once by the shared landmark renderer
          (red for measurement landmarks) so they are not repeated here. */}


      {/* Anatomical abbreviations for the visible side only */}
      {(() => {
        const p = result.side === "right" ? "R" : "L";
        const anchor: "start" | "end" = result.side === "right" ? "end" : "start";
        const off = result.side === "right" ? -base * 0.011 : base * 0.011;
        const label = (key: string, x: number, y: number, text: string, fill: string) => (
          <text
            key={key}
            x={x + off}
            y={y - base * 0.0088}
            textAnchor={anchor}
            fontSize={base * 0.022}
            fill={fill}
            stroke="#FFFFFF"
            strokeWidth={base * 0.003}
            paintOrder="stroke"
            style={{ fontWeight: 700 }}
          >
            {text}
          </text>
        );
        // Labels (LE/LS/LH or RE/RS/RH) are drawn once by the shared
        // side-view landmark renderer, so they are not repeated here.
        void p; void label; void earX; void earY; void shX; void shY; void hipX; void hipY;
        return null;
      })()}

      {/* Numeric values are intentionally not drawn on the image */}
    </g>

  );
}

function ForwardHeadAlignmentMeasurementCheck({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: ForwardHeadAlignmentOutcome;
  expertOutcome: ForwardHeadAlignmentOutcome | null;
}) {
  const active: ForwardHeadAlignmentResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;
  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Forward Head Alignment is not available for this image.
      </p>
    );
  }
  const fmt = (n: number) => n.toFixed(4);
  const vis = (l: { visibility?: number }) =>
    typeof l.visibility === "number" ? l.visibility.toFixed(3) : "—";
  const usable = (l: { visibility?: number; x: number; y: number }) => {
    const v = typeof l.visibility === "number" ? l.visibility : 0;
    const inFrame = l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1;
    return inFrame && v >= 0.5 ? "Yes" : "No";
  };
  const absOffset = Math.abs(active.horizontalOffset);
  const rounded = Math.round(active.forwardHeadPercent * 100) / 100;
  const dxSh = active.shoulder.x - active.hip.x;
  const dySh = active.shoulder.y - active.hip.y;

  const LandmarkBlock = ({
    name,
    index,
    l,
  }: {
    name: string;
    index: number;
    l: { x: number; y: number; visibility?: number };
  }) => (
    <div className="rounded-md border border-border/70 bg-background p-1.5">
      <p className="mb-0.5 text-[10px] font-semibold text-heading">
        {name} ({index})
      </p>
      <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 tabular-nums text-[11px]">
        <span className="text-muted-foreground">X</span>
        <span className="text-right">{fmt(l.x)}</span>
        <span className="text-muted-foreground">Y</span>
        <span className="text-right">{fmt(l.y)}</span>
        <span className="text-muted-foreground">Visibility</span>
        <span className="text-right">{vis(l)}</span>
        <span className="text-muted-foreground">Usable</span>
        <span className="text-right">{usable(l)}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="text-[10px] italic text-muted-foreground">
        Development and physiotherapist validation only.
      </p>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Input Landmarks
        </p>
        <div className="space-y-1">
          <LandmarkBlock name="Ear" index={active.landmarkIndices.ear} l={active.ear} />
          <LandmarkBlock
            name="Shoulder"
            index={active.landmarkIndices.shoulder}
            l={active.shoulder}
          />
          <LandmarkBlock name="Hip" index={active.landmarkIndices.hip} l={active.hip} />
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Derived Measurements
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums rounded-md border border-border/70 bg-background p-1.5">
          <span className="text-muted-foreground">Horizontal Offset</span>
          <span className="text-right">{fmt(absOffset)}</span>
          <span className="text-muted-foreground">Torso Length</span>
          <span className="text-right">{fmt(active.torsoLength)}</span>
          <span className="text-muted-foreground">Raw %</span>
          <span className="text-right">{active.forwardHeadPercent.toFixed(4)}%</span>
          <span className="text-muted-foreground">Rounded %</span>
          <span className="text-right">{rounded.toFixed(2)}%</span>
          <span className="text-muted-foreground">Displayed %</span>
          <span className="text-right font-semibold text-heading">
            {active.displayedPercent.toFixed(1)}%
          </span>
          <span className="text-muted-foreground">Direction</span>
          <span className="text-right">{forwardHeadDirectionLabel(active.direction)}</span>
          <span className="text-muted-foreground">Selected Side</span>
          <span className="text-right">
            {active.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"}
          </span>
          <span className="text-muted-foreground">Source</span>
          <span className="text-right">
            {active.source === "ai" ? "AI Analysis" : "Expert Corrected"}
          </span>
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Formula with Current Values
        </p>
        <pre className="whitespace-pre-wrap rounded-md border border-border/70 bg-muted/40 p-2 font-mono text-[10.5px] leading-snug text-heading">
{`Horizontal Offset
  = |${fmt(active.ear.x)} − ${fmt(active.shoulder.x)}|
  = ${fmt(absOffset)}

Torso Length
  = Distance(Shoulder, Hip)
  = √((${fmt(dxSh)})² + (${fmt(dySh)})²)
  = ${fmt(active.torsoLength)}

Forward Head Alignment
  = (${fmt(absOffset)} / ${fmt(active.torsoLength)}) × 100
  = ${rounded.toFixed(2)}%`}
        </pre>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Torso Inclination (Phase 5C)
// ---------------------------------------------------------------------------

function TorsoInclinationPanel({
  side,
  aiOutcome,
  expertOutcome,
}: {
  side: "left" | "right" | null;
  aiOutcome: TorsoInclinationOutcome;
  expertOutcome: TorsoInclinationOutcome | null;
}) {
  const active: TorsoInclinationResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      {!aiOutcome.available && !active ? (
        <div className="rounded-md border border-amber-400/60 bg-amber-50 p-2 text-amber-800">
          {torsoInclinationUnavailableMessage(aiOutcome.reason)}
        </div>
      ) : null}

      {active && (
        <TorsoInclinationValueRow
          label="AI Analysis"
          outcome={aiOutcome.available ? aiOutcome : active}
        />
      )}
      {expertOutcome && expertOutcome.available && (
        <TorsoInclinationValueRow label="Expert Corrected" outcome={expertOutcome} />
      )}
      {expertOutcome && expertOutcome.available && aiOutcome.available && (
        <p className="rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-heading">
          Absolute Difference:{" "}
          {absoluteTorsoInclinationDifference(
            aiOutcome.angle,
            expertOutcome.angle,
          ).toFixed(1)}
          °
        </p>
      )}

      <div className="rounded-md border border-border/70 bg-muted/30 p-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[11px]">
          <dt className="text-muted-foreground">Reference</dt>
          <dd className="text-heading">Shoulder–Hip axis relative to vertical</dd>
          <dt className="text-muted-foreground">Selected side</dt>
          <dd className="text-heading">
            {side === "left"
              ? "Side View (Facing Left)"
              : side === "right"
                ? "Side View (Facing Right)"
                : "Not selected"}
          </dd>
        </dl>
      </div>

      <p className="rounded-md border border-border/60 bg-background px-2 py-1.5 text-[10px] leading-snug text-muted-foreground">
        Torso Inclination is an image-based sagittal posture measurement and
        should not be interpreted as a clinical diagnosis.
      </p>
    </div>
  );
}

function TorsoInclinationValueRow({
  label,
  outcome,
}: {
  label: string;
  outcome: TorsoInclinationResult;
}) {
  return (
    <div className="rounded-md border border-input bg-background p-2">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="text-lg font-bold tabular-nums text-heading">
        {outcome.displayedAngle.toFixed(1)}°
      </p>
      <p className="text-[10px] text-heading">
        {torsoInclinationDirectionLabel(outcome.direction)}
      </p>
      <p className="text-[10px] text-muted-foreground">
        {outcome.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"} · Source:{" "}
        {outcome.source === "ai" ? "AI Analysis" : "Expert Corrected"}
      </p>
    </div>
  );
}

function TorsoInclinationOverlay({
  result,
  natural,
}: {
  result: TorsoInclinationResult;
  natural: { w: number; h: number };
}) {
  const base = Math.max(natural.w, natural.h);
  const stroke = base * 0.004;
  const color = "#06B6D4"; // cyan

  const shX = result.shoulder.x * natural.w;
  const shY = result.shoulder.y * natural.h;
  const hipX = result.hip.x * natural.w;
  const hipY = result.hip.y * natural.h;

  // Vertical reference from shoulder extended down to hip's Y (and a little past).
  const refY2 = Math.max(hipY, shY) + base * 0.02;

  // Arc from vertical (down) to torso axis, centered at shoulder.
  const arcR = base * 0.06;
  const vertAngle = Math.PI / 2; // 90° from +x, i.e. straight down
  const torsoAngle = Math.atan2(hipY - shY, hipX - shX);
  const start = { x: shX + arcR * Math.cos(vertAngle), y: shY + arcR * Math.sin(vertAngle) };
  const end = { x: shX + arcR * Math.cos(torsoAngle), y: shY + arcR * Math.sin(torsoAngle) };
  const sweep = torsoAngle > vertAngle ? 1 : 0;
  const arcPath = `M ${start.x} ${start.y} A ${arcR} ${arcR} 0 0 ${sweep} ${end.x} ${end.y}`;

  // Angle label placed just outside the arc, mid-angle.
  const midAngle = (vertAngle + torsoAngle) / 2;
  const labelR = arcR + base * 0.025;
  const labelX = shX + labelR * Math.cos(midAngle);
  const labelY = shY + labelR * Math.sin(midAngle);

  return (
    <g style={{ pointerEvents: "none" }}>
      {/* Vertical dashed reference through shoulder */}
      <line
        x1={shX}
        y1={shY}
        x2={shX}
        y2={refY2}
        stroke={color}
        strokeWidth={stroke}
        strokeDasharray={`${base * 0.012} ${base * 0.008}`}
      />

      {/* Torso axis: shoulder → hip (solid) */}
      <line
        x1={shX}
        y1={shY}
        x2={hipX}
        y2={hipY}
        stroke={color}
        strokeWidth={stroke * 1.2}
      />

      {/* Angle arc */}
      <path d={arcPath} fill="none" stroke={color} strokeWidth={stroke} />

      {/* Landmark dots are drawn once by the shared landmark renderer
          (red for measurement landmarks) so they are not repeated here. */}


      {/* Anatomical abbreviations for the visible side only */}
      {(() => {
        const p = result.side === "right" ? "R" : "L";
        const anchor: "start" | "end" = result.side === "right" ? "end" : "start";
        const off = result.side === "right" ? -base * 0.011 : base * 0.011;
        const label = (key: string, x: number, y: number, text: string) => (
          <text
            key={key}
            x={x + off}
            y={y - base * 0.0088}
            textAnchor={anchor}
            fontSize={base * 0.022}
            fill="#D946A6"
            stroke="#FFFFFF"
            strokeWidth={base * 0.003}
            paintOrder="stroke"
            style={{ fontWeight: 700 }}
          >
            {text}
          </text>
        );
        void p; void label; void shX; void shY; void hipX; void hipY;
        return null;
      })()}

      {/* Numeric values are intentionally not drawn on the image */}
    </g>

  );
}

function TorsoInclinationMeasurementCheck({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: TorsoInclinationOutcome;
  expertOutcome: TorsoInclinationOutcome | null;
}) {
  const active: TorsoInclinationResult | null =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;
  if (!active) {
    return (
      <p className="text-[11px] text-muted-foreground">
        Torso Inclination is not available for this image.
      </p>
    );
  }
  const fmt = (n: number) => n.toFixed(4);
  const vis = (l: { visibility?: number }) =>
    typeof l.visibility === "number" ? l.visibility.toFixed(3) : "—";
  const usable = (l: { visibility?: number; x: number; y: number }) => {
    const v = typeof l.visibility === "number" ? l.visibility : 0;
    const inFrame = l.x >= 0 && l.x <= 1 && l.y >= 0 && l.y <= 1;
    return inFrame && v >= 0.5 ? "Yes" : "No";
  };

  const LandmarkBlock = ({
    name,
    index,
    l,
  }: {
    name: string;
    index: number;
    l: { x: number; y: number; visibility?: number };
  }) => (
    <div className="rounded-md border border-border/70 bg-background p-1.5">
      <p className="mb-0.5 text-[10px] font-semibold text-heading">
        {name} ({index})
      </p>
      <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 tabular-nums text-[11px]">
        <span className="text-muted-foreground">X</span>
        <span className="text-right">{fmt(l.x)}</span>
        <span className="text-muted-foreground">Y</span>
        <span className="text-right">{fmt(l.y)}</span>
        <span className="text-muted-foreground">Visibility</span>
        <span className="text-right">{vis(l)}</span>
        <span className="text-muted-foreground">Usable</span>
        <span className="text-right">{usable(l)}</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-2 text-[11px] text-foreground">
      <p className="text-[10px] italic text-muted-foreground">
        Development and physiotherapist validation only.
      </p>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Input Landmarks
        </p>
        <div className="space-y-1">
          <LandmarkBlock
            name="Shoulder"
            index={active.landmarkIndices.shoulder}
            l={active.shoulder}
          />
          <LandmarkBlock name="Hip" index={active.landmarkIndices.hip} l={active.hip} />
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Derived Measurements
        </p>
        <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 tabular-nums rounded-md border border-border/70 bg-background p-1.5">
          <span className="text-muted-foreground">dx</span>
          <span className="text-right">{fmt(active.dx)}</span>
          <span className="text-muted-foreground">dy</span>
          <span className="text-right">{fmt(active.dy)}</span>
          <span className="text-muted-foreground">Torso Angle</span>
          <span className="text-right">{active.angle.toFixed(4)}°</span>
          <span className="text-muted-foreground">Rounded Angle</span>
          <span className="text-right">{active.roundedAngle.toFixed(2)}°</span>
          <span className="text-muted-foreground">Displayed Angle</span>
          <span className="text-right font-semibold text-heading">
            {active.displayedAngle.toFixed(1)}°
          </span>
          <span className="text-muted-foreground">Direction</span>
          <span className="text-right">
            {torsoInclinationDirectionLabel(active.direction)}
          </span>
          <span className="text-muted-foreground">Selected Side</span>
          <span className="text-right">
            {active.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"}
          </span>
          <span className="text-muted-foreground">Source</span>
          <span className="text-right">
            {active.source === "ai" ? "AI Analysis" : "Expert Corrected"}
          </span>
        </div>
      </div>

      <div>
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Formula with Current Values
        </p>
        <pre className="whitespace-pre-wrap rounded-md border border-border/70 bg-muted/40 p-2 font-mono text-[10.5px] leading-snug text-heading">
{`dx
  = ${fmt(active.hip.x)} − ${fmt(active.shoulder.x)}
  = ${fmt(active.dx)}

dy
  = ${fmt(active.hip.y)} − ${fmt(active.shoulder.y)}
  = ${fmt(active.dy)}

Torso Inclination
  = atan2(|${fmt(active.dx)}|, |${fmt(active.dy)}|) × 180 / π
  = ${active.roundedAngle.toFixed(2)}°`}
        </pre>
      </div>
    </div>
  );
}
