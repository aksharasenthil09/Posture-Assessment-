import { createFileRoute } from "@tanstack/react-router";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Code,
  Crosshair,
  Database,
  FileText,
  Fingerprint,
  FolderLock,
  Image,
  Layout,
  Lock,
  Ruler,
  Scan,
  Server,
  Shield,
  Target,
  Workflow,
  XCircle,
} from "lucide-react";
import { MeasurementMethodology } from "../components/MeasurementMethodology";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About Posture Assessment" },
      {
        name: "description",
        content:
          "Professional posture assessment and measurement system for physiotherapists, researchers and clinical validation.",
      },
      { property: "og:title", content: "About Posture Assessment" },
      {
        property: "og:description",
        content:
          "Professional posture assessment and measurement system for physiotherapists, researchers and clinical validation.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: About,
});

const SectionHeading = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div className="mb-4 flex items-center gap-2">
    <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary/10 text-primary">
      {icon}
    </div>
    <h2 className="text-lg font-semibold text-heading">{children}</h2>
  </div>
);

const BulletList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
        <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const SmallCard = ({
  icon,
  title,
  subtitle,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  description: string;
}) => (
  <div className="rounded-xl border bg-card p-5 shadow-sm">
    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
      {icon}
    </div>
    <h3 className="mb-0.5 text-sm font-semibold text-heading">{title}</h3>
    {subtitle && <p className="text-sm font-medium text-primary">{subtitle}</p>}
    <p className="mt-2 text-sm leading-relaxed text-foreground">{description}</p>
  </div>
);

