// Head Tilt measurement utility (Phase 4D).
//
// Angle of the line between the two head reference points relative to
// horizontal, reported as an acute magnitude (0°..90°) with anatomical
// direction ("Head tilted left/right" / "Head approximately level").
//
// Primary method (Front + Back views):
//   • Left  Eye Centre  = mean of MediaPipe landmarks 1, 2, 3
//   • Right Eye Centre  = mean of MediaPipe landmarks 4, 5, 6
//
// Fallback method:
//   • Left  Ear         = landmark 7
//   • Right Ear         = landmark 8
//
// Rules:
//   • Eye-centre method requires ALL SIX eye landmarks to be usable.
//   • Ear-line method requires BOTH ear landmarks to be usable.
//   • Never combine one eye point with one ear point.
//   • MediaPipe landmark identity is anatomical (11/23 = LEFT, 12/24 = RIGHT,
//     1..3 = LEFT eye, 4..6 = RIGHT eye, 7 = LEFT ear, 8 = RIGHT ear) —
//     regardless of the selected view.
//
// All calculations run locally in the browser. No diagnostic wording,
// no severity thresholds.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";

/** Minimum landmark visibility required for a usable head point. */
export const HEAD_TILT_MIN_VISIBILITY = 0.6;

/** Angular tolerance (degrees) below which the head is reported "level". */
export const HEAD_TILT_LEVEL_TOLERANCE_DEG = 0.5;

export type LandmarkSource = "ai" | "expert";

/** View selected by the physiotherapist at upload time. */
export type HeadTiltView = "front" | "back";

export type HeadTiltDirection = "left" | "right" | "level";

export type HeadTiltMethod = "eye_centres" | "ear_line";

export type ReferencePoint = { x: number; y: number };

export type HeadTiltUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "landmarks_unreliable";
};

export type HeadTiltResult = {
  available: true;
  source: LandmarkSource;
  view: HeadTiltView;
  /** Which calculation method was actually used. */
  method: HeadTiltMethod;
  /** Acute angle magnitude in degrees, 0°..90°. */
  angleDegrees: number;
  /** Rounded to one decimal place for display. */
  angleDegreesRounded: number;
  /** Raw atan2 result in degrees (may be negative / >90°). */
  rawAngleDegrees: number;
  /** Anatomical direction of the head tilt. */
  direction: HeadTiltDirection;
  /** Anatomical LEFT reference point used in the calculation. */
  leftPoint: ReferencePoint;
  /** Anatomical RIGHT reference point used in the calculation. */
  rightPoint: ReferencePoint;
  deltaX: number;
  deltaY: number;
  /** Landmark indices contributing to the calculation. */
  landmarkIndices: number[];
  /** Visibility of every required landmark, in the same order as the indices. */
  landmarkVisibilities: number[];
};

export type HeadTiltOutcome = HeadTiltResult | HeadTiltUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, HEAD_TILT_MIN_VISIBILITY);
}

function average(points: PoseLandmark[]): ReferencePoint {
  const n = points.length;
  return {
    x: points.reduce((a, p) => a + p.x, 0) / n,
    y: points.reduce((a, p) => a + p.y, 0) / n,
  };
}

function visibilityOf(l: PoseLandmark | undefined): number {
  return l && typeof l.visibility === "number" ? l.visibility : 0;
}

/**
 * Compute Head Tilt for a Front or Back view.
 *
 * Method priority:
 *   1. Eye-centre method (landmarks 1..6 all usable)
 *   2. Ear-line fallback (landmarks 7 and 8 both usable)
 *   3. Measurement unavailable
 */
