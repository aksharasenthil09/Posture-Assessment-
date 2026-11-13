// Builds a single flattened PNG of the back-view photograph with the saved
// clinician landmarks and the automatic geometry drawn on top.
//
// No measurement value or coordinate is recalculated here — the saved
// normalised landmark coordinates are simply painted onto a canvas so the PDF
// contains one fixed raster image instead of a live SVG overlay.

import type { ClinicalPoint } from "./backProtocols";

const MAX_WIDTH = 1400;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Unable to load the back-view image."));
    img.src = src;
  });
}

export async function buildBackCompositeImage(
  dataUrl: string,
  points: ClinicalPoint[],
  opts: { showMidpoints?: boolean } = {},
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

  const find = (id: string) => points.find((p) => p.id === id) ?? null;
  const px = (p: { x: number; y: number }) => ({ x: p.x * w, y: p.y * h });
  const line = (
    a: { x: number; y: number } | null,
    b: { x: number; y: number } | null,
    color: string,
    width: number,
    dash: number[] = [],
  ) => {
    if (!a || !b) return;
    const p1 = px(a);
    const p2 = px(b);
    ctx.save();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  };

  const c7 = find("c7");
  const gluteal = find("gluteal_cleft");
  const sl = find("shoulder_left");
  const sr = find("shoulder_right");
  const pl = find("pelvis_left");
  const pr = find("pelvis_right");
  const stroke = Math.max(2, Math.round(w / 400));

  // C7 vertical plumb line
  if (c7) line({ x: c7.x, y: 0 }, { x: c7.x, y: 1 }, "#8B5CF6", stroke, [8, 8]);
  line(sl, sr, "#2F9CF5", stroke);
  line(pl, pr, "#F97316", stroke);
  line(c7, gluteal, "#16A34A", stroke);

  const dot = (p: { x: number; y: number }, r: number, fill: string, ring: boolean) => {
    const c = px(p);
    ctx.beginPath();
    ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (ring) {
      ctx.lineWidth = Math.max(1, r / 3);
      ctx.strokeStyle = "#FFFFFF";
      ctx.stroke();
    }
  };

  if (opts.showMidpoints !== false) {
    const mid = (a: ClinicalPoint | null, b: ClinicalPoint | null) =>
      a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
    for (const m of [mid(sl, sr), mid(pl, pr)]) {
      if (m) dot(m, Math.max(3, stroke * 1.6), "#64748B", false);
    }
  }

  for (const p of points) dot(p, Math.max(4, stroke * 2.2), p.color, true);

  return { url: canvas.toDataURL("image/png"), width: w, height: h };
}
