import type { ViewKey } from "@/lib/case-store";
import type { ViewMeasurements } from "@/lib/postureMeasurements";

/**
 * Read-only measurement decoration drawn inside PoseLandmarkOverlay's SVG.
 *
 * Presentation only — it renders the geometry produced by the shared
 * measurement selector and never recalculates anything. Numeric values are
 * intentionally not drawn on the image; only short anatomical abbreviations
 * for the landmarks used by the posture measurements are labelled.
 */
export function measurementPreviewExtras(
  viewKey: ViewKey,
  measurements: ViewMeasurements,
  showLabels = true,
) {
  return function extras({ w, h }: { w: number; h: number }) {
    const base = Math.max(w, h);
    const stroke = base * 0.004;
    const dash = `${base * 0.012} ${base * 0.008}`;
    const font = base * 0.022;

    const pick = <T,>(pair: { ai: T; expert: T | null } | null) =>
      pair ? (pair.expert ?? pair.ai) : null;

    const nodes: React.ReactNode[] = [];

    /** Short anatomical abbreviation next to a key landmark. */
    const tag = (
      key: string,
      point: { x: number; y: number },
      text: string,
      color: string,
      side: "left" | "right",
    ) =>
      !showLabels ? null : (
      <text
        key={key}
        x={point.x * w + (side === "left" ? -font * 0.5 : font * 0.5)}
        y={point.y * h - font * 0.4}
        fontSize={font}
        fill={color}
        stroke="#FFFFFF"
        strokeWidth={base * 0.003}
        paintOrder="stroke"
        textAnchor={side === "left" ? "end" : "start"}
        style={{ fontWeight: 700 }}
      >
        {text}
      </text>
    );

    if (viewKey === "front" || viewKey === "back") {
      const head = pick(measurements.headTilt);
      if (head?.available) {
        const leftIsScreenLeft = head.leftPoint.x <= head.rightPoint.x;
        nodes.push(
          <g key="head">
            <line
              x1={head.leftPoint.x * w}
              y1={head.leftPoint.y * h}
              x2={head.rightPoint.x * w}
              y2={head.rightPoint.y * h}
              stroke="#7C3AED"
              strokeWidth={stroke}
            />
            {head.method === "eye_centres" && (
              <>
                {tag("le", head.leftPoint, "LE", "#7C3AED", leftIsScreenLeft ? "left" : "right")}
                {tag("re", head.rightPoint, "RE", "#7C3AED", leftIsScreenLeft ? "right" : "left")}
              </>
            )}
          </g>,
        );
      }

      const sh = pick(measurements.shoulderTilt);
      if (sh?.available) {
        const leftIsScreenLeft = sh.leftShoulder.x <= sh.rightShoulder.x;
        nodes.push(
          <g key="shoulder">
            <line
              x1={sh.leftShoulder.x * w}
              y1={sh.leftShoulder.y * h}
              x2={sh.rightShoulder.x * w}
              y2={sh.rightShoulder.y * h}
              stroke="#D946A6"
              strokeWidth={stroke}
            />
            {tag("ls", sh.leftShoulder, "LS", "#D946A6", leftIsScreenLeft ? "left" : "right")}
            {tag("rs", sh.rightShoulder, "RS", "#D946A6", leftIsScreenLeft ? "right" : "left")}
          </g>,
        );
      }

      const pv = pick(measurements.pelvicTilt);
      if (pv?.available) {
        const leftIsScreenLeft = pv.leftHip.x <= pv.rightHip.x;
        nodes.push(
          <g key="pelvic">
            <line
              x1={pv.leftHip.x * w}
              y1={pv.leftHip.y * h}
              x2={pv.rightHip.x * w}
              y2={pv.rightHip.y * h}
              stroke="#D946A6"
              strokeWidth={stroke}
            />
            {tag("lh", pv.leftHip, "LH", "#D946A6", leftIsScreenLeft ? "left" : "right")}
            {tag("rh", pv.rightHip, "RH", "#D946A6", leftIsScreenLeft ? "right" : "left")}
          </g>,
        );
      }

      const ts = pick(measurements.trunkShift);
      if (ts?.available) {
        nodes.push(
          <g key="trunk">
            <line
              x1={ts.pelvisMid.x * w}
              y1={0}
              x2={ts.pelvisMid.x * w}
              y2={h}
              stroke="#0EA5E9"
              strokeWidth={stroke * 0.8}
              strokeDasharray={dash}
              opacity={0.8}
            />
            <line
              x1={ts.pelvisMid.x * w}
              y1={ts.shoulderMid.y * h}
              x2={ts.shoulderMid.x * w}
              y2={ts.shoulderMid.y * h}
              stroke="#0EA5E9"
              strokeWidth={stroke}
            />
          </g>,
        );
      }
    }

    if (viewKey === "side") {
      const fha = pick(measurements.forwardHeadAlignment);
      const ti = pick(measurements.torsoInclination);
      const side =
        (fha?.available ? fha.side : null) ?? (ti?.available ? ti.side : null);
      void side;

      if (fha?.available) {
        nodes.push(
          <g key="fha">
            <line
              x1={0}
              y1={fha.shoulder.y * h}
              x2={w}
              y2={fha.shoulder.y * h}
              stroke="#F59E0B"
              strokeWidth={stroke * 0.8}
              strokeDasharray={dash}
              opacity={0.85}
            />
            <line
              x1={fha.shoulder.x * w}
              y1={fha.ear.y * h}
              x2={fha.ear.x * w}
              y2={fha.ear.y * h}
              stroke="#F59E0B"
              strokeWidth={stroke}
            />
          </g>,
        );
      }

      if (ti?.available) {
        nodes.push(
          <g key="torso">
            <line
              x1={ti.shoulder.x * w}
              y1={ti.shoulder.y * h}
              x2={ti.shoulder.x * w}
              y2={ti.hip.y * h}
              stroke="#06B6D4"
              strokeWidth={stroke * 0.8}
              strokeDasharray={dash}
              opacity={0.85}
            />
            <line
              x1={ti.shoulder.x * w}
              y1={ti.shoulder.y * h}
              x2={ti.hip.x * w}
              y2={ti.hip.y * h}
              stroke="#06B6D4"
              strokeWidth={stroke}
            />
          </g>,
        );
      }
    }


    return <g>{nodes}</g>;
  };
}