export function calculateHeadTilt(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; view: HeadTiltView },
): HeadTiltOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };

  const leftEye = [landmarks[1], landmarks[2], landmarks[3]];
  const rightEye = [landmarks[4], landmarks[5], landmarks[6]];
  const leftEar = landmarks[7];
  const rightEar = landmarks[8];

  // Back View: eye-centre landmarks are not anatomically meaningful — the
  // patient is facing away. Only the ear-line method is used.
  const allowEyes = opts.view !== "back";
  const eyesUsable =
    allowEyes && leftEye.every(isUsable) && rightEye.every(isUsable);
  const earsUsable = isUsable(leftEar) && isUsable(rightEar);

  let method: HeadTiltMethod;
  let leftPoint: ReferencePoint;
  let rightPoint: ReferencePoint;
  let indices: number[];
  let visibilities: number[];

  if (eyesUsable) {
    method = "eye_centres";
    leftPoint = average(leftEye as PoseLandmark[]);
    rightPoint = average(rightEye as PoseLandmark[]);
    indices = [1, 2, 3, 4, 5, 6];
    visibilities = [
      ...leftEye.map(visibilityOf),
      ...rightEye.map(visibilityOf),
    ];
  } else if (earsUsable) {
    method = "ear_line";
    leftPoint = { x: (leftEar as PoseLandmark).x, y: (leftEar as PoseLandmark).y };
    rightPoint = { x: (rightEar as PoseLandmark).x, y: (rightEar as PoseLandmark).y };
    indices = [7, 8];
    visibilities = [visibilityOf(leftEar), visibilityOf(rightEar)];
  } else {
    return { available: false, reason: "landmarks_unreliable" };
  }


  const deltaX = rightPoint.x - leftPoint.x;
  const deltaY = rightPoint.y - leftPoint.y;

  // M6 — if the two reference points collapse onto each other the angle is
  // arbitrary and would be reported as a level head. Reject the geometry.
  if (!isUsableSeparation(Math.sqrt(deltaX * deltaX + deltaY * deltaY))) {
    return { available: false, reason: "landmarks_unreliable" };
  }


  // Acute angle relative to horizontal, per spec formula, guaranteed 0°..90°.
  const angleDegrees =
    (Math.atan2(Math.abs(deltaY), Math.abs(deltaX)) * 180) / Math.PI;
  const angleDegreesRounded = Math.round(angleDegrees * 10) / 10;

  // Signed raw angle (informational — do NOT use for direction).
  const rawAngleDegrees = (Math.atan2(deltaY, deltaX) * 180) / Math.PI;

  // Direction is decided purely by which reference point sits lower in the
  // image. Browser y increases downward → larger y means "lower".
  let direction: HeadTiltDirection;
  if (angleDegrees < HEAD_TILT_LEVEL_TOLERANCE_DEG) {
    direction = "level";
  } else if (leftPoint.y > rightPoint.y) {
    direction = "left"; // anatomical LEFT side of head is lower
  } else if (rightPoint.y > leftPoint.y) {
    direction = "right";
  } else {
    direction = "level";
  }

  return {
    available: true,
    source: opts.source,
    view: opts.view,
    method,
    angleDegrees,
    angleDegreesRounded,
    rawAngleDegrees,
    direction,
    leftPoint,
    rightPoint,
    deltaX,
    deltaY,
    landmarkIndices: indices,
    landmarkVisibilities: visibilities,
  };
}

export function headTiltDirectionLabel(d: HeadTiltDirection): string {
  switch (d) {
    case "left":
      return "Head tilted left";
    case "right":
      return "Head tilted right";
    case "level":
    default:
      return "Head approximately level";
  }
}

export function headTiltMethodLabel(m: HeadTiltMethod): string {
  return m === "eye_centres" ? "Eye centres" : "Ear landmarks";
}

export function headTiltUnavailableMessage(
  reason: HeadTiltUnavailable["reason"],
  view?: HeadTiltView,
): string {
  switch (reason) {
    case "view_not_supported":
      return "Head Tilt is not applicable to this view.";
    case "no_landmarks":
      return "Run pose analysis to calculate Head Tilt.";
    case "landmarks_unreliable":
    default:
      return view === "back"
        ? "Head Tilt is unavailable for this back-view image."
        : "Head Tilt could not be calculated because the required head landmarks were not sufficiently visible.";
  }
}

/** Rounded absolute difference in degrees, to one decimal place. */
export function absoluteHeadTiltDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}

export const HEAD_TILT_REFERENCE_METHODS: {
  value: string;
  label: string;
}[] = [
  { value: "manual_photographic", label: "Manual photographic measurement" },
  { value: "validated_software", label: "Validated posture software" },
  { value: "expert_visual", label: "Expert visual assessment" },
  { value: "other", label: "Other" },
];
