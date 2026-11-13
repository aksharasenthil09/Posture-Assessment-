// Forward Head Alignment (Phase 5B).
//
// Sagittal-plane measurement of the ear's horizontal offset from the
// shoulder, normalised by torso length (shoulder → hip).
//
// Supported only for Left Side and Right Side views. Uses the anatomical
// landmarks visible on the selected side:
//   Left Side  : Ear=7  Shoulder=11 Hip=23
//   Right Side : Ear=8  Shoulder=12 Hip=24
//
// All calculations run locally. No severity thresholds.

import type { PoseLandmark } from "@/lib/poseLandmarker";
import { isLandmarkUsable, isUsableSeparation } from "./landmarkUsability";

export const FHA_MIN_VISIBILITY = 0.5;
/** Below this normalized magnitude the head is reported "approximately aligned". */
export const FHA_ALIGNED_TOLERANCE_PERCENT = 2;

export type LandmarkSource = "ai" | "expert";
export type ForwardHeadSide = "left" | "right";

export type ForwardHeadDirection = "anterior" | "aligned" | "posterior";

export type ForwardHeadAlignmentUnavailable = {
  available: false;
  reason:
    | "view_not_supported"
    | "no_landmarks"
    | "side_missing"
    | "landmarks_unreliable"
    | "hip_missing"
    | "torso_too_short";
};

export type ForwardHeadAlignmentResult = {
  available: true;
  source: LandmarkSource;
  side: ForwardHeadSide;
  ear: PoseLandmark;
  shoulder: PoseLandmark;
  hip: PoseLandmark;
  /** Signed horizontal offset in normalized image units (ear.x - shoulder.x). */
  horizontalOffset: number;
  /** Torso length in normalized image units (shoulder → hip). */
  torsoLength: number;
  /** Full-precision signed forward-head percentage (positive = anterior). */
  forwardHeadPercent: number;
  /** Absolute value rounded to one decimal for display. */
  displayedPercent: number;
  direction: ForwardHeadDirection;
  landmarkIndices: { ear: 7 | 8; shoulder: 11 | 12; hip: 23 | 24 };
};

export type ForwardHeadAlignmentOutcome =
  | ForwardHeadAlignmentResult
  | ForwardHeadAlignmentUnavailable;

// M7 — delegates to the one shared usability rule. Only the visibility
// threshold stays local, because it is clinically specific to this measurement.
function isUsable(l: PoseLandmark | undefined): l is PoseLandmark {
  return isLandmarkUsable(l, FHA_MIN_VISIBILITY);
}

/**
 * Anatomical direction from image-x offset and selected side.
 *
 * Left Side  : patient's front is toward image-LEFT (smaller x). Ear-x
 *              smaller than shoulder-x therefore means the ear is anterior.
 * Right Side : patient's front is toward image-RIGHT (larger x). Ear-x
 *              larger than shoulder-x therefore means the ear is anterior.
 */
function classify(
  side: ForwardHeadSide,
  offset: number,
  magnitudePercent: number,
): ForwardHeadDirection {
  if (magnitudePercent < FHA_ALIGNED_TOLERANCE_PERCENT) return "aligned";
  const anterior = side === "left" ? offset < 0 : offset > 0;
  return anterior ? "anterior" : "posterior";
}

export function calculateForwardHeadAlignment(
  landmarks: PoseLandmark[] | null,
  opts: { source: LandmarkSource; side: ForwardHeadSide | null },
): ForwardHeadAlignmentOutcome {
  if (!landmarks) return { available: false, reason: "no_landmarks" };
  if (!opts.side) return { available: false, reason: "side_missing" };
  const indices =
    opts.side === "left"
      ? ({ ear: 7 as const, shoulder: 11 as const, hip: 23 as const })
      : ({ ear: 8 as const, shoulder: 12 as const, hip: 24 as const });
  const ear = landmarks[indices.ear];
  const shoulder = landmarks[indices.shoulder];
  const hip = landmarks[indices.hip];
  if (!isUsable(hip)) {
    return { available: false, reason: "hip_missing" };
  }
  if (!isUsable(ear) || !isUsable(shoulder)) {
    return { available: false, reason: "landmarks_unreliable" };
  }
  const dx = shoulder.x - hip.x;
  const dy = shoulder.y - hip.y;
  const torsoLength = Math.sqrt(dx * dx + dy * dy);
  // M6 — same shared minimum separation used by every other measurement.
  if (!isUsableSeparation(torsoLength)) {
    return { available: false, reason: "torso_too_short" };
  }

  const horizontalOffset = ear.x - shoulder.x;
  const forwardHeadPercent = (horizontalOffset / torsoLength) * 100;
  const displayedPercent =
    Math.round(Math.abs(forwardHeadPercent) * 10) / 10;
  const direction = classify(opts.side, horizontalOffset, Math.abs(forwardHeadPercent));

  return {
    available: true,
    source: opts.source,
    side: opts.side,
    ear,
    shoulder,
    hip,
    horizontalOffset,
    torsoLength,
    forwardHeadPercent,
    displayedPercent,
    direction,
    landmarkIndices: indices,
  };
}

export function forwardHeadDirectionLabel(d: ForwardHeadDirection): string {
  switch (d) {
    case "anterior":
      return "Head positioned anterior to shoulder";
    case "posterior":
      return "Head positioned posterior to shoulder";
    case "aligned":
    default:
      return "Head approximately aligned";
  }
}

export function forwardHeadAlignmentUnavailableMessage(
  reason: ForwardHeadAlignmentUnavailable["reason"],
): string {
  switch (reason) {
    case "view_not_supported":
      return "Forward Head Alignment is only available for Left or Right Side views.";
    case "no_landmarks":
      return "Run pose analysis to calculate Forward Head Alignment.";
    case "side_missing":
      return "Select Left Side or Right Side to calculate Forward Head Alignment.";
    case "hip_missing":
      return "Forward Head Alignment cannot be calculated because the hip landmark is unavailable.";
    case "torso_too_short":
      return "Forward Head Alignment could not be calculated because the shoulder-to-hip distance is too short.";
    case "landmarks_unreliable":
    default:
      return "Forward Head Alignment could not be calculated because the ear or shoulder landmark on the selected side was not sufficiently visible.";
  }
}

export function absoluteForwardHeadDifference(a: number, b: number): number {
  return Math.round(Math.abs(a - b) * 10) / 10;
}
