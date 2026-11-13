import { formatDisplayDate } from "@/lib/formatDate";
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, ChevronDown, Pencil, Printer, Ruler, Save, ImagePlus, FileDown } from "lucide-react";
import { saveClinicalBackCaseToCloud, cloudErrorMessage } from "@/lib/cloudCases";
import { runSaveTask } from "@/lib/saveTask";

import { BackGeometryPreview } from "@/components/BackGeometryPreview";
import { generateBackViewPdf } from "@/lib/backViewReportPdf";
import { useCase } from "@/lib/case-store";
import {
  ANATOMICAL_SIDE_GUIDE,
  backProtocolList,
  backProtocols,
  type BackProtocolKey,
} from "@/lib/backProtocols";
import { ClinicalBackPanel } from "@/components/ClinicalBackPanel";
import { ReplaceBackImageDialog } from "@/components/ReplaceBackImageDialog";
import { computeBackMeasurements } from "@/lib/backMeasurements";
import {
  BackMeasurementCards,
  BackMeasurementCheck,
} from "@/components/BackMeasurementCards";

import { useTransitionState } from "@/lib/transition-store";
import {
  IMAGE_PREPARATION_FAILED,
  isAcceptedImageFile,
  prepareImageFile,
} from "@/lib/imagePreparation";

const labelCls = "mb-1.5 block text-sm font-medium text-heading";
const ACCEPT = "image/jpeg,image/jpg,image/png";


/**
 * Single parent for the Clinical Back-View module. Renders EITHER the setup
 * state OR the completed summary — never both. Saved status is derived from
 * the one source of truth: state.backClinical.savedPoints.
 */
export function ClinicalBackViewModule() {
  const { state } = useCase();
  const clinicalBackViewState = state.backClinical;
  const savedLandmarks =
    clinicalBackViewState.savedPoints && clinicalBackViewState.savedPoints.length > 0
      ? clinicalBackViewState.savedPoints
      : null;

  if (!savedLandmarks) return <ClinicalBackPanel />;
  return <CompletedSummary />;
}

