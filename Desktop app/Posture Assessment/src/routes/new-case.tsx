import { formatDisplayDate } from "@/lib/formatDate";
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  ImagePlus,
  ArrowRight,
  Camera,
  Info,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Loader2,
} from "lucide-react";
import type { StepProgressStep } from "@/components/StepProgress";
import { AssessmentInfoSection } from "@/components/AssessmentInfoSection";
import { useRefBlocked } from "@/lib/usePatientRefStatus";
import { ImageCaptureGuidelines } from "@/components/ImageCaptureGuidelines";
import {
  useTransitionState,
  ANALYSIS_ERROR_MESSAGES,
  analysisErrorMessage,
} from "@/lib/transition-store";
import {
  IMAGE_PREPARATION_FAILED,
  isAcceptedImageFile,
  prepareImageFile,
} from "@/lib/imagePreparation";

import {
  useCase,
  viewLabels,
  measurementsForView,
  viewIsAnalysable,
  reviewPhaseLabel,
  type ViewKey,
  type ViewData,
  type SideOption,
  type ReviewStatusPhase,
  type ExpertEdit,
} from "../lib/case-store";
import type { PoseDetectionOutcome } from "../lib/poseLandmarker";
import { getPoseLandmarker, detectPoseFromDataUrl } from "../lib/poseLandmarker";
import { getViewMeasurements, type ViewMeasurements } from "@/lib/postureMeasurements";
import {
  REF_REQUIRED_MESSAGE,
  CONSENT_REQUIRED_MESSAGE,
  INCOMPLETE_MESSAGE,
  warnIncompleteAssessmentInfo,
} from "@/lib/requiredAssessmentInfo";
import { hasConsentForAllUploadedViews } from "@/lib/consentStatus";

import { measurementPreviewExtras } from "@/components/MeasurementPreviewOverlay";
import {
  buildOrientationCheck,
  facingLabels,
  facingDirectionLabels,
  directionToSide,
  isOrientationMismatch,
  isSideAnalysisBlocked,
  mismatchMessage,
  MISMATCH_HEADING,
  PAUSED_MESSAGE,
  UNCERTAIN_MESSAGE,
  type SideOrientationCheck,
} from "@/lib/sideOrientation";
import { StepProgress } from "@/components/StepProgress";
import { CompletedBadge } from "@/components/CompletedBadge";
import { PoseLandmarkOverlay } from "@/components/PoseLandmarkOverlay";
import { ClinicalBackPanel } from "@/components/ClinicalBackPanel";
import { ClinicalBackResults } from "@/components/ClinicalBackResults";

export type AssessmentModule = "automatic" | "back" | "all";
export type AutoScope = "front" | "side" | "both";

const AUTOMATIC_STEPS: StepProgressStep[] = [
  { label: "Upload Required Photographs", to: "/automatic-assessment" },
  { label: "Analyse, Review & Validate", to: "/automatic-assessment" },
  { label: "Complete Assessment", to: "/results-preview" },
];

const DEFAULT_STEPS: StepProgressStep[] = [
  { label: "Assessment Setup", to: "/automatic-assessment" },
  { label: "Results", to: "/results-preview" },
];

export const Route = createFileRoute("/new-case")({
  validateSearch: (search: Record<string, unknown>): { module: AssessmentModule } => ({
    module:
      search.module === "automatic" || search.module === "back"
        ? search.module
        : "all",
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: search.module === "back" ? "/clinical-back-view" : "/automatic-assessment",
    });
  },
  head: () => ({
    meta: [
      { title: "New Assessment — Posture Assessment Portal" },
      {
        name: "description",
        content:
          "Structured three-view posture assessment: upload Front, Back, and Side view photographs and confirm permission before landmark review.",
      },
      { property: "og:title", content: "New Assessment — Posture Assessment Portal" },
      {
        property: "og:description",
        content: "Three independent posture assessment panels with per-view measurements.",
      },
    ],
  }),
  component: NewCase,
});

const inputCls =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none transition placeholder:text-placeholder focus:border-primary focus:ring-2 focus:ring-primary/20";
const labelCls = "mb-1.5 block text-sm font-medium text-heading";
const ACCEPT = "image/jpeg,image/jpg,image/png";

export type StatusTone = "neutral" | "info" | "success" | "warning";

const toneClasses: Record<StatusTone, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  info: "border-primary/30 bg-accent text-primary",
  success: "border-green/40 bg-green/10 text-heading",
  warning: "border-amber-400/60 bg-amber-50 text-amber-800",
};

