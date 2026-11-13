// Shared anatomical direction utility.
//
// All left/right posture wording MUST describe the patient's anatomical
// perspective. Never viewer / image / screen perspective.
//
// Front View : image-left  = patient's RIGHT, image-right = patient's LEFT.
// Back View  : image-left  = patient's LEFT , image-right = patient's RIGHT.
//
// MediaPipe pose landmark labels are already anatomical
// (11 = left shoulder, 12 = right shoulder, 23 = left hip, 24 = right hip),
// so elevation checks read them directly regardless of view.

export type FrontalView = "front" | "back";

export type AnatomicalDirection = "left" | "right" | "centred";

/**
 * Map a signed horizontal image displacement (rawShift = higherPoint.x -
 * lowerPoint.x in normalised image coordinates) to an anatomical direction,
 * using the selected view as the authoritative orientation.
 *
 *   Front view: rawShift < -tolerance → patient RIGHT
 *               rawShift >  tolerance → patient LEFT
 *   Back  view: rawShift < -tolerance → patient LEFT
 *               rawShift >  tolerance → patient RIGHT
 */
export function mapHorizontalShiftToAnatomicalDirection(
  rawShift: number,
  view: FrontalView,
  tolerance: number,
): AnatomicalDirection {
  if (Math.abs(rawShift) < tolerance) return "centred";
  const positiveIsLeft = view === "front";
  if (rawShift > 0) return positiveIsLeft ? "left" : "right";
  return positiveIsLeft ? "right" : "left";
}

/** Display text for trunk-style horizontal displacement metrics. */
export function trunkShiftDisplayText(direction: AnatomicalDirection): string {
  switch (direction) {
    case "left":
      return "Trunk shifted left";
    case "right":
      return "Trunk shifted right";
    case "centred":
    default:
      return "Trunk centred";
  }
}

/** Display text for generic midline-style horizontal displacement metrics. */
export function midlineDisplayText(direction: AnatomicalDirection): string {
  switch (direction) {
    case "left":
      return "Deviated to patient left";
    case "right":
      return "Deviated to patient right";
    case "centred":
    default:
      return "Approximately centred";
  }
}
