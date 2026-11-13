// Reusable MediaPipe Pose Landmarker service (browser-only, IMAGE mode).
import { isLandmarkInFrame } from "./postureMeasurements/landmarkUsability";
// Loads the model once and reuses the same instance across analyses.
import {
  FilesetResolver,
  PoseLandmarker,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

// Fully offline: WASM runtime and model are served from the app's own assets.
const WASM_BASE = "/mediapipe/wasm";
const MODEL_URL = "/mediapipe/models/pose_landmarker_lite.task";

export type PoseLandmark = {
  x: number;
  y: number;
  z: number;
  visibility?: number;
};

export type PoseDetectionOutcome =
  | {
      status: "success";
      landmarks: PoseLandmark[];
      worldLandmarks: PoseLandmark[];
      landmarkCount: number;
      averageVisibility: number;
      personCount: number;
    }
  | { status: "no_pose" }
  | { status: "multiple" }
  | { status: "error"; message: string };

let landmarkerPromise: Promise<PoseLandmarker> | null = null;

export function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      try {
        const fileset = await FilesetResolver.forVisionTasks(WASM_BASE);
        return await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: MODEL_URL,
            delegate: "GPU",
          },
          runningMode: "IMAGE",
          numPoses: 1,
        });
      } catch (err) {
        landmarkerPromise = null;
        throw err;
      }
    })();
  }
  return landmarkerPromise;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image failed to load"));
    img.src = src;
  });
}

export async function detectPoseFromDataUrl(
  dataUrl: string,
): Promise<PoseDetectionOutcome> {
  try {
    const landmarker = await getPoseLandmarker();
    const img = await loadImage(dataUrl);
    const result: PoseLandmarkerResult = landmarker.detect(img);
    const poses = result.landmarks ?? [];
    if (poses.length === 0) return { status: "no_pose" };
    if (poses.length > 1) return { status: "multiple" };
    const landmarks = poses[0] as PoseLandmark[];
    const worldLandmarks = (result.worldLandmarks?.[0] ?? []) as PoseLandmark[];
    const withVis = landmarks.filter((l) => typeof l.visibility === "number");
    const averageVisibility =
      withVis.length > 0
        ? withVis.reduce((sum, l) => sum + (l.visibility ?? 0), 0) /
          withVis.length
        : 0;
    return {
      status: "success",
      landmarks,
      worldLandmarks,
      landmarkCount: landmarks.length,
      averageVisibility,
      personCount: 1,
    };
  } catch (err) {
    return {
      status: "error",
      message: err instanceof Error ? err.message : "Unknown detection error",
    };
  }
}

// ---------------------------------------------------------------------------
// Landmark usability (per body region)
// ---------------------------------------------------------------------------
// MediaPipe returns all 33 landmark objects even when parts of the body are
// cropped or off-screen. Per-landmark `visibility` (presence confidence) and
// normalised `x`/`y` bounds are the real signal for whether a region can be
// used for measurements.

export type RegionStatus = "available" | "low" | "missing";

export type RegionKey =
  | "head"
  | "shoulders"
  | "pelvis"
  | "knees"
  | "ankles"
  | "feet";

export const regionLabels: Record<RegionKey, string> = {
  head: "Head",
  shoulders: "Shoulders",
  pelvis: "Pelvis",
  knees: "Knees",
  ankles: "Ankles",
  feet: "Feet",
};

// MediaPipe Pose landmark indices used per region.
const REGION_INDICES: Record<RegionKey, number[]> = {
  head: [0], // nose (proxy for head)
  shoulders: [11, 12],
  pelvis: [23, 24],
  knees: [25, 26],
  ankles: [27, 28],
  feet: [29, 30, 31, 32], // heels + foot index (both sides)
};

const AVAILABLE_THRESHOLD = 0.6;
const LOW_THRESHOLD = 0.3;

function pointStatus(l: PoseLandmark | undefined): RegionStatus {
  if (!l) return "missing";
  const v = typeof l.visibility === "number" ? l.visibility : 0;
  // M7 — same frame tolerance the measurements use, so the review UI can never
  // call a point "Available" that a measurement then rejects as out of frame.
  if (!isLandmarkInFrame(l)) return "missing";

  if (v >= AVAILABLE_THRESHOLD) return "available";
  if (v >= LOW_THRESHOLD) return "low";
  return "missing";
}

export type RegionAssessment = {
  regions: Record<RegionKey, RegionStatus>;
  isPartialBody: boolean;
};

