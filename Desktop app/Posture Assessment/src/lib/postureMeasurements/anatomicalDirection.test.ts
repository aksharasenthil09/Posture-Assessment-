import { describe, expect, it } from "vitest";
import type { PoseLandmark } from "@/lib/poseLandmarker";
import { calculateShoulderTilt } from "./shoulderTilt";
import { calculatePelvicTilt } from "./pelvicTilt";
import { calculateTrunkShift } from "./trunkShift";
import { mapHorizontalShiftToAnatomicalDirection } from "./anatomicalDirection";

// Build a full 33-landmark array with default centred+visible points, then
// override the indices under test.
function buildLandmarks(
  overrides: Record<number, Partial<PoseLandmark>>,
): PoseLandmark[] {
  const arr: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 1,
  }));
  for (const [i, o] of Object.entries(overrides)) {
    arr[Number(i)] = { ...arr[Number(i)], ...o };
  }
  return arr;
}

describe("anatomicalDirection.mapHorizontalShiftToAnatomicalDirection", () => {
  const tol = 0.001;
  it("Front view: negative raw shift → patient right", () => {
    expect(mapHorizontalShiftToAnatomicalDirection(-0.05, "front", tol)).toBe(
      "right",
    );
  });
  it("Front view: positive raw shift → patient left", () => {
    expect(mapHorizontalShiftToAnatomicalDirection(0.05, "front", tol)).toBe(
      "left",
    );
  });
  it("Back view: negative raw shift → patient left", () => {
    expect(mapHorizontalShiftToAnatomicalDirection(-0.05, "back", tol)).toBe(
      "left",
    );
  });
  it("Back view: positive raw shift → patient right", () => {
    expect(mapHorizontalShiftToAnatomicalDirection(0.05, "back", tol)).toBe(
      "right",
    );
  });
  it("within tolerance → centred", () => {
    expect(mapHorizontalShiftToAnatomicalDirection(0.0005, "front", tol)).toBe(
      "centred",
    );
  });
});

describe("Shoulder Tilt uses anatomical landmark identity", () => {
  it("lower LEFT-shoulder y → left shoulder elevated (front)", () => {
    const lm = buildLandmarks({
      11: { x: 0.4, y: 0.30 }, // anatomical LEFT, higher on screen
      12: { x: 0.6, y: 0.40 },
    });
    const r = calculateShoulderTilt(lm, { source: "ai", view: "front" });
    expect(r.available).toBe(true);
    if (r.available) expect(r.elevated).toBe("left");
  });
  it("lower RIGHT-shoulder y → right shoulder elevated (front)", () => {
    const lm = buildLandmarks({
      11: { x: 0.4, y: 0.40 },
      12: { x: 0.6, y: 0.30 },
    });
    const r = calculateShoulderTilt(lm, { source: "ai", view: "front" });
    if (r.available) expect(r.elevated).toBe("right");
  });
  it("landmark identity is view-independent (back view)", () => {
    const lm = buildLandmarks({
      11: { x: 0.6, y: 0.30 }, // still anatomical LEFT
      12: { x: 0.4, y: 0.40 },
    });
    const r = calculateShoulderTilt(lm, { source: "ai", view: "back" });
    if (r.available) expect(r.elevated).toBe("left");
  });
});

describe("Pelvic Tilt uses anatomical landmark identity", () => {
  it("lower LEFT-hip y → left pelvis elevated", () => {
    const lm = buildLandmarks({
      23: { x: 0.4, y: 0.60 },
      24: { x: 0.6, y: 0.70 },
    });
    const r = calculatePelvicTilt(lm, { source: "ai", view: "front" });
    if (r.available) expect(r.elevated).toBe("left");
  });
  it("lower RIGHT-hip y → right pelvis elevated", () => {
    const lm = buildLandmarks({
      23: { x: 0.4, y: 0.70 },
      24: { x: 0.6, y: 0.60 },
    });
    const r = calculatePelvicTilt(lm, { source: "ai", view: "front" });
    if (r.available) expect(r.elevated).toBe("right");
  });
});

describe("Trunk Shift anatomical direction", () => {
  // Shoulders width 0.2 → tolerance ≈ 0.003 raw units.
  it("Front view: shoulderMidX < pelvisMidX → trunk shifted right", () => {
    const lm = buildLandmarks({
      11: { x: 0.30, y: 0.30 },
      12: { x: 0.50, y: 0.30 }, // shoulderMid = 0.40
      23: { x: 0.42, y: 0.70 },
      24: { x: 0.62, y: 0.70 }, // pelvisMid   = 0.52
    });
    const r = calculateTrunkShift(lm, { source: "ai", view: "front" });
    if (r.available) expect(r.direction).toBe("right");
  });
  it("Front view: shoulderMidX > pelvisMidX → trunk shifted left", () => {
    const lm = buildLandmarks({
      11: { x: 0.42, y: 0.30 },
      12: { x: 0.62, y: 0.30 }, // shoulderMid = 0.52
      23: { x: 0.30, y: 0.70 },
      24: { x: 0.50, y: 0.70 }, // pelvisMid   = 0.40
    });
    const r = calculateTrunkShift(lm, { source: "ai", view: "front" });
    if (r.available) expect(r.direction).toBe("left");
  });
  it("Back view: shoulderMidX < pelvisMidX → trunk shifted left", () => {
    const lm = buildLandmarks({
      11: { x: 0.30, y: 0.30 },
      12: { x: 0.50, y: 0.30 },
      23: { x: 0.42, y: 0.70 },
      24: { x: 0.62, y: 0.70 },
    });
    const r = calculateTrunkShift(lm, { source: "ai", view: "back" });
    if (r.available) expect(r.direction).toBe("left");
  });
  it("Back view: shoulderMidX > pelvisMidX → trunk shifted right", () => {
    const lm = buildLandmarks({
      11: { x: 0.42, y: 0.30 },
      12: { x: 0.62, y: 0.30 },
      23: { x: 0.30, y: 0.70 },
      24: { x: 0.50, y: 0.70 },
    });
    const r = calculateTrunkShift(lm, { source: "ai", view: "back" });
    if (r.available) expect(r.direction).toBe("right");
  });
});
