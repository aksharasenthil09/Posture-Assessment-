import { formatDisplayDate } from "@/lib/formatDate";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { runSaveTask } from "@/lib/saveTask";
import { useEffect, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronRight, FileDown, Maximize2, Pencil, Plus, Printer, Save } from "lucide-react";
import { useCase } from "@/lib/case-store";
import { useTransitionState } from "@/lib/transition-store";
import { ANATOMICAL_SIDE_GUIDE, backProtocols } from "@/lib/backProtocols";
import {
  computeBackMeasurements,
  fmt1,
  MEASUREMENT_UNAVAILABLE,
  type BackMeasurements,
} from "@/lib/backMeasurements";
import { BackGeometryPreview } from "@/components/BackGeometryPreview";
import { generateBackViewPdf } from "@/lib/backViewReportPdf";
import { saveClinicalBackCaseToCloud, cloudErrorMessage } from "@/lib/cloudCases";
import { useRefBlocked } from "@/lib/usePatientRefStatus";
import { INCOMPLETE_MESSAGE, warnIncompleteAssessmentInfo } from "@/lib/requiredAssessmentInfo";
import { hasConsentForAllUploadedViews } from "@/lib/consentStatus";
import {
  UPDATE_FAILURE_MESSAGE,
  UPDATE_SUCCESS_MESSAGE,
  UPDATING_MESSAGE,
  getEditSession,
} from "@/lib/cloudEditSession";

import {
  BACK_VALIDATION_OPTIONS,
  BACK_VALIDATION_SAVED_MESSAGE,
  saveBackValidation,
  resolveBackCaseId,
  type BackValidationStatus,
} from "@/lib/backValidation";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import {
  RECORD_TYPE_BY_VIEW,
  RESPONSE_BY_STATUS,
  saveAssessmentRecord,
} from "@/lib/assessmentRecords";
import { FinishAssessmentButton } from "@/components/FinishAssessmentButton";
import { LOCAL_SAVE_MESSAGE } from "@/lib/localRecords";

const RECORD_SAVE_FAILED_MESSAGE =
  "This validation record could not be saved to the local database. Please try again.";



const SOURCE = "Clinician-Selected Landmarks";