function StatusBadge({ label, tone }: { label: string; tone: StatusTone }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${toneClasses[tone]}`}
    >
      {tone === "success" && <CheckCircle2 className="h-3 w-3 text-[#16A34A]" strokeWidth={2.5} />}
      {label}
    </span>
  );
}

function HelpHint({ text }: { text: string }) {
  return (
    <span
      title={text}
      aria-label={text}
      className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-primary/30 bg-accent text-primary"
    >
      <Info className="h-3.5 w-3.5" />
    </span>
  );
}





function PreviewToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-1.5">
      <input
        type="checkbox"
        className="h-3.5 w-3.5 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

/**
 * Read-only measurement summary rendered next to the analysed preview.
 * Values come from the shared measurement selector — identical to the
 * full-screen workspace and the report.
 */
function MeasurementSummary({
  viewKey,
  measurements,
}: {
  viewKey: ViewKey;
  measurements: ViewMeasurements;
}) {
  const pick = <T,>(pair: { ai: T; expert: T | null } | null) =>
    pair ? { value: pair.expert ?? pair.ai, source: pair.expert ? "Expert" : "AI" } : null;

  const rows: { label: string; text: string; source: string }[] = [];

  const add = (
    label: string,
    pair: Parameters<typeof pick>[0],
    format: (v: never) => string | null,
  ) => {
    const p = pick(pair as never) as { value: never; source: string } | null;
    if (!p) return;
    const text = format(p.value);
    if (!text) return;
    rows.push({ label, text, source: p.source });
  };

  if (viewKey === "front" || viewKey === "back") {
    add("Head Tilt", measurements.headTilt as never, (v: never) => {
      const r = v as unknown as { available: boolean; angleDegreesRounded?: number; direction?: string };
      return r.available ? `${r.angleDegreesRounded}° · ${r.direction}` : null;
    });
    add("Shoulder Tilt", measurements.shoulderTilt as never, (v: never) => {
      const r = v as unknown as { available: boolean; angleDegreesRounded?: number; elevated?: string };
      return r.available
        ? `${r.angleDegreesRounded}° · ${r.elevated === "level" ? "level" : `${r.elevated} elevated`}`
        : null;
    });
    add("Pelvic Tilt", measurements.pelvicTilt as never, (v: never) => {
      const r = v as unknown as { available: boolean; angleDegreesRounded?: number; elevated?: string };
      return r.available
        ? `${r.angleDegreesRounded}° · ${r.elevated === "level" ? "level" : `${r.elevated} elevated`}`
        : null;
    });
    add("Trunk Shift", measurements.trunkShift as never, (v: never) => {
      const r = v as unknown as { available: boolean; shiftPercentRounded?: number; direction?: string };
      return r.available ? `${r.shiftPercentRounded}% · ${r.direction}` : null;
    });
    add("Shoulder–Pelvis Alignment", measurements.shoulderPelvisAlignment as never, (v: never) => {
      const r = v as unknown as { available: boolean; differenceRounded?: number };
      return r.available ? `${r.differenceRounded}° difference` : null;
    });
  } else {
    add("Forward Head Alignment", measurements.forwardHeadAlignment as never, (v: never) => {
      const r = v as unknown as { available: boolean; displayedPercent?: number; direction?: string };
      return r.available ? `${r.displayedPercent}% of torso length · ${r.direction}` : null;
    });
    add("Torso Inclination", measurements.torsoInclination as never, (v: never) => {
      const r = v as unknown as { available: boolean; displayedAngle?: number; direction?: string };
      return r.available ? `${r.displayedAngle}° · ${r.direction}` : null;
    });
  }

  return (
    <div className="mt-3 rounded-lg border border-primary/20 bg-white p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
        Measurement Summary
      </p>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          No measurements available from the detected landmarks. Open the detailed review for the
          reason.
        </p>
      ) : (
        <ul className="mt-2 space-y-1">
          {rows.map((r) => (
            <li key={r.label} className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{r.label}</span>
              <span className="font-semibold text-heading">{r.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Read-only analysed preview: uploaded photograph + committed landmarks
 * (saved expert edits when present, otherwise AI), skeleton and measurement
 * overlays. Never renders draft edits and is never editable here.
 */
function AnalysedPreview({
  viewKey,
  view,
  landmarksOutcome,
  expertEdit,
  measurements,
  size = "default",
  measurementsBlocked = false,
}: {
  viewKey: ViewKey;
  view: ViewData;
  landmarksOutcome: PoseDetectionOutcome | null;
  expertEdit: ExpertEdit;
  measurements: ViewMeasurements;
  size?: "default" | "large";
  /** Side-view orientation mismatch is unresolved — measurements are paused. */
  measurementsBlocked?: boolean;
}) {
  const [showPoints, setShowPoints] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [showMeasurements, setShowMeasurements] = useState(true);
  const [fit, setFit] = useState(true);

  if (!view.dataUrl) return null;

  const aiLandmarks =
    landmarksOutcome?.status === "success" ? landmarksOutcome.landmarks : null;
  const displayLandmarks = expertEdit.saved ?? aiLandmarks;
  const isExpertCorrected = expertEdit.saved !== null;

  if (!displayLandmarks) {
    return (
      <div>
        <div
          className={`relative flex items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-2 ${
            size === "large"
              ? "min-h-[380px] md:min-h-[450px] lg:min-h-[520px]"
              : "min-h-[220px] max-h-[350px]"
          }`}
        >
          <img
            src={view.dataUrl}
            alt={`${viewLabels[viewKey]} photograph`}
            className={
              size === "large"
                ? "max-h-[65vh] max-w-full object-contain"
                : "max-h-[334px] max-w-full object-contain"
            }
            style={{ height: "auto", width: "auto" }}
          />
        </div>
        {landmarksOutcome !== null && (
          <p className="mt-2 text-xs text-amber-800">
            Image available — landmark overlay not available. Re-run analysis.
          </p>
        )}
      </div>
    );
  }

  return (
    <div>
      <PoseLandmarkOverlay
        src={view.dataUrl}
        alt={`${viewLabels[viewKey]} analysed preview`}
        landmarks={displayLandmarks}
        showOverlay={showPoints || showSkeleton}
        showPoints={showPoints}
        showSkeleton={showSkeleton}
        showNumbers={false}
        hideLowConfidenceFace={viewKey === "back"}
        sideView={viewKey === "side"}
        side={view.side}
        size={size === "large" && fit ? "large" : "default"}
        overlayExtras={
          showMeasurements && !measurementsBlocked
            ? measurementPreviewExtras(viewKey, measurements, showPoints)
            : undefined
        }
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-green/15 px-2 py-0.5 text-[11px] font-semibold text-heading">
          <CheckCircle2 className="check-fluor h-3 w-3" />
          Detection Complete
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            isExpertCorrected ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"
          }`}
        >
          {isExpertCorrected ? "Expert Corrected" : "AI Landmarks"}
        </span>
        {expertEdit.savedAt && isExpertCorrected && (
          <span className="text-[11px] text-muted-foreground">
            Saved {formatDisplayDate(expertEdit.savedAt)}
          </span>
        )}
      </div>

      {/* Read-only preview controls */}
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-muted/40 px-3 py-2 text-[11px] text-heading">
        <PreviewToggle label="Show Landmark Points" checked={showPoints} onChange={setShowPoints} />
        <PreviewToggle label="Show Skeleton" checked={showSkeleton} onChange={setShowSkeleton} />
        <PreviewToggle
          label="Show Measurement Overlays"
          checked={showMeasurements}
          onChange={setShowMeasurements}
        />
        {size === "large" && (
          <button
            type="button"
            onClick={() => setFit((f) => !f)}
            className="rounded-md border border-input bg-background px-2 py-0.5 font-medium text-heading transition hover:border-primary/50"
          >
            {fit ? "Compact View" : "Fit Image"}
          </button>
        )}
      </div>

      {measurementsBlocked ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-400/60 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-amber-700" />
          <span>{PAUSED_MESSAGE}</span>
        </div>
      ) : (
        <MeasurementSummary viewKey={viewKey} measurements={measurements} />
      )}
    </div>
  );
}

