// Torso Inclination (Phase 5C).
//
// Sagittal-plane measurement of the angle between the patient's torso axis
// (shoulder → hip) and true vertical.
//
// Supported only for Left Side and Right Side views. Uses only the
// anatomical landmarks visible on the selected side:
//   Left Side  : Shoulder=11 Hip=23
//   Right Side : Shoulder=12 Hip=24
//
// All calculations run locally. No severity thresholds.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";

export const TI_MIN_VISIBILITY = 0.5;
/** Below this angle (degrees) the torso is reported "approximately vertical". */
export const TI_VERTICAL_TOLERANCE_DEGREES = 2;

export type LandmarkSource = "ai" | "expert";
export type TorsoInclinationSide = "left" | "right";

export type TorsoInclinationDirection = "anterior" | "vertical" | "posterior";

export type TorsoInclinationUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "side_missing"
    | "landmarks_unreliable";
};

export type TorsoInclinationResult = {
  available: true;
  source: LandmarkSource;
  side: TorsoInclinationSide;
  shoulder: PoseLandmark;
  hip: PoseLandmark;
  /** dx = Hip.x − Shoulder.x (normalized image units, signed). */
  dx: number;
  /** dy = Hip.y − Shoulder.y (normalized image units, signed). */
  dy: number;
  /** Full-precision torso angle relative to true vertical, in degrees (>= 0). */
  angle: number;
  /** angle rounded to two decimals. */
  roundedAngle: number;
  /** Absolute value rounded to one decimal for display. */
  displayedAngle: number;
  direction: TorsoInclinationDirection;
  landmarkIndices: { shoulder: 11 | 12; hip: 23 | 24 };
};

export type TorsoInclinationOutcome =
  | TorsoInclinationResult
  | TorsoInclinationUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, TI_MIN_VISIBILITY);
}

function classify(dx: number, angle: number): TorsoInclinationDirection {
  if (angle < TI_VERTICAL_TOLERANCE_DEGREES) return "vertical";
  return dx > 0 ? "anterior" : "posterior";
}

export function calculateTorsoInclination(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; side: TorsoInclinationSide | null },
): TorsoInclinationOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };
  if (!opts.side) return { available: false, reason: "side_missing" };
  const indices =
    opts.side === "left"
      ? ({ shoulder: 11 as const, hip: 23 as const })
      : ({ shoulder: 12 as const, hip: 24 as const });
  const shoulder = landmarks[indices.shoulder];
  const hip = landmarks[indices.hip];
  if (!isUsable(shoulder) || !isUsable(hip)) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const dx = hip.x - shoulder.x;
  const dy = hip.y - shoulder.y;
  // M6 — a torso of near-zero length gives an arbitrary angle (0° when both
  // deltas vanish), which would read as a perfectly upright trunk.
  if (!isUsableSeparation(Math.sqrt(dx * dx + dy * dy))) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const angle = (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;

  const roundedAngle = Math.round(angle * 100) / 100;
  const displayedAngle = Math.round(angle * 10) / 10;
  const direction = classify(dx, angle);

  return {
    available: true,
    source: opts.source,
    side: opts.side,
    shoulder,
    hip,
    dx,
    dy,
    angle,
    roundedAngle,
    displayedAngle,
    direction,
    landmarkIndices: indices,
  };
}

export function torsoInclinationDirectionLabel(
  d: TorsoInclinationDirection,
): string {
  switch (d) {
    case "anterior":
      return "Torso inclined anteriorly";
    case "posterior":
      return "Torso inclined posteriorly";
    case "vertical":
    default:
      return "Torso approximately vertical";
  }
}

export function torsoInclinationUnavailableMessage(
  reason: TorsoInclinationUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Torso Inclination is only available for Left or Right Side views.";
    case "no_landmarks":
      return "Run pose analysis to calculate Torso Inclination.";
    case "side_missing":
      return "Select Left Side or Right Side to calculate Torso Inclination.";
    case "landmarks_unreliable":
    default:
      return "Torso Inclination cannot be calculated because the required landmarks are unavailable.";
  }
}

export function absoluteTorsoInclinationDifference(
  a: number,
  b: number,
): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}
