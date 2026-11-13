import { describe, expect, it } from "vitest";
import {
  distanceBetween,
  isLandmarkInFrame,
  isLandmarkUsable,
  isUsableSeparation,
} from "./landmarkUsability";

describe("measurement input guards", () => {
  it("accepts frame tolerance boundaries and rejects points beyond them", () => {
    expect(isLandmarkInFrame({ x: -0.02, y: 1.02 })).toBe(true);
    expect(isLandmarkInFrame({ x: -0.0201, y: 0.5 })).toBe(false);
    expect(isLandmarkInFrame({ x: 0.5, y: 1.0201 })).toBe(false);
  });

  it("rejects non-finite image coordinates", () => {
    expect(isLandmarkInFrame({ x: NaN, y: 0.5 })).toBe(false);
    expect(isLandmarkInFrame({ x: 0.5, y: Infinity })).toBe(false);
  });

  it("requires a point and the caller's minimum visibility", () => {
    const point = { x: 0.5, y: 0.5, z: 0, visibility: 0.5 };
    expect(isLandmarkUsable(null, 0.5)).toBe(false);
    expect(isLandmarkUsable(point, 0.5)).toBe(true);
    expect(isLandmarkUsable(point, 0.6)).toBe(false);
    expect(isLandmarkUsable({ x: 0.5, y: 0.5, z: 0 }, 0.5)).toBe(false);
  });

  it("rejects degenerate and non-finite separations", () => {
    expect(isUsableSeparation(0)).toBe(false);
    expect(isUsableSeparation(0.0199)).toBe(false);
    expect(isUsableSeparation(0.02)).toBe(true);
    expect(isUsableSeparation(NaN)).toBe(false);
    expect(isUsableSeparation(Infinity)).toBe(false);
  });

  it("computes Euclidean separation independently of point order", () => {
    const a = { x: 0.1, y: 0.1 };
    const b = { x: 0.4, y: 0.5 };
    expect(distanceBetween(a, b)).toBeCloseTo(0.5);
    expect(distanceBetween(b, a)).toBeCloseTo(0.5);
    expect(distanceBetween(a, a)).toBe(0);
  });
});
