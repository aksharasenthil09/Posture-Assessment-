import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

/**
 * Shared, route-independent transition state.
 *
 * The upload page unmounts while navigating to the Landmark Review workspace,
 * so the "analysing" overlay cannot live inside it — otherwise the upload
 * screen flashes between overlay dismissal and the destination mount. This
 * provider lives above the router Outlet, so a single overlay stays painted
 * across the whole transition.
 */
export type TransitionPhase =
  | "idle"
  | "preparing_image"
  | "analysing_front"
  | "analysing_side"
  | "preparing_review"
  | "preparing_back_measurement"
  | "preparing_report"
  | "saving_back_measurement"
  | "navigating"
  | "error";

export type TransitionError = {
  title: string;
  message: string;
  /** Optional retry action rendered in the error dialog. */
  retry?: () => void;
};

type TransitionValue = {
  phase: TransitionPhase;
  /** True while a transition owns the screen (overlay visible). */
  busy: boolean;
  /** Visible failure, retained until the user dismisses or retries it. */
  error: TransitionError | null;
  setPhase: (phase: TransitionPhase) => void;
  /** Destination-ready signal: clears the overlay. */
  finish: () => void;
  /**
   * Abort a transition. When details are supplied the error stays visible
   * until the clinician dismisses it (never auto-cleared in the same tick).
   */
  fail: (error?: TransitionError | string) => void;
  dismissError: () => void;
};

const TransitionContext = createContext<TransitionValue | null>(null);

/** Safety net so a missed ready-signal can never lock the UI forever. */
const MAX_TRANSITION_MS = 20000;

export function TransitionProvider({ children }: { children: ReactNode }) {
  const [phase, setPhaseState] = useState<TransitionPhase>("idle");
  const [error, setError] = useState<TransitionError | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const setPhase = useCallback(
    (next: TransitionPhase) => {
      setPhaseState(next);
      if (next !== "idle" && next !== "error") setError(null);
      clearTimer();
      if (next !== "idle" && next !== "error") {
        timer.current = setTimeout(() => setPhaseState("idle"), MAX_TRANSITION_MS);
      }
    },
    [clearTimer],
  );

  const finish = useCallback(() => {
    clearTimer();
    setPhaseState("idle");
  }, [clearTimer]);

  const fail = useCallback(
    (failure?: TransitionError | string) => {
      clearTimer();
      // The loading overlay stops immediately; the error dialog takes over and
      // is only removed on dismiss / retry / a new action.
      setPhaseState("idle");
      if (failure) {
        setError(
          typeof failure === "string"
            ? { title: "Analysis could not be completed", message: failure }
            : failure,
        );
      }
    },
    [clearTimer],
  );

  const dismissError = useCallback(() => setError(null), []);

  useEffect(() => clearTimer, [clearTimer]);

  const value = useMemo<TransitionValue>(
    () => ({
      phase,
      busy: phase !== "idle" && phase !== "error",
      error,
      setPhase,
      finish,
      fail,
      dismissError,
    }),
    [phase, error, setPhase, finish, fail, dismissError],
  );

  return (
    <TransitionContext.Provider value={value}>{children}</TransitionContext.Provider>
  );
}

export function useTransitionState(): TransitionValue {
  const ctx = useContext(TransitionContext);
  if (!ctx) throw new Error("useTransitionState must be used within TransitionProvider");
  return ctx;
}

/* ------------------------------------------------------------------ */
/* Failure messages                                                     */
/* ------------------------------------------------------------------ */

export const ANALYSIS_ERROR_MESSAGES = {
  no_pose:
    "Required anatomical landmarks could not be detected. Please review the photograph or upload another image.",
  image_unreadable:
    "The selected image could not be processed. Please choose another image.",
  init_failed: "Posture analysis could not be started. Please try again.",
  resources_unavailable:
    "Posture analysis resources could not be loaded. Please check the connection and try again.",
  multiple:
    "More than one person was detected in the photograph. Please upload an image containing a single subject.",
} as const;

/** Maps a raw technical error to the most specific safe clinical message. */
export function analysisErrorMessage(raw: unknown): string {
  const text = (
    raw instanceof Error ? raw.message : typeof raw === "string" ? raw : ""
  ).toLowerCase();
  if (!text) return ANALYSIS_ERROR_MESSAGES.init_failed;
  if (text.includes("image failed to load") || text.includes("decode")) {
    return ANALYSIS_ERROR_MESSAGES.image_unreadable;
  }
  if (
    text.includes("fetch") ||
    text.includes("network") ||
    text.includes("load failed") ||
    text.includes("wasm") ||
    text.includes(".task")
  ) {
    return ANALYSIS_ERROR_MESSAGES.resources_unavailable;
  }
  return ANALYSIS_ERROR_MESSAGES.init_failed;
}


/** Rotating status lines for the report-preparation overlay. */
export const REPORT_STATUS_MESSAGES = [
  "Detecting landmarks...",
  "Calculating measurements...",
  "Preparing report...",
  "Loading assessment...",
];

/** Copy shown in the shared overlay for each phase. */
export function transitionCopy(phase: TransitionPhase): {
  title: string;
  subtitle: string;
} {
  switch (phase) {
    case "preparing_report":
      return {
        title: "Preparing Assessment Report",
        subtitle: "Loading assessment...",
      };
    case "analysing_front":
      return {
        title: "Analysing Front View",
        subtitle: "Detecting anatomical landmarks and calculating posture measurements...",
      };
    case "analysing_side":
      return {
        title: "Analysing Side View",
        subtitle: "Detecting anatomical landmarks and calculating posture measurements...",
      };
    case "preparing_back_measurement":
      return {
        title: "Preparing Clinical Measurement",
        subtitle: "Loading the photograph and preparing landmark placement...",
      };
    case "saving_back_measurement":
      return {
        title: "Saving Clinical Measurements",
        subtitle: "Calculating measurements and preparing the assessment report...",
      };
    case "preparing_image":
      return {
        title: "Preparing Image",
        subtitle: "Optimising photograph for posture analysis...",
      };
    case "navigating":
    case "preparing_review":
    default:
      return {
        title: "Preparing Landmark Review",
        subtitle: "Loading landmarks and measurements...",
      };
  }
}
