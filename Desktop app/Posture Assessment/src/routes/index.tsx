import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCase } from "@/lib/case-store";
import {
  ArrowRight,
  Check,
  PersonStanding,
  Ruler,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Posture Assessment" },
      {
        name: "description",
        content:
          "AI-Assisted Physiotherapy Assessment System for posture observation and professional review.",
      },
      { property: "og:title", content: "Posture Assessment" },
      {
        property: "og:description",
        content:
          "AI-Assisted Physiotherapy Assessment System for posture observation and professional review.",
      },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://posture-assessment.onrender.com/" },
      { property: "og:image", content: "https://posture-assessment.onrender.com/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Posture Assessment" },
      { name: "twitter:description", content: "AI-Assisted Physiotherapy Assessment System for posture observation and professional review." },
      { name: "twitter:image", content: "https://posture-assessment.onrender.com/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://posture-assessment.onrender.com/" }],
  }),
  component: Index,
});

type ModuleCardProps = {
  to: "/automatic-assessment" | "/clinical-back-view";
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  description: string;
  features: string[];
  cta: string;
  accent: "primary" | "teal";
};

/** Fresh start guard shared by both module cards. */
function useStartModule() {
  const navigate = useNavigate();
  const { state, startNewAssessment } = useCase();
  return (to: "/automatic-assessment" | "/clinical-back-view") => {
    const hasWork =
      Boolean(state.details.assessmentId.trim()) ||
      (["front", "side", "back"] as const).some((k) => Boolean(state.views[k].dataUrl));
    if (
      hasWork &&
      !window.confirm(
        "Starting a new assessment will clear the assessment currently in progress. Continue?",
      )
    ) {
      return;
    }
    startNewAssessment();
    void navigate({ to });
  };
}

function ModuleCard({
  to,
  icon,
  title,
  subtitle,
  description,
  features,
  cta,
  accent,
}: ModuleCardProps) {
  const teal = accent === "teal";
  const startModule = useStartModule();
  return (
    <Link
      to={to}
      onClick={(e) => {
        e.preventDefault();
        startModule(to);
      }}
      className={`group flex flex-col rounded-2xl border-2 bg-card p-7 shadow-md transition-all hover:-translate-y-0.5 hover:shadow-lg sm:p-8 ${
        teal
          ? "border-teal-500/30 hover:border-teal-500"
          : "border-primary/25 hover:border-primary"
      }`}
    >
      <div
        className={`mb-5 flex h-14 w-14 items-center justify-center rounded-xl ${
          teal ? "bg-teal-100 text-teal-700" : "bg-accent text-primary"
        }`}
      >
        {icon}
      </div>
      <h3 className="text-xl font-semibold text-heading sm:text-2xl">{title}</h3>
      <p
        className={`mt-2 text-sm font-medium ${teal ? "text-teal-700" : "text-primary"}`}
      >
        {subtitle}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">{description}</p>

      <ul className="mt-5 grid flex-1 gap-2 sm:grid-cols-2">
        {features.map((f) => (
          <li key={f} className="flex items-start gap-2 text-sm text-foreground">
            <Check
              className={`mt-0.5 h-4 w-4 flex-shrink-0 ${
                teal ? "text-teal-600" : "text-primary"
              }`}
            />
            <span className="min-w-0">{f}</span>
          </li>
        ))}
      </ul>

      <span
        className={`mt-7 inline-flex w-fit items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition ${
          teal ? "bg-teal-600 group-hover:bg-teal-700" : "bg-primary group-hover:bg-primary/90"
        }`}
      >
        {cta}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function Index() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-10 flex flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:gap-8 sm:text-left">
        <img
          src={"/posture-logo.png"}
          alt="Posture Assessment logo"
          className="h-28 w-28 flex-shrink-0 object-contain sm:h-36 sm:w-36"
        />
        <div>
          <h1 className="text-3xl font-semibold text-heading sm:text-4xl">Posture Assessment</h1>
          <p className="mt-1 text-sm font-medium text-primary sm:text-base">
            Physiotherapy Assessment System
          </p>
          <p className="mt-3 max-w-2xl text-sm text-muted-foreground sm:text-base">
            Select an assessment module to begin.
          </p>
        </div>
      </div>

      <section aria-labelledby="assessment-modules">
        <h2
          id="assessment-modules"
          className="mb-4 border-l-4 border-primary pl-3 text-xl font-semibold text-heading"
        >
          Assessment Modules
        </h2>
        <div className="grid items-stretch gap-6 lg:grid-cols-2">
          <ModuleCard
            to="/automatic-assessment"
            icon={<PersonStanding className="h-7 w-7" />}
            title="Automatic Posture Assessment"
            subtitle="AI-assisted Front and Side posture assessment using MediaPipe landmark detection and geometric measurements."
            description="Analyse Front View and Side View photographs using automatic landmark detection, landmark review, expert correction and reviewable geometric measurements."
            features={[
              "Front View",
              "Side View",
              "Automatic Landmark Detection",
              "Expert Edit Mode",
              "Geometric Measurements",
            ]}
            cta="Start Assessment"
            accent="primary"
          />
          <ModuleCard
            to="/clinical-back-view"
            icon={<Ruler className="h-7 w-7" />}
            title="Clinical Back-View Measurement"
            subtitle="Clinician-guided anatomical landmark selection with automated geometric calculations."
            description="Perform scoliosis-oriented back-view measurements using clinician-selected landmarks and automatic coordinate geometry."
            features={[
              "Clinician Landmark Selection",
              "Coordinate Geometry",
              "Back-View Measurements",
              "Alignment Measurements",
            ]}
            cta="Start Measurement"
            accent="teal"
          />
        </div>
      </section>

      <div className="mt-8">
        <Link
          to="/saved-cases"
          className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-medium text-muted-foreground shadow-sm transition hover:border-primary/40 hover:text-primary"
        >
          Saved Cases
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
