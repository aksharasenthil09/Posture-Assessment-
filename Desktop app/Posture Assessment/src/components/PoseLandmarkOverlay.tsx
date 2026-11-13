import { useEffect, useLayoutEffect, useRef, useState, useMemo } from "react";
import type { PoseLandmark } from "@/lib/poseLandmarker";
import type { SideOption } from "@/lib/case-store";
import {
  CLINICAL_HIGHLIGHT_COLOR,
  SIDE_LABELS,
  SIDE_NOT_SELECTED_MESSAGE,
  highlightLandmarkSet,
  sideConnections,
  sideLandmarkSet,
} from "@/lib/sideOverlay";

/**
 * Reusable overlay: renders an image with an SVG landmark/skeleton overlay
 * aligned to the actual on-screen rectangle of the <img>.
 *
 * Alignment strategy
 * ------------------
 * MediaPipe landmarks are normalised (0..1) against the *original* image
 * dimensions. Prior versions computed the displayed rectangle from the
 * container's clientWidth/clientHeight — which includes padding and does not
 * necessarily match the image's rendered box, causing shift/scale drift.
 *
 * This version measures the <img> element itself via getBoundingClientRect
 * relative to the wrapper (which is the SVG's positioning ancestor). We then
 * place the SVG at exactly the image rect and use
 * viewBox="0 0 naturalW naturalH" with preserveAspectRatio="none" so
 * normalised coordinates map 1:1 into pixel space regardless of aspect ratio,
 * container size, portrait/landscape, or resize.
 */

export type OverlayStatus = "idle" | "ready" | "no_pose" | "error";

