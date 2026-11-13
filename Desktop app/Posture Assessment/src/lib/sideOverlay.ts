// Shared side-view overlay filtering.
//
// The Side View overlay must only render the landmarks and skeleton
// connections belonging to the side that the clinician selected for the
// photograph (state field: `views.side.side`, type `SideOption`). The side is
// never inferred from the image.
//
// Every side-view renderer (analysis preview, landmark review workspace,
// results page, PDF annotated image) imports these helpers so the filtering
// logic exists in exactly one place.

import type { SideOption } from "@/lib/case-store";

/** MediaPipe Pose indices rendered for each selected side. */
export const SIDE_LANDMARK_INDICES: Record<SideOption, number[]> = {
  left: [7, 11, 13, 15, 23, 25, 27, 29, 31],
  right: [8, 12, 14, 16, 24, 26, 28, 30, 32],
};

/** Skeleton connections rendered for each selected side. */
export const SIDE_CONNECTIONS: Record<SideOption, [number, number][]> = {
  left: [
    [7, 11], [11, 13], [13, 15],
    [11, 23], [23, 25], [25, 27], [27, 29], [29, 31],
  ],
  right: [
    [8, 12], [12, 14], [14, 16],
    [12, 24], [24, 26], [26, 28], [28, 30], [30, 32],
  ],
};

/** Text labels drawn for each selected side (ear / shoulder / hip only). */
export const SIDE_LABELS: Record<SideOption, Record<number, string>> = {
  left: { 7: "LE", 11: "LS", 23: "LH" },
  right: { 8: "RE", 12: "RS", 24: "RH" },
};

export const SIDE_NOT_SELECTED_MESSAGE =
  "Select Left Side or Right Side to display the correct landmarks.";

export function sideLandmarkSet(side: SideOption | null): Set<number> | null {
  if (!side) return null;
  return new Set(SIDE_LANDMARK_INDICES[side]);
}

export function sideConnections(side: SideOption | null): [number, number][] {
  if (!side) return [];
  return SIDE_CONNECTIONS[side];
}

/**
 * True when a landmark index must be hidden for the given side-view selection.
 * Returns false for any non side-view context (never affects Front/Back).
 */
export function isHiddenForSide(index: number, side: SideOption | null): boolean {
  const allowed = sideLandmarkSet(side);
  if (!allowed) return true;
  return !allowed.has(index);
}

/**
 * Presentation-only: MediaPipe indices for the clinically important landmarks
 * that are drawn in red. Front/back = eye centres, shoulders, hips. Side view =
 * the selected side's ear, shoulder and hip (the labelled points).
 */
export const CLINICAL_HIGHLIGHT_COLOR = "#DC2626";

export const FRONT_HIGHLIGHT_INDICES = [2, 5, 11, 12, 23, 24];

export function highlightLandmarkSet(
  sideView: boolean,
  side: SideOption | null,
): Set<number> {
  if (!sideView) return new Set(FRONT_HIGHLIGHT_INDICES);
  if (!side) return new Set();
  return new Set(Object.keys(SIDE_LABELS[side]).map(Number));
}
