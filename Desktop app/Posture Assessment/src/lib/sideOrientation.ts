// Automatic side-view orientation consistency check.
//
// The clinician selects which way the subject is facing ("Facing Left" /
// "Facing Right"). This module independently estimates the facing direction
// from the detected head landmarks in normalised IMAGE space, so an obvious
// mismatch can be surfaced before any side-view measurement is produced.
//
// It never changes the selection by itself and never touches the measurement
// formulas or MediaPipe detection.

import type { SideOption } from "@/lib/case-store";
import type { PoseLandmark } from "@/lib/poseLandmarker";

export type FacingDirection = "facing_left" | "facing_right" | "uncertain";
export type FacingConfidence = "high" | "medium" | "low";

export type FacingInference = {
  direction: FacingDirection;
  confidence: FacingConfidence;
  /** Signed nose → head-centre separation in normalised image x (−ve = nose left). */
  noseToEar: number;
  /** Signed eye → head-centre separation, used as an agreement check. */
  eyeToEar: number;
  /** True when the nose cue and the eye cue point the same way. */
  agreement: boolean;
  noseVisibility: number;
  earVisibility: number;
  /** Plain-language explanation for the developer panel. */
  reason: string;
};

/** Result of a check performed against a specific clinician selection. */
export type SideOrientationCheck = FacingInference & {
  /** Selection at the moment the check ran. */
  selectedAtCheck: SideOption | null;
  checkedAt: string;
  /** Set only when the clinician explicitly kept a mismatched selection. */
  manuallyConfirmed: boolean;
  confirmedAt: string | null;
};

/* ---------------------------------------------------------------- */
/* Labels                                                            */
/* ---------------------------------------------------------------- */

/** Displayed label for a stored side value (stored values are unchanged). */
export const facingLabels: Record<SideOption, string> = {
  left: "Facing Left",
  right: "Facing Right",
};

export function facingLabel(side: SideOption | null): string {
  return side ? facingLabels[side] : "Orientation Not Selected";
}

export const facingDirectionLabels: Record<FacingDirection, string> = {
  facing_left: "Facing Left",
  facing_right: "Facing Right",
  uncertain: "Uncertain",
};

export const UNCERTAIN_MESSAGE =
  "Side orientation could not be confirmed automatically. Please verify the selected direction.";

/** Maps an inferred direction to the stored side value it corresponds to. */
export function directionToSide(direction: FacingDirection): SideOption | null {
  if (direction === "facing_left") return "left";
  if (direction === "facing_right") return "right";
  return null;
}

export function sideToDirection(side: SideOption): FacingDirection {
  return side === "left" ? "facing_left" : "facing_right";
}

/* ---------------------------------------------------------------- */
/* Inference                                                         */
/* ---------------------------------------------------------------- */

const NOSE = 0;
const LEFT_EYE = 2;
const RIGHT_EYE = 5;
const LEFT_EAR = 7;
const RIGHT_EAR = 8;

// Thresholds in normalised image-space x units.
const CLEAR_SEPARATION = 0.035;
const MIN_SEPARATION = 0.02;
const MIN_VISIBILITY = 0.5;
const GOOD_VISIBILITY = 0.65;

function vis(l: PoseLandmark | undefined): number {
  if (!l) return 0;
  return typeof l.visibility === "number" ? l.visibility : 0;
}

function pick(
  landmarks: PoseLandmark[],
  a: number,
  b: number,
): { point: PoseLandmark | undefined; visibility: number } {
  const la = landmarks[a];
  const lb = landmarks[b];
  const va = vis(la);
  const vb = vis(lb);
  return va >= vb ? { point: la, visibility: va } : { point: lb, visibility: vb };
}

const UNCERTAIN = (reason: string): FacingInference => ({
  direction: "uncertain",
  confidence: "low",
  noseToEar: 0,
  eyeToEar: 0,
  agreement: false,
  noseVisibility: 0,
  earVisibility: 0,
  reason,
});

/**
 * Estimate the direction the subject's face points within the image using the
 * horizontal (x) coordinates of the nose, the visible ear (head centre proxy)
 * and the visible eye. Anatomical landmark naming is deliberately ignored —
 * only image-space geometry is used.
 */
