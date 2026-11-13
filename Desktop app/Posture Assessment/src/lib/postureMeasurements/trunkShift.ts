// Trunk Shift measurement utility (Phase 4C).
//
// Horizontal displacement of the shoulder midpoint relative to the pelvic
// midpoint, expressed as a percentage of shoulder width. Available for
// Front and Back views only. Anatomical direction is derived from the
// selected view — the physiotherapist's chosen orientation is authoritative.
//
// All calculations run locally in the browser. No diagnostic wording,
// no severity thresholds. Photographs have no physical calibration, so the
// result is reported as a relative percentage — never in millimetres.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";
import { mapHorizontalShiftToAnatomicalDirection } from "./anatomicalDirection";

/** Minimum landmark visibility required for a usable point. */
export const TRUNK_SHIFT_MIN_VISIBILITY = 0.6;

/**
 * Percentage-of-shoulder-width tolerance below which the trunk is reported
 * "approximately centred". Configurable per the specification.
 */
export const TRUNK_SHIFT_CENTRED_TOLERANCE_PERCENT = 1.5;

export type LandmarkSource = "ai" | "expert";

/** View selected by the physiotherapist at upload time. */
export type TrunkShiftView = "front" | "back";

export type TrunkShiftDirection = "left" | "right" | "centred";

export type TrunkShiftUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "landmarks_unreliable";
};

export type Point2D = { x: number; y: number };

export type TrunkShiftResult = {
  available: true;
  source: LandmarkSource;
  view: TrunkShiftView;
  /** Midpoint of the two shoulder landmarks (normalised 0..1). */
  shoulderMid: Point2D;
  /** Midpoint of the two hip landmarks (normalised 0..1). */
  pelvisMid: Point2D;
  /** Absolute image-x distance between shoulders (normalised 0..1). */
  shoulderWidth: number;
  /** Signed horizontal displacement in normalised image units. */
  rawShift: number;
  /** Unrounded shift as a percentage of shoulder width (absolute). */
  shiftPercent: number;
  /** Rounded to one decimal place for display. */
  shiftPercentRounded: number;
  /** Anatomical direction of the trunk displacement. */
  direction: TrunkShiftDirection;
  leftShoulder: PoseLandmark;
  rightShoulder: PoseLandmark;
  leftHip: PoseLandmark;
  rightHip: PoseLandmark;
  landmarkIndices: { ls: 11; rs: 12; lh: 23; rh: 24 };
};

export type TrunkShiftOutcome = TrunkShiftResult | TrunkShiftUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, TRUNK_SHIFT_MIN_VISIBILITY);
}

/**
 * Compute Trunk Shift for a Front or Back view. Anatomical direction is
 * derived from the selected view.
 */
export function calculateTrunkShift(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; view: TrunkShiftView },
): TrunkShiftOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };
  // MediaPipe landmark identity is anatomical, regardless of view:
  //   11 = patient LEFT shoulder,  12 = patient RIGHT shoulder,
  //   23 = patient LEFT hip,       24 = patient RIGHT hip.
  const leftShoulder = landmarks[11];
  const rightShoulder = landmarks[12];
  const leftHip = landmarks[23];
  const rightHip = landmarks[24];
  if (
    !isUsable(leftShoulder) ||
    !isUsable(rightShoulder) ||
    !isUsable(leftHip) ||
    !isUsable(rightHip)
  ) {
    return { available: false, reason: "landmarks_unreliable" };
  }

  const shoulderMid: Point2D = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
  };
  const pelvisMid: Point2D = {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2,
  };

  const rawShift = shoulderMid.x - pelvisMid.x;
  const shoulderWidth = Math.abs(rightShoulder.x - leftShoulder.x);
  // M6 — shoulder width is the normalisation denominator. If the two shoulder
  // points are effectively coincident the ratio is meaningless: previously it
  // silently produced 0% ("perfectly centred"). Report it as unreliable.
  if (!isUsableSeparation(shoulderWidth)) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const shiftPercent = (Math.abs(rawShift) / shoulderWidth) * 100;

  const shiftPercentRounded = Math.round(shiftPercent * 10) / 10;

  // Anatomical direction — derived from rawShift + selected view via the
  // shared anatomical-direction utility. Tolerance is expressed in the same
  // normalised units as rawShift (shoulderWidth × tolerance%).
  const toleranceRaw =
    (TRUNK_SHIFT_CENTRED_TOLERANCE_PERCENT / 100) * shoulderWidth;
  const direction: TrunkShiftDirection =
    mapHorizontalShiftToAnatomicalDirection(rawShift, opts.view, toleranceRaw);

  return {
    available: true,
    source: opts.source,
    view: opts.view,
    shoulderMid,
    pelvisMid,
    shoulderWidth,
    rawShift,
    shiftPercent,
    shiftPercentRounded,
    direction,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    landmarkIndices: { ls: 11, rs: 12, lh: 23, rh: 24 },
  };
}

export function trunkShiftDirectionLabel(d: TrunkShiftDirection): string {
  switch (d) {
    case "left":
      return "Trunk shifted left";
    case "right":
      return "Trunk shifted right";
    case "centred":
    default:
      return "Trunk centred";
  }
}

export function trunkShiftUnavailableMessage(
  reason: TrunkShiftUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Trunk Shift is not applicable to this view.";
    case "no_landmarks":
      return "Run pose analysis to calculate Trunk Shift.";
    case "landmarks_unreliable":
    default:
      return "Trunk Shift could not be calculated because one or more required landmarks were not sufficiently visible.";
  }
}

/** Rounded absolute difference in percentage points, to one decimal place. */
export function absoluteTrunkShiftDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}

export const TRUNK_SHIFT_REFERENCE_UNITS: { value: string; label: string }[] = [
  { value: "percent", label: "Percentage of shoulder width" },
  { value: "normalized", label: "Normalized image distance" },
  { value: "other", label: "Other" },
];

export const TRUNK_SHIFT_REFERENCE_METHODS: {
  value: string;
  label: string;
}[] = [
  { value: "manual_photographic", label: "Manual photographic measurement" },
  { value: "validated_software", label: "Validated posture software" },
  { value: "posture_grid", label: "Posture grid" },
  { value: "expert_visual", label: "Expert visual assessment" },
  { value: "other", label: "Other" },
];
