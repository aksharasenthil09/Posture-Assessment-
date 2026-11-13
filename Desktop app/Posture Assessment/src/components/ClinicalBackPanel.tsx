import { useRef, useState } from "react";
import { hasConsentForAllUploadedViews } from "@/lib/consentStatus";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, ArrowRight, HelpCircle, ImagePlus, Ruler } from "lucide-react";
import { useCase } from "@/lib/case-store";
import { ReplaceBackImageDialog } from "@/components/ReplaceBackImageDialog";
import { backProtocolList, type BackProtocolKey } from "@/lib/backProtocols";
import { AssessmentInfoSection } from "@/components/AssessmentInfoSection";
import { useRefBlocked } from "@/lib/usePatientRefStatus";
import { ImageCaptureGuidelines } from "@/components/ImageCaptureGuidelines";
import { useTransitionState } from "@/lib/transition-store";
import {
  IMAGE_PREPARATION_FAILED,
  isAcceptedImageFile,
  prepareImageFile,
} from "@/lib/imagePreparation";
import {
  REF_REQUIRED_MESSAGE,
  CONSENT_REQUIRED_MESSAGE,
  INCOMPLETE_MESSAGE,
  warnIncompleteAssessmentInfo,
} from "@/lib/requiredAssessmentInfo";


const inputCls =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm outline-none transition placeholder:text-placeholder focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20";
const labelCls = "mb-1.5 block text-sm font-medium text-heading";
const ACCEPT = "image/jpeg,image/jpg,image/png";
const WORKFLOW_STEPS = ["Upload", "Place Landmarks", "Review", "Complete"];

