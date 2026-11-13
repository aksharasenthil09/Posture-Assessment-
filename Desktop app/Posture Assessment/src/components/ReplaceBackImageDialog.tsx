import { AlertTriangle } from "lucide-react";

/**
 * Confirmation shown before replacing the back-view photograph. Replacing the
 * image discards every landmark, geometry and measurement tied to the old one.
 */
export function ReplaceBackImageDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="replace-back-image-title"
        className="w-full max-w-md rounded-xl border bg-white p-5 shadow-lg"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangle className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h2 id="replace-back-image-title" className="text-sm font-semibold text-heading">
              Replace back-view image?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Replacing this image will remove all saved landmarks and measurements for
              the current back-view assessment.
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium text-heading hover:bg-accent"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-md bg-destructive px-3 py-1.5 text-xs font-semibold text-white hover:bg-destructive/90"
          >
            Replace and Reset
          </button>
        </div>
      </div>
    </div>
  );
}