/** Aggregate a region: worst-of its member landmarks. */
export function assessRegions(landmarks: PoseLandmark[]): RegionAssessment {
  const regions = {} as Record<RegionKey, RegionStatus>;
  (Object.keys(REGION_INDICES) as RegionKey[]).forEach((key) => {
    const statuses = REGION_INDICES[key].map((i) => pointStatus(landmarks[i]));
    let agg: RegionStatus = "available";
    for (const s of statuses) {
      if (s === "missing") {
        agg = "missing";
        break;
      }
      if (s === "low") agg = "low";
    }
    regions[key] = agg;
  });
  const lower: RegionKey[] = ["pelvis", "knees", "ankles"];
  const isPartialBody = lower.some((k) => regions[k] !== "available");
  return { regions, isPartialBody };
}

export const regionStatusLabel: Record<RegionStatus, string> = {
  available: "Available",
  low: "Low confidence",
  missing: "Not visible",
};

// ---------------------------------------------------------------------------
// Lightweight automatic view estimation (assistant only — never overrides
// the clinician's manual selection).
// ---------------------------------------------------------------------------

export type DetectedView = "front" | "back" | "left" | "right" | "oblique";
export type DetectionConfidence = "high" | "medium" | "low";

export const detectedViewLabels: Record<DetectedView, string> = {
  front: "Front View",
  back: "Back View",
  left: "Side View (Facing Left)",
  right: "Side View (Facing Right)",
  oblique: "Oblique / Uncertain",
};

export type ViewEstimation = {
  view: DetectedView;
  confidence: DetectionConfidence;
  shoulderWidth: number;
  hipWidth: number;
  leftVisibility: number;
  rightVisibility: number;
};

const LEFT_SIDE_INDICES = [11, 13, 15, 23, 25, 27];
const RIGHT_SIDE_INDICES = [12, 14, 16, 24, 26, 28];

function avgVisibility(landmarks: PoseLandmark[], indices: number[]): number {
  const vs = indices
    .map((i) => landmarks[i])
    .filter((l): l is PoseLandmark => Boolean(l) && typeof l.visibility === "number")
    .map((l) => l.visibility as number);
  if (vs.length === 0) return 0;
  return vs.reduce((s, v) => s + v, 0) / vs.length;
}

export function estimateView(landmarks: PoseLandmark[]): ViewEstimation {
  const ls = landmarks[11];
  const rs = landmarks[12];
  const lh = landmarks[23];
  const rh = landmarks[24];

  const shoulderWidth = ls && rs ? Math.abs(ls.x - rs.x) : 0;
  const hipWidth = lh && rh ? Math.abs(lh.x - rh.x) : 0;
  const width = Math.max(shoulderWidth, hipWidth);

  const leftVis = avgVisibility(landmarks, LEFT_SIDE_INDICES);
  const rightVis = avgVisibility(landmarks, RIGHT_SIDE_INDICES);
  const asymmetry = leftVis - rightVis; // +ve → subject's left side more visible

  const base = {
    shoulderWidth,
    hipWidth,
    leftVisibility: leftVis,
    rightVisibility: rightVis,
  };

  // Side view: torso appears very narrow in the horizontal plane.
  if (width < 0.09) {
    if (asymmetry > 0.15)
      return { ...base, view: "left", confidence: asymmetry > 0.3 ? "high" : "medium" };
    if (-asymmetry > 0.15)
      return { ...base, view: "right", confidence: -asymmetry > 0.3 ? "high" : "medium" };
    return { ...base, view: "oblique", confidence: "low" };
  }

  // Ambiguous rotation → oblique.
  if (width < 0.13 && Math.abs(asymmetry) > 0.2) {
    return { ...base, view: "oblique", confidence: "low" };
  }

  // Frontal-ish. MediaPipe indices are subject-relative:
  //   Front view (subject faces camera): landmark 11 (person-left shoulder)
  //   appears on the RIGHT of the image, so ls.x > rs.x. Back view reversed.
  const dx = (ls?.x ?? 0) - (rs?.x ?? 0);
  const confidence: DetectionConfidence =
    width > 0.18 && Math.abs(asymmetry) < 0.15
      ? "high"
      : width > 0.12
        ? "medium"
        : "low";

  return { ...base, view: dx > 0 ? "front" : "back", confidence };
}

/** Map clinician panel + side selection to a detected-view label. */
export function selectedAsDetectedView(
  panel: "front" | "back" | "side",
  side: "left" | "right" | null,
): DetectedView | null {
  if (panel === "front") return "front";
  if (panel === "back") return "back";
  if (side === "left") return "left";
  if (side === "right") return "right";
  return null;
}
