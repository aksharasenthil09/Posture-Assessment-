import { useState } from "react";
import { ChevronDown } from "lucide-react";

/** Documentation-only component. Contains no measurement logic. */

type Measurement = {
  name: string;
  purpose: string;
  landmarks: string[];
  formula: string[];
  normalisation: string;
  units: string;
  interpretation: string;
};

const Formula = ({ lines }: { lines: string[] }) => (
  <pre className="overflow-x-auto rounded-lg bg-muted/60 p-3 font-mono text-xs leading-relaxed text-heading">
    {lines.join("\n")}
  </pre>
);

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
    {children}
  </div>
);

const MeasurementCard = ({ m }: { m: Measurement }) => (
  <div className="rounded-xl border bg-card p-5 shadow-sm">
    <h4 className="mb-3 text-sm font-semibold text-heading">{m.name}</h4>
    <div className="space-y-3 text-sm text-foreground">
      <Field label="Clinical Purpose">
        <p className="leading-relaxed">{m.purpose}</p>
      </Field>
      <Field label="Landmarks Used">
        <ul className="space-y-1">
          {m.landmarks.map((l) => (
            <li key={l} className="flex items-start gap-2">
              <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </Field>
      <Field label="Mathematical Formula">
        <Formula lines={m.formula} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Normalisation">
          <p>{m.normalisation}</p>
        </Field>
        <Field label="Output Units">
          <p>{m.units}</p>
        </Field>
      </div>
      <Field label="Interpretation Basis">
        <p className="leading-relaxed">{m.interpretation}</p>
      </Field>
    </div>
  </div>
);

const Collapsible = ({
  title,
  subtitle,
  defaultOpen = false,
  level = "sub",
  children,
}: {
  title: string;
  subtitle?: string;
  defaultOpen?: boolean;
  level?: "main" | "sub";
  children: React.ReactNode;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={level === "main" ? "" : "rounded-xl border bg-muted/20"}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-3 text-left ${
          level === "main" ? "" : "px-4 py-3"
        }`}
        aria-expanded={open}
      >
        <span>
          <span
            className={
              level === "main"
                ? "text-lg font-semibold text-heading"
                : "text-sm font-semibold text-heading"
            }
          >
            {title}
          </span>
          {subtitle && <span className="ml-2 text-xs text-muted-foreground">{subtitle}</span>}
        </span>
        <ChevronDown
          className={`h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && <div className={level === "main" ? "mt-5" : "px-4 pb-4"}>{children}</div>}
    </div>
  );
};

const FRONT: Measurement[] = [
  {
    name: "Head Tilt",
    purpose: "Measures frontal head inclination relative to the horizontal.",
    landmarks: [
      "Primary — Left Eye = average(MediaPipe landmarks 1, 2, 3)",
      "Primary — Right Eye = average(MediaPipe landmarks 4, 5, 6)",
      "Fallback — Left Ear (7), Right Ear (8)",
    ],
    formula: [
      "Δx = RightPoint.x − LeftPoint.x",
      "Δy = RightPoint.y − LeftPoint.y",
      "θ  = atan2(|Δy|, |Δx|) × 180 / π",
      "",
      "Display value = round(θ × 10) / 10",
      "",
      "Raw signed angle is internally calculated using:",
      "θ_signed = atan2(Δy, Δx)",
    ],
    normalisation:
      "None. Uses MediaPipe normalised coordinates. Eye centres are computed as arithmetic means.",
    units: "Degrees (°)",
    interpretation: "Compared against a horizontal reference.",
  },
  {
    name: "Shoulder Tilt",
    purpose: "Measures frontal shoulder line inclination relative to the horizontal.",
    landmarks: ["Left Shoulder (11)", "Right Shoulder (12)"],
    formula: [
      "Δx = L12.x − L11.x",
      "Δy = L12.y − L11.y",
      "θ  = atan2(Δy, Δx)",
      "",
      "Magnitude = |θ|",
      "if |θ| > 90°  →  θ = 180 − θ",
      "",
      "Display value = round(θ × 10) / 10",
    ],
    normalisation: "None.",
    units: "Degrees (°)",
    interpretation: "Horizontal reference.",
  },
  {
    name: "Pelvic Tilt",
    purpose: "Measures frontal pelvic line inclination relative to the horizontal.",
    landmarks: ["Left Hip (23)", "Right Hip (24)"],
    formula: [
      "Δx = L24.x − L23.x",
      "Δy = L24.y − L23.y",
      "θ  = atan2(Δy, Δx)",
      "",
      "Magnitude = |θ|",
      "if |θ| > 90°  →  θ = 180 − θ",
      "",
      "Display value = round(θ × 10) / 10",
    ],
    normalisation: "None.",
    units: "Degrees (°)",
    interpretation: "Horizontal reference.",
  },
  {
    name: "Trunk Shift",
    purpose: "Measures lateral displacement of the shoulder midpoint relative to the hip midpoint.",
    landmarks: [
      "Left Shoulder (LS, 11)",
      "Right Shoulder (RS, 12)",
      "Left Hip (LH, 23)",
      "Right Hip (RH, 24)",
    ],
    formula: [
      "ShoulderMid = (LS + RS) / 2",
      "HipMid      = (LH + RH) / 2",
      "",
      "RawShift      = ShoulderMid.x − HipMid.x",
      "ShoulderWidth = |RS.x − LS.x|",
      "",
      "Shift % = (|RawShift| / ShoulderWidth) × 100",
      "",
      "Display value = round(value × 10) / 10",
    ],
    normalisation: "Shoulder width.",
    units: "Percentage (%)",
    interpretation: "Midpoint deviation normalised to shoulder width.",
  },
  {
    name: "Shoulder–Pelvis Alignment",
    purpose: "Compares shoulder girdle and pelvic girdle inclination.",
    landmarks: [
      "Derived from Shoulder Tilt (11, 12)",
      "Derived from Pelvic Tilt (23, 24)",
    ],
    formula: ["Difference = |Shoulder Tilt − Pelvic Tilt|"],
    normalisation: "None.",
    units: "Degrees (°)",
    interpretation: "Relative angular difference between the shoulder and pelvic lines.",
  },
];

const SIDE: Measurement[] = [
  {
    name: "Forward Head Alignment",
    purpose: "Quantifies anterior or posterior head displacement relative to the shoulder.",
    landmarks: [
      "Facing Left — Ear (7), Shoulder (11), Hip (23)",
      "Facing Right — Ear (8), Shoulder (12), Hip (24)",
    ],
    formula: [
      "TorsoLength      = √((Shoulder − Hip)²)",
      "HorizontalOffset = Ear.x − Shoulder.x",
      "",
      "ForwardHead % = (HorizontalOffset / TorsoLength) × 100",
      "",
      "Display value = round(|value| × 10) / 10",
    ],
    normalisation: "Torso length.",
    units: "Percentage (%)",
    interpretation: "Horizontal anterior/posterior head displacement.",
  },
  {
    name: "Torso Inclination",
    purpose: "Measures deviation of the trunk from the vertical axis in the sagittal plane.",
    landmarks: ["Shoulder (11 facing left / 12 facing right)", "Hip (23 facing left / 24 facing right)"],
    formula: [
      "Δx = Hip.x − Shoulder.x",
      "Δy = Hip.y − Shoulder.y",
      "θ  = atan2(|Δx|, |Δy|) × 180 / π",
      "",
      "Display value = round(θ × 10) / 10",
    ],
    normalisation: "None.",
    units: "Degrees (°)",
    interpretation: "Measured against the vertical axis.",
  },
];

const BACK: Measurement[] = [
  {
    name: "Shoulder Tilt",
    purpose: "Measures posterior shoulder line inclination relative to the horizontal.",
    landmarks: ["Left Shoulder (manually placed)", "Right Shoulder (manually placed)"],
    formula: [
      "Δx = aspectCorrected(RightShoulder) − aspectCorrected(LeftShoulder)",
      "Δy = RightShoulder.y − LeftShoulder.y",
      "θ  = atan2(Δy, Δx)",
      "",
      "Display value = |θ|",
    ],
    normalisation: "x coordinates corrected using the image aspect ratio.",
    units: "Degrees (°)",
    interpretation: "Horizontal reference.",
  },
  {
    name: "Pelvic Tilt",
    purpose: "Measures posterior pelvic line inclination relative to the horizontal.",
    landmarks: ["Left Pelvis point (manually placed)", "Right Pelvis point (manually placed)"],
    formula: [
      "Δx = aspectCorrected(RightPelvis) − aspectCorrected(LeftPelvis)",
      "Δy = RightPelvis.y − LeftPelvis.y",
      "θ  = atan2(Δy, Δx)",
      "",
      "Display value = |θ|",
    ],
    normalisation: "x coordinates corrected using the image aspect ratio.",
    units: "Degrees (°)",
    interpretation: "Horizontal reference.",
  },
  {
    name: "Shoulder–Pelvis Alignment",
    purpose: "Compares posterior shoulder and pelvic girdle orientation.",
    landmarks: ["Shoulder signed angle", "Pelvis signed angle"],
    formula: [
      "Difference = normaliseDifference(",
      "                ShoulderSignedAngle − PelvisSignedAngle",
      "             )",
      "",
      "normaliseDifference maps the result into the range 0–90°.",
    ],
    normalisation:
      "Signed angles derived from aspect-corrected coordinates; the difference is normalised into 0–90°.",
    units: "Degrees (°)",
    interpretation: "Relative angular difference between the shoulder and pelvic lines.",
  },
  {
    name: "C7–Gluteal Plumb-Line Deviation",
    purpose: "Quantifies lateral deviation of the C7 plumb line relative to the gluteal cleft.",
    landmarks: [
      "C7 (manually placed)",
      "Gluteal cleft (manually placed)",
      "Left Shoulder, Right Shoulder (for normalisation)",
    ],
    formula: [
      "RawDeviation  = C7.x − GlutealCleft.x",
      "ShoulderWidth = |RightShoulder.x − LeftShoulder.x|",
      "",
      "Deviation % = (|RawDeviation| / ShoulderWidth) × 100",
    ],
    normalisation: "Shoulder width.",
    units: "Percentage (%)",
    interpretation: "Horizontal deviation of the C7 plumb line relative to the gluteal cleft.",
  },
];

const NOTES = [
  "Front View and Side View use MediaPipe Pose landmarks.",
  "Clinical Back View uses manually selected anatomical landmarks.",
  "Front and Side View calculations use MediaPipe normalised coordinates.",
  "Clinical Back View applies aspect-ratio correction before angular calculations.",
  "Distance-based measurements are normalised to shoulder width or torso length where appropriate.",
  "Measurements are intended to assist posture assessment and should not be interpreted as a standalone medical diagnosis.",
  "Results are identical for AI-generated landmarks and expert-corrected landmarks. Only the landmark source changes.",
];

export function MeasurementMethodology() {
  return (
    <section className="mb-6 rounded-xl border bg-card p-6 shadow-sm sm:mb-8 sm:p-8">
      <Collapsible
        level="main"
        title="Measurement Methodology"
        subtitle="Technical documentation"
        defaultOpen={false}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            The following documents the exact calculations implemented in the application, for physiotherapists,
            researchers and technical reviewers. Formulas are presented in monospace notation.
          </p>

          <Collapsible title="Front View" subtitle="MediaPipe Pose landmarks">
            <div className="grid gap-4 lg:grid-cols-2">
              {FRONT.map((m) => (
                <MeasurementCard key={m.name} m={m} />
              ))}
            </div>
          </Collapsible>

          <Collapsible title="Side View" subtitle="MediaPipe Pose landmarks">
            <div className="grid gap-4 lg:grid-cols-2">
              {SIDE.map((m) => (
                <MeasurementCard key={m.name} m={m} />
              ))}
            </div>
          </Collapsible>

          <Collapsible title="Clinical Back View" subtitle="Manual landmarks">
            <div className="space-y-4">
              <div className="rounded-lg bg-muted/50 p-4 text-sm leading-relaxed text-foreground">
                <p>
                  These measurements use manually placed anatomical landmarks rather than MediaPipe pose detection.
                </p>
                <p className="mt-2">
                  Before angle calculations, x coordinates are corrected using the image aspect ratio.
                </p>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {BACK.map((m) => (
                  <MeasurementCard key={m.name} m={m} />
                ))}
              </div>
            </div>
          </Collapsible>

          <Collapsible title="Measurement Notes">
            <ul className="space-y-2">
              {NOTES.map((n) => (
                <li key={n} className="flex items-start gap-2.5 text-sm text-foreground">
                  <span className="mt-2 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" />
                  <span className="leading-relaxed">{n}</span>
                </li>
              ))}
            </ul>
          </Collapsible>
        </div>
      </Collapsible>
    </section>
  );
}

export default MeasurementMethodology;
