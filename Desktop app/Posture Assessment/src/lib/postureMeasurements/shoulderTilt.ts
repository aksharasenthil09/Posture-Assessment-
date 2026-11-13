// Shoulder Tilt measurement utility.
//
// Uses MediaPipe Pose landmarks 11 and 12 (the two shoulders). The physio
// selects the view (Front / Back / Left Side / Right Side) when uploading,
// and that selection is treated as the authoritative image orientation.
// Anatomical left / right is derived from:
//   • image-x position of each shoulder landmark, and
//   • the selected view (which patient side is toward / away from camera).
//
// All directional results are reported from the patient's anatomical
// perspective. No orientation-confirmation checkbox is required.
//
// All calculations run locally in the browser. No diagnostic wording,
// no severity thresholds.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";

/** Minimum landmark visibility required for a usable shoulder point. */
export const SHOULDER_TILT_MIN_VISIBILITY = 0.6;

/** Angular tolerance (degrees) below which shoulders are reported "level". */
export const SHOULDER_TILT_LEVEL_TOLERANCE_DEG = 0.5;

export type LandmarkSource = "ai" | "expert";

/** View selected by the physiotherapist at upload time. */
export type ShoulderTiltView = "front" | "back";

export type ElevatedShoulder = "left" | "right" | "level";

export type ShoulderTiltUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "landmarks_unreliable";
};

export type ShoulderTiltResult = {
  available: true;
  source: LandmarkSource;
  view: ShoulderTiltView;
  /** Acute angle magnitude in degrees, 0°..90°. */
  angleDegrees: number;
  /** Rounded to one decimal place for display. */
  angleDegreesRounded: number;
  /** Raw atan2 result in degrees (may be negative / >90°). */
  rawAngleDegrees: number;
  /** Anatomical side of the elevated shoulder. */
  elevated: ElevatedShoulder;
  /** Anatomical left shoulder landmark (mapped from image x + view). */
  leftShoulder: PoseLandmark;
  /** Anatomical right shoulder landmark (mapped from image x + view). */
  rightShoulder: PoseLandmark;
  deltaX: number;
  deltaY: number;
  landmarkIndices: { a: 11; b: 12 };
};

export type ShoulderTiltOutcome = ShoulderTiltResult | ShoulderTiltUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, SHOULDER_TILT_MIN_VISIBILITY);
}

/**
 * Compute Shoulder Tilt for a Front or Back view.
 * Anatomical direction is derived from the selected view — no orientation
 * confirmation is required.
 */
export function calculateShoulderTilt(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; view: ShoulderTiltView },
): ShoulderTiltOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };
  // MediaPipe landmark identity is anatomical, regardless of view:
  //   11 = patient's LEFT shoulder, 12 = patient's RIGHT shoulder.
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  if (!isUsable(leftShoulder) || !isUsable(rightShoulder)) {
    return { available: false, reason: "landmarks_unreliable" };
  }

  const deltaX = rightShoulder.x - leftShoulder.x;
  const deltaY = rightShoulder.y - leftShoulder.y;
  // M6 — coincident shoulders make atan2 return 0°, which would be reported as
  // a perfectly level shoulder line. Require a real separation first.
  if (!isUsableSeparation(Math.sqrt(deltaX * deltaX + deltaY * deltaY))) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const rawAngleDegrees = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;


  // Acute angle relative to horizontal, 0°..90°.
  let mag = Math.abs(rawAngleDegrees);
  if (mag > 90) mag = 180 - mag;
  const angleDegreesRounded = Math.round(mag * 10) / 10;

  // Screen y increases downward → smaller y is physically higher.
  let elevated: ElevatedShoulder;
  if (mag < SHOULDER_TILT_LEVEL_TOLERANCE_DEG) {
    elevated = "level";
  } else if (leftShoulder.y < rightShoulder.y) {
    elevated = "left";
  } else if (rightShoulder.y < leftShoulder.y) {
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
    leftShoulder,
    rightShoulder,
    deltaX,
    deltaY,
    landmarkIndices: { a: 11, b: 12 },
  };
}

export function elevatedShoulderLabel(e: ElevatedShoulder): string {
  switch (e) {
    case "left":
      return "Left shoulder elevated";
    case "right":
      return "Right shoulder elevated";
    case "level":
    default:
      return "Shoulders approximately level";
  }
}

export function shoulderTiltUnavailableMessage(
  reason: ShoulderTiltUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Shoulder Tilt is not applicable to this view.";
    case "no_landmarks":
      return "Run pose analysis to calculate Shoulder Tilt.";
    case "landmarks_unreliable":
    default:
      return "Shoulder Tilt could not be calculated because one or both shoulder landmarks were not sufficiently visible.";
  }
}

/** Rounded absolute difference in degrees, to one decimal place. */
export function absoluteAngleDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}

export const SHOULDER_TILT_REFERENCE_METHODS: {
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