function CompletedSummary() {
  const moduleTransition = useTransitionState();
  const navigate = useNavigate();
  const { state, updateView, setBackProtocol, finishBackAssessment } = useCase();
  const view = state.views.back;
  const clinical = state.backClinical;
  const saved = clinical.savedPoints ?? [];
  const protocol = clinical.protocol ? backProtocols[clinical.protocol] : null;
  // Saved landmarks only — never draft points.
  const measurements = computeBackMeasurements(clinical.savedPoints, clinical.imageAspect);
  const inputRef = useRef<HTMLInputElement>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [coordsOpen, setCoordsOpen] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [calculated, setCalculated] = useState(true);
  const [saveCaseState, setSaveCaseState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [saveCaseMessage, setSaveCaseMessage] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);


  /** Results exist as soon as the saved landmark set yields measurements. */
  const hasResults = Boolean(measurements) && calculated;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem("backLandmarksJustSaved") === "1") {
      window.sessionStorage.removeItem("backLandmarksJustSaved");
      setJustSaved(true);
    }
  }, []);

  async function handleSaveCase() {
    if (saveCaseState === "saving") return;
    // Shared network-aware wrapper: Connection Lost modal, offline banner and
    // a Retry Save that re-runs this entire save transaction.
    await runSaveTask({
      operation: () => saveClinicalBackCaseToCloud(state),
      onStart: () => {
        setSaveCaseState("saving");
        setSaveCaseMessage(null);
      },
      onSuccess: () => {
        setSaveCaseMessage("Case saved securely.");
        setSaveCaseState("saved");
      },
      onFailure: (error) => {
        setSaveCaseMessage(
          `${cloudErrorMessage(error) ?? "Case could not be saved."} Nothing has been stored in this browser — your assessment is still open and can be saved again.`,
        );
        setSaveCaseState("error");
      },
    });
  }




  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!isAcceptedImageFile(file)) return;
    moduleTransition.setPhase("preparing_image");
    let failed = false;
    try {
      const prepared = await prepareImageFile(file);
      updateView("back", { dataUrl: prepared.dataUrl, fileName: prepared.fileName });
    } catch {
      failed = true;
    }
    moduleTransition.finish();
    if (failed) {
      moduleTransition.fail({
        title: "Image Preparation Failed",
        message: IMAGE_PREPARATION_FAILED,
      });
    }
  }

  return (
    <section className="rounded-2xl border-2 border-teal-500/30 bg-teal-50/40 p-6 shadow-sm">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-teal-500/20 pb-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700">
            <Ruler className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold text-heading">
              Clinical Back-View Measurement
            </h3>
            <p className="text-xs text-muted-foreground">
              Clinician-selected anatomical landmarks with automated coordinate geometry.
            </p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-teal-600 px-2.5 py-0.5 text-[11px] font-medium text-white">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Landmarks Saved
        </span>
      </div>

      {justSaved && (
        <p className="mt-4 rounded-md border border-teal-500/40 bg-teal-50 px-3 py-2 text-sm font-medium text-teal-800">
          Clinical landmarks saved and measurements calculated.
        </p>
      )}

      <div className="mt-5 grid gap-5 md:grid-cols-2">
        {view.dataUrl && (
          <div className="overflow-hidden rounded-lg border border-teal-500/30 bg-white p-2">
            <BackGeometryPreview dataUrl={view.dataUrl} points={saved} />
          </div>
        )}

        <div>
          <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
            Landmark Record
          </p>
          <div className="mt-2 grid gap-2 rounded-md border bg-white p-3 text-xs text-foreground sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Protocol Used</p>
              <p className="font-semibold text-heading">{protocol?.name ?? "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Landmark Source</p>
              <p className="font-semibold text-heading">Clinician-Selected Landmarks</p>
            </div>
            <div>
              <p className="text-muted-foreground">Saved Status</p>
              <p className="font-semibold text-heading">
                Landmarks saved ({saved.length})
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Measurement Status</p>
              <p className="font-semibold text-heading">
                {hasResults ? "Measurements calculated" : "Not yet calculated"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Saved Date</p>
              <p className="font-semibold text-heading">
                {clinical.savedAt ? formatDisplayDate(clinical.savedAt) : "—"}
              </p>
            </div>
          </div>


          {view.reviewNotes.trim() && (
            <div className="mt-4">
              <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                Comments
              </p>
              <p className="mt-1 rounded-md border bg-white p-3 text-sm whitespace-pre-wrap text-foreground">
                {view.reviewNotes}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 border-t border-teal-500/20 pt-4">
        <p className="mb-2 text-xs font-semibold tracking-wide text-teal-700 uppercase">
          Basic Back-View Measurements
        </p>
        <BackMeasurementCards m={measurements} />
        <BackMeasurementCheck m={measurements} />
      </div>

      {/* Primary workflow actions */}
      <div className="mt-5 border-t border-teal-500/20 pt-4">
        {saveCaseState === "saved" && (
          <div className="mb-3 rounded-md border border-teal-500/40 bg-teal-50 px-3 py-2">
            <p className="text-sm font-medium text-teal-800">
              {saveCaseMessage ?? "Case saved securely."}
            </p>
            <button
              type="button"
              onClick={() => {
                finishBackAssessment();
                if (typeof window !== "undefined") {
                  try {
                    window.sessionStorage.setItem("backAssessmentCleared", "1");
                  } catch {
                    /* non-fatal */
                  }
                }
                void navigate({ to: "/clinical-back-view" });
              }}
              className="mt-2 inline-flex items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700"
            >
              Finish Assessment
            </button>
          </div>
        )}
        {saveCaseState === "error" && (
          <p className="mb-3 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm font-medium text-destructive">
            {saveCaseMessage ??
              "Case could not be saved. Please check your connection and try again."}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {!hasResults ? (
            <button
              type="button"
              onClick={() => setCalculated(true)}
              className="inline-flex items-center gap-2 rounded-md bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700"
            >
              Calculate Results
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate({ to: "/clinical-back-view/workspace" })}
                className="inline-flex items-center gap-2 rounded-md border border-teal-500/40 bg-white px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50"
              >
                <Pencil className="h-4 w-4" />
                Edit Landmarks
              </button>
              <button
                type="button"
                onClick={handleSaveCase}
                disabled={saveCaseState === "saving"}
                className="inline-flex items-center gap-2 rounded-md border border-input bg-white px-4 py-2 text-sm font-medium text-heading hover:bg-accent disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saveCaseState === "saving" ? "Saving…" : "Save Case"}
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={async () => {
                  setExportingPdf(true);
                  try {
                    await generateBackViewPdf(state, "save");
                  } finally {
                    setExportingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md border border-input bg-white px-4 py-2 text-sm font-medium text-heading hover:bg-accent disabled:opacity-60"
              >
                <FileDown className="h-4 w-4" />
                {exportingPdf ? "Generating PDF…" : "Save PDF"}
              </button>
              <button
                type="button"
                disabled={exportingPdf}
                onClick={async () => {
                  setExportingPdf(true);
                  try {
                    await generateBackViewPdf(state, "print");
                  } finally {
                    setExportingPdf(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-md border border-input bg-white px-4 py-2 text-sm font-medium text-heading hover:bg-accent disabled:opacity-60"
              >
                <Printer className="h-4 w-4" />
                {exportingPdf ? "Preparing PDF…" : "Print PDF"}
              </button>
            </>
          )}
        </div>

        {/* Optional corrections */}
        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
          <button
            type="button"
            onClick={() => setEditOpen((v) => !v)}
            aria-expanded={editOpen}
            className="font-medium text-muted-foreground underline-offset-2 hover:underline"
          >
            Edit Setup
          </button>
          <button
            type="button"
            onClick={() => setReplaceOpen(true)}
            className="font-medium text-muted-foreground underline-offset-2 hover:underline"
          >
            Replace Image
          </button>
        </div>
      </div>


      {/* Inline collapsible setup edit panel */}
      {editOpen && (
        <div className="mt-4 rounded-lg border border-teal-500/30 bg-white p-4">
          <p className="mb-3 text-xs font-semibold tracking-wide text-teal-700 uppercase">
            Edit Setup
          </p>
          <div className="grid gap-5 md:grid-cols-2">
            <fieldset className="space-y-2">
              <legend className={labelCls}>Permission</legend>
              <label className="flex items-start gap-2 pt-2">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 flex-shrink-0 accent-teal-600"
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
            </fieldset>

            <div>
              <p className={labelCls}>Measurement Protocol</p>
              <div className="space-y-2">
                {backProtocolList.map((p) => {
                  const selected = clinical.protocol === p.key;
                  const disabled = !p.available;
                  return (
                    <label
                      key={p.key}
                      className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm transition ${
                        disabled
                          ? "cursor-not-allowed border-input bg-muted/40 opacity-60"
                          : selected
                            ? "cursor-pointer border-teal-500 bg-teal-50 text-heading"
                            : "cursor-pointer border-input bg-background text-foreground hover:border-teal-500/50"
                      }`}
                    >
                      <input
                        type="radio"
                        name="back-edit-protocol"
                        className="mt-1 h-4 w-4 accent-teal-600"
                        checked={selected}
                        disabled={disabled}
                        onChange={() => setBackProtocol(p.key as BackProtocolKey)}
                      />
                      <span className="min-w-0">
                        <span className="block font-medium text-heading">{p.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {p.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Development-only coordinate data */}
      <div className="mt-4 rounded-lg border border-dashed border-muted-foreground/30 bg-white">
        <button
          type="button"
          onClick={() => setCoordsOpen((v) => !v)}
          aria-expanded={coordsOpen}
          className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground"
        >
          Saved Coordinate Data
          <ChevronDown
            className={`h-4 w-4 transition-transform ${coordsOpen ? "rotate-180" : ""}`}
          />
        </button>
        {coordsOpen && (
          <ul className="space-y-1 border-t border-dashed border-muted-foreground/30 p-3">
            {saved.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-md border bg-white px-3 py-1.5 text-xs"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-white"
                    style={{ background: p.color }}
                  />
                  <span className="truncate text-heading">
                    {p.order}. {p.label}
                  </span>
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {p.x.toFixed(3)}, {p.y.toFixed(3)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-4 text-[12px] text-muted-foreground italic">
        {ANATOMICAL_SIDE_GUIDE} These landmarks are clinician-selected and are not
        produced by automatic AI landmark detection. Measurements are calculated from
        the saved clinician-selected landmarks and describe image geometry, not a diagnosis.
      </p>
    <ReplaceBackImageDialog
        open={replaceOpen}
        onCancel={() => setReplaceOpen(false)}
        onConfirm={() => {
          setReplaceOpen(false);
          if (inputRef.current) inputRef.current.value = "";
          inputRef.current?.click();
        }}
      />
      </section>
  );
}
