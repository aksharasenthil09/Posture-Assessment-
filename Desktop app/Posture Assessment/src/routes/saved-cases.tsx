import { formatDisplayDate } from "@/lib/formatDate";
import { useCase } from "@/lib/case-store";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Search, FolderOpen, Loader2, AlertTriangle, Trash2, FileText, X, Printer } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  generateValidationReportPdf,
  ValidationReportEmptyError,
  VALIDATION_REPORT_EMPTY_MESSAGE,
  VALIDATION_REPORT_ERROR_MESSAGE,
  VALIDATION_REPORT_SUCCESS_MESSAGE,
} from "@/lib/validationReportPdf";
import {
  listAssessmentRecords,
  deleteAssessmentRecord,
  filterAssessmentRecords,
  
  RecordError,
  RECORD_DELETE_ERROR,
  RECORD_LIST_ERROR,
  type AssessmentRecord,
} from "@/lib/assessmentRecords";

const DELETE_CONFIRM_MESSAGE =
  "Delete this assessment record? This cannot be undone.";

export const Route = createFileRoute("/saved-cases")({
  head: () => ({
    meta: [
      { title: "Saved Cases — Posture Assessment" },
      {
        name: "description",
        content:
          "Browse and manage minimal anonymised assessment records: study case ID, assessment type, physiotherapist response and comments.",
      },
      { property: "og:title", content: "Saved Cases — Posture Assessment" },
      {
        property: "og:description",
        content: "Review stored anonymised assessment records.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SavedCases,
});

function ResponseBadge({ response }: { response: string }) {
  const tone =
    response === "Clinically Acceptable"
      ? "bg-teal-50 text-teal-800 ring-teal-500/40"
      : response === "Minor Corrections"
        ? "bg-amber-50 text-amber-800 ring-amber-500/40"
        : "bg-destructive/10 text-destructive ring-destructive/40";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${tone}`}
    >
      {response}
    </span>
  );
}

function SavedCases() {
  const navigate = useNavigate();
  const { startNewAssessment } = useCase();
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<AssessmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openRecord, setOpenRecord] = useState<AssessmentRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRecords(await listAssessmentRecords());
    } catch (error) {
      if (error instanceof RecordError && error.code === "unauthenticated") {
        setRecords([]);
        return;
      }
      console.error("[saved-cases] load failed", error);
      setLoadError(RECORD_LIST_ERROR);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(
    () => filterAssessmentRecords(records, query),
    [records, query],
  );

  async function handleDelete(item: AssessmentRecord) {
    if (!window.confirm(DELETE_CONFIRM_MESSAGE)) return;
    setActionError(null);
    setBusyId(item.id);
    try {
      await deleteAssessmentRecord(item.id);
      setRecords((prev) => prev.filter((r) => r.id !== item.id));
    } catch (error) {
      if (error instanceof RecordError && error.code === "unauthenticated") {
        setActionError(RECORD_DELETE_ERROR);
        return;
      }
      setActionError(
        error instanceof RecordError ? error.message : RECORD_DELETE_ERROR,
      );
    } finally {
      setBusyId(null);
    }
  }

  const [reportBusy, setReportBusy] = useState(false);
  const [reportMessage, setReportMessage] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);

  async function handleGenerateReport(mode: "save" | "print" = "save") {
    setReportBusy(true);
    setReportMessage(null);
    setReportError(null);
    try {
      await generateValidationReportPdf(mode);
      setReportMessage(VALIDATION_REPORT_SUCCESS_MESSAGE);
    } catch (error) {
      if (error instanceof RecordError && error.code === "unauthenticated") {
        setReportError(VALIDATION_REPORT_ERROR_MESSAGE);
        return;
      }
      console.error("[saved-cases] validation report failed", error);
      setReportError(
        error instanceof ValidationReportEmptyError
          ? VALIDATION_REPORT_EMPTY_MESSAGE
          : VALIDATION_REPORT_ERROR_MESSAGE,
      );
    } finally {
      setReportBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold text-heading">Saved Cases</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Minimal anonymised records only: Study Case ID, assessment type,
            physiotherapist response and comments. No photographs, landmarks or
            measurements are stored.
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <button
            type="button"
            onClick={() => void handleGenerateReport("save")}
            disabled={reportBusy}
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {reportBusy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileText className="h-4 w-4" />
            )}
            {reportBusy ? "Generating validation report…" : "Save PDF"}
          </button>
          <button
            type="button"
            onClick={() => void handleGenerateReport("print")}
            disabled={reportBusy}
            className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-heading transition hover:bg-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Printer className="h-4 w-4" />
            {reportBusy ? "Preparing PDF…" : "Print PDF"}
          </button>
          {reportMessage && (
            <p role="status" className="text-xs font-medium text-emerald-700">
              {reportMessage}
            </p>
          )}
          {reportError && (
            <p role="alert" className="text-xs font-medium text-destructive">
              {reportError}
            </p>
          )}
        </div>
      </div>

      <div className="mb-6 rounded-xl border bg-card p-4 shadow-sm">
        <label htmlFor="search" className="sr-only">
          Search saved records
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id="search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by study case ID, assessment type, response or comments"
            className="w-full rounded-md border border-input bg-background py-2.5 pl-10 pr-3 text-sm outline-none transition placeholder:text-placeholder focus:border-primary focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4" />
          <span>{actionError}</span>
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-6 text-sm text-foreground shadow-sm">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading saved records…
        </div>
      )}

      {!loading && loadError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive"
        >
          <p className="font-medium">{loadError}</p>
        </div>
      )}

      {!loading && !loadError && filtered.length > 0 && (
        <ul className="space-y-3">
          {filtered.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-start justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm transition hover:border-primary/50"
            >
              <button
                type="button"
                onClick={() => setOpenRecord(r)}
                className="min-w-0 flex-1 text-left"
              >
                <p className="text-sm font-semibold text-heading">
                  {r.studyCaseId}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {r.assessmentType} · Saved{" "}
                  {formatDisplayDate(r.updatedAt)}
                </p>
                <p className="mt-2 line-clamp-2 text-xs text-foreground">
                  <span className="text-muted-foreground">Comments: </span>
                  {r.comments || "—"}
                </p>
              </button>
              <div className="flex items-center gap-3">
                <ResponseBadge response={r.response} />
                <button
                  type="button"
                  onClick={() => setOpenRecord(r)}
                  className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-xs font-medium text-heading hover:bg-accent"
                >
                  Open
                </button>
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => void handleDelete(r)}
                  className="inline-flex items-center gap-2 rounded-md border border-destructive/40 bg-background px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busyId === r.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {openRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Validation record"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setOpenRecord(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl border bg-card p-6 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-4">
              <h2 className="text-lg font-semibold text-heading">
                Validation Record
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpenRecord(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-accent"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted-foreground">Study Case ID</dt>
                <dd className="font-medium text-heading">
                  {openRecord.studyCaseId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Assessment Type
                </dt>
                <dd className="text-foreground">{openRecord.assessmentType}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Physiotherapist Response
                </dt>
                <dd className="mt-1">
                  <ResponseBadge response={openRecord.response} />
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">
                  Physiotherapist Comments
                </dt>
                <dd className="whitespace-pre-wrap text-foreground">
                  {openRecord.comments || "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Saved Date</dt>
                <dd className="text-foreground">
                  {formatDisplayDate(openRecord.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      )}


      {!loading && !loadError && filtered.length === 0 && (
        <div className="rounded-xl border border-dashed bg-muted/30 px-6 py-16 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-primary">
            <FolderOpen className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-heading">
            {records.length === 0
              ? "No saved records found."
              : "No records match this search."}
          </h2>
          {records.length === 0 && (
            <button
              type="button"
              onClick={() => {
                startNewAssessment();
                void navigate({ to: "/automatic-assessment" });
              }}
              className="mt-5 inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Start New Assessment
            </button>
          )}
        </div>
      )}
    </div>
  );
}