// MediaPipe Pose connections (33-landmark topology).
const POSE_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 7],
  [0, 4], [4, 5], [5, 6], [6, 8],
  [9, 10],
  [11, 12],
  [11, 13], [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
  [12, 14], [14, 16], [16, 18], [16, 20], [16, 22], [18, 20],
  [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [27, 29], [27, 31], [29, 31],
  [24, 26], [26, 28], [28, 30], [28, 32], [30, 32],
];

const DEFAULT_KEY_LANDMARKS = new Set<number>([
  0, 7, 8, 11, 12, 23, 24, 25, 26, 27, 28,
]);

const FACE_INDICES = new Set<number>([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

const HIGH = 0.6;
const LOW = 0.3;

type Rect = { left: number; top: number; width: number; height: number };

/**
 * Measures the <img>'s rendered rectangle relative to the wrapper it lives in.
 * Re-measures on: image load, wrapper resize, image resize, window resize.
 */
function useImageRect(
  wrapperRef: React.RefObject<HTMLDivElement | null>,
  imgRef: React.RefObject<HTMLImageElement | null>,
  loaded: boolean,
): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    const img = imgRef.current;
    if (!wrapper || !img || !loaded) {
      setRect(null);
      return;
    }
    const measure = () => {
      const w = img.offsetWidth;
      const h = img.offsetHeight;
      if (w === 0 || h === 0) return;
      // Position relative to the wrapper (SVG's positioning ancestor).
      const wr = wrapper.getBoundingClientRect();
      const ir = img.getBoundingClientRect();
      setRect({
        left: ir.left - wr.left,
        top: ir.top - wr.top,
        width: ir.width,
        height: ir.height,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrapper);
    ro.observe(img);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [wrapperRef, imgRef, loaded]);

  return rect;
}

export function PoseLandmarkOverlay({
  src,
  alt,
  landmarks,
  naturalWidth,
  naturalHeight,
  showOverlay,
  showNumbers,
  showPoints = true,
  showSkeleton = true,
  emphasis,
  hideLowConfidenceFace = false,
  showAlignmentDebug = false,
  overlayExtras,
  size = "default",
  sideView = false,
  side = null,
}: {
  src: string;
  alt: string;
  landmarks: PoseLandmark[] | null;
  naturalWidth?: number | null;
  naturalHeight?: number | null;
  showOverlay: boolean;
  showNumbers: boolean;
  /** Controls ALL landmark dots and their labels (blue and clinical red alike). */
  showPoints?: boolean;
  showSkeleton?: boolean;
  emphasis?: Set<number>;
  /** For back view: hide facial landmarks unless confidence is high. */
  hideLowConfidenceFace?: boolean;

  /** When true, renders an "Overlay Alignment Debug" panel below the image. */
  showAlignmentDebug?: boolean;
  /**
   * Optional extra SVG content drawn in the same coordinate space as the
   * landmarks (viewBox = natural pixel dimensions). Read-only decoration only.
   */
  overlayExtras?: (dims: { w: number; h: number }) => React.ReactNode;
  /** "large" renders a tall inspection-sized preview (min 380/450/520px). */
  size?: "default" | "large";
  /** Side View only: restrict the overlay to the selected side's landmarks. */
  sideView?: boolean;
  /** The clinician-selected side orientation (never inferred). */
  side?: SideOption | null;
}) {
  const KEY_LANDMARKS = emphasis ?? DEFAULT_KEY_LANDMARKS;
  const wrapperRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(
    naturalWidth && naturalHeight ? { w: naturalWidth, h: naturalHeight } : null,
  );
  const [loaded, setLoaded] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);

  // Reset state whenever the image source changes so we never reuse the
  // previous image's dimensions or rectangle.
  useEffect(() => {
    setLoaded(false);
    setNatural(
      naturalWidth && naturalHeight ? { w: naturalWidth, h: naturalHeight } : null,
    );
  }, [src, naturalWidth, naturalHeight]);

  const rect = useImageRect(wrapperRef, imgRef, loaded && !!natural);

  const allowedSide = useMemo(() => sideLandmarkSet(side), [side]);
  const sideLabels = side ? SIDE_LABELS[side] : null;
  const highlight = useMemo(
    () => highlightLandmarkSet(sideView, side),
    [sideView, side],
  );

  const usable = useMemo(() => {
    if (!landmarks) return null;
    return landmarks.map((l, i) => {
      const v = typeof l.visibility === "number" ? l.visibility : 0;
      const inFrame = l.x >= -0.02 && l.x <= 1.02 && l.y >= -0.02 && l.y <= 1.02;
      if (!inFrame) return "hidden" as const;
      if (hideLowConfidenceFace && FACE_INDICES.has(i) && v < HIGH) {
        return "hidden" as const;
      }
      if (sideView && (!allowedSide || !allowedSide.has(i))) {
        return "hidden" as const;
      }
      if (v >= HIGH) return "high" as const;
      if (v >= LOW) return "med" as const;
      return "low" as const;
    });
  }, [landmarks, hideLowConfidenceFace, sideView, allowedSide]);

  return (
    <>
      <div
        ref={wrapperRef}
        className={
          size === "large"
            ? "relative flex min-h-[380px] items-center justify-center overflow-hidden rounded-lg border border-border bg-white md:min-h-[450px] lg:min-h-[520px] lg:h-[65vh]"
            : "relative flex min-h-[220px] max-h-[350px] items-center justify-center overflow-hidden rounded-lg border border-border bg-white"
        }
      >
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          className={
            size === "large"
              ? "max-h-full max-w-full object-contain"
              : "max-h-[350px] max-w-full object-contain"
          }
          style={{ height: "auto", width: "auto" }}
          onLoad={(e) => {
            const img = e.currentTarget;
            setNatural({ w: img.naturalWidth, h: img.naturalHeight });
            setLoaded(true);
          }}
        />
        {sideView && !side && (
          <div className="pointer-events-none absolute inset-x-2 bottom-2 rounded-md bg-amber-50/95 px-2 py-1 text-center text-[11px] font-medium text-amber-800 ring-1 ring-amber-200">
            {SIDE_NOT_SELECTED_MESSAGE}
          </div>
        )}
        {(showOverlay || overlayExtras) && landmarks && natural && rect && loaded && (
          <svg
            key={src /* force fresh overlay per image */}
            className="pointer-events-none absolute"
            style={{
              left: rect.left,
              top: rect.top,
              width: rect.width,
              height: rect.height,
            }}
            viewBox={`0 0 ${natural.w} ${natural.h}`}
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {showOverlay && showSkeleton && !(sideView && !side) && (
              <g
                stroke="#14B8A6"
                strokeOpacity={0.6}
                strokeWidth={Math.max(natural.w, natural.h) * 0.004}
                strokeLinecap="round"
                fill="none"
              >
                {(sideView ? sideConnections(side) : POSE_CONNECTIONS).map(([a, b], i) => {
                  const la = landmarks[a];
                  const lb = landmarks[b];
                  const ua = usable?.[a];
                  const ub = usable?.[b];
                  if (!la || !lb) return null;
                  if (
                    ua === "hidden" || ub === "hidden" ||
                    ua === "low" || ub === "low"
                  )
                    return null;
                  return (
                    <line
                      key={i}
                      x1={la.x * natural.w}
                      y1={la.y * natural.h}
                      x2={lb.x * natural.w}
                      y2={lb.y * natural.h}
                    />
                  );
                })}
              </g>
            )}

            {showOverlay && showPoints && (
            <g>
              {landmarks.map((l, i) => {
                const u = usable?.[i];
                if (u === "hidden") return null;
                const isKey = KEY_LANDMARKS.has(i);
                const base = Math.max(natural.w, natural.h);
                const r = isKey ? base * 0.008 : base * 0.005;
                const isClinical = highlight.has(i);
                let fill = isClinical ? CLINICAL_HIGHLIGHT_COLOR : "#1E90FF";
                let opacity = 1;
                if (u === "med") opacity = 0.5;
                if (u === "low") {
                  fill = "#9CA3AF";
                  opacity = 0.7;
                }
                return (
                  <g key={i} opacity={opacity}>
                    <circle
                      className={isClinical && u !== "low" ? "landmark-pulse" : undefined}
                      cx={l.x * natural.w}
                      cy={l.y * natural.h}
                      r={r}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth={base * 0.0015}
                    />
                    {sideView && sideLabels?.[i] && (
                      <text
                        x={l.x * natural.w + (side === "right" ? -(r + base * 0.006) : r + base * 0.006)}
                        y={l.y * natural.h - r - base * 0.004}
                        fontSize={base * 0.022}
                        fill="#0B4F8C"
                        stroke="#FFFFFF"
                        strokeWidth={base * 0.003}
                        paintOrder="stroke"
                        textAnchor={side === "right" ? "end" : "start"}
                        style={{ fontWeight: 700 }}
                      >
                        {sideLabels[i]}
                      </text>
                    )}
                    {showNumbers && (
                      <text
                        x={l.x * natural.w + r + base * 0.004}
                        y={l.y * natural.h + r * 0.4}
                        fontSize={base * 0.018}
                        fill="#0B4F8C"
                        stroke="#FFFFFF"
                        strokeWidth={base * 0.0025}
                        paintOrder="stroke"
                        style={{ fontWeight: 600 }}
                      >
                        {i}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
            )}
            {overlayExtras?.({ w: natural.w, h: natural.h })}
          </svg>
        )}
      </div>

      {showAlignmentDebug && (
        <details
          className="mt-2 rounded-md border border-border bg-muted/30 text-[11px]"
          open={debugOpen}
          onToggle={(e) => setDebugOpen((e.target as HTMLDetailsElement).open)}
        >
          <summary className="cursor-pointer px-2 py-1 font-semibold text-heading">
            Overlay Alignment Debug
          </summary>
          <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 px-3 pb-2 pt-1 font-mono text-[11px] text-foreground">
            <span>container W×H</span>
            <span>
              {wrapperRef.current?.clientWidth ?? "—"} ×{" "}
              {wrapperRef.current?.clientHeight ?? "—"}
            </span>
            <span>natural W×H</span>
            <span>
              {natural ? `${natural.w} × ${natural.h}` : "—"}
            </span>
            <span>displayed W×H</span>
            <span>
              {rect ? `${Math.round(rect.width)} × ${Math.round(rect.height)}` : "—"}
            </span>
            <span>offset X, Y</span>
            <span>
              {rect ? `${Math.round(rect.left)}, ${Math.round(rect.top)}` : "—"}
            </span>
            <span>loaded</span>
            <span>{loaded ? "yes" : "no"}</span>
          </div>
        </details>
      )}
    </>
  );
}

export function OverlayLegend() {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2.5 w-2.5 rounded-full border border-white"
          style={{ backgroundColor: "#1E90FF", boxShadow: "0 0 0 1px #cbd5e1" }}
        />
        Usable landmark
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2.5 w-2.5 rounded-full border border-white"
          style={{ backgroundColor: CLINICAL_HIGHLIGHT_COLOR, boxShadow: "0 0 0 1px #cbd5e1" }}
        />
        Measurement landmark
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-2.5 w-2.5 rounded-full border border-white"
          style={{ backgroundColor: "#9CA3AF", boxShadow: "0 0 0 1px #cbd5e1" }}
        />
        Low-confidence
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span
          className="inline-block h-[2px] w-5"
          style={{ backgroundColor: "#14B8A6", opacity: 0.7 }}
        />
        Body connection
      </span>
    </div>
  );
}
