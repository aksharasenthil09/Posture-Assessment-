// Builds a flattened annotated PNG of an automatic-assessment photograph with
// the committed landmarks (expert-saved when available, otherwise AI) and the
// pose skeleton painted on top.
//
// Nothing is recalculated here — normalised landmark coordinates are simply
// rasterised so the PDF contains one static image instead of a live SVG.

import type { PoseLandmark } from "./poseLandmarker";
import type { SideOption } from "./case-store";
import {
  CLINICAL_HIGHLIGHT_COLOR,
  SIDE_LABELS,
  highlightLandmarkSet,
  sideConnections,
  sideLandmarkSet,
} from "./sideOverlay";

const MAX_WIDTH = 1200;

const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13], [13, 15],
  [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27],
  [24, 26], [26, 28],
  [0, 11], [0, 12],
];

const KEY_LANDMARKS = [0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28];

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load the photograph."));
    img.src = src;
  });
}

export async function buildAnnotatedImage(
  dataUrl: string,
  landmarks: PoseLandmark[] | null,
  /** Side View only: restrict drawing to the clinician-selected side. */
  sideView?: { side: SideOption | null },
): Promise<{ url: string; width: number; height: number }> {
  const img = await loadImage(dataUrl);
  const scale = img.naturalWidth > MAX_WIDTH ? MAX_WIDTH / img.naturalWidth : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.drawImage(img, 0, 0, w, h);

  const allowedSide = sideView ? sideLandmarkSet(sideView.side) : null;
  const connections = sideView ? sideConnections(sideView.side) : POSE_CONNECTIONS;
  const points = sideView
    ? (allowedSide ? [...allowedSide] : [])
    : KEY_LANDMARKS;
  const highlight = highlightLandmarkSet(!!sideView, sideView?.side ?? null);

  if (landmarks && landmarks.length > 0) {
    const stroke = Math.max(2, Math.round(w / 400));
    ctx.lineCap = "round";

    ctx.strokeStyle = "#1E90FF";
    ctx.lineWidth = stroke;
    for (const [a, b] of connections) {
      const p1 = landmarks[a];
      const p2 = landmarks[b];
      if (!p1 || !p2) continue;
      ctx.beginPath();
      ctx.moveTo(p1.x * w, p1.y * h);
      ctx.lineTo(p2.x * w, p2.y * h);
      ctx.stroke();
    }

    const r = Math.max(3, Math.round(w / 220));
    for (const i of points) {
      const p = landmarks[i];
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(p.x * w, p.y * h, r, 0, Math.PI * 2);
      ctx.fillStyle = highlight.has(i) ? CLINICAL_HIGHLIGHT_COLOR : "#1E90FF";
      ctx.fill();
      ctx.lineWidth = Math.max(1, stroke / 2);
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();

      const label = sideView && sideView.side ? SIDE_LABELS[sideView.side][i] : null;
      if (label) {
        const font = Math.max(11, Math.round(w / 34));
        ctx.font = `700 ${font}px sans-serif`;
        ctx.textBaseline = "bottom";
        ctx.textAlign = sideView?.side === "right" ? "right" : "left";
        const lx = p.x * w + (sideView?.side === "right" ? -(r + font * 0.3) : r + font * 0.3);
        const ly = p.y * h - r;
        ctx.lineWidth = Math.max(2, stroke);
        ctx.strokeStyle = "#FFFFFF";
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = "#0B4F8C";
        ctx.fillText(label, lx, ly);
      }
    }
  }

  return { url: canvas.toDataURL("image/jpeg", 0.92), width: w, height: h };
}
