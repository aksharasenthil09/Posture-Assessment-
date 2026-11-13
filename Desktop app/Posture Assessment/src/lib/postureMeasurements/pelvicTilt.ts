// Pelvic Tilt measurement utility.
//
// Mirrors the Shoulder Tilt calculation framework using MediaPipe Pose
// landmarks 23 (left hip) and 24 (right hip). Anatomical left / right is
// derived from image-x + the selected view (Front / Back), matching the
// convention documented for Shoulder Tilt.
//
// All calculations run locally in the browser. No diagnostic wording,
// no severity thresholds.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";

/** Minimum landmark visibility required for a usable hip point. */
export const PELVIC_TILT_MIN_VISIBILITY = 0.6;

/** Angular tolerance (degrees) below which the pelvis is reported "level". */
export const PELVIC_TILT_LEVEL_TOLERANCE_DEG = 0.5;

export type LandmarkSource = "ai" | "expert";

/** View selected by the physiotherapist at upload time. */
export type PelvicTiltView = "front" | "back";

export type ElevatedPelvis = "left" | "right" | "level";

export type PelvicTiltUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "landmarks_unreliable";
};

export type PelvicTiltResult = {
  available: true;
  source: LandmarkSource;
  view: PelvicTiltView;
  /** Acute angle magnitude in degrees, 0°..90°. */
  angleDegrees: number;
  /** Rounded to one decimal place for display. */
  angleDegreesRounded: number;
  /** Raw atan2 result in degrees (may be negative / >90°). */
  rawAngleDegrees: number;
  /** Anatomical side of the elevated hip. */
  elevated: ElevatedPelvis;
  /** Anatomical left hip landmark (mapped from image x + view). */
  leftHip: PoseLandmark;
  /** Anatomical right hip landmark (mapped from image x + view). */
  rightHip: PoseLandmark;
  deltaX: number;
  deltaY: number;
  landmarkIndices: { a: 23; b: 24 };
};

export type PelvicTiltOutcome = PelvicTiltResult | PelvicTiltUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, PELVIC_TILT_MIN_VISIBILITY);
}

/**
 * Compute Pelvic Tilt for a Front or Back view. Anatomical direction is
 * derived from the selected view — the physiotherapist's chosen orientation
 * is authoritative.
 */
export function calculatePelvicTilt(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; view: PelvicTiltView },
): PelvicTiltOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };
  // MediaPipe landmark identity is anatomical, regardless of view:
  //   23 = patient's LEFT hip, 24 = patient's RIGHT hip.
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  if (!isUsable(leftHip) || !isUsable(rightHip)) {
    return { available: false, reason: "landmarks_unreliable" };
  }

  const deltaX = rightHip.x - leftHip.x;
  const deltaY = rightHip.y - leftHip.y;
  // M6 — coincident hips would yield atan2(0, 0) = 0°, reported as a level
  // pelvis. Degenerate geometry must be unavailable, not normal.
  if (!isUsableSeparation(Math.sqrt(deltaX * deltaX + deltaY * deltaY))) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const rawAngleDegrees = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;


  let mag = Math.abs(rawAngleDegrees);
  if (mag > 90) mag = 180 - mag;
  const angleDegreesRounded = Math.round(mag * 10) / 10;

  // Screen y increases downward → smaller y is physically higher.
  let elevated: ElevatedPelvis;
  if (mag < PELVIC_TILT_LEVEL_TOLERANCE_DEG) {
    elevated = "level";
  } else if (leftHip.y < rightHip.y) {
    elevated = "left";
  } else if (rightHip.y < leftHip.y) {
    elevated = "right";
  } else {
    elevated = "level";
  }

  return {
    available: true,
    source: opts.source,
    view: opts.view,
    angleDegrees: mag,
    angleDegreesRounded,
    rawAngleDegrees,
    elevated,
    leftHip,
    rightHip,
    deltaX,
    deltaY,
    landmarkIndices: { a: 23, b: 24 },
  };
}

export function elevatedPelvisLabel(e: ElevatedPelvis): string {
  switch (e) {
    case "left":
      return "Left pelvis elevated";
    case "right":
      return "Right pelvis elevated";
    case "level":
    default:
      return "Pelvis approximately level";
  }
}

export function pelvicTiltUnavailableMessage(
  reason: PelvicTiltUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Pelvic Tilt is not applicable to this view.";
    case "no_landmarks":
      return "Run pose analysis to calculate Pelvic Tilt.";
    case "landmarks_unreliable":
    default:
      return "Pelvic Tilt could not be calculated because the pelvic landmarks were not sufficiently visible.";
  }
}

/** Rounded absolute difference in degrees, to one decimal place. */
export function absolutePelvicAngleDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}

export const PELVIC_TILT_REFERENCE_METHODS: {
  value: string;
  label: string;
}[] = [
  { value: "digital_inclinometer", label: "Digital inclinometer" },
  { value: "manual_photographic", label: "Manual photographic measurement" },
  { value: "validated_software", label: "Validated posture software" },
  { value: "posture_grid", label: "Posture grid / visual assessment" },
  { value: "expert_visual", label: "Expert visual assessment" },
  { value: "other", label: "Other" },
];
