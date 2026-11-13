import type { ClinicalPoint } from "@/lib/backProtocols";

/**
 * Read-only back-view photograph with the saved clinician landmarks and the
 * automatic geometric construction drawn on top.
 *
 * This component performs no calculation and no editing — it renders exactly
 * the geometry already derived from the saved landmark coordinates.
 */
export function BackGeometryPreview({
  dataUrl,
  points,
  showLandmarks = true,
  className = "",
  fit = false,
}: {
  dataUrl: string;
  points: ClinicalPoint[];
  showLandmarks?: boolean;
  className?: string;
  /** Fit the complete image inside a fixed-height frame without cropping. */
  fit?: boolean;
}) {
  const find = (id: string) => points.find((p) => p.id === id) ?? null;
  const shoulderL = find("shoulder_left");
  const shoulderR = find("shoulder_right");
  const pelvisL = find("pelvis_left");
  const pelvisR = find("pelvis_right");
  const c7 = find("c7");
  const gluteal = find("gluteal_cleft");

  const mid = (a: ClinicalPoint | null, b: ClinicalPoint | null) =>
    a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;

  const shoulderMid = mid(shoulderL, shoulderR);
  const pelvicMid = mid(pelvisL, pelvisR);

  const pct = (v: number) => v * 100;

  return (
    <div
      className={`relative ${fit ? "inline-flex h-full max-h-full max-w-full items-center justify-center" : "inline-block w-full"} ${className}`}
    >
      <img
        src={dataUrl}
        alt="Back-view photograph with saved landmarks and geometry"
        className={
          fit
            ? "block h-full max-h-full w-auto max-w-full object-contain"
            : "block w-full object-contain"
        }
      />

      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {c7 && (
          <line
            x1={pct(c7.x)}
            y1={0}
            x2={pct(c7.x)}
            y2={100}
            stroke="#8B5CF6"
            strokeWidth={1}
            strokeDasharray="3 3"
            vectorEffect="non-scaling-stroke"
          />
        )}
        {shoulderL && shoulderR && (
          <line
            x1={pct(shoulderL.x)}
            y1={pct(shoulderL.y)}
            x2={pct(shoulderR.x)}
            y2={pct(shoulderR.y)}
            stroke="#2F9CF5"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {pelvisL && pelvisR && (
          <line
            x1={pct(pelvisL.x)}
            y1={pct(pelvisL.y)}
            x2={pct(pelvisR.x)}
            y2={pct(pelvisR.y)}
            stroke="#F97316"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
        {c7 && gluteal && (
          <line
            x1={pct(c7.x)}
            y1={pct(c7.y)}
            x2={pct(gluteal.x)}
            y2={pct(gluteal.y)}
            stroke="#16A34A"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        )}
      </svg>

      {[shoulderMid, pelvicMid].map((m, i) =>
        m ? (
          <span
            key={i}
            className="pointer-events-none absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-500"
            style={{ left: `${pct(m.x)}%`, top: `${pct(m.y)}%` }}
          />
        ) : null,
      )}

      {showLandmarks &&
        points.map((p) => (
          <span
            key={p.id}
            className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white"
            style={{
              left: `${pct(p.x)}%`,
              top: `${pct(p.y)}%`,
              background: p.color,
            }}
          />
        ))}
    </div>
  );
}
