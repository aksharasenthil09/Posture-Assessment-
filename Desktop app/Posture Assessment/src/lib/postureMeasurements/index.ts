// Shared measurement selector.
//
// Both the Landmark Review workspace and the Results Preview MUST render
// measurement values through this single function so their displays cannot
// diverge. Unsaved draft edits are intentionally ignored — the main
// assessment summary only reflects committed AI or Expert-saved landmarks.

import type { CaseState, ViewKey } from "@/lib/case-store";
import {
  calculateShoulderTilt,
  type ShoulderTiltOutcome,
} from "./shoulderTilt";
import {
  calculatePelvicTilt,
  type PelvicTiltOutcome,
} from "./pelvicTilt";
import {
  calculateTrunkShift,
  type TrunkShiftOutcome,
} from "./trunkShift";
import {
  calculateHeadTilt,
  type HeadTiltOutcome,
} from "./headTilt";
import {
  calculateShoulderPelvisAlignment,
  type ShoulderPelvisAlignmentOutcome,
} from "./shoulderPelvisAlignment";
import {
  calculateForwardHeadAlignment,
  type ForwardHeadAlignmentOutcome,
} from "./forwardHeadAlignment";
import {
  calculateTorsoInclination,
  type TorsoInclinationOutcome,
} from "./torsoInclination";

export type MeasurementPair<T> = {
  ai: T;
  expert: T | null;
};

export type ViewMeasurements = {
  headTilt: MeasurementPair<HeadTiltOutcome> | null;
  shoulderTilt: MeasurementPair<ShoulderTiltOutcome> | null;
  pelvicTilt: MeasurementPair<PelvicTiltOutcome> | null;
  trunkShift: MeasurementPair<TrunkShiftOutcome> | null;
  shoulderPelvisAlignment: MeasurementPair<ShoulderPelvisAlignmentOutcome> | null;
  forwardHeadAlignment: MeasurementPair<ForwardHeadAlignmentOutcome> | null;
  torsoInclination: MeasurementPair<TorsoInclinationOutcome> | null;
};



/**
 * Compute every measurement for a given view using the current committed
 * state (AI landmarks and, if present, saved Expert-corrected landmarks).
 * Draft/unsaved edits are deliberately ignored.
 *
 * Any measurement that has not been implemented yet is returned as `null`;
 * consumers must render "Not yet calculated" for those.
 */
export function getViewMeasurements(
  state: CaseState,
  viewKey: ViewKey,
): ViewMeasurements {
  const shoulderTilt = computeShoulderTiltPair(state, viewKey);
  const pelvicTilt = computePelvicTiltPair(state, viewKey);
  const trunkShift = computeTrunkShiftPair(state, viewKey);
  const headTilt = computeHeadTiltPair(state, viewKey);
  const shoulderPelvisAlignment = computeShoulderPelvisAlignmentPair(state, viewKey);
  const forwardHeadAlignment = computeForwardHeadAlignmentPair(state, viewKey);
  const torsoInclination = computeTorsoInclinationPair(state, viewKey);
  return {
    headTilt,
    shoulderTilt,
    pelvicTilt,
    trunkShift,
    shoulderPelvisAlignment,
    forwardHeadAlignment,
    torsoInclination,
  };
}



function committedLandmarks(state: CaseState, viewKey: ViewKey) {
  const landmarksOutcome = state.landmarks[viewKey];
  const aiLandmarks =
    landmarksOutcome && landmarksOutcome.status === "success"
      ? landmarksOutcome.landmarks
      : null;
  const savedExpert = state.expertEdits[viewKey].saved;
  return { aiLandmarks, savedExpert };
}

function computeShoulderTiltPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<ShoulderTiltOutcome> | null {
  if (viewKey !== "front" && viewKey !== "back") return null;
  const view: "front" | "back" = viewKey;
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateShoulderTilt(aiLandmarks, { source: "ai", view });
  const expert = savedExpert
    ? calculateShoulderTilt(savedExpert, { source: "expert", view })
    : null;
  return { ai, expert };
}

function computePelvicTiltPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<PelvicTiltOutcome> | null {
  if (viewKey !== "front" && viewKey !== "back") return null;
  const view: "front" | "back" = viewKey;
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculatePelvicTilt(aiLandmarks, { source: "ai", view });
  const expert = savedExpert
    ? calculatePelvicTilt(savedExpert, { source: "expert", view })
    : null;
  return { ai, expert };
}

function computeTrunkShiftPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<TrunkShiftOutcome> | null {
  if (viewKey !== "front" && viewKey !== "back") return null;
  const view: "front" | "back" = viewKey;
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateTrunkShift(aiLandmarks, { source: "ai", view });
  const expert = savedExpert
    ? calculateTrunkShift(savedExpert, { source: "expert", view })
    : null;
  return { ai, expert };
}

function computeHeadTiltPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<HeadTiltOutcome> | null {
  if (viewKey !== "front" && viewKey !== "back") return null;
  const view: "front" | "back" = viewKey;
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateHeadTilt(aiLandmarks, { source: "ai", view });
  const expert = savedExpert
    ? calculateHeadTilt(savedExpert, { source: "expert", view })
    : null;
  return { ai, expert };
}

function computeShoulderPelvisAlignmentPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<ShoulderPelvisAlignmentOutcome> | null {
  if (viewKey !== "front" && viewKey !== "back") return null;
  const view: "front" | "back" = viewKey;
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateShoulderPelvisAlignment(aiLandmarks, { source: "ai", view });
  const expert = savedExpert
    ? calculateShoulderPelvisAlignment(savedExpert, { source: "expert", view })
    : null;
  return { ai, expert };
}

function computeForwardHeadAlignmentPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<ForwardHeadAlignmentOutcome> | null {
  if (viewKey !== "side") return null;
  const side = state.views.side.side; // "left" | "right" | null
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateForwardHeadAlignment(aiLandmarks, { source: "ai", side });
  const expert = savedExpert
    ? calculateForwardHeadAlignment(savedExpert, { source: "expert", side })
    : null;
  return { ai, expert };
}

function computeTorsoInclinationPair(
  state: CaseState,
  viewKey: ViewKey,
): MeasurementPair<TorsoInclinationOutcome> | null {
  if (viewKey !== "side") return null;
  const side = state.views.side.side; // "left" | "right" | null
  const { aiLandmarks, savedExpert } = committedLandmarks(state, viewKey);
  const ai = calculateTorsoInclination(aiLandmarks, { source: "ai", side });
  const expert = savedExpert
    ? calculateTorsoInclination(savedExpert, { source: "expert", side })
    : null;
  return { ai, expert };
}