function AssessmentPanel({
  viewKey,
  view,
  phase,
  landmarksOutcome,
  expertEdit,
  measurements,
  detecting,
  orientationCheck,
  onKeepOrientation,
  onAnalyse,
  onReview,
  onUpdate,
  onRemove,
}: {
  viewKey: ViewKey;
  view: ViewData;
  phase: ReviewStatusPhase;
  landmarksOutcome: PoseDetectionOutcome | null;
  expertEdit: ExpertEdit;
  measurements: ViewMeasurements;
  detecting: boolean;
  orientationCheck: SideOrientationCheck | null;
  onKeepOrientation: () => void;
  onAnalyse: () => void;
  onReview: () => void;
  onUpdate: (patch: Partial<ViewData>) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const refBlocked = useRefBlocked();
  const { state: caseState } = useCase();
  const cardTransition = useTransitionState();
  const refMissing = caseState.details.assessmentId.trim().length === 0;
  const blockedByRequiredInfo = refMissing || !view.permissionConfirmed;

  async function handleFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!isAcceptedImageFile(file)) {
      setError("Please upload a JPG, JPEG, or PNG file.");
      return;
    }
    cardTransition.setPhase("preparing_image");
    try {
      const prepared = await prepareImageFile(file);
      onUpdate({ dataUrl: prepared.dataUrl, fileName: prepared.fileName });
    } catch {
      setError(IMAGE_PREPARATION_FAILED);
    } finally {
      cardTransition.finish();
    }
  }

  const uploaded = Boolean(view.dataUrl);
  const analysable = viewIsAnalysable(viewKey, view);
  const check = viewKey === "side" ? orientationCheck : null;
  const orientationMismatch = isOrientationMismatch(check, view.side);
  const orientationBlocked = isSideAnalysisBlocked(check, view.side);
  const suggestedSide = check ? directionToSide(check.direction) : null;
  const measurementNames = measurementsForView[viewKey];
  const reviewed = phase === "reviewed";
  const expertCorrected = reviewed && expertEdit.saved !== null;
  const shortName = viewKey === "front" ? "Front" : viewKey === "side" ? "Side" : "Back";

  const status: { label: string; tone: StatusTone } = !uploaded
    ? { label: "Waiting", tone: "neutral" }
    : detecting
      ? { label: "Analysing", tone: "info" }
      : expertCorrected
        ? { label: "Reviewed", tone: "success" }
        : reviewed
          ? { label: "Reviewed", tone: "success" }
          : phase !== "not_analysed"
            ? { label: "Analysed", tone: "info" }
            : analysable
              ? { label: "Ready", tone: "info" }
              : { label: "Uploaded", tone: "neutral" };

  const currentStatusText = orientationBlocked
    ? "Confirm Side Orientation"
    : !uploaded
    ? "Waiting for Upload"
    : detecting
      ? "Analysis in Progress"
      : reviewed
        ? "Analysis Complete"
        : analysable
          ? "Ready for Analysis"
          : viewKey === "side" && !view.side
            ? "Select Facing Direction"
            : "Confirm Permission";

  return (
    <section className="flex flex-col rounded-xl border bg-card p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2 border-b pb-3">
        <div>
          <h3 className="text-base font-semibold text-heading">
            {viewKey === "side" && view.side
              ? `Side View — ${facingLabels[view.side]}`
              : viewLabels[viewKey]}
          </h3>
          <span className="mt-1 inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-primary">
            {measurementNames.length} Measurement{measurementNames.length === 1 ? "" : "s"}
          </span>
        </div>
        <StatusBadge label={status.label} tone={status.tone} />
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {uploaded ? (
        <>
          <AnalysedPreview
            viewKey={viewKey}
            view={view}
            landmarksOutcome={landmarksOutcome}
            expertEdit={expertEdit}
            measurements={measurements}
            measurementsBlocked={orientationBlocked}
          />

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-3 py-1.5 text-xs">
            <span className="truncate text-muted-foreground" title={view.fileName}>
              {view.fileName}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  // Reset value so re-selecting the same filename still fires onChange.
                  if (inputRef.current) inputRef.current.value = "";
                  inputRef.current?.click();
                }}
                className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-heading hover:bg-accent"
              >
                Replace image
              </button>
              <button
                type="button"
                onClick={onRemove}
                className="rounded-md border border-destructive/30 bg-background px-2.5 py-1 text-xs font-medium text-destructive hover:bg-destructive/10"
              >
                Remove image
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFile(e.dataTransfer.files?.[0]);
            }}
            className="flex min-h-[165px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-white p-5 text-center transition hover:border-primary/60 hover:bg-accent/40"
          >
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-accent text-primary">
              <ImagePlus className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-heading">
              Upload {viewLabels[viewKey].toLowerCase()} photograph
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Drag and drop or click · JPG, PNG
            </p>
          </button>
          <ImageCaptureGuidelines
            items={
              viewKey === "side"
                ? [
                    "Ensure the head, shoulders, and hips are clearly visible.",
                    "Ensure anatomical landmarks are clearly visible.",
                    "Avoid cropped images that obscure the head, shoulders, or hips, or clothing that obscures body landmarks.",
                  ]
                : [
                    "Ensure the entire body is visible from head to feet.",
                    "Ensure anatomical landmarks are clearly visible.",
                    "Avoid cropped images or clothing that obscures body landmarks.",
                  ]
            }
          />
        </>
      )}

      {error && (
        <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
          <AlertTriangle className="h-3 w-3" />
          {error}
        </p>
      )}

      {/* Side selection (side view only) */}
      {viewKey === "side" && uploaded && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {([
            { value: "left", label: facingLabels.left },
            { value: "right", label: facingLabels.right },
          ] as { value: SideOption; label: string }[]).map((opt) => {
            const selected = view.side === opt.value;
            return (
              <label
                key={opt.value}
                className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition ${
                  selected
                    ? "border-primary bg-accent text-heading"
                    : "border-input bg-background text-foreground hover:border-primary/40"
                }`}
              >
                <input
                  type="radio"
                  name="side-choice"
                  className="h-4 w-4 accent-primary"
                  checked={selected}
                  onChange={() => onUpdate({ side: opt.value })}
                />
                <span className="font-medium">{opt.label}</span>
              </label>
            );
          })}
        </div>
      )}
      {viewKey === "side" && uploaded && (
        <p className="mt-1.5 text-[11px] text-muted-foreground">
          Select the direction the subject&rsquo;s face points within the photograph.
        </p>
      )}

      {/* Automatic orientation consistency check */}
      {viewKey === "side" && check && (
        <div className="mt-3">
          {orientationMismatch && view.side ? (
            <div
              role="alert"
              className="warning-attention-pulse rounded-lg border-2 border-amber-500 bg-amber-50 p-3.5"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-5 w-5 flex-shrink-0 text-amber-700" />
                <div>
                  <p className="text-sm font-bold text-amber-900">{MISMATCH_HEADING}</p>
                  <p className="mt-1 text-xs leading-relaxed text-amber-900">
                    {mismatchMessage(check, view.side)}
                  </p>
                </div>
              </div>
              {check.manuallyConfirmed ? (
                <p className="mt-2 text-[11px] font-medium text-amber-900">
                  Orientation manually confirmed by the clinician — analysis allowed.
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {suggestedSide && (
                    <button
                      type="button"
                      onClick={() => onUpdate({ side: suggestedSide })}
                      className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                    >
                      Change to {facingLabels[suggestedSide]}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onKeepOrientation}
                    className="rounded-md border border-amber-600/50 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Keep Current Selection
                  </button>
                </div>
              )}
            </div>
          ) : check.direction === "uncertain" ? (
            <p className="rounded-lg border border-amber-300 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
              {UNCERTAIN_MESSAGE}
            </p>
          ) : (
            <p className="rounded-lg border border-green/40 bg-green/10 px-3 py-2 text-[11px] font-medium text-heading">
              Orientation check passed — the subject appears to be{" "}
              {facingDirectionLabels[check.direction].toLowerCase()}, matching the selection.
            </p>
          )}
        </div>
      )}

      {/* Permission */}
      {uploaded && (
        <div className="mt-3">
          <label
            className={`flex items-start gap-2 rounded-md ${
              view.permissionConfirmed
                ? ""
                : "border border-destructive/60 bg-destructive/5 p-2"
            }`}
          >
            <input
              type="checkbox"
              aria-invalid={!view.permissionConfirmed}
              className={`mt-0.5 h-4 w-4 flex-shrink-0 accent-primary ${
                view.permissionConfirmed ? "" : "outline outline-1 outline-destructive"
              }`}
              checked={view.permissionConfirmed}
              onChange={(e) => onUpdate({ permissionConfirmed: e.target.checked })}
            />
            <span className="text-xs text-heading">
              I confirm that permission has been obtained to use this photograph for posture
              assessment and validation.
            </span>
          </label>
          {!view.permissionConfirmed && (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>{CONSENT_REQUIRED_MESSAGE}</span>
            </p>
          )}
        </div>
      )}

      {uploaded && refMissing && (
        <p className="mt-2 flex items-start gap-1.5 text-xs font-medium text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          <span>{REF_REQUIRED_MESSAGE}</span>
        </p>
      )}

      {/* Current status + single action */}
      <div className="mt-auto pt-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted-foreground">Current Status</span>
          <span className="font-semibold text-heading">{currentStatusText}</span>
        </div>
        <div
          onClick={() => {
            if (blockedByRequiredInfo) warnIncompleteAssessmentInfo();
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (blockedByRequiredInfo) return;
              if (reviewed) onReview();
              else onAnalyse();
            }}
            disabled={
              !analysable ||
              blockedByRequiredInfo ||
              detecting ||
              orientationBlocked ||
              (refBlocked && !reviewed)
            }
            title={
              blockedByRequiredInfo
                ? INCOMPLETE_MESSAGE
                : orientationBlocked
                  ? "Resolve the side orientation mismatch before continuing."
                  : refBlocked && !reviewed
                    ? "This Study Case ID already exists. Enter a unique ID to continue."
                    : undefined
            }
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-primary/40"
          >
            {detecting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analysing…
              </>
            ) : reviewed ? (
              <>
                Review Results
                <ArrowRight className="h-4 w-4" />
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Analyse {shortName} View
              </>
            )}
          </button>
        </div>
      </div>
    </section>
  );
}



function NewCase() {
  const { module } = Route.useSearch();
  return <NewCasePage module={module} />;
}

export function NewCasePage({ module }: { module: AssessmentModule }) {
  // Remounts the whole workflow whenever a new assessment is started, so no
  // component-local state (previews, detection flags) survives a reset.
  const { assessmentSessionId } = useCase();
  return <NewCaseWorkflow key={assessmentSessionId} module={module} />;
}

function NewCaseWorkflow({ module }: { module: AssessmentModule }) {
  const navigate = useNavigate();
  
  const {
    state,
    setDetails,
    updateView,
    removeView,
    setConfirmed,
    reset,
    setLandmarks,
    setReviewStatus,
    setSideOrientationCheck,
    confirmSideOrientation,
  } = useCase();
  const [detecting, setDetecting] = useState<Record<string, boolean>>({});
  const transition = useTransitionState();

  const { details, views } = state;

  /** Images from one assessment session are always combined automatically. */
  useEffect(() => {
    if (!state.confirmed) setConfirmed(true);
  }, [state.confirmed, setConfirmed]);

  const showAuto = module === "automatic" || module === "all";
  const showBack = module === "back" || module === "all";
  // Front + Side are always offered; whichever views are uploaded are
  // automatically treated as one combined assessment.
  const autoViews: ViewKey[] = ["front", "side"];

  // Pre-warm the MediaPipe model so the first Analyse click is fast.
  useState(() => {
    void getPoseLandmarker().catch(() => {});
    return 0;
  });

  const hasAssessmentId = details.assessmentId.trim().length > 0;
  const anyAnalysable =
    viewIsAnalysable("front", views.front) ||
    viewIsAnalysable("back", views.back) ||
    viewIsAnalysable("side", views.side);
  const canContinue = hasAssessmentId && anyAnalysable;
  /** Every uploaded, analysable view must be analysed and reviewed. */
  const allReviewed = (["front", "side"] as ViewKey[])
    .filter((k) => viewIsAnalysable(k, views[k]))
    .every((k) => state.reviewStatus[k] === "reviewed");
  const sideBlocked = isSideAnalysisBlocked(state.sideOrientation, views.side.side);
  const canViewResults = canContinue && allReviewed && !sideBlocked;
  /**
   * Mandatory info: a Study Case ID, plus consent on EVERY uploaded
   * photograph. `hasConsentForAllUploadedViews` is the single rule shared by
   * the status checklist, the Analyse buttons, View Report and Save Case (M1).
   */
  const consentComplete = hasConsentForAllUploadedViews(state);
  const requiredInfoComplete = hasAssessmentId && consentComplete;



  /** Step 2: run detection, then open the full-screen review workspace. */
  async function handleDetect(key: ViewKey) {
    const view = views[key];
    if (!viewIsAnalysable(key, view) || !view.dataUrl) return;
    // Guard against duplicate clicks while a transition is already running.
    if (detecting[key] || transition.busy) return;
    const failAnalysis = (message: string) => {
      // The uploaded image and all entered case details are untouched; the
      // clinician stays on this screen with the Analyse button re-enabled.
      setDetecting((d) => ({ ...d, [key]: false }));
      transition.fail({
        title: `${viewLabels[key]} analysis could not be completed`,
        message,
        retry: () => void handleDetect(key),
      });
    };
    setDetecting((d) => ({ ...d, [key]: true }));
    transition.setPhase(key === "front" ? "analysing_front" : "analysing_side");
    setLandmarks(key, null);
    try {
      const result = await detectPoseFromDataUrl(view.dataUrl);
      setLandmarks(key, result);
      if (result.status === "success") {
        setReviewStatus(key, "detection_complete");
        if (key === "side") {
          // Always re-run the orientation check for this image; never reuse a
          // previous inference.
          const check = buildOrientationCheck(result.landmarks, view.side);
          setSideOrientationCheck(check);
          if (isSideAnalysisBlocked(check, view.side)) {
            // Pause: the clinician must resolve the mismatch first (an inline
            // amber card already explains this — no error dialog needed).
            setDetecting((d) => ({ ...d, [key]: false }));
            transition.fail();
            return;
          }
        }
        // Keep the overlay up across the route change; the Landmark Review
        // page clears it once its image, landmarks and measurements are ready.
        transition.setPhase("navigating");
        navigate({ to: "/landmark-review/$view", params: { view: key } });
        return;
      }
      // Detection produced no usable pose: stay on the upload screen.
      failAnalysis(
        result.status === "multiple"
          ? ANALYSIS_ERROR_MESSAGES.multiple
          : result.status === "error"
            ? analysisErrorMessage(result.message)
            : ANALYSIS_ERROR_MESSAGES.no_pose,
      );
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error("[analysis]", key, err instanceof Error ? err.message : "failed");
      }
      setLandmarks(key, {
        status: "error",
        message: err instanceof Error ? err.message : "Landmark detection failed.",
      });
      failAnalysis(analysisErrorMessage(err));
    }
  }



  /** Step 3: open the full-screen workspace (no re-detection). */
  function handleOpenReview(key: ViewKey) {
    if (!viewIsAnalysable(key, views[key])) return;
    if (key === "side" && sideBlocked) return;
    navigate({ to: "/landmark-review/$view", params: { view: key } });
  }

  function handleContinue() {
    if (!canViewResults || transition.busy) return;
    transition.setPhase("preparing_report");
    navigate({ to: "/results-preview" });
  }

  const readyCount = (["front", "side"] as ViewKey[]).filter((k) =>
    viewIsAnalysable(k, views[k]),
  ).length;

  /** Compact requirement list for the "Assessment Status" card. */
  const requirements: { label: string; done: boolean }[] = [
    { label: "Study Case ID", done: hasAssessmentId },
    // Same rule as the action gates — a partially consented set is NOT done.
    { label: "Consent Confirmed", done: consentComplete },

    ...(autoViews.includes("front") || views.front.dataUrl
      ? [{ label: "Front View Uploaded", done: Boolean(views.front.dataUrl) }]
      : []),
    ...(autoViews.includes("side") || views.side.dataUrl
      ? [{ label: "Side View Uploaded", done: Boolean(views.side.dataUrl) }]
      : []),
    ...(views.side.dataUrl
      ? [
          {
            label: "Side Orientation Selected",
            done: viewIsAnalysable("side", views.side),
          },
        ]
      : []),
  ];
  const doneCount = requirements.filter((r) => r.done).length;


  const automaticCurrentStep = (() => {
    if (!showAuto) return 0;
    const step1 = autoViews.every((k) => Boolean(views[k].dataUrl));
    const step2 =
      step1 &&
      autoViews.length > 0 &&
      autoViews.every((k) => state.reviewStatus[k] === "reviewed");
    if (step2) return 2;
    if (step1) return 1;
    return 0;
  })();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="mb-5 flex items-start gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-heading">
            {module === "back"
              ? "Clinical Back-View Measurement"
              : module === "automatic"
                ? "Automatic Posture Assessment"
                : "Posture Assessment"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {module === "back"
              ? "Clinician-guided anatomical landmark selection with automated geometric calculations."
              : module === "automatic"
                ? "Upload, analyse and validate Front and Side view photographs."
                : "Automatic Front and Side assessment plus the clinician-guided Back-View module."}
          </p>
        </div>
        {module !== "back" && (
          <HelpHint text="Landmarks are detected automatically using MediaPipe Pose. You can review every measurement and adjust landmarks in Expert Edit Mode before saving." />
        )}
      </div>

      <StepProgress
        steps={module === "automatic" ? AUTOMATIC_STEPS : DEFAULT_STEPS}
        currentIndex={module === "automatic" ? automaticCurrentStep : 0}
      />


      <form className="space-y-5" onSubmit={(e) => e.preventDefault()}>
        {/* 1. SECTION A — Automatic Posture Assessment */}

        {showAuto && (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {autoViews.map((key) => (
              <AssessmentPanel
                key={key}
                viewKey={key}
                view={views[key]}
                phase={state.reviewStatus[key]}
                landmarksOutcome={state.landmarks[key]}
                expertEdit={state.expertEdits[key]}
                measurements={getViewMeasurements(state, key)}
                detecting={Boolean(detecting[key])}
                orientationCheck={key === "side" ? state.sideOrientation : null}
                onKeepOrientation={confirmSideOrientation}
                onAnalyse={() => void handleDetect(key)}
                onReview={() => handleOpenReview(key)}
                onUpdate={(patch) => updateView(key, patch)}
                onRemove={() => removeView(key)}
              />
            ))}
          </div>
        )}


        {/* 2b. SECTION B — Clinical Back-View Measurement */}
        {showBack && (
        <section>
          <div className="mb-4 border-l-4 border-teal-500 pl-4">
            <h2 className="text-xl font-semibold text-heading">
              Clinical Back-View Measurement
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Clinician-guided anatomical landmark selection with automated geometric
              calculations.
            </p>
          </div>

          {module === "back" && (
            <div className="mb-5 grid gap-4 rounded-xl border border-teal-500/30 bg-teal-50/40 p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              <div>
                <p className="text-sm font-semibold text-heading">Workflow</p>
                <ol className="mt-3 grid gap-2 sm:grid-cols-2">
                  {[
                    "Upload Back-View Photograph",
                    "Select Clinical Measurement Protocol",
                    "Place Anatomical Landmarks",
                    "Review Landmark Placement",
                    "Calculate Geometric Measurements",
                    "Clinical Back-View Results",
                    "Save Measurements",
                    "Generate Report",
                  ].map((step, i) => (
                    <li
                      key={step}
                      className="flex items-start gap-2 rounded-md border border-teal-500/20 bg-white px-3 py-2 text-xs text-heading"
                    >
                      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-teal-100 text-[11px] font-bold text-teal-800">
                        {i + 1}
                      </span>
                      <span className="min-w-0">{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <p className="flex h-fit items-start gap-2 rounded-md border border-teal-500/30 bg-white p-3 text-xs text-heading">
                <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-teal-600" />
                This module uses clinician-selected anatomical landmarks and automated geometric
                calculations. It does not use automatic AI landmark detection.
              </p>
            </div>
          )}

          <ClinicalBackPanel />
          <ClinicalBackResults />
        </section>
        )}

        <div className="space-y-3">
          {/* Assessment Information (shared component) */}
          <AssessmentInfoSection idPrefix="auto" />

          {/* Compact assessment status row */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1">
            <span className="text-xs font-semibold text-heading">Assessment Status</span>
            {requirements.map((r) => (
              <span key={r.label} className="flex items-center gap-1 text-xs">
                {r.done ? (
                  <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-[#16A34A]" strokeWidth={2.5} />
                ) : (
                  <span className="inline-block h-3.5 w-3.5 flex-shrink-0 rounded-full border border-muted-foreground/40 bg-background" />
                )}
                <span className={r.done ? "text-heading" : "text-muted-foreground"}>{r.label}</span>
              </span>
            ))}
            <span className="ml-auto text-xs font-medium text-heading">
              {doneCount} / {requirements.length} Complete
            </span>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-1.5">
            <div
              className="sm:w-fit"
              onClick={() => {
                if (!requiredInfoComplete) warnIncompleteAssessmentInfo();
              }}
            >
              <button
                type="button"
                onClick={() => {
                  if (!requiredInfoComplete) return;
                  handleContinue();
                }}
                disabled={!canViewResults}
                title={!requiredInfoComplete ? INCOMPLETE_MESSAGE : undefined}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-primary/40 sm:w-auto"
              >
                View Report
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {!requiredInfoComplete ? (
              <p className="text-xs font-medium text-destructive">
                {!hasAssessmentId ? REF_REQUIRED_MESSAGE : CONSENT_REQUIRED_MESSAGE}
              </p>
            ) : (
              !canViewResults && (
                <p className="text-xs text-muted-foreground">
                  Complete analysis and landmark review for each uploaded photograph to
                  continue.
                </p>
              )
            )}
          </div>



        </div>

      </form>

      {/* The processing overlay is rendered at the root so it survives the
          route change into the Landmark Review workspace. */}


    </div>
  );
}