export const Route = createFileRoute("/clinical-back-view/results")({
  head: () => ({
    meta: [
      { title: "Clinical Back-View Results — Posture Assessment" },
      {
        name: "description",
        content:
          "Read-only clinical back-view results: saved clinician landmarks, automatic geometry and the four basic back-view measurements.",
      },
      {
        property: "og:title",
        content: "Clinical Back-View Results — Posture Assessment",
      },
      {
        property: "og:description",
        content:
          "Saved clinician-selected landmarks with shoulder tilt, pelvic tilt, alignment difference and plumb-line deviation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicalBackViewResults,
});

/** Compact measurement row with collapsed technical details. */
function MeasurementRow({
  name,
  value,
  unit,
  interpretation,
  details,
}: {
  name: string;
  value: string;
  unit: string;
  interpretation: string;
  details: string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border bg-white px-3 py-2">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
        <p className="truncate text-[13px] font-semibold text-heading">{name}</p>
        <p className="text-lg leading-none font-semibold tabular-nums text-heading">
          {value}
          <span className="ml-0.5 text-xs font-medium">{unit}</span>
        </p>
      </div>
      <p className="mt-0.5 text-[11px] text-muted-foreground">{interpretation}</p>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
      >
        {open ? (
          <ChevronDown className="h-3 w-3" />
        ) : (
          <ChevronRight className="h-3 w-3" />
        )}
        View Details
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 border-t pt-1.5 text-[11px] text-muted-foreground">
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MeasurementList({ m }: { m: BackMeasurements | null }) {
  if (!m) {
    return (
      <p className="rounded-md border border-dashed border-border bg-white p-3 text-xs text-muted-foreground">
        {MEASUREMENT_UNAVAILABLE}
      </p>
    );
  }
  return (
    <div className="grid gap-2 xl:grid-cols-2">
      <MeasurementRow
        name="Shoulder Tilt"
        value={fmt1(m.shoulderTilt)}
        unit="°"
        interpretation={m.shoulderDirection}
        details={[
          "Reference: Left and Right Shoulder",
          `Source: ${SOURCE}`,
          "Formula: |atan2(dy, dx)| in degrees",
          `dx = ${m.shoulderDx.toFixed(4)}, dy = ${m.shoulderDy.toFixed(4)}`,
          `Signed angle: ${m.shoulderAngleSigned.toFixed(4)}°`,
        ]}
      />
      <MeasurementRow
        name="Pelvic Tilt"
        value={fmt1(m.pelvicTilt)}
        unit="°"
        interpretation={m.pelvicDirection}
        details={[
          "Reference: Left and Right PSIS",
          `Source: ${SOURCE}`,
          "Formula: |atan2(dy, dx)| in degrees",
          `dx = ${m.pelvicDx.toFixed(4)}, dy = ${m.pelvicDy.toFixed(4)}`,
          `Signed angle: ${m.pelvicAngleSigned.toFixed(4)}°`,
        ]}
      />
      <MeasurementRow
        name="Shoulder–Pelvis Alignment"
        value={fmt1(m.alignmentDifference)}
        unit="°"
        interpretation="Angular difference between shoulder and pelvic alignment"
        details={[
          "Reference: Shoulder line and pelvic line",
          `Source: ${SOURCE}`,
          "Formula: |shoulder angle − pelvic angle|",
          `= |${m.shoulderAngleSigned.toFixed(4)} − ${m.pelvicAngleSigned.toFixed(4)}|`,
        ]}
      />
      <MeasurementRow
        name="C7–Gluteal Plumb-Line Deviation"
        value={m.deviationPercent === null ? "—" : fmt1(m.deviationPercent)}
        unit="%"
        interpretation={`${m.deviationDirection} · of shoulder width`}
        details={[
          "Reference: C7 and Gluteal Cleft",
          `Source: ${SOURCE}`,
          "Formula: |C7x − Glutealx| / shoulder width × 100",
          `Raw displacement: ${m.rawDeviation.toFixed(4)}`,
          `Shoulder width: ${m.shoulderWidth.toFixed(4)}`,
        ]}
      />
    </div>
  );
}

function ClinicalBackViewResults() {
  const navigate = useNavigate();
  const { state, reset, setBackValidation, finishBackAssessment } = useCase();
  const [imagesCleared, setImagesCleared] = useState(false);
  const refBlocked = useRefBlocked();
  const view = state.views.back;
  const requiredInfoMissing =
    state.details.assessmentId.trim().length === 0 ||
    !hasConsentForAllUploadedViews(state);

  const clinical = state.backClinical;
  const saved = clinical.savedPoints ?? [];
  const protocol = clinical.protocol ? backProtocols[clinical.protocol] : null;
  const measurements = computeBackMeasurements(clinical.savedPoints, clinical.imageAspect);
  const [exporting, setExporting] = useState(false);
  /** True once a local PDF has been generated and downloaded in this session. */
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [fitKey, setFitKey] = useState<number>(0);
  const validation = state.backValidation;
  const [validationStatus, setValidationStatus] = useState<BackValidationStatus | null>(
    validation.status,
  );
  const [validationNotes, setValidationNotes] = useState(validation.notes);
  const [validating, setValidating] = useState(false);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  /** Save Case is gated on a successful validation in this session. */
  const [validationCompleted, setValidationCompleted] = useState(false);
  const transition = useTransitionState();

  // Destination-ready signal: dismiss the "Saving Clinical Measurements"
  // overlay only once this page has mounted with usable measurement data.
  useEffect(() => {
    if (!transition.busy) return;
    let cancelled = false;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!cancelled) transition.finish();
      }),
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [transition, saved.length]);

  /** Reflects a restored (reopened) case without overwriting local editing. */
  useEffect(() => {
    setValidationStatus(validation.status);
    setValidationNotes(validation.notes);
  }, [validation.status, validation.notes]);

  /**
   * Full memory purge: photograph, landmarks, measurements, comments and blob
   * URLs, then back to a blank workspace.
   */
  function finishAndClear() {
    setImagesCleared(true);
    finishBackAssessment();
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem("backAssessmentCleared", "1");
      } catch {
        /* non-fatal */
      }
    }
    void navigate({ to: "/clinical-back-view" });
  }

  /** The minimal anonymous record for this back-view validation, if resolvable. */

  function backRecord(status: BackValidationStatus, notes: string) {
    const studyCaseId = resolveBackCaseId(state.details.assessmentId);
    if (!studyCaseId) return null;
    return {
      studyCaseId,
      assessmentType: RECORD_TYPE_BY_VIEW.back,
      response: RESPONSE_BY_STATUS[status],
      comments: notes,
    };
  }

  /**
   * Validates the back view LOCALLY (works fully offline), then syncs the
   * minimal anonymous record best-effort. A sync failure never invalidates the
   * clinical validation — it becomes Pending Sync.
   */
  async function handleValidate() {
    if (!validationStatus || validating) return;
    setValidating(true);
    setValidationError(null);

    const validatedAt = new Date().toISOString();
    setBackValidation({
      status: validationStatus,
      notes: validationNotes,
      validatedAt,
    });
    setValidationCompleted(true);
    setValidationMessage(BACK_VALIDATION_SAVED_MESSAGE);

    const record = backRecord(validationStatus, validationNotes);
    if (record) {
      try {
        await saveAssessmentRecord(record);
        setValidationMessage(LOCAL_SAVE_MESSAGE);
      } catch (error) {
        console.error("[back-results] local record save failed", error);
        setValidationMessage(RECORD_SAVE_FAILED_MESSAGE);
      }
    }
    setValidating(false);
  }


  /** Generates the dedicated report PDF — the page itself is never printed. */
  async function exportPdf(mode: "save" | "print" = "save") {
    setExporting(true);
    try {
      // Generated entirely on this device; the file is never uploaded.
      const outcome = await generateBackViewPdf(state, mode);
      if (outcome === "saved") setPdfDownloaded(true);
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveCase() {
    if (saveState === "saving") return;
    // A case opened from the cloud is updated in place, keeping its UUID.
    const session = getEditSession();
    const isUpdate = Boolean(session && session.workflow === "clinical_back_view");

    await runSaveTask({
      onStart: () => {
        setSaveState("saving");
        setSaveMessage(isUpdate ? UPDATING_MESSAGE : null);
      },
      operation: async () => {
        // Results-only model: saving upserts the single minimal record.
        await saveClinicalBackCaseToCloud(state);
      },

      onSuccess: () => {
        setSaveMessage(isUpdate ? UPDATE_SUCCESS_MESSAGE : LOCAL_SAVE_MESSAGE);
        setSaveState("saved");
      },
      onFailure: () => {
        setSaveMessage(RECORD_SAVE_FAILED_MESSAGE);
        setSaveState("error");
      },
    });
  }




  /** Arriving via the summary "Print / Export PDF" action exports immediately. */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem("backPrintOnOpen") !== "1") return;
    window.sessionStorage.removeItem("backPrintOnOpen");
    if ((clinical.savedPoints ?? []).length === 0) return;
    const t = window.setTimeout(() => void exportPdf("save"), 300);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (saved.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-heading">
          No saved clinical landmarks
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Place and save back-view landmarks before viewing results.
        </p>
        <button
          type="button"
          onClick={() => navigate({ to: "/clinical-back-view" })}
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
        >
          Back to Clinical Back-View
        </button>
      </div>
    );
  }

  const meta: Array<[string, string]> = [
    ["Protocol", protocol?.name ?? "—"],
    ["Source", SOURCE],
    ["Landmarks Placed", String(saved.length)],
    ["Study Case ID", state.details.assessmentId || "—"],
    [
      "Landmarks Saved",
      clinical.savedAt ? formatDisplayDate(clinical.savedAt) : "—",
    ],
  ];

  const btnPrimary =
    "inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-60";
  const btnGhost =
    "inline-flex items-center gap-1.5 rounded-md border border-teal-500/40 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-60";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6" data-print-hide>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate({ to: "/clinical-back-view" })}
          className="inline-flex items-center gap-2 text-sm font-medium text-teal-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Summary
        </button>
        <h1 className="text-xl font-semibold text-heading sm:text-2xl">
          Clinical Back-View Results
        </h1>
      </div>

      <section className="rounded-2xl border-2 border-teal-500/30 bg-teal-50/40 p-4 shadow-sm sm:p-5">
        <div className="grid gap-4 lg:grid-cols-[45%_55%]">
          {/* Left column — annotated image */}
          <div className="min-w-0">
            <div className="rounded-lg border border-teal-500/30 bg-white p-2">
              {view.dataUrl && (
                <div
                  key={fitKey}
                  className="flex h-[520px] max-h-[calc(100vh-220px)] w-full items-center justify-center overflow-hidden sm:h-[580px]"
                >
                  <BackGeometryPreview dataUrl={view.dataUrl} points={saved} fit />
                </div>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setFitKey((k) => k + 1)}
                className={btnGhost}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Fit Image
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: "/clinical-back-view/workspace" })}
                className={btnGhost}
              >
                <Pencil className="h-3.5 w-3.5" />
                Review / Edit Landmarks
              </button>
            </div>

          </div>

          {/* Right column — metadata, measurements, notes, actions */}
          <div className="min-w-0 space-y-3">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 rounded-md border bg-white p-3 text-[11px] sm:grid-cols-3">
              {meta.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <p className="text-muted-foreground">{label}</p>
                  <p className="truncate font-semibold text-heading" title={value}>
                    {value}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-teal-700 uppercase">
                Basic Back-View Measurements
              </p>
              <MeasurementList m={measurements} />
            </div>

            {state.details.notes.trim() && (
              <div>
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-teal-700 uppercase">
                  Clinical Notes
                </p>
                <p className="max-h-20 overflow-y-auto rounded-md border bg-white p-2 text-xs whitespace-pre-wrap text-foreground">
                  {state.details.notes.trim()}
                </p>
              </div>
            )}


            {/* Case-level physiotherapist validation — optional. */}
            <div className="rounded-md border border-teal-500/30 bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-teal-700 uppercase">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Physiotherapist Validation
                </p>
                {validation.validatedAt && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800 ring-1 ring-teal-500/40">
                    <CheckCircle2 className="h-3 w-3" />
                    Validated · {formatDisplayDate(validation.validatedAt)}
                  </span>
                )}
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {BACK_VALIDATION_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
                      validationStatus === opt.value
                        ? "border-teal-500 bg-teal-50 text-teal-800"
                        : "border-input bg-background text-heading hover:bg-accent"
                    }`}
                  >
                    <input
                      type="radio"
                      name="back-validation-status"
                      className="h-3 w-3 accent-teal-600"
                      checked={validationStatus === opt.value}
                      onChange={() => {
                        setValidationStatus(opt.value);
                        setValidationCompleted(false);
                      }}
                    />
                    {opt.label}
                  </label>
                ))}
              </div>

              <label
                className="mt-2 block text-[11px] font-medium text-muted-foreground"
                htmlFor="back-validation-notes"
              >
                Validation Notes (Optional)
              </label>
              <textarea
                id="back-validation-notes"
                rows={2}
                value={validationNotes}
                onChange={(e) => {
                  setValidationNotes(e.target.value);
                  setValidationCompleted(false);
                }}
                placeholder="Optional comments on landmark placement or measurement interpretation."
                className="mt-1 w-full resize-none rounded-md border border-input bg-background px-2 py-1.5 text-xs text-foreground"
              />

              <button
                type="button"
                onClick={() => void handleValidate()}
                disabled={!validationStatus || validating}
                className={`mt-2 ${btnPrimary}`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {validating ? "Saving validation…" : "Validate Back View"}
              </button>

              {validationCompleted && !validationError && (
                <p role="status" className="mt-1.5 text-[11px] font-semibold text-teal-800">
                  Back View validated on this device. You can save the review,
                  generate the PDF and finish the assessment.
                </p>
              )}
              {validationMessage && (
                <p className="mt-1.5 text-[11px] font-medium text-teal-800">
                  {validationMessage}
                </p>
              )}
              {validationError && (
                <p className="mt-1.5 text-[11px] font-medium text-destructive">
                  {validationError}
                </p>
              )}
            </div>

            {pdfDownloaded && saveState !== "saved" && (
              <div className="rounded-md border border-emerald-500/40 bg-emerald-50 px-3 py-2">
                <p className="text-xs font-medium text-emerald-800">
                  PDF generated on this device. Nothing was uploaded.
                </p>
                <div className="mt-2">
                  <FinishAssessmentButton
                    disabled={imagesCleared}
                    onFinish={finishAndClear}
                    label={
                      imagesCleared ? "Assessment cleared" : "Finish & Clear Assessment"
                    }
                  />
                </div>
              </div>
            )}

            {saveState === "saved" && (
              <div className="rounded-md border border-teal-500/40 bg-teal-50 px-3 py-2">
                <p className="text-xs font-medium text-teal-800">
                  {saveMessage ?? "Case saved securely."}
                </p>
                <div className="mt-2">
                  <FinishAssessmentButton
                    disabled={imagesCleared}
                    onFinish={finishAndClear}
                    label={
                      imagesCleared ? "Assessment cleared" : "Finish & Clear Assessment"
                    }
                  />
                </div>
              </div>
            )}
            {saveState === "error" && (
              <p className="rounded-md border border-amber-400/60 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-900">
                {saveMessage ?? RECORD_SAVE_FAILED_MESSAGE}
              </p>
            )}





            <div className="flex flex-wrap items-center gap-2 border-t border-teal-500/20 pt-3">
              <div
                onClick={() => {
                  if (requiredInfoMissing) warnIncompleteAssessmentInfo();
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (requiredInfoMissing) return;
                    handleSaveCase();
                  }}
                  disabled={
                    saveState === "saving" ||
                    refBlocked ||
                    requiredInfoMissing ||
                    !validationCompleted
                  }
                  title={
                    requiredInfoMissing
                      ? INCOMPLETE_MESSAGE
                      : refBlocked
                        ? "This Study Case ID already exists. Enter a unique ID to continue."
                        : !validationCompleted
                          ? "Validate the back view before saving the review."
                          : undefined
                  }
                  className={`${btnPrimary} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <Save className="h-3.5 w-3.5" />
                  {saveState === "saving" ? "Saving…" : "Save Case"}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void exportPdf("save")}
                disabled={exporting}
                className={btnGhost}
              >
                <FileDown className="h-3.5 w-3.5" />
                {exporting ? "Generating PDF…" : "Save PDF"}
              </button>
              <button
                type="button"
                onClick={() => void exportPdf("print")}
                disabled={exporting}
                className={btnGhost}
              >
                <Printer className="h-3.5 w-3.5" />
                {exporting ? "Preparing PDF…" : "Print PDF"}
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: "/clinical-back-view/workspace" })}
                className={btnGhost}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Landmarks
              </button>
              <button
                type="button"
                onClick={() => {
                  reset();
                  navigate({ to: "/clinical-back-view" });
                }}
                className={btnGhost}
              >
                <Plus className="h-3.5 w-3.5" />
                Start New Assessment
              </button>
            </div>
          </div>
        </div>




        <p className="mt-3 text-[11px] text-muted-foreground italic">
          {ANATOMICAL_SIDE_GUIDE} Measurements are geometric values derived from
          clinician-selected landmarks on a two-dimensional photograph. They are not a
          diagnosis and must be interpreted alongside a full physical assessment.
        </p>
      </section>
    </div>
  );
}
