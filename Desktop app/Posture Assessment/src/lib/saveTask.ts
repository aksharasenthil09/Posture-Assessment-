// Save transaction runner for the offline desktop application.
//
// Every write goes to the local SQLite database on this device, so there is no
// connectivity handling, no offline banner and no retry-sync modal. The runner
// only sequences the caller's own bookkeeping around the local write.

export interface SaveTask<T> {
  /** Local write + any post-save bookkeeping that must succeed with it. */
  operation: () => Promise<T>;
  /** Runs before the attempt (spinner on, clear previous error). */
  onStart?: () => void;
  /** Runs after a successful attempt (success message, navigation, badges). */
  onSuccess?: (result: T) => void | Promise<void>;
  /** Runs after a failed attempt (error message). */
  onFailure?: (error: unknown) => void | Promise<void>;
  /** Always runs last (spinner off). */
  onSettled?: () => void;
}

/** Runs a full save transaction. Never throws — failures reach `onFailure`. */
export async function runSaveTask<T>(task: SaveTask<T>): Promise<void> {
  task.onStart?.();
  try {
    const result = await task.operation();
    await task.onSuccess?.(result);
  } catch (error) {
    console.error("[save-task] local save failed", error);
    await task.onFailure?.(error);
  } finally {
    task.onSettled?.();
  }
}
