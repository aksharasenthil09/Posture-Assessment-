// Clinical Back-View Measurement — protocol definitions and coordinate storage.
//
// This module is deliberately independent from the MediaPipe / AI pipeline.
// Every point here is a clinician-selected anatomical landmark.
//
// Phase B1 scope: landmark placement and coordinate storage only.
// No angles, distances, ratios or measurement results are computed here.

export type BackProtocolKey = "basic" | "waist" | "scoliosis";

/** Patient's anatomical side. Back view: image-left = patient-left. */
export type AnatomicalSide = "left" | "right" | "central";

export type ClinicalPointDef = {
  id: string;
  /** Full anatomical label, e.g. "Left PSIS (Pelvic Point)". */
  label: string;
  /** Short label rendered next to the point marker. */
  short: string;
  side: AnatomicalSide;
  hint?: string;
  /** Marker colour (hex). */
  color: string;
};

export type ClinicalPoint = {
  /** Point definition id. */
  id: string;
  label: string;
  short: string;
  side: AnatomicalSide;
  /** Normalised image coordinates (0..1) relative to the visible image rect. */
  x: number;
  y: number;
  color: string;
  /** Protocol the point was placed under. */
  protocol: BackProtocolKey;
  /** Placement order, starting at 1. */
  order: number;
  createdAt: string;
  updatedAt: string;
  saved: boolean;
};

export type BackProtocol = {
  key: BackProtocolKey;
  name: string;
  description: string;
  /** Disabled protocols are visible but not selectable in this phase. */
  available: boolean;
  points: ClinicalPointDef[];
};

const C7_COLOR = "#8B5CF6"; // purple
const SHOULDER_COLOR = "#2F9CF5"; // blue
const PELVIS_COLOR = "#F97316"; // orange
const GLUTEAL_COLOR = "#16A34A"; // green

export const backProtocols: Record<BackProtocolKey, BackProtocol> = {
  basic: {
    key: "basic",
    name: "Basic Back-View Alignment",
    description:
      "Six clinician-selected anatomical landmarks describing cervical, shoulder, pelvic and central trunk references.",
    available: true,
    points: [
      {
        id: "c7",
        label: "C7",
        short: "C7",
        side: "central",
        hint: "Most prominent cervical spinous process",
        color: C7_COLOR,
      },
      {
        id: "shoulder_left",
        label: "Left Shoulder",
        short: "Left Shoulder",
        side: "left",
        hint: "Patient's left acromion — image-left",
        color: SHOULDER_COLOR,
      },
      {
        id: "shoulder_right",
        label: "Right Shoulder",
        short: "Right Shoulder",
        side: "right",
        hint: "Patient's right acromion — image-right",
        color: SHOULDER_COLOR,
      },
      {
        id: "pelvis_left",
        label: "Left PSIS",
        short: "Left PSIS",
        side: "left",
        hint: "Patient's left posterior superior iliac spine — image-left",
        color: PELVIS_COLOR,
      },
      {
        id: "pelvis_right",
        label: "Right PSIS",
        short: "Right PSIS",
        side: "right",
        hint: "Patient's right posterior superior iliac spine — image-right",
        color: PELVIS_COLOR,
      },
      {
        id: "gluteal_cleft",
        label: "Gluteal Cleft",
        short: "Gluteal Cleft",
        side: "central",
        hint: "Central inferior reference at the top of the gluteal cleft",
        color: GLUTEAL_COLOR,
      },
    ],
  },
  waist: {
    key: "waist",
    name: "Waist Asymmetry Protocol",
    description: "Bilateral waist contour landmarks with a central reference.",
    available: false,
    points: [],
  },
  scoliosis: {
    key: "scoliosis",
    name: "Complete Scoliosis Assessment",
    description:
      "Extended spinal, scapular and pelvic landmark set for a full back-view assessment.",
    available: false,
    points: [],
  },
};

export const backProtocolList: BackProtocol[] = [
  backProtocols.basic,
  backProtocols.waist,
  backProtocols.scoliosis,
];

/** Permanent clinician-facing anatomical orientation guide. */
export const ANATOMICAL_SIDE_GUIDE =
  "Left and right refer to the patient's anatomical perspective. On a back-view photograph, image-left = patient-left and image-right = patient-right.";
