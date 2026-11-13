// Shoulder–Pelvis Alignment measurement utility.
//
// Reports the absolute angular difference between the shoulder line
// (landmarks 11 & 12) and the pelvic line (landmarks 23 & 24) for
// Front and Back views. This measurement REUSES the existing Shoulder
// Tilt and Pelvic Tilt calculations — do not duplicate their logic.
//
// No diagnostic wording, no severity thresholds. All calculations run
// locally in the browser.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import {
  calculateShoulderTilt,
  type ShoulderTiltResult,
} from "./shoulderTilt";
import {
  calculatePelvicTilt,
  type PelvicTiltResult,
} from "./pelvicTilt";

export type LandmarkSource = "ai" | "expert";
export type ShoulderPelvisView = "front" | "back";

export type ShoulderPelvisAlignmentUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "shoulder_unavailable"
    | "pelvic_unavailable";
};

export type ShoulderPelvisAlignmentResult = {
  available: true;
  source: LandmarkSource;
  view: ShoulderPelvisView;
  /** Reused shoulder tilt outcome (already validated). */
  shoulder: ShoulderTiltResult;
  /** Reused pelvic tilt outcome (already validated). */
  pelvic: PelvicTiltResult;
  /** Shoulder tilt magnitude in degrees (0..90). */
  shoulderAngleDegrees: number;
  /** Pelvic tilt magnitude in degrees (0..90). */
  pelvicAngleDegrees: number;
  /** Absolute difference (Shoulder − Pelvic) in degrees. */
  differenceDegrees: number;
  /** Rounded to one decimal place for display. */
  differenceRounded: number;
};

export type ShoulderPelvisAlignmentOutcome =
  | ShoulderPelvisAlignmentResult
  | ShoulderPelvisAlignmentUnavailable;

/**
 * Compute Shoulder–Pelvis Alignment for a Front or Back view.
 * Reuses the existing Shoulder Tilt and Pelvic Tilt utilities.
 */
export function calculateShoulderPelvisAlignment(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; view: ShoulderPelvisView },
): ShoulderPelvisAlignmentOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };

  const shoulder = calculateShoulderTilt(landmarks, opts);
  if (!shoulder.available) {
    return { available: false, reason: "shoulder_unavailable" };
  }
  const pelvic = calculatePelvicTilt(landmarks, opts);
  if (!pelvic.available) {
    return { available: false, reason: "pelvic_unavailable" };
  }

  const shoulderAngleDegrees = shoulder.angleDegrees;
  const pelvicAngleDegrees = pelvic.angleDegrees;
  const differenceDegrees = Math.abs(shoulderAngleDegrees - pelvicAngleDegrees);
  const differenceRounded = Math.round(differenceDegrees * 10) / 10;

  return {
    available: true,
    source: opts.source,
    view: opts.view,
    shoulder,
    pelvic,
    shoulderAngleDegrees,
    pelvicAngleDegrees,
    differenceDegrees,
    differenceRounded,
  };
}

export function shoulderPelvisAlignmentUnavailableMessage(
  reason: ShoulderPelvisAlignmentUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Shoulder–Pelvis Alignment is not applicable to this view.";
    case "no_landmarks":
      return "Run pose analysis to calculate Shoulder–Pelvis Alignment.";
    case "shoulder_unavailable":
      return "Shoulder–Pelvis Alignment could not be calculated because the shoulder landmarks were not sufficiently visible.";
    case "pelvic_unavailable":
    default:
      return "Shoulder–Pelvis Alignment could not be calculated because the pelvic landmarks were not sufficiently visible.";
  }
}

/** Rounded absolute difference between two alignment values. */
export function absoluteShoulderPelvisDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}

export const SHOULDER_PELVIS_REFERENCE_METHODS: {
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