const SecurityCard = ({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) => (
  <div className="rounded-xl border bg-card p-5 shadow-sm">
    <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
      {icon}
    </div>
    <h3 className="mb-1 text-sm font-semibold text-heading">{title}</h3>
    <p className="text-sm leading-relaxed text-foreground">{description}</p>
  </div>
);

type WorkflowItem = {
  text: string;
  subItems?: string[];
};

const NumberedWorkflow = ({ items }: { items: WorkflowItem[] }) => (
  <ol className="relative ml-2 space-y-4 border-l border-border pl-6">
    {items.map((item, index) => (
      <li key={item.text} className="relative">
        <span className="absolute -left-[31px] top-0 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-primary">
          {index + 1}
        </span>
        <p className="text-sm leading-relaxed text-foreground">{item.text}</p>
        {item.subItems && (
          <ul className="mt-2 space-y-1">
            {item.subItems.map((sub) => (
              <li key={sub} className="flex items-start gap-2 text-sm text-foreground">
                <span className="mt-2 h-1 w-1 flex-shrink-0 rounded-full bg-primary" />
                <span>{sub}</span>
              </li>
            ))}
          </ul>
        )}
      </li>
    ))}
  </ol>
);

const NegativeBulletList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
        <XCircle className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

const PositiveBulletList = ({ items }: { items: string[] }) => (
  <ul className="space-y-2">
    {items.map((item) => (
      <li key={item} className="flex items-start gap-2.5 text-sm text-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
        <span>{item}</span>
      </li>
    ))}
  </ul>
);

function About() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      {/* Header */}
      <div className="mb-10 flex flex-col items-center gap-6 text-center sm:mb-12 sm:flex-row sm:text-left">
        <img
          src={"/posture-logo.png"}
          alt="Posture Assessment logo"
          className="h-24 w-24 flex-shrink-0 object-contain sm:h-28 sm:w-28"
        />
        <div>
          <h1 className="text-3xl font-semibold text-heading sm:text-4xl">Posture Assessment</h1>
          <p className="mt-2 text-base font-medium text-primary">
            Professional Physiotherapist Assessment & Measurement System
          </p>
        </div>
      </div>

      {/* About Posture Assessment */}
      <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
        <SectionHeading icon={<Target className="h-4 w-4" />}>
          About Posture Assessment
        </SectionHeading>
        <div className="space-y-4 text-sm leading-relaxed text-foreground">
          <p>
            Posture Assessment is a clinician-oriented application designed to assist
            physiotherapists in documenting and analysing posture using automated landmark detection
            and clinician-guided measurements.
          </p>
          <div>
            <p className="mb-2 font-medium text-heading">The application supports:</p>
            <BulletList
              items={[
                "Automatic Front View Assessment",
                "Automatic Side View Assessment",
                "Clinical Back-View Assessment",
                "Secure Case Management",
                "Professional PDF Report Generation",
              ]}
            />
          </div>
          <p className="text-muted-foreground">
            This application is intended to support clinical documentation and assessment. It is not
            intended to replace professional clinical judgement or provide medical diagnosis.
          </p>
        </div>
      </section>

      {/* Features */}
      <section className="mb-6 sm:mb-8">
        <SectionHeading icon={<Activity className="h-4 w-4" />}>Features</SectionHeading>
        <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:gap-6">
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h3 className="mb-3 text-base font-semibold text-heading">Automatic Assessment</h3>
            <BulletList
              items={[
                "AI-assisted landmark detection",
                "Expert landmark correction",
                "Front & Side posture analysis",
                "Automated measurements",
                "Clinical PDF reporting",
              ]}
            />
          </div>
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <h3 className="mb-3 text-base font-semibold text-heading">
              Clinical Back-View Assessment
            </h3>
            <BulletList
              items={[
                "Clinician-selected anatomical landmarks",
                "Coordinate-based geometric analysis",
                "Clinical measurement workflow",
                "Designed for physiotherapy assessment",
              ]}
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <SmallCard
            icon={<Layout className="h-4 w-4" />}
            title="React + TypeScript"
            description="Modern responsive user interface."
          />
          <SmallCard
            icon={<Scan className="h-4 w-4" />}
            title="MediaPipe Pose"
            description="AI-assisted landmark detection for automatic posture analysis."
          />
          <SmallCard
            icon={<Crosshair className="h-4 w-4" />}
            title="Coordinate Geometry Engine"
            description="Custom anatomical measurement algorithms."
          />
          <SmallCard
            icon={<Lock className="h-4 w-4" />}
            title="Secure Authentication"
            description="Protected user access and clinician accounts."
          />
          <SmallCard
            icon={<FolderLock className="h-4 w-4" />}
            title="Secure Case Management"
            description="Protected storage and retrieval of posture assessment records."
          />
          <SmallCard
            icon={<Image className="h-4 w-4" />}
            title="Private Image Processing"
            description="Images are processed locally on the clinician's device."
          />
          <SmallCard
            icon={<FileText className="h-4 w-4" />}
            title="Clinical PDF Reporting"
            description="Professional assessment report generation."
          />
        </div>
      </section>

      {/* Desktop Features */}
      <section className="mb-6 sm:mb-8">
        <SectionHeading icon={<Layout className="h-4 w-4" />}>Desktop Features</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <SmallCard
            icon={<Shield className="h-4 w-4" />}
            title="Offline Operation"
            description="Complete posture assessment workflow without internet connectivity."
          />
          <SmallCard
            icon={<Server className="h-4 w-4" />}
            title="Native Windows Integration"
            description="Native file dialogs, local PDF saving and desktop performance."
          />
          <SmallCard
            icon={<Lock className="h-4 w-4" />}
            title="Secure Authentication"
            description="Password hashing using Argon2id with local SQLite credential storage."
          />
          <SmallCard
            icon={<FolderLock className="h-4 w-4" />}
            title="Minimal Data Retention"
            description="Only anonymous assessment records are retained. Images are automatically removed after assessment completion."
          />
        </div>
      </section>

      {/* Measurements */}
      <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
        <SectionHeading icon={<Ruler className="h-4 w-4" />}>Measurements</SectionHeading>
        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <h3 className="mb-3 text-sm font-semibold text-heading">
              Automatic Assessment (Front View & Side View)
            </h3>
            <BulletList
              items={[
                "Head Tilt",
                "Shoulder Tilt",
                "Pelvic Tilt",
                "Trunk Shift",
                "Shoulder–Pelvis Alignment",
                "Forward Head Alignment",
                "Torso Inclination",
              ]}
            />
          </div>
          <div>
            <h3 className="mb-3 text-sm font-semibold text-heading">Clinical Back View</h3>
            <BulletList
              items={[
                "Shoulder Tilt",
                "Pelvic Tilt",
                "Shoulder–Pelvis Alignment",
                "C7–Gluteal Plumb-Line Deviation",
              ]}
            />
          </div>
        </div>
      </section>

      <MeasurementMethodology />

      {/* Validation Workflow */}
      <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
        <SectionHeading icon={<Workflow className="h-4 w-4" />}>Validation Workflow</SectionHeading>
        <NumberedWorkflow
          items={[
            { text: "Upload Front View, Side View or Clinical Back View photographs." },
            { text: "AI detects anatomical landmarks locally using MediaPipe Pose Landmarker." },
            { text: "Posture measurements are calculated." },
            { text: "The physiotherapist reviews the detected landmarks." },
            { text: "Landmarks may be manually adjusted where required." },
            {
              text: "The physiotherapist records one of the following validation outcomes:",
              subItems: ["Clinically Acceptable", "Minor Corrections", "Requires Reassessment"],
            },
            { text: "A posture assessment PDF is generated locally." },
            { text: "An anonymous validation record may be saved." },
            { text: "Temporary assessment data is securely removed from application memory." },
          ]}
        />
      </section>

      {/* Privacy & Security */}
      <section className="mb-6 sm:mb-8">
        <SectionHeading icon={<Shield className="h-4 w-4" />}>Privacy & Security</SectionHeading>
        <p className="mb-4 text-sm leading-relaxed text-foreground">
          Patient privacy has been a fundamental design principle throughout the development of this
          application.
        </p>
        <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Lock className="h-4 w-4" />
            </div>
            <h3 className="mb-2 text-sm font-semibold text-heading">Privacy by Design</h3>
            <BulletList
              items={[
                "Patient photographs are processed locally on the clinician's device.",
                "Patient photographs are never uploaded to or stored outside the clinician's device.",
                "No image thumbnails, image URLs or external image storage are used.",
                "Photographs remain available only during the active assessment for AI landmark detection, clinical landmark review and local PDF generation.",
                "Following completion of the assessment, temporary photographs, landmarks and measurements are securely removed from application memory.",
              ]}
            />
          </div>
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-md bg-primary/10 text-primary">
              <Fingerprint className="h-4 w-4" />
            </div>
            <h3 className="mb-2 text-sm font-semibold text-heading">
              Anonymous Validation Records
            </h3>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Only the following anonymous information is stored
            </p>
            <PositiveBulletList
              items={[
                "Study Case ID",
                "Assessment Type",
                "Physiotherapist Response",
                "Physiotherapist Comments",
              ]}
            />
            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              The application does NOT store
            </p>
            <NegativeBulletList
              items={[
                "Patient photographs",
                "Measurement values",
                "AI landmarks",
                "Expert-edited landmarks",
                "Clinical Back View landmarks",
                "PDF reports",
                "Patient-identifying information",
              ]}
            />
          </div>
        </div>
      </section>

      {/* Validation Records */}
      <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
        <SectionHeading icon={<FileText className="h-4 w-4" />}>Validation Records</SectionHeading>
        <p className="mb-4 text-sm leading-relaxed text-foreground">
          Validation Records are designed only for clinical validation and research tracking.
        </p>
        <div className="rounded-lg bg-muted/50 p-4">
          <p className="mb-2 text-sm font-semibold text-heading">
            Each saved record contains only:
          </p>
          <BulletList
            items={[
              "Study Case ID",
              "Assessment Type",
              "Physiotherapist Response",
              "Physiotherapist Comments",
            ]}
          />
          <p className="mt-4 text-sm text-muted-foreground">
            No clinical photographs or posture measurements are retained after the assessment has
            been completed.
          </p>
        </div>
      </section>

      {/* Technology Stack */}
      <section className="mb-6 sm:mb-8">
        <SectionHeading icon={<Server className="h-4 w-4" />}>Technology Stack</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <SmallCard
            icon={<Scan className="h-4 w-4" />}
            title="MediaPipe Pose Landmarker"
            description="Local AI landmark detection for posture analysis."
          />
          <SmallCard
            icon={<Image className="h-4 w-4" />}
            title="HTML5 Canvas"
            description="Local image rendering, landmark overlays and annotation."
          />
          <SmallCard
            icon={<FileText className="h-4 w-4" />}
            title="Local PDF Generation"
            description="Native desktop PDF creation and reporting."
          />
          <SmallCard
            icon={<Lock className="h-4 w-4" />}
            title="Local Authentication"
            description="Secure clinician authentication using Argon2id password hashing with locally stored credentials."
          />
          <SmallCard
            icon={<Database className="h-4 w-4" />}
            title="SQLite Database"
            description="Anonymous assessment records are securely stored in a local SQLite database."
          />
          <SmallCard
            icon={<Code className="h-4 w-4" />}
            title="Tauri Desktop Runtime"
            description="Secure, high-performance cross-platform desktop application framework."
          />
        </div>
      </section>

      {/* Security Architecture */}
      <section className="mb-6 sm:mb-8">
        <SectionHeading icon={<Lock className="h-4 w-4" />}>Security Architecture</SectionHeading>
        <p className="mb-4 text-sm leading-relaxed text-foreground">
          This application follows an offline-first, privacy-focused architecture. All posture analysis,
          image processing, report generation and data storage occur locally on the clinician's device.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
          <SecurityCard
            icon={<Scan className="h-4 w-4" />}
            title="Local Processing"
            description="All AI landmark detection, posture calculations, landmark editing, image rendering and PDF generation are performed entirely on the clinician's device."
          />
          <SecurityCard
            icon={<Database className="h-4 w-4" />}
            title="Local Storage"
            description="Anonymous assessment records are stored securely in a local SQLite database. Patient photographs, landmarks, posture measurements and generated PDF reports are never permanently stored."
          />
          <SecurityCard
            icon={<Shield className="h-4 w-4" />}
            title="Temporary Memory"
            description="Photographs, landmarks, measurements and temporary image buffers exist only during the active assessment session. Finishing an assessment securely removes all temporary assessment data while preserving only the anonymous validation record stored locally."
          />
          <SecurityCard
            icon={<Lock className="h-4 w-4" />}
            title="Privacy First Design"
            description="No internet connection is required for normal operation. Clinical assessments, photographs and posture measurements remain on the clinician's computer unless intentionally exported by the user."
          />
        </div>
      </section>

      {/* Intended Use */}
      <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
        <SectionHeading icon={<Target className="h-4 w-4" />}>Intended Use</SectionHeading>
        <div className="space-y-4 text-sm leading-relaxed text-foreground">
          <p>
            Posture Assessment is intended for use by qualified physiotherapists and clinical
            researchers as a documentation and assessment aid. It provides automated landmark
            detection, anatomical measurements, and structured validation tools to support clinical
            posture assessment workflows.
          </p>
          <p className="text-muted-foreground">
            The application is not a diagnostic device and does not replace the professional
            clinical judgement of a qualified healthcare provider.
          </p>
        </div>
      </section>

      {/* Disclaimer */}
      <section className="mb-10 rounded-xl border border-destructive/15 bg-destructive/5 p-6 shadow-sm sm:mb-12 sm:p-8">
        <div className="mb-4 flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-destructive/10 text-destructive">
            <AlertCircle className="h-4 w-4" />
          </div>
          <h2 className="text-lg font-semibold text-heading">Disclaimer</h2>
        </div>
        <BulletList
          items={[
            "Image-based posture assessment only",
            "Results depend on image quality and landmark accuracy",
            "Does not replace clinical examination",
            "Measurements should be interpreted by qualified healthcare professionals",
            "Not intended to provide medical diagnosis",
            "Patient photographs are processed locally and are never uploaded to or stored outside the clinician's device",
          ]}
        />
      </section>

      {/* Footer */}
      <footer className="border-t pt-8 text-center text-xs text-muted-foreground">
        <p className="font-semibold text-heading">Posture Assessment</p>
        <p className="mt-1">Version 1.0</p>
        <p className="mt-1">© 2026</p>
      </footer>
    </div>
  );
}
