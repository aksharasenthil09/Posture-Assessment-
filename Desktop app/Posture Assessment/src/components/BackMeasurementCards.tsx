import {
  MEASUREMENT_UNAVAILABLE,
  fmt1,
  type BackMeasurements,
} from "@/lib/backMeasurements";

const SOURCE = "Source: Clinician-Selected Landmarks";

function Card({
  title,
  value,
  unit,
  lines,
  compact = false,
}: {
  title: string;
  value: string;
  unit: string;
  lines: string[];
  compact?: boolean;
}) {
  return (
    <div className="rounded-md border bg-white px-2 py-1.5">
      <p className="text-[10px] leading-tight font-semibold tracking-wide text-teal-700 uppercase">
        {title}
      </p>
      <p className="text-xl leading-tight font-semibold tabular-nums text-heading">
        {value}
        <span className="ml-0.5 text-sm font-medium">{unit}</span>
      </p>
      {(compact ? lines.slice(0, 1) : lines).map((l) => (
        <p key={l} className="text-[10px] leading-tight text-muted-foreground">
          {l}
        </p>
      ))}
    </div>
  );
}

/**
 * The four Basic Back-View measurement cards. No severity categories and no
 * diagnostic wording are displayed — values and direction only.
 */
export function BackMeasurementCards({
  m,
  preview = false,
  compact = false,
}: {
  m: BackMeasurements | null;
  preview?: boolean;
  compact?: boolean;
}) {
  if (!m) {
    return (
      <p className="rounded-md border border-dashed border-border bg-white p-3 text-xs text-muted-foreground">
        {MEASUREMENT_UNAVAILABLE}
      </p>
    );
  }
  return (
    <div>
      {preview && (
        <p className="mb-1 text-[10px] font-medium text-amber-700">
          Preview Only – Measurements update live
        </p>
      )}
      <div className="grid gap-1.5 sm:grid-cols-2">
        <Card
          title="Shoulder Tilt"
          value={fmt1(m.shoulderTilt)}
          unit="°"
          compact={compact}
          lines={[m.shoulderDirection, "Reference: Left and Right Shoulder", SOURCE]}
        />
        <Card
          title="Pelvic Tilt"
          value={fmt1(m.pelvicTilt)}
          unit="°"
          compact={compact}
          lines={[m.pelvicDirection, "Reference: Left and Right PSIS", SOURCE]}
        />
        <Card
          title="Shoulder–Pelvis Alignment"
          value={fmt1(m.alignmentDifference)}
          unit="°"
          compact={compact}
          lines={["Angular difference between shoulder and pelvic alignment", SOURCE]}
        />
        <Card
          title="C7–Gluteal Plumb-Line Deviation"
          value={m.deviationPercent === null ? "—" : fmt1(m.deviationPercent)}
          unit="%"
          compact={compact}
          lines={[
            `${m.deviationDirection} · of shoulder width`,
            "Reference: C7 and Gluteal Cleft",
            SOURCE,
          ]}
        />
      </div>
    </div>
  );
}


const row = (label: string, value: string) => ({ label, value });

