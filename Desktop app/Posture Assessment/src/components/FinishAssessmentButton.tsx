// Finish Assessment control for the offline desktop application.
//
// Clinical validation, record storage and PDF generation all happen on this
// device: the minimal validation record is written straight to local SQLite,
// so there is never a pending cloud sync to warn about.

import { useState } from "react";

/**
 * Finish button that performs the full memory purge (images, landmarks,
 * measurements, comments, blob URLs) through `onFinish`.
 */
export function FinishAssessmentButton({
  onFinish,
  disabled,
  label,
  className,
}: {
  onFinish: () => void;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={() => {
        setBusy(true);
        onFinish();
        setBusy(false);
      }}
      className={
        className ??
        "inline-flex items-center justify-center rounded-md bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
      }
    >
      {label}
    </button>
  );
}
