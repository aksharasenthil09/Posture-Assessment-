import { useEffect, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

/**
 * Full-screen modal overlay shown during long-running processing steps
 * (landmark detection, clinical measurement save, report preparation).
 * Purely presentational — it never owns any processing logic.
 */
export function ProcessingOverlay({
  open,
  title,
  subtitle,
  variant = "spinner",
  messages,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  /** "report" swaps the spinner for a document icon inside a rotating ring. */
  variant?: "spinner" | "report";
  /** Rotating status lines, cycled every ~1.2s. Falls back to `subtitle`. */
  messages?: string[];
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!open || !messages || messages.length < 2) return;
    setIndex(0);
    const id = setInterval(() => setIndex((i) => (i + 1) % messages.length), 1200);
    return () => clearInterval(id);
  }, [open, messages]);

  if (!open) return null;

  const status = messages && messages.length > 0 ? messages[index % messages.length] : subtitle;

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-busy="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/40 backdrop-blur-sm animate-fade-in"
      onPointerDown={(e) => e.preventDefault()}
    >
      <div className="mx-4 flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-border bg-card px-8 py-9 text-center shadow-2xl animate-scale-in">
        <img
          src={"/posture-logo.png"}
          alt="Posture Assessment logo"
          className="h-14 w-auto"
        />

        {variant === "report" ? (
          <div className="relative flex h-24 w-24 items-center justify-center">
            <svg className="absolute inset-0 h-24 w-24 animate-spin" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                className="text-muted"
              />
              <circle
                cx="50"
                cy="50"
                r="44"
                fill="none"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray="70 210"
                className="text-primary"
              />
            </svg>
            <FileText className="h-10 w-10 text-primary" strokeWidth={1.75} />
          </div>
        ) : (
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        )}

        <div className="space-y-1.5">
          <p className="text-base font-bold text-heading">{title}</p>
          {status && (
            <p key={status} className="text-sm text-muted-foreground animate-fade-in">
              {status}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
