import { expect, test } from "vitest";
import type { PoseLandmark } from "@/lib/poseLandmarker";
import { inferFacingDirection, buildOrientationCheck, isSideAnalysisBlocked } from "@/lib/sideOrientation";
const mk = (nose:number, ear:number, eye:number, v=0.9) => {
  const a: PoseLandmark[] = Array.from({length:33},()=>({x:0.5,y:0.5,z:0,visibility:0.1}));
  a[0]={x:nose,y:0.1,z:0,visibility:v};
  a[7]={x:ear,y:0.1,z:0,visibility:v};
  a[2]={x:eye,y:0.1,z:0,visibility:v};
  return a;
};
test("facing left", () => { expect(inferFacingDirection(mk(0.30,0.40,0.33)).direction).toBe("facing_left"); });
test("facing right", () => { expect(inferFacingDirection(mk(0.50,0.40,0.47)).direction).toBe("facing_right"); });
test("uncertain when aligned", () => { expect(inferFacingDirection(mk(0.40,0.405,0.40)).direction).toBe("uncertain"); });
test("uncertain low vis", () => { expect(inferFacingDirection(mk(0.30,0.40,0.33,0.2)).direction).toBe("uncertain"); });
test("mismatch blocks", () => {
  const c = buildOrientationCheck(mk(0.30,0.40,0.33), "right");
  expect(isSideAnalysisBlocked(c,"right")).toBe(true);
  expect(isSideAnalysisBlocked(c,"left")).toBe(false);
  expect(isSideAnalysisBlocked({...c,manuallyConfirmed:true},"right")).toBe(false);
});