/** Collapsed development panel — never included in the printed report. */
export function BackMeasurementCheck({ m }: { m: BackMeasurements | null }) {
  return (
    <details
      className="mt-4 rounded-lg border border-dashed border-muted-foreground/30 bg-white p-3 text-xs"
      data-print-hide
    >
      <summary className="cursor-pointer font-semibold text-muted-foreground">
        Basic Back-View Measurement Check
      </summary>
      {!m ? (
        <p className="mt-3 text-[11px] text-muted-foreground">
          {MEASUREMENT_UNAVAILABLE}
        </p>
      ) : (
        <div className="mt-3 space-y-3 text-[11px]">
          {m.devError && (
            <p className="rounded border border-destructive/40 bg-destructive/5 p-2 text-destructive">
              Development error: {m.devError}
            </p>
          )}

          <div>
            <p className="font-semibold text-heading">Input Landmarks</p>
            <ul className="mt-1 grid gap-0.5 tabular-nums text-muted-foreground sm:grid-cols-2">
              {(
                [
                  ["C7", m.inputs.c7],
                  ["Left Shoulder", m.inputs.shoulderLeft],
                  ["Right Shoulder", m.inputs.shoulderRight],
                  ["Left PSIS", m.inputs.pelvisLeft],
                  ["Right PSIS", m.inputs.pelvisRight],
                  ["Gluteal Cleft", m.inputs.gluteal],
                ] as const
              ).map(([label, p]) => (
                <li key={label}>
                  {label}: ({p.x.toFixed(4)}, {p.y.toFixed(4)})
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="font-semibold text-heading">Derived Values</p>
            <ul className="mt-1 grid gap-0.5 tabular-nums text-muted-foreground sm:grid-cols-2">
              {[
                row("Shoulder dx", m.shoulderDx.toFixed(6)),
                row("Shoulder dy", m.shoulderDy.toFixed(6)),
                row("Signed shoulder angle", `${m.shoulderAngleSigned.toFixed(6)}°`),
                row("Displayed shoulder tilt", `${fmt1(m.shoulderTilt)}°`),
                row("Pelvic dx", m.pelvicDx.toFixed(6)),
                row("Pelvic dy", m.pelvicDy.toFixed(6)),
                row("Signed pelvic angle", `${m.pelvicAngleSigned.toFixed(6)}°`),
                row("Displayed pelvic tilt", `${fmt1(m.pelvicTilt)}°`),
                row("Shoulder–pelvis difference", `${fmt1(m.alignmentDifference)}°`),
                row("Raw C7–gluteal displacement", m.rawDeviation.toFixed(6)),
                row("Shoulder width", m.shoulderWidth.toFixed(6)),
                row(
                  "Normalized deviation",
                  m.deviationPercent === null ? "—" : m.deviationPercent.toFixed(6),
                ),
                row(
                  "Displayed deviation",
                  m.deviationPercent === null ? "—" : `${fmt1(m.deviationPercent)}%`,
                ),
                row("Direction wording", m.deviationDirection),
                row("Aspect factor applied to x", m.aspect.toFixed(4)),
              ].map((r) => (
                <li key={r.label}>
                  {r.label}: {r.value}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="font-semibold text-heading">Formula With Current Values</p>
            <pre className="mt-1 overflow-x-auto rounded border bg-muted/30 p-2 text-[10px] leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {[
                `dxShoulder = ${(m.inputs.shoulderRight.x * m.aspect).toFixed(4)} - ${(m.inputs.shoulderLeft.x * m.aspect).toFixed(4)} = ${m.shoulderDx.toFixed(6)}`,
                `dyShoulder = ${m.inputs.shoulderRight.y.toFixed(4)} - ${m.inputs.shoulderLeft.y.toFixed(4)} = ${m.shoulderDy.toFixed(6)}`,
                `shoulderAngleSigned = atan2(${m.shoulderDy.toFixed(6)}, ${m.shoulderDx.toFixed(6)}) × 180 / π = ${m.shoulderAngleSigned.toFixed(6)}°`,
                `shoulderTilt = |${m.shoulderAngleSigned.toFixed(6)}| = ${fmt1(m.shoulderTilt)}°`,
                "",
                `dxPelvis = ${(m.inputs.pelvisRight.x * m.aspect).toFixed(4)} - ${(m.inputs.pelvisLeft.x * m.aspect).toFixed(4)} = ${m.pelvicDx.toFixed(6)}`,
                `dyPelvis = ${m.inputs.pelvisRight.y.toFixed(4)} - ${m.inputs.pelvisLeft.y.toFixed(4)} = ${m.pelvicDy.toFixed(6)}`,
                `pelvicAngleSigned = atan2(${m.pelvicDy.toFixed(6)}, ${m.pelvicDx.toFixed(6)}) × 180 / π = ${m.pelvicAngleSigned.toFixed(6)}°`,
                `pelvicTilt = |${m.pelvicAngleSigned.toFixed(6)}| = ${fmt1(m.pelvicTilt)}°`,
                "",
                `alignmentDifference = |${m.shoulderAngleSigned.toFixed(6)} - ${m.pelvicAngleSigned.toFixed(6)}| = ${fmt1(m.alignmentDifference)}°`,
                "",
                `rawDeviation = ${m.inputs.c7.x.toFixed(4)} - ${m.inputs.gluteal.x.toFixed(4)} = ${m.rawDeviation.toFixed(6)}`,
                `shoulderWidth = |${m.inputs.shoulderRight.x.toFixed(4)} - ${m.inputs.shoulderLeft.x.toFixed(4)}| = ${m.shoulderWidth.toFixed(6)}`,
                `deviationPercent = |${m.rawDeviation.toFixed(6)}| / ${m.shoulderWidth.toFixed(6)} × 100 = ${
                  m.deviationPercent === null ? "—" : `${m.deviationPercent.toFixed(6)}%`
                }`,
                `direction = ${m.deviationDirection}`,
              ].join("\n")}
            </pre>
          </div>
        </div>
      )}
    </details>
  );
}
