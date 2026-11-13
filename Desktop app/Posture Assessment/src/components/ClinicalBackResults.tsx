import { formatDisplayDate } from "@/lib/formatDate";
import { useNavigate } from "@tanstack/react-router";
import { Maximize2 } from "lucide-react";
import { useCase } from "@/lib/case-store";
import { ANATOMICAL_SIDE_GUIDE, backProtocols } from "@/lib/backProtocols";
import { computeBackMeasurements } from "@/lib/backMeasurements";
import {
  BackMeasurementCards,
  BackMeasurementCheck,
} from "@/components/BackMeasurementCards";

/**
 * Phase B1: landmark record only. No angles, distances, ratios or
 * measurement results are produced in this phase.
 */
export function ClinicalBackResults() {
  const navigate = useNavigate();
  const { state } = useCase();
  const view = state.views.back;
  const clinical = state.backClinical;
  const protocol = clinical.protocol ? backProtocols[clinical.protocol] : null;
  const saved = clinical.savedPoints;
  const hasSaved = Boolean(saved && saved.length > 0);
  // Saved landmarks only — draft edits never affect the result summary.
  const measurements = computeBackMeasurements(saved, clinical.imageAspect);

  return (
    <section className="mt-6 rounded-2xl border-2 border-teal-500/30 bg-teal-50/40 p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-teal-500/20 pb-4">
        <div>
          <h3 className="text-lg font-semibold text-heading">
            Clinical Back-View Landmarks
          </h3>
          <p className="text-xs text-muted-foreground">
            {protocol ? protocol.name : "No protocol selected"} · Source:{" "}
            Clinician-Selected Landmarks
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ to: "/clinical-back-view/workspace" })}
          className="inline-flex items-center gap-2 rounded-md border border-teal-500/40 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Edit Landmarks
        </button>
      </div>

      {!hasSaved ? (
        <p className="rounded-md border border-dashed border-border bg-white p-4 text-sm text-muted-foreground">
          No clinical landmarks have been saved yet.
        </p>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {view.dataUrl && (
            <div className="overflow-hidden rounded-lg border bg-white">
              <img
                src={view.dataUrl}
                alt="Back-view photograph"
                className="mx-auto max-h-72 w-auto object-contain"
              />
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
                <p className="text-muted-foreground">Source</p>
                <p className="font-semibold text-heading">Clinician-Selected Landmarks</p>
              </div>
              <div>
                <p className="text-muted-foreground">Saved</p>
                <p className="font-semibold text-heading">
                  {clinical.savedAt ? formatDisplayDate(clinical.savedAt) : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Landmarks Placed</p>
                <p className="font-semibold text-heading">{saved?.length ?? 0}</p>
              </div>
            </div>

            <p className="mt-4 text-xs font-semibold tracking-wide text-teal-700 uppercase">
              Saved Coordinates
            </p>
            <ul className="mt-2 space-y-1">
              {saved?.map((p) => (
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

            <div className="mt-4">
              <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                Comments
              </p>
              <p className="mt-1 rounded-md border bg-white p-3 text-sm whitespace-pre-wrap text-foreground">
                {view.reviewNotes.trim() || "—"}
              </p>
            </div>
          </div>
        </div>
      )}

      {hasSaved && (
        <div className="mt-5 border-t border-teal-500/20 pt-4">
          <p className="mb-2 text-xs font-semibold tracking-wide text-teal-700 uppercase">
            Basic Back-View Measurements
          </p>
          <BackMeasurementCards m={measurements} />
          <BackMeasurementCheck m={measurements} />
        </div>
      )}
      <p className="mt-4 text-[12px] text-muted-foreground italic">
        {ANATOMICAL_SIDE_GUIDE} These landmarks are clinician-selected and are not
        produced by automatic AI landmark detection. Measurements are derived from saved
        landmarks only.
      </p>
    </section>
  );
}
