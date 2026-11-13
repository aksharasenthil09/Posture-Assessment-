/**
 * Thin, narrowly scoped bridge to the Rust local-authentication commands.
 * Passwords are passed straight through to Rust; nothing is cached, logged or
 * persisted on the JavaScript side.
 */
export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

async function call<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktopRuntime()) {
    throw new Error("Local sign in is only available in the desktop application.");
  }
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<T>(cmd, args);
}

export function localAccountExists(): Promise<boolean> {
  return call<boolean>("local_account_exists");
}

export function createLocalAccount(username: string, password: string): Promise<boolean> {
  return call<boolean>("create_local_account", { username, password });
}

export function verifyLocalLogin(username: string, password: string): Promise<boolean> {
  return call<boolean>("verify_local_login", { username, password });
}
