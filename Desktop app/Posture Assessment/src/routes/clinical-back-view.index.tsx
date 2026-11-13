import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useCase } from "@/lib/case-store";
import { ClinicalBackViewModule } from "@/components/ClinicalBackViewModule";


export const Route = createFileRoute("/clinical-back-view/")({
  head: () => ({
    meta: [
      { title: "Clinical Back-View Measurement — Posture Assessment" },
      {
        name: "description",
        content:
          "Clinician-guided back-view assessment: upload a back photograph, select a measurement protocol, place anatomical landmarks and review saved coordinates.",
      },
      {
        property: "og:title",
        content: "Clinical Back-View Measurement — Posture Assessment",
      },
      {
        property: "og:description",
        content:
          "Clinician-selected anatomical landmarks with automated coordinate geometry — no AI detection.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ClinicalBackViewPage,
});

function ClinicalBackViewPage() {
  const { state } = useCase();
  const clinical = state.backClinical;
  const [cleared, setCleared] = useState(false);

  // One-shot confirmation after "Finish Assessment" cleared the back-view data.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.sessionStorage.getItem("backAssessmentCleared") === "1") {
      window.sessionStorage.removeItem("backAssessmentCleared");
      setCleared(true);
    }
  }, []);

  // Temporary development check: verifies a single back-view module render.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    console.info("[clinical-back-view]", {
      route: "/clinical-back-view",
      module: "clinical-back-view",
      clinicalBackViewStateAvailable: Boolean(clinical),
      savedLandmarkCount: clinical.savedPoints?.length ?? 0,
      backViewModulesRendered: 1,
    });
  }, [clinical]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="mb-8 border-l-4 border-teal-500 pl-4">
        <h1 className="text-3xl font-semibold text-heading">
          Clinical Back-View Measurement
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Clinician-guided anatomical landmark selection with automated coordinate
          geometry. This module does not use automatic AI landmark detection.
        </p>
      </div>

      {cleared && (
        <p
          role="status"
          className="mb-6 rounded-md border border-emerald-500/40 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          Assessment completed. The photograph and temporary assessment data were
          cleared from the application.
        </p>
      )}

      <ClinicalBackViewModule />
    </div>
  );
}
