// M7 — one shared definition of a usable, in-frame landmark.
//
// Before this module every measurement file carried its own private
// `isUsable()` that required strict `0 <= x <= 1`, while the region/in-frame
// check in poseLandmarker.ts accepted a small margin outside the frame. A
// landmark sitting fractionally outside the image could therefore be reported
// as "Available" in the review UI while every measurement rejected it as
// unreliable. The tolerance below is now the single source of truth for both.
//
// Visibility thresholds are deliberately NOT unified: they are clinically
// chosen per measurement (Front View 0.6, Side View 0.5) and are passed in.

import type { PoseLandmark } from "@/lib/poseLandmarker";

/**
 * Coordinate slack, in normalised image units, applied to every frame-boundary
 * test in the application. A landmark within this distance of the image edge
 * is treated as in-frame; anything further outside is unusable.
 *
 * 0.02 is the tolerance already established by the region assessment in
 * poseLandmarker.ts, so adopting it here changes no existing UI verdict.
 */
export const LANDMARK_FRAME_TOLERANCE = 0.02;

/** Numeric guard: rejects NaN, Infinity and non-numbers. */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** True when the point lies inside the frame, within the shared tolerance. */
export function isLandmarkInFrame(l: Pick<PoseLandmark, "x" | "y">): boolean {
  const t = LANDMARK_FRAME_TOLERANCE;
  return (
    isFiniteNumber(l.x) &&
    isFiniteNumber(l.y) &&
    l.x >= -t &&
    l.x <= 1 + t &&
    l.y >= -t &&
    l.y <= 1 + t
  );
}

/**
 * The single usability predicate used by every measurement module and by the
 * review-status region check.
 *
 * A landmark is usable when it exists, has finite coordinates, lies inside the
 * shared frame tolerance, and meets the caller's visibility minimum.
 */
export function isLandmarkUsable(
  l: PoseLandmark | undefined | null,
  minVisibility: number,
): l is PoseLandmark {
  if (!l) return false;
  if (!isLandmarkInFrame(l)) return false;
  const v = typeof l.visibility === "number" ? l.visibility : 0;
  return v >= minVisibility;
}

/* ------------------------------------------------------------------ */
/* M6 — degenerate geometry                                            */
/* ------------------------------------------------------------------ */

/**
 * Smallest separation, in normalised image units, that a distance or width may
 * have before the geometry is considered degenerate. Below this the landmarks
 * are effectively coincident and any derived ratio or angle is meaningless —
 * it must be reported unavailable rather than as a clinically normal zero.
 *
 * This is the same minimum already used by the Forward Head Alignment
 * torso-length guard, kept in one place so all modules agree.
 */
export const MIN_LANDMARK_SEPARATION = 0.02;

/** True when a computed width/length is finite and above the shared minimum. */
export function isUsableSeparation(value: number): boolean {
  return isFiniteNumber(value) && value >= MIN_LANDMARK_SEPARATION;
}

/** Euclidean distance between two normalised points. */
export function distanceBetween(
  a: Pick<PoseLandmark, "x" | "y">,
  b: Pick<PoseLandmark, "x" | "y">,
): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Shared copy for a measurement rejected because the geometry is degenerate. */
export const DEGENERATE_GEOMETRY_MESSAGE =
  "Measurement unavailable — landmarks are unreliable.";