export function ClinicalBackPanel() {
  const navigate = useNavigate();
  const { state, updateView, removeView, setBackProtocol } = useCase();
  const view = state.views.back;
  const clinical = state.backClinical;
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const transition = useTransitionState();
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const uploaded = Boolean(view.dataUrl);
  const refBlocked = useRefBlocked();
  const hasReferenceId = state.details.assessmentId.trim().length > 0;
  // M1 — identical consent rule to every other gate in the application.
  const consentComplete = hasConsentForAllUploadedViews(state);
  const requiredInfoMissing = !hasReferenceId || !consentComplete;

  const hasDate = state.details.assessmentDate.trim().length > 0;
  const ready =
    hasReferenceId &&
    hasDate &&
    uploaded &&
    consentComplete &&
    Boolean(clinical.protocol);


  const savedPoints = clinical.savedPoints;
  const hasUnsavedPoints =
    clinical.draftPoints.length > 0 &&
    (!savedPoints || savedPoints.length !== clinical.draftPoints.length);
  const hasAnalysisData =
    clinical.draftPoints.length > 0 || Boolean(clinical.savedPoints);

  const activeProtocols = backProtocolList.filter((p) => p.available);


  const stepIndex = !uploaded ? 0 : savedPoints ? 2 : 1;

  const blockingReason = !hasReferenceId
    ? "Enter a Study Case ID."
    : refBlocked
    ? "This Study Case ID already exists. Enter a unique ID to continue."
    : !hasDate
      ? "Select an assessment date."
      : !uploaded
        ? "Upload a back-view photograph."
        : !consentComplete
          ? "Confirm permission to use every uploaded photograph."
          : !clinical.protocol
            ? "Select the Basic Back-View Alignment protocol."
            : null;

  function confirmDiscardIfNeeded(): boolean {
    if (!hasUnsavedPoints) return true;
    return window.confirm("You have unsaved landmark changes. Discard them?");
  }

  function openFilePicker() {
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.click();
  }

  function requestReplace() {
    if (hasAnalysisData) {
      setReplaceOpen(true);
      return;
    }
    if (!confirmDiscardIfNeeded()) return;
    openFilePicker();
  }

  async function handleFile(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!isAcceptedImageFile(file)) {
      setError("Please upload a JPG, JPEG, or PNG file.");
      return;
    }
    transition.setPhase("preparing_image");
    try {
      const prepared = await prepareImageFile(file);
      updateView("back", { dataUrl: prepared.dataUrl, fileName: prepared.fileName });
    } catch {
      setError(IMAGE_PREPARATION_FAILED);
    } finally {
      transition.finish();
    }
  }

  return (
    <section className="rounded-2xl border-2 border-teal-500/30 bg-teal-50/40 p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-500/20 pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-100 text-teal-700">
            <Ruler className="h-4.5 w-4.5" />
          </span>
          <h3 className="truncate text-base font-semibold text-heading">
            Clinical Back-View Measurement
          </h3>
          <span
            className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
              savedPoints
                ? "bg-teal-600 text-white"
                : ready
                  ? "bg-teal-100 text-teal-800"
                  : "bg-muted text-muted-foreground"
            }`}
          >
            {savedPoints ? "Landmarks saved" : ready ? "Ready to measure" : "Not started"}
          </span>
        </div>
        <div className="relative">
          <button
            type="button"
            aria-label="Anatomical orientation help"
            onClick={() => setHelpOpen((v) => !v)}
            className="grid h-8 w-8 place-items-center rounded-full text-teal-700 transition hover:bg-teal-100"
          >
            <HelpCircle className="h-4.5 w-4.5" />
          </button>
          {helpOpen && (
            <div className="absolute right-0 top-9 z-20 w-56 rounded-md border border-teal-500/30 bg-white p-3 text-xs text-heading shadow-lg">
              <p>Patient left = image left</p>
              <p>Patient right = image right</p>
            </div>
          )}
        </div>
      </div>

      {/* Compact 4-step workflow */}
      <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
        {WORKFLOW_STEPS.map((step, i) => (
          <li
            key={step}
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
              i <= stepIndex
                ? "border-teal-500/40 bg-white text-teal-800"
                : "border-transparent bg-white/50 text-muted-foreground"
            }`}
          >
            <span
              className={`grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold ${
                i <= stepIndex
                  ? "bg-teal-600 text-white"
                  : "bg-muted text-muted-foreground"
              }`}
            >
              {i + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      <div className="mt-4">
        <AssessmentInfoSection
          accent="teal"
          idPrefix="back"
          referencePlaceholder="e.g. PT-2026-001"
          defaultDateToToday
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {/* Left: upload + preview */}
        <div>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
          {uploaded ? (
            <>
              <div className="flex min-h-[195px] items-center justify-center overflow-hidden rounded-lg border border-teal-500/30 bg-white p-2">
                <img
                  src={view.dataUrl!}
                  alt="Back-view photograph preview"
                  className="max-h-[270px] max-w-full object-contain"
                />
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-md bg-white/70 px-3 py-1.5 text-xs">
                <span className="truncate text-muted-foreground" title={view.fileName}>
                  {view.fileName}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={requestReplace}
                    className="rounded-md border border-input bg-background px-2.5 py-1 text-xs font-medium text-heading hover:bg-accent"
                  >
                    Replace image
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirmDiscardIfNeeded()) return;
                      removeView("back");
                    }}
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
                className="flex min-h-[195px] w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-teal-500/40 bg-white p-5 text-center transition hover:border-teal-500 hover:bg-teal-50"
              >
                <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-teal-100 text-teal-700">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium text-heading">Upload back-view photograph</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Drag and drop or click · JPG, PNG
                </p>
              </button>
              <ImageCaptureGuidelines
                items={[
                  "Ensure the head, shoulders, pelvis (hips), and gluteal cleft are clearly visible.",
                  "Keep the camera level and centred.",
                  "Do not crop the upper body or pelvis.",
                  "Ensure all anatomical landmarks are unobstructed before landmark placement.",
                ]}
              />
            </>
          )}
          {error && (
            <p className="mt-2 flex items-center gap-1 text-xs text-destructive">
              <AlertTriangle className="h-3 w-3" />
              {error}
            </p>
          )}
        </div>

        {/* Right: permission, protocol */}
        <div>
          <div className="space-y-3">
            {uploaded && (
              <div>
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
                    className={`mt-0.5 h-4 w-4 flex-shrink-0 accent-teal-600 ${
                      view.permissionConfirmed
                        ? ""
                        : "outline outline-1 outline-destructive"
                    }`}
                    checked={view.permissionConfirmed}
                    onChange={(e) =>
                      updateView("back", { permissionConfirmed: e.target.checked })
                    }
                  />
                  <span className="text-xs text-heading">
                    I confirm that permission has been obtained to use this photograph for
                    posture assessment and validation.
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


            <div>
              <p className={labelCls}>
                Measurement Protocol <span className="text-destructive">*</span>
              </p>
              <div className="space-y-1.5">
                {activeProtocols.map((p) => {
                  const selected = clinical.protocol === p.key;
                  return (
                    <label
                      key={p.key}
                      className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-sm transition ${
                        selected
                          ? "border-teal-500 bg-teal-50 text-heading"
                          : "border-input bg-background text-foreground hover:border-teal-500/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="back-protocol"
                        className="mt-0.5 h-4 w-4 accent-teal-600"
                        checked={selected}
                        onChange={() => setBackProtocol(p.key as BackProtocolKey)}
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-heading">{p.name}</span>
                        {p.points.length > 0 && (
                          <span className="mt-0.5 block text-[11px] text-muted-foreground">
                            Points: {p.points.map((pt) => pt.label).join(", ")}
                          </span>
                        )}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {!hasReferenceId && (
            <p className="mt-3 flex items-start gap-1.5 text-xs font-medium text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>{REF_REQUIRED_MESSAGE}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div
              onClick={() => {
                if (requiredInfoMissing) warnIncompleteAssessmentInfo();
              }}
            >
              <button
                type="button"
                disabled={!ready || refBlocked || transition.busy}
                title={
                  requiredInfoMissing
                    ? INCOMPLETE_MESSAGE
                    : refBlocked
                      ? "This Study Case ID already exists. Enter a unique ID to continue."
                      : undefined
                }
                onClick={() => {
                  // Duplicate-click guard: the shared transition owns the screen
                  // until the workspace confirms it is ready.
                  if (requiredInfoMissing) {
                    warnIncompleteAssessmentInfo();
                    return;
                  }
                  if (!ready || refBlocked || transition.busy) return;
                  try {
                    transition.setPhase("preparing_back_measurement");
                    navigate({ to: "/clinical-back-view/workspace" });
                  } catch {
                    const message =
                      "The measurement workspace could not be opened. Please try again.";
                    transition.fail({
                      title: "Clinical measurement could not be started",
                      message,
                    });
                    setStartError(message);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:bg-teal-600/40"
              >
                {savedPoints ? "Open Measurement Workspace" : "Start Clinical Measurement"}
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            {startError && (
              <span className="text-xs font-medium text-destructive">{startError}</span>
            )}

            {blockingReason && (
              <span className="text-xs text-muted-foreground">{blockingReason}</span>
            )}
          </div>

        </div>
      </div>

      <ReplaceBackImageDialog
        open={replaceOpen}
        onCancel={() => setReplaceOpen(false)}
        onConfirm={() => {
          setReplaceOpen(false);
          openFilePicker();
        }}
      />
    </section>
  );
}
