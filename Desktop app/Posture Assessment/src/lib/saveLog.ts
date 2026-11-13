// Development-only logging for the cloud save workflow.
const DEV = import.meta.env.DEV;

/** Temporary development logging — silenced in production builds. */
export function saveLog(...args: unknown[]) {
  if (DEV) console.log("[save-case]", ...args);
}
