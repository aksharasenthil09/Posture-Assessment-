import { formatDisplayDate } from "@/lib/formatDate";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Crosshair,
  Hand,
  Loader2,
  Maximize,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
  Ruler,
} from "lucide-react";
import { useCase } from "@/lib/case-store";
import { useTransitionState } from "@/lib/transition-store";


import {
  ANATOMICAL_SIDE_GUIDE,
  backProtocols,
  type ClinicalPoint,
} from "@/lib/backProtocols";
import { computeBackMeasurements, fmt1 } from "@/lib/backMeasurements";
import {
  BackMeasurementCards,
  BackMeasurementCheck,
} from "@/components/BackMeasurementCards";

export const Route = createFileRoute("/clinical-back-view/workspace")({
  head: () => ({
    meta: [
      { title: "Back-View Measurement Workspace — Posture Assessment" },
      {
        name: "description",
        content:
          "Clinician-selected anatomical landmarks with automated coordinate geometry on a back-view photograph.",
      },
      {
        property: "og:title",
        content: "Back-View Measurement Workspace — Posture Assessment",
      },
      {
        property: "og:description",
        content:
          "Guided placement of clinician-selected back-view anatomical landmarks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BackMeasurementWorkspaceRoute,
});

/** Remounts the workspace whenever the back-view photograph changes. */
function BackMeasurementWorkspaceRoute() {
  const { state } = useCase();
  return <BackMeasurementWorkspace key={state.backClinical.imageId ?? "no-image"} />;
}

const btn =
  "inline-flex items-center justify-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs font-medium text-heading transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40";

const btnSm =
  "inline-flex items-center justify-center gap-1 rounded border border-input bg-background px-1.5 py-1 text-[11px] font-medium text-heading transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 3;

type Metrics = {
  naturalWidth: number;
  naturalHeight: number;
  displayedWidth: number;
  displayedHeight: number;
  offsetLeft: number;
  offsetTop: number;
};

const emptyMetrics: Metrics = {
  naturalWidth: 0,
  naturalHeight: 0,
  displayedWidth: 0,
  displayedHeight: 0,
  offsetLeft: 0,
  offsetTop: 0,
};

function samePoints(a: ClinicalPoint[], b: ClinicalPoint[] | null): boolean {
  if (!b) return a.length === 0;
  if (a.length !== b.length) return false;
  return a.every((p, i) => {
    const q = b[i];
    return q && p.id === q.id && p.x === q.x && p.y === q.y;
  });
}

function BackMeasurementWorkspace() {
  const navigate = useNavigate();
  const {
    state,
    addBackPoint,
    moveBackPoint,
    deleteBackPoint,
    undoBackPoint,
    resetBackPoints,
    restartBackProtocol,
    saveBackPoints,
  } = useCase();
  const view = state.views.back;
  const clinical = state.backClinical;
  const protocol = clinical.protocol ? backProtocols[clinical.protocol] : null;

  const [zoom, setZoom] = useState(1);
  const [naturalRatio, setNaturalRatio] = useState(0.75);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragPointId, setDragPointId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [panMode, setPanMode] = useState(false);
  const [coordsOpen, setCoordsOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem("backCoordsPanelOpen") === "1";
  });
  const [displayOpen, setDisplayOpen] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem("backDisplayPanelOpen") === "1";
  });
  /** Geometry layer visibility — hiding a layer never stops it updating. */
  const [show, setShow] = useState({
    plumb: true,
    shoulder: true,
    pelvic: true,
    central: true,
    midpoints: true,
  });
  const [showLabels, setShowLabels] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem("backCoordsPanelOpen", coordsOpen ? "1" : "0");
  }, [coordsOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem("backDisplayPanelOpen", displayOpen ? "1" : "0");
  }, [displayOpen]);


  const [metrics, setMetrics] = useState<Metrics>(emptyMetrics);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const transition = useTransitionState();
  const [copied, setCopied] = useState(false);
  const [pendingAction, setPendingAction] = useState<null | "exit" | "restart">(null);


  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const panStart = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const movedRef = useRef(false);

  const placed = clinical.draftPoints;
  const dirty = !samePoints(placed, clinical.savedPoints);
  /** True while the on-screen landmarks exactly match the committed record. */
  const committed = Boolean(clinical.savedAt) && !dirty && saveState !== "saving";

  /** Editing after a save clears the success state so the button reverts. */
  useEffect(() => {
    if (dirty) {
      setSaveState((s) => (s === "saved" ? "idle" : s));
      setSaveError(null);
    }
  }, [dirty]);

  // Destination-ready signal for the shared transition overlay: the image has
  // decoded, the stage has measured it, and the landmark canvas is sized.
  useEffect(() => {
    if (transition.phase !== "preparing_back_measurement") return;
    if (!view.dataUrl) {
      transition.finish();
      return;
    }
    if (metrics.naturalWidth <= 0 || metrics.displayedWidth <= 0) return;
    let cancelled = false;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!cancelled) transition.finish();
      }),
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [transition, view.dataUrl, metrics.naturalWidth, metrics.displayedWidth]);

  const aspect =
    metrics.naturalHeight > 0
      ? metrics.naturalWidth / metrics.naturalHeight
      : clinical.imageAspect || 1;

  const remaining = useMemo(() => {
    if (!protocol) return [];
    return protocol.points.filter((d) => !placed.some((p) => p.id === d.id));
  }, [protocol, placed]);
  const nextPoint = remaining[0] ?? null;
  const allPlaced = Boolean(protocol) && remaining.length === 0;

  /* ---------- geometry ---------- */

  const readMetrics = useCallback(() => {
    const img = imgRef.current;
    const stage = stageRef.current;
    if (!img || !stage) return;
    const r = img.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    setMetrics({
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      displayedWidth: Math.round(r.width),
      displayedHeight: Math.round(r.height),
      offsetLeft: Math.round(r.left - s.left),
      offsetTop: Math.round(r.top - s.top),
    });
  }, []);

  useEffect(() => {
    readMetrics();
    const img = imgRef.current;
    if (!img || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => readMetrics());
    ro.observe(img);
    window.addEventListener("resize", readMetrics);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", readMetrics);
    };
  }, [readMetrics, view.dataUrl]);

  useEffect(() => {
    readMetrics();
  }, [zoom, pan, readMetrics]);

  /* ---------- automatic fit-to-window ----------
     The image is CSS-fitted (aspect-ratio + contain) to the stage, so zoom 1
     with no pan IS the fitted view. Reset it whenever the source image or the
     available workspace changes. Landmarks are stored normalised, so they stay
     aligned automatically. */
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [view.dataUrl]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === "undefined") return;
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) {
        first = false;
        return;
      }
      setZoom(1);
      setPan({ x: 0, y: 0 });
      readMetrics();
    });
    ro.observe(stage);
    return () => ro.disconnect();
  }, [readMetrics]);

  /** Normalised coordinates relative to the *visible image rectangle*. */
  const toNormalised = useCallback((clientX: number, clientY: number) => {
    const img = imgRef.current;
    if (!img) return null;
    const r = img.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    return {
      x: Math.min(1, Math.max(0, (clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (clientY - r.top) / r.height)),
    };
  }, []);

  /* ---------- unsaved-changes guards ---------- */

  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  function requestExit() {
    if (dirty) {
      setPendingAction("exit");
      return;
    }
    navigate({ to: "/clinical-back-view" });
  }

  function requestRestart() {
    if (dirty) {
      setPendingAction("restart");
      return;
    }
    restartBackProtocol();
    setSaveState("idle");
    setSaveError(null);
    setSelectedId(null);
  }

  function discardPending() {
    if (pendingAction === "exit") {
      setPendingAction(null);
      navigate({ to: "/clinical-back-view" });
      return;
    }
    restartBackProtocol();
    setSaveState("idle");
    setSaveError(null);
    setSelectedId(null);
    setPendingAction(null);
  }

  /* ---------- interaction ---------- */

  function handleImageClick(e: React.MouseEvent) {
    if (panMode) return;
    if (dragPointId || movedRef.current) return;
    if (!protocol || !nextPoint) return;
    const coords = toNormalised(e.clientX, e.clientY);
    if (!coords) return;
    addBackPoint({
      id: nextPoint.id,
      label: nextPoint.label,
      short: nextPoint.short,
      side: nextPoint.side,
      color: nextPoint.color,
      protocol: protocol.key,
      ...coords,
    });
    setSelectedId(nextPoint.id);
  }

  function handlePointerMove(e: React.MouseEvent) {
    if (dragPointId) {
      const coords = toNormalised(e.clientX, e.clientY);
      if (coords) moveBackPoint(dragPointId, coords);
      return;
    }
    if (panStart.current) {
      movedRef.current = true;
      setPan({
        x: panStart.current.px + (e.clientX - panStart.current.x),
        y: panStart.current.py + (e.clientY - panStart.current.y),
      });
    }
  }

  function endPointer() {
    setDragPointId(null);
    panStart.current = null;
    window.setTimeout(() => {
      movedRef.current = false;
    }, 0);
  }

  function fitToScreen() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  async function handleSave() {
    if (saveState === "saving") return;
    setSaveError(null);
    setSaveState("saving");
    transition.setPhase("saving_back_measurement");
    try {
      const required = protocol?.points ?? [];
      const missing = required.filter((rp) => !placed.some((p) => p.id === rp.id));
      if (missing.length > 0) {
        throw new Error(
          `Missing required landmark${missing.length > 1 ? "s" : ""}: ${missing
            .map((m) => m.short)
            .join(", ")}.`,
        );
      }
      const invalid = placed.some(
        (p) =>
          !Number.isFinite(p.x) ||
          !Number.isFinite(p.y) ||
          p.x < 0 ||
          p.x > 1 ||
          p.y < 0 ||
          p.y > 1,
      );
      if (invalid) throw new Error("One or more landmarks have invalid coordinates.");

      saveBackPoints(aspect);
      setSaveState("saved");
      
      // Measurements are derived from the saved landmarks, so results exist
      // immediately — go straight to the results page.
      // Keep the shared overlay up until the results page reports ready.
      navigate({ to: "/clinical-back-view/results" });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Clinical landmarks could not be saved. Please try again.";
      transition.fail({
        title: "Clinical measurements could not be saved",
        message,
      });
      setSaveState("error");
      setSaveError(message);
    }
  }


  const c7 = placed.find((p) => p.id === "c7") ?? null;

  /** The landmark currently in focus (last placed or explicitly selected). */
  const activeId =
    selectedId ?? (placed.length > 0 ? placed[placed.length - 1].id : null);

  /* ---------- Phase B2: automatic geometric construction ----------
     Reference geometry only — no angles, ratios or measurements.
     Derived directly from the live draft points, so it updates while
     a landmark is being dragged. */
  const geometry = useMemo(() => {
    const find = (id: string) => placed.find((p) => p.id === id) ?? null;
    const shoulderL = find("shoulder_left");
    const shoulderR = find("shoulder_right");
    const pelvisL = find("pelvis_left");
    const pelvisR = find("pelvis_right");
    const c7p = find("c7");
    const gluteal = find("gluteal_cleft");

    const mid = (
      a: ClinicalPoint | null,
      b: ClinicalPoint | null,
    ): { x: number; y: number } | null =>
      a && b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;

    return {
      shoulderLine: shoulderL && shoulderR ? { a: shoulderL, b: shoulderR } : null,
      pelvicLine: pelvisL && pelvisR ? { a: pelvisL, b: pelvisR } : null,
      plumb: c7p ? { x: c7p.x } : null,
      centralReference: c7p && gluteal ? { a: c7p, b: gluteal } : null,
      shoulderMidpoint: mid(shoulderL, shoulderR),
      pelvicMidpoint: mid(pelvisL, pelvisR),
      c7: c7p ? { x: c7p.x, y: c7p.y } : null,
      gluteal: gluteal ? { x: gluteal.x, y: gluteal.y } : null,
    };
  }, [placed]);

  /* ---------- Phase B3: basic measurements ----------
     Live preview follows the draft points; the official result set is derived
     from saved landmarks only. */
  const livePreview = useMemo(
    () => computeBackMeasurements(placed, aspect),
    [placed, aspect],
  );
  const savedMeasurements = useMemo(
    () => computeBackMeasurements(clinical.savedPoints, aspect),
    [clinical.savedPoints, aspect],
  );
  const measurementsShown = dirty || !savedMeasurements ? livePreview : savedMeasurements;
  const measurementsArePreview = Boolean(dirty && livePreview);







  const coordinateReport = useMemo(() => {
    return JSON.stringify(
      {
        protocol: clinical.protocol,
        image: metrics,
        zoom,
        pan,
        savedAt: clinical.savedAt,
        points: placed.map((p) => ({
          landmark: p.label,
          side: p.side,
          order: p.order,
          xNormalized: p.x,
          yNormalized: p.y,
          displayedX: Math.round(p.x * metrics.displayedWidth),
          displayedY: Math.round(p.y * metrics.displayedHeight),
          createdAt: p.createdAt,
          updatedAt: p.updatedAt,
          saved: p.saved,
        })),
      },
      null,
      2,
    );
  }, [clinical.protocol, clinical.savedAt, metrics, zoom, pan, placed]);

  async function copyCoordinates() {
    try {
      await navigator.clipboard.writeText(coordinateReport);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  if (!view.dataUrl) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-heading">
          Back-View Measurement Workspace
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Upload a back-view photograph and select a measurement protocol first.
        </p>
        <button
          type="button"
          onClick={() => navigate({ to: "/clinical-back-view" })}
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Clinical Back-View
        </button>
      </div>
    );
  }

  const markerScale = 1 / zoom;

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-100 text-teal-700">
            <Ruler className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold text-heading">
              Back-View Measurement Workspace
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              Clinician-selected anatomical landmarks with automated coordinate geometry.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {dirty && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Unsaved changes
            </span>
          )}
          <button type="button" onClick={requestExit} className={btn}>
            <ArrowLeft className="h-3.5 w-3.5" />
            Exit workspace
          </button>
        </div>
      </header>

      <div className="flex flex-1 flex-col lg:flex-row">
        {/* Image workspace ~82% */}
        <div className="relative flex flex-1 flex-col overflow-hidden bg-muted/40 p-1.5 lg:w-[82%] lg:min-w-0">
          <div
            ref={stageRef}
            className="relative flex h-[74vh] min-h-[520px] flex-1 select-none items-center justify-center overflow-hidden rounded-xl border bg-white lg:h-[calc(100vh-8rem)] lg:min-h-[700px]"
            onMouseMove={handlePointerMove}
            onMouseUp={endPointer}
            onMouseLeave={endPointer}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget || e.altKey || e.button === 1) {
                panStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
              }
            }}
          >
            {/* Compact floating toolbar */}
            <div className="absolute top-2 left-2 z-40 flex items-center gap-0.5 rounded-lg border bg-card/95 p-1 shadow-sm backdrop-blur">
              {(
                [
                  {
                    key: "in",
                    title: "Zoom in",
                    icon: Plus,
                    onClick: () => setZoom((z) => Math.min(MAX_ZOOM, z + 0.25)),
                  },
                  {
                    key: "out",
                    title: "Zoom out",
                    icon: Minus,
                    onClick: () => setZoom((z) => Math.max(MIN_ZOOM, z - 0.25)),
                  },
                  { key: "fit", title: "Fit to screen", icon: Maximize, onClick: fitToScreen },
                  {
                    key: "pan",
                    title: panMode ? "Pan mode: on" : "Pan mode: off",
                    icon: Hand,
                    onClick: () => setPanMode((p) => !p),
                    active: panMode,
                  },
                  { key: "reset", title: "Reset view", icon: RotateCcw, onClick: fitToScreen },
                ] as const
              ).map((t) => (
                <button
                  key={t.key}
                  type="button"
                  title={t.title}
                  aria-label={t.title}
                  aria-pressed={"active" in t ? t.active : undefined}
                  onMouseDown={(e) => e.stopPropagation()}
                  onClick={t.onClick}
                  className={`grid h-7 w-7 place-items-center rounded-md text-heading transition hover:bg-accent ${
                    "active" in t && t.active ? "bg-primary text-primary-foreground" : ""
                  }`}
                >
                  <t.icon className="h-3.5 w-3.5" />
                </button>
              ))}
              <span className="px-1 text-[10px] tabular-nums text-muted-foreground">
                {Math.round(zoom * 100)}%
              </span>
            </div>

            <div
              className="relative h-full"
              style={{
                aspectRatio: String(naturalRatio),
                maxWidth: "100%",
                maxHeight: "100%",
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: "center center",
              }}
            >
              <img
                ref={imgRef}
                src={view.dataUrl}
                alt="Back-view photograph"
                className={`block h-full w-full select-none object-contain ${panMode ? "cursor-grab" : "cursor-crosshair"}`}
                draggable={false}
                onClick={handleImageClick}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  if (el.naturalWidth && el.naturalHeight) {
                    setNaturalRatio(el.naturalWidth / el.naturalHeight);
                  }
                  readMetrics();
                }}
                onMouseDown={(e) => {
                  if (panMode || e.altKey || e.button === 1) {
                    panStart.current = {
                      x: e.clientX,
                      y: e.clientY,
                      px: pan.x,
                      py: pan.y,
                    };
                  }
                }}
              />


              {/* Automatic reference geometry (Phase B2) — non-interactive.
                  Derived live from landmark coordinates; hiding a layer never
                  stops it being computed. */}
              <svg
                className="pointer-events-none absolute inset-0 z-[5] h-full w-full"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {show.plumb && geometry.plumb && (
                  <line
                    x1={geometry.plumb.x * 100}
                    y1={0}
                    x2={geometry.plumb.x * 100}
                    y2={100}
                    stroke="#8B5CF6"
                    strokeWidth={1}
                    strokeDasharray="6 5"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {show.central && geometry.centralReference && (
                  <line
                    x1={geometry.centralReference.a.x * 100}
                    y1={geometry.centralReference.a.y * 100}
                    x2={geometry.centralReference.b.x * 100}
                    y2={geometry.centralReference.b.y * 100}
                    stroke="#6B7280"
                    strokeWidth={1.5}
                    strokeDasharray="5 4"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {show.shoulder && geometry.shoulderLine && (
                  <line
                    x1={geometry.shoulderLine.a.x * 100}
                    y1={geometry.shoulderLine.a.y * 100}
                    x2={geometry.shoulderLine.b.x * 100}
                    y2={geometry.shoulderLine.b.y * 100}
                    stroke="#1E90FF"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {show.pelvic && geometry.pelvicLine && (
                  <line
                    x1={geometry.pelvicLine.a.x * 100}
                    y1={geometry.pelvicLine.a.y * 100}
                    x2={geometry.pelvicLine.b.x * 100}
                    y2={geometry.pelvicLine.b.y * 100}
                    stroke="#F97316"
                    strokeWidth={1.5}
                    vectorEffect="non-scaling-stroke"
                  />
                )}
                {showLabels && livePreview && geometry.shoulderLine && (
                  <text
                    x={Math.max(geometry.shoulderLine.a.x, geometry.shoulderLine.b.x) * 100 + 1.5}
                    y={((geometry.shoulderLine.a.y + geometry.shoulderLine.b.y) / 2) * 100 - 1}
                    fill="#1E90FF"
                    fontSize="3"
                    className="select-none"
                  >
                    {fmt1(livePreview.shoulderTilt)}°
                  </text>
                )}
                {showLabels && livePreview && geometry.pelvicLine && (
                  <text
                    x={Math.max(geometry.pelvicLine.a.x, geometry.pelvicLine.b.x) * 100 + 1.5}
                    y={((geometry.pelvicLine.a.y + geometry.pelvicLine.b.y) / 2) * 100 - 1}
                    fill="#F97316"
                    fontSize="3"
                    className="select-none"
                  >
                    {fmt1(livePreview.pelvicTilt)}°
                  </text>
                )}
                {showLabels && livePreview && geometry.gluteal && geometry.c7 && (
                  <>
                    {/* Horizontal deviation guide between the C7 plumb line and
                        the gluteal cleft. */}
                    <line
                      x1={geometry.c7.x * 100}
                      y1={geometry.gluteal.y * 100}
                      x2={geometry.gluteal.x * 100}
                      y2={geometry.gluteal.y * 100}
                      stroke="#16A34A"
                      strokeWidth={1}
                      vectorEffect="non-scaling-stroke"
                    />
                    <text
                      x={((geometry.c7.x + geometry.gluteal.x) / 2) * 100}
                      y={geometry.gluteal.y * 100 - 1.5}
                      fill="#16A34A"
                      fontSize="3"
                      textAnchor="middle"
                      className="select-none"
                    >
                      {livePreview.deviationPercent === null
                        ? "—"
                        : `${fmt1(livePreview.deviationPercent)}%`}
                    </text>
                  </>
                )}
              </svg>

              {/* Geometry midpoints — small grey circles only, no text */}
              {show.midpoints &&
                (
                  [
                    ["shoulder-mid", geometry.shoulderMidpoint],
                    ["pelvic-mid", geometry.pelvicMidpoint],
                  ] as const
                ).map(([key, m]) =>
                  m ? (
                    <span
                      key={key}
                      className="pointer-events-none absolute z-[6] rounded-full"
                      style={{
                        left: `${m.x * 100}%`,
                        top: `${m.y * 100}%`,
                        width: 6,
                        height: 6,
                        background: "#6B7280",
                        border: "1px solid #ffffff",
                        transform: `translate(-50%, -50%) scale(${markerScale})`,
                      }}
                    />
                  ) : null,
                )}



              {/* Numbered landmark markers — the only interactive annotation layer */}
              {placed.map((p) => {
                const selected = selectedId === p.id;
                const active = activeId === p.id;
                const size = active ? 17 : 15;
                return (
                  <div
                    key={p.id}
                    className="absolute z-30"
                    style={{
                      left: `${p.x * 100}%`,
                      top: `${p.y * 100}%`,
                      transform: `translate(-50%, -50%) scale(${markerScale})`,
                    }}
                  >
                    {active && (
                      <span
                        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-ping rounded-full"
                        style={{
                          width: size + 8,
                          height: size + 8,
                          background: p.color,
                          opacity: 0.3,
                        }}
                      />
                    )}
                    <button
                      type="button"
                      aria-label={p.label}
                      title={p.short}
                      onMouseEnter={() => setHoveredId(p.id)}
                      onMouseLeave={() => setHoveredId((h) => (h === p.id ? null : h))}
                      onMouseDown={(ev) => {
                        ev.stopPropagation();
                        setSelectedId(p.id);
                        setDragPointId(p.id);
                      }}
                      onClick={(ev) => ev.stopPropagation()}
                      className="relative grid cursor-move place-items-center rounded-full font-bold text-white shadow-md transition-[width,height]"
                      style={{
                        width: size,
                        height: size,
                        fontSize: active ? 9 : 8,
                        lineHeight: 1,
                        background: p.color,
                        border: "2px solid #ffffff",
                        boxShadow: active ? "0 0 0 1.5px #1E90FF" : "0 1px 2px rgba(0,0,0,0.3)",
                        outline: selected ? "2px solid #F59E0B" : "none",
                        outlineOffset: 2,
                      }}
                    >
                      {p.order}
                    </button>
                    {hoveredId === p.id && (
                      <span
                        className="pointer-events-none absolute bottom-full left-1/2 mb-1 -translate-x-1/2 rounded bg-black/85 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-white"
                        role="tooltip"
                      >
                        {p.short}
                      </span>
                    )}
                  </div>
                );
              })}

            </div>
          </div>
          <p className="mt-1 px-1 text-[11px] text-muted-foreground">
            Drag the background, hold Alt and drag, or enable pan mode to move the image.
          </p>


          {/* Developer panel */}
          <details className="mt-3 rounded-lg border bg-background p-3 text-xs" data-print-hide>
            <summary className="cursor-pointer font-semibold text-heading">
              Back-View Coordinate Check
            </summary>
            <div className="mt-3 grid gap-1 text-[11px] text-muted-foreground sm:grid-cols-2">
              <span>
                Natural size: {metrics.naturalWidth} × {metrics.naturalHeight} px
              </span>
              <span>
                Displayed size: {metrics.displayedWidth} × {metrics.displayedHeight} px
              </span>
              <span>
                Image offsets: left {metrics.offsetLeft} px · top {metrics.offsetTop} px
              </span>
              <span>Zoom: {zoom.toFixed(2)}×</span>
              <span>
                Pan offset: x {Math.round(pan.x)} px · y {Math.round(pan.y)} px
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-2">Landmark</th>
                    <th className="py-1 pr-2">x norm</th>
                    <th className="py-1 pr-2">y norm</th>
                    <th className="py-1 pr-2">x disp</th>
                    <th className="py-1 pr-2">y disp</th>
                    <th className="py-1">Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {placed.map((p) => (
                    <tr key={p.id} className="border-t">
                      <td className="py-1 pr-2 text-heading">{p.label}</td>
                      <td className="py-1 pr-2 tabular-nums">{p.x.toFixed(4)}</td>
                      <td className="py-1 pr-2 tabular-nums">{p.y.toFixed(4)}</td>
                      <td className="py-1 pr-2 tabular-nums">
                        {Math.round(p.x * metrics.displayedWidth)}
                      </td>
                      <td className="py-1 pr-2 tabular-nums">
                        {Math.round(p.y * metrics.displayedHeight)}
                      </td>
                      <td className="py-1">{p.saved ? "Saved" : "Unsaved"}</td>
                    </tr>
                  ))}
                  {placed.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-2 text-muted-foreground">
                        No points placed yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <button type="button" className={`${btn} mt-3`} onClick={copyCoordinates}>
              <Copy className="h-3.5 w-3.5" />
              {copied ? "Copied" : "Copy Coordinate Data"}
            </button>
          </details>
        </div>

        {/* Guided landmark panel ~18% */}
        <aside className="flex w-full shrink-0 flex-col border-t bg-card lg:w-[280px] lg:border-t-0 lg:border-l xl:w-[310px]">
          <div className="flex-1 space-y-2 overflow-y-auto p-2.5">
            <p className="rounded-md border border-primary/30 bg-primary/5 px-2 py-1 text-[11px] text-heading">
              {ANATOMICAL_SIDE_GUIDE}
            </p>

            <section className="rounded-xl border border-teal-500/30 bg-teal-50/60 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <p className="text-[11px] font-semibold tracking-wide text-teal-700 uppercase">
                  Landmark Placement Guide
                </p>
                {protocol && !nextPoint && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                    ✓ {placed.length} / {protocol.points.length} Landmarks Placed
                  </span>
                )}
              </div>
              {protocol ? (
                nextPoint ? (
                  <>
                    <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-heading">
                      <Crosshair className="h-3.5 w-3.5 text-teal-600" />
                      Click {nextPoint.short}
                      <span className="ml-auto text-[10px] font-medium text-muted-foreground">
                        {placed.length}/{protocol.points.length}
                      </span>
                    </p>
                    {nextPoint.hint && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {nextPoint.hint}
                      </p>
                    )}
                  </>
                ) : null
              ) : (
                <p className="mt-1 text-xs text-heading">
                  Select a measurement protocol on the assessment page first.
                </p>
              )}

              {protocol && (
                <ol className="mt-1.5 space-y-px">
                  {protocol.points.map((def, i) => {
                    const point = placed.find((p) => p.id === def.id);
                    const current = nextPoint?.id === def.id;
                    const status = point ? "Completed" : current ? "Current" : "Pending";
                    return (
                      <li
                        key={def.id}
                        className={`flex items-center justify-between gap-2 rounded px-1.5 py-0.5 text-[11px] leading-tight ${
                          current
                            ? "bg-white ring-1 ring-teal-500/40"
                            : status === "Completed"
                              ? "bg-white/40"
                              : "bg-white/50"
                        }`}
                      >
                        <button
                          type="button"
                          className="flex min-w-0 items-center gap-1.5 text-left"
                          onClick={() => point && setSelectedId(def.id)}
                        >
                          <span
                            className={`w-3 shrink-0 text-center text-[10px] font-bold ${
                              status === "Completed"
                                ? "text-emerald-600"
                                : status === "Current"
                                  ? "text-amber-600"
                                  : "text-muted-foreground"
                            }`}
                            title={status}
                          >
                            {status === "Completed" ? "✓" : current ? "●" : "○"}
                          </span>
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: def.color }}
                            aria-hidden="true"
                          />
                          <span
                            className={`truncate ${current ? "font-semibold text-heading" : "text-muted-foreground"}`}
                          >
                            {def.short}
                          </span>
                        </button>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {i + 1}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}

              <div className="mt-2 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  className={btnSm}
                  onClick={() => {
                    if (!selectedId) return;
                    deleteBackPoint(selectedId);
                    setSelectedId(null);
                  }}
                  disabled={!selectedId}
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
                <button
                  type="button"
                  className={btnSm}
                  onClick={undoBackPoint}
                  disabled={placed.length === 0}
                >
                  <Undo2 className="h-3 w-3" /> Undo
                </button>
                <button
                  type="button"
                  className={btnSm}
                  onClick={resetBackPoints}
                  disabled={placed.length === 0}
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
                <button type="button" className={btnSm} onClick={requestRestart}>
                  <RotateCcw className="h-3 w-3" /> Restart
                </button>
              </div>
            </section>


            {/* Display Options — geometry layer toggles */}
            <section className="rounded-xl border bg-background">
              <button
                type="button"
                onClick={() => setDisplayOpen((o) => !o)}
                aria-expanded={displayOpen}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold tracking-wide text-primary uppercase"
              >
                Display Options
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${displayOpen ? "rotate-180" : ""}`}
                />
              </button>
              {displayOpen && (
                <div className="space-y-1.5 px-3 pb-3">
                  {(
                    [
                      ["plumb", "Plumb Line", "#8B5CF6"],
                      ["shoulder", "Shoulder Line", "#1E90FF"],
                      ["pelvic", "Pelvic Line", "#F97316"],
                      ["central", "Central Reference Line", "#6B7280"],
                      ["midpoints", "Midpoints", "#6B7280"],
                    ] as const
                  ).map(([key, label, color]) => (
                    <label key={key} className="flex items-center gap-2 text-[11px] text-heading">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-teal-600"
                        checked={show[key]}
                        onChange={(e) =>
                          setShow((s) => ({ ...s, [key]: e.target.checked }))
                        }
                      />
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ background: color }}
                        aria-hidden="true"
                      />
                      {label}
                    </label>
                  ))}
                  <label className="flex items-center gap-2 border-t pt-1.5 text-[11px] text-heading">
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-teal-600"
                      checked={showLabels}
                      onChange={(e) => setShowLabels(e.target.checked)}
                    />
                    Show Measurement Labels
                  </label>
                </div>
              )}
            </section>

            {/* Basic Back-View measurements */}
            <section className="rounded-xl border bg-background p-2.5">
              <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-primary uppercase">
                Basic Measurements
              </p>
              <BackMeasurementCards
                m={measurementsShown}
                preview={measurementsArePreview}
                compact
              />
              <BackMeasurementCheck m={measurementsShown} />
            </section>


            {/* Collapsed-by-default developer coordinate list */}
            <section className="rounded-xl border bg-background">
              <button
                type="button"
                onClick={() => setCoordsOpen((o) => !o)}
                aria-expanded={coordsOpen}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold tracking-wide text-primary uppercase"
              >
                Selected Anatomical Landmarks
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${coordsOpen ? "rotate-180" : ""}`}
                />
              </button>
              {coordsOpen && (
                <div className="px-3 pb-3">
                  {placed.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No points placed yet.</p>
                  ) : (
                    <table className="w-full text-left text-[11px]">
                      <thead className="text-muted-foreground">
                        <tr>
                          <th className="py-1 pr-2 font-medium">Landmark</th>
                          <th className="py-1 pr-2 font-medium">X</th>
                          <th className="py-1 font-medium">Y</th>
                        </tr>
                      </thead>
                      <tbody>
                        {placed.map((p: ClinicalPoint) => (
                          <tr
                            key={p.id}
                            onClick={() => setSelectedId(p.id)}
                            className={`cursor-pointer border-t ${selectedId === p.id ? "bg-amber-50" : ""}`}
                          >
                            <td className="py-1 pr-2 text-heading">{p.short}</td>
                            <td className="py-1 pr-2 tabular-nums">{p.x.toFixed(3)}</td>
                            <td className="py-1 tabular-nums">{p.y.toFixed(3)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {/* Derived geometry (development validation only) */}
                  <div className="mt-3 border-t pt-2">
                    <p className="mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                      Derived geometry
                    </p>
                    <dl className="space-y-0.5 text-[11px]">
                      {(
                        [
                          ["Shoulder midpoint", geometry.shoulderMidpoint],
                          ["Pelvic midpoint", geometry.pelvicMidpoint],
                          ["C7", geometry.c7],
                          ["Gluteal cleft", geometry.gluteal],
                        ] as const
                      ).map(([label, pt]) => (
                        <div key={label} className="flex justify-between gap-2">
                          <dt className="text-muted-foreground">{label}</dt>
                          <dd className="tabular-nums text-heading">
                            {pt ? `${pt.x.toFixed(3)}, ${pt.y.toFixed(3)}` : "—"}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-2 mb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
                      Geometry status
                    </p>
                    <ul className="space-y-0.5 text-[11px]">
                      {(
                        [
                          ["Shoulder Line", !!geometry.shoulderLine],
                          ["Pelvic Line", !!geometry.pelvicLine],
                          ["Plumb Line", !!geometry.plumb],
                          ["Central Reference", !!geometry.centralReference],
                        ] as const
                      ).map(([label, ok]) => (
                        <li key={label} className="flex justify-between gap-2">
                          <span className="text-muted-foreground">{label}</span>
                          <span className={ok ? "text-emerald-600" : "text-muted-foreground"}>
                            {ok ? "✓" : "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
            </section>


            <p className="text-[10px] italic text-muted-foreground">
              Source: Clinician-Selected Landmarks. Measurements preview the currently placed
              landmarks. Save all six required landmarks to view the saved results.
            </p>

            {/* Save action */}
            <div className="!mt-4 space-y-2">
              <button
                type="button"
                className={`inline-flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed ${
                  committed
                    ? "bg-teal-600 text-white disabled:bg-teal-600/80"
                    : "bg-primary text-primary-foreground hover:bg-primary/90 disabled:bg-primary/40"
                }`}
                onClick={handleSave}
                disabled={!allPlaced || saveState === "saving" || committed}
              >
                {saveState === "saving" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Saving measurement...
                  </>
                ) : committed ? (
                  <>
                    <Check className="h-4 w-4" /> Landmarks Saved
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />{" "}
                    {clinical.savedAt ? "Update Measurement & View Results" : "Save Measurement & View Results"}
                  </>
                )}
              </button>
              {!allPlaced && (
                <p className="text-[11px] text-muted-foreground">
                  Place all {protocol?.points.length ?? 6} required points to enable saving.
                </p>
              )}
              {committed && (
                <p className="flex items-center gap-1.5 rounded-md border border-teal-500/40 bg-teal-50 px-2.5 py-2 text-[11px] font-semibold text-teal-800">
                  <Check className="h-3.5 w-3.5 flex-shrink-0" /> Clinical landmarks saved
                  successfully.
                </p>
              )}
              {saveState === "error" && saveError && (
                <p className="flex items-start gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-2 text-[11px] font-semibold text-destructive">
                  <AlertTriangle className="mt-px h-3.5 w-3.5 flex-shrink-0" /> {saveError}
                </p>
              )}
              {clinical.savedAt && dirty && (
                <p className="text-[11px] font-medium text-amber-700">
                  Landmarks have changed since the last save.
                </p>
              )}
              {clinical.savedAt && (
                <p className="text-[11px] text-muted-foreground">
                  Last saved {formatDisplayDate(clinical.savedAt)} ·{" "}
                  {clinical.savedPoints?.length ?? 0} clinician-selected landmarks
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {pendingAction && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-xl border bg-card p-5 shadow-lg">
            <h2 className="text-sm font-semibold text-heading">
              You have unsaved landmark changes. Discard them?
            </h2>
            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={btn}
                onClick={() => setPendingAction(null)}
              >
                Continue Editing
              </button>
              <button
                type="button"
                onClick={discardPending}
                className="rounded-md bg-destructive px-3 py-1.5 text-xs font-semibold text-white hover:bg-destructive/90"
              >
                Discard Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Processing overlays are rendered at the root so they survive the
          route change into the results page. */}
    </div>

  );
}
