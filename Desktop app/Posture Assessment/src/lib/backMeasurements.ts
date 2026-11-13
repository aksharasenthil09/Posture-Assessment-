// Phase B3 — Basic Back-View Geometric Measurements.
//
// Pure geometry over clinician-selected landmarks only. No MediaPipe, no AI
// landmarks, no automatic anatomical detection, no severity grading.
//
// Coordinates are normalised (0..1) against the displayed image rectangle, so
// x is scaled by the image aspect ratio (width / height) before any angle is
// computed; otherwise a non-square image would distort the angles. Ratios of
// x-values (plumb-line deviation) are aspect-independent.

import type { ClinicalPoint } from "./backProtocols";

/** Angles at or below this magnitude are reported as "approximately level". */
export const LEVEL_TOLERANCE_DEG = 1;
/** Normalised x displacement at or below this is reported as aligned. */
export const DEVIATION_TOLERANCE = 0.005;

export const REQUIRED_BACK_POINT_IDS = [
  "c7",
  "shoulder_left",
  "shoulder_right",
  "pelvis_left",
  "pelvis_right",
  "gluteal_cleft",
] as const;

export type BackMeasurementInputs = {
  c7: { x: number; y: number };
  shoulderLeft: { x: number; y: number };
  shoulderRight: { x: number; y: number };
  pelvisLeft: { x: number; y: number };
  pelvisRight: { x: number; y: number };
  gluteal: { x: number; y: number };
};

export type BackMeasurements = {
  inputs: BackMeasurementInputs;
  aspect: number;
  /** Shoulder */
  shoulderDx: number;
  shoulderDy: number;
  shoulderAngleSigned: number;
  shoulderTilt: number;
  shoulderDirection: string;
  /** Pelvis */
  pelvicDx: number;
  pelvicDy: number;
  pelvicAngleSigned: number;
  pelvicTilt: number;
  pelvicDirection: string;
  /** Shoulder–pelvis */
  alignmentDifference: number;
  /** Plumb line */
  rawDeviation: number;
  shoulderWidth: number;
  deviationPercent: number | null;
  deviationDirection: string;
  /** Development-only error, e.g. invalid shoulder width. */
  devError: string | null;
};

function angleDeg(dx: number, dy: number): number {
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

/** Normalise an angular difference into the clinically relevant 0–90° range. */
function normaliseDifference(diff: number): number {
  let d = Math.abs(diff) % 360;
  if (d > 180) d = 360 - d;
  if (d > 90) d = 180 - d;
  return d;
}

/**
 * Compute the four Basic Back-View measurements.
 * Returns null when any of the six required landmarks is absent.
 */
export function computeBackMeasurements(
  points: ClinicalPoint[] | null | undefined,
  aspect = 1,
): BackMeasurements | null {
  if (!points || points.length === 0) return null;
  const find = (id: string) => points.find((p) => p.id === id) ?? null;
  const c7 = find("c7");
  const shoulderLeft = find("shoulder_left");
  const shoulderRight = find("shoulder_right");
  const pelvisLeft = find("pelvis_left");
  const pelvisRight = find("pelvis_right");
  const gluteal = find("gluteal_cleft");
  if (!c7 || !shoulderLeft || !shoulderRight || !pelvisLeft || !pelvisRight || !gluteal) {
    return null;
  }

  const a = aspect > 0 && Number.isFinite(aspect) ? aspect : 1;
  const sx = (p: { x: number }) => p.x * a;

  const shoulderDx = sx(shoulderRight) - sx(shoulderLeft);
  const shoulderDy = shoulderRight.y - shoulderLeft.y;
  const shoulderAngleSigned = angleDeg(shoulderDx, shoulderDy);
  const shoulderTilt = Math.abs(shoulderAngleSigned);
  const shoulderDirection =
    shoulderTilt <= LEVEL_TOLERANCE_DEG
      ? "Shoulders approximately level"
      : shoulderLeft.y < shoulderRight.y
        ? "Left shoulder elevated"
        : "Right shoulder elevated";

  const pelvicDx = sx(pelvisRight) - sx(pelvisLeft);
  const pelvicDy = pelvisRight.y - pelvisLeft.y;
  const pelvicAngleSigned = angleDeg(pelvicDx, pelvicDy);
  const pelvicTilt = Math.abs(pelvicAngleSigned);
  const pelvicDirection =
    pelvicTilt <= LEVEL_TOLERANCE_DEG
      ? "Pelvis approximately level"
      : pelvisLeft.y < pelvisRight.y
        ? "Left pelvis elevated"
        : "Right pelvis elevated";

  // Signed difference — never a difference of magnitudes.
  const alignmentDifference = normaliseDifference(
    shoulderAngleSigned - pelvicAngleSigned,
  );

  const rawDeviation = c7.x - gluteal.x;
  const shoulderWidth = Math.abs(shoulderRight.x - shoulderLeft.x);
  const validWidth = shoulderWidth > 1e-6 && Number.isFinite(shoulderWidth);
  const deviationPercent = validWidth
    ? (Math.abs(rawDeviation) / shoulderWidth) * 100
    : null;
  const deviationDirection =
    Math.abs(rawDeviation) <= DEVIATION_TOLERANCE
      ? "C7 approximately aligned with the gluteal cleft"
      : rawDeviation < 0
        ? "C7 deviated to the patient's left"
        : "C7 deviated to the patient's right";

  return {
    inputs: {
      c7: { x: c7.x, y: c7.y },
      shoulderLeft: { x: shoulderLeft.x, y: shoulderLeft.y },
      shoulderRight: { x: shoulderRight.x, y: shoulderRight.y },
      pelvisLeft: { x: pelvisLeft.x, y: pelvisLeft.y },
      pelvisRight: { x: pelvisRight.x, y: pelvisRight.y },
      gluteal: { x: gluteal.x, y: gluteal.y },
    },
    aspect: a,
    shoulderDx,
    shoulderDy,
    shoulderAngleSigned,
    shoulderTilt,
    shoulderDirection,
    pelvicDx,
    pelvicDy,
    pelvicAngleSigned,
    pelvicTilt,
    pelvicDirection,
    alignmentDifference,
    rawDeviation,
    shoulderWidth,
    deviationPercent,
    deviationDirection,
    devError: validWidth
      ? null
      : "Shoulder width is zero or invalid — normalized deviation not calculated.",
  };
}

export const MEASUREMENT_UNAVAILABLE =
  "Measurement unavailable — required clinical landmarks have not been saved.";

export const fmt1 = (n: number) => n.toFixed(1);