export function inferFacingDirection(
  landmarks: PoseLandmark[] | null | undefined,
): FacingInference {
  if (!landmarks || landmarks.length === 0) {
    return UNCERTAIN("No landmarks were available for the orientation check.");
  }

  const nose = landmarks[NOSE];
  const noseVis = vis(nose);
  const ear = pick(landmarks, LEFT_EAR, RIGHT_EAR);
  const eye = pick(landmarks, LEFT_EYE, RIGHT_EYE);

  if (!nose || noseVis < MIN_VISIBILITY) {
    return UNCERTAIN("The nose landmark was not detected with enough confidence.");
  }
  if (!ear.point || ear.visibility < MIN_VISIBILITY) {
    return UNCERTAIN("No ear landmark was detected with enough confidence.");
  }

  // Negative = nose sits to the LEFT of the head centre in the image.
  const noseToEar = nose.x - ear.point.x;
  const eyeToEar =
    eye.point && eye.visibility >= MIN_VISIBILITY ? eye.point.x - ear.point.x : 0;

  const magnitude = Math.abs(noseToEar);
  if (magnitude < MIN_SEPARATION) {
    return {
      ...UNCERTAIN(
        "The nose and ear are almost vertically aligned, so the facing direction is unclear.",
      ),
      noseToEar,
      eyeToEar,
      noseVisibility: noseVis,
      earVisibility: ear.visibility,
    };
  }

  const agreement =
    eyeToEar !== 0 && Math.sign(eyeToEar) === Math.sign(noseToEar);
  const direction: FacingDirection = noseToEar < 0 ? "facing_left" : "facing_right";

  const visibilityGood =
    noseVis >= GOOD_VISIBILITY && ear.visibility >= GOOD_VISIBILITY;

  let confidence: FacingConfidence;
  if (magnitude >= CLEAR_SEPARATION && visibilityGood && agreement) {
    confidence = "high";
  } else if (magnitude >= CLEAR_SEPARATION && (visibilityGood || agreement)) {
    confidence = "medium";
  } else {
    // Weak separation, poor visibility, or head landmarks disagreeing.
    return {
      direction: "uncertain",
      confidence: "low",
      noseToEar,
      eyeToEar,
      agreement,
      noseVisibility: noseVis,
      earVisibility: ear.visibility,
      reason:
        "The head landmarks did not agree strongly enough to confirm a facing direction.",
    };
  }

  return {
    direction,
    confidence,
    noseToEar,
    eyeToEar,
    agreement,
    noseVisibility: noseVis,
    earVisibility: ear.visibility,
    reason: `The nose sits ${(magnitude * 100).toFixed(1)}% of the image width to the ${
      noseToEar < 0 ? "left" : "right"
    } of the visible ear.`,
  };
}

/** Builds a check record for a freshly analysed side-view image. */
export function buildOrientationCheck(
  landmarks: PoseLandmark[] | null | undefined,
  selected: SideOption | null,
): SideOrientationCheck {
  return {
    ...inferFacingDirection(landmarks),
    selectedAtCheck: selected,
    checkedAt: new Date().toISOString(),
    manuallyConfirmed: false,
    confirmedAt: null,
  };
}

/* ---------------------------------------------------------------- */
/* Mismatch handling                                                 */
/* ---------------------------------------------------------------- */

export function isOrientationMismatch(
  check: SideOrientationCheck | null,
  selected: SideOption | null,
): boolean {
  if (!check || check.direction === "uncertain" || !selected) return false;
  return directionToSide(check.direction) !== selected;
}

/**
 * True while a clear mismatch is unresolved. Side-view analysis, measurement
 * display and results are paused until the clinician responds.
 */
export function isSideAnalysisBlocked(
  check: SideOrientationCheck | null,
  selected: SideOption | null,
): boolean {
  return isOrientationMismatch(check, selected) && !check!.manuallyConfirmed;
}

export const MISMATCH_HEADING = "Orientation mismatch detected";

export function mismatchMessage(
  check: SideOrientationCheck,
  selected: SideOption,
): string {
  const appears = check.direction === "facing_left" ? "facing left" : "facing right";
  const detected = check.direction === "facing_left" ? facingLabels.left : facingLabels.right;
  return `The subject appears to be ${appears}, but ${facingLabels[selected]} is selected. Select ${detected} to continue, or confirm that you want to keep the current selection.`;
}

export const PAUSED_MESSAGE =
  "Confirm the subject\u2019s facing direction before Side View measurements are calculated.";
