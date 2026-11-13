// Offline clinician account setup + sign in (VITE_AUTH_MODE=local).
// Password fields are cleared after every attempt and never persisted.
import { useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useLocalAuth } from "@/lib/local-auth-session";
import { createLocalAccount, isDesktopRuntime, verifyLocalLogin } from "@/lib/localAuth";

const inputCls =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary";

export function LocalAuthPanel() {
  const navigate = useNavigate();
  const { accountExists, loading, signIn, refreshAccountState } = useLocalAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const setup = accountExists === false;

  function clearSecrets() {
    setPassword("");
    setConfirm("");
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (setup) {
        if (!username.trim()) throw new Error("Username is required.");
        if (password.length < 10) throw new Error("Password must be at least 10 characters.");
        if (password !== confirm) throw new Error("Passwords do not match.");
        await createLocalAccount(username.trim(), password);
        clearSecrets();
        await refreshAccountState();
        setNotice("Local account created. Please sign in.");
      } else {
        const ok = await verifyLocalLogin(username.trim(), password);
        clearSecrets();
        if (!ok) throw new Error("Incorrect username or password.");
        signIn(username.trim());
        navigate({ to: "/", replace: true });
      }
    } catch (err) {
      clearSecrets();
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-sm rounded-xl border bg-card p-6 shadow-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <img src={"/posture-logo.png"} alt="Posture Assessment logo" className="h-16 w-16 object-contain" />
          <h1 className="mt-3 text-lg font-semibold text-heading">Posture Assessment</h1>
          <p className="text-xs text-muted-foreground">Physiotherapy Assessment System</p>
        </div>

        {!isDesktopRuntime() && (
          <p className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700">
            Local sign in runs only inside the desktop application.
          </p>
        )}

        <h2 className="mb-4 text-base font-semibold text-heading">
          {loading ? "Checking local account…" : setup ? "Set Up Local Clinician Account" : "Sign In"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-1">
            <label htmlFor="local-username" className="text-xs font-medium text-muted-foreground">
              Username
            </label>
            <input
              id="local-username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="local-password" className="text-xs font-medium text-muted-foreground">
              Password
            </label>
            <input
              id="local-password"
              type="password"
              autoComplete={setup ? "new-password" : "current-password"}
              required
              minLength={setup ? 10 : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={inputCls}
            />
          </div>

          {setup && (
            <div className="space-y-1">
              <label htmlFor="local-confirm" className="text-xs font-medium text-muted-foreground">
                Confirm Password
              </label>
              <input
                id="local-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={inputCls}
              />
            </div>
          )}

          {error && (
            <p className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p className="rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-primary">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || loading}
            className="w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {busy ? "Please wait…" : setup ? "Create Local Account" : "Sign In"}
          </button>
        </form>

        <p className="mt-4 text-center text-[11px] text-muted-foreground">
          Offline account stored on this device only. No patient data is kept here.
        </p>
      </div>
    </div>
  );
}
