/**
 * Shared date formatting for the UI and generated reports.
 *
 * The application never displays clock times: only the calendar date is shown
 * (e.g. "07 Aug 2026"). Stored timestamps in SQLite keep their full precision.
 */
export function formatDisplayDate(value: Date | string | number): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Today's date, formatted for report headers and footers. */
export function formatToday(): string {
  return formatDisplayDate(new Date());
}
