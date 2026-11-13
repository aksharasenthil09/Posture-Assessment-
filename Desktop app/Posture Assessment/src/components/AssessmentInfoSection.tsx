import { useEffect } from "react";
import { AlertTriangle, Check, Loader2, User } from "lucide-react";
import { useCase } from "@/lib/case-store";
import { REF_MESSAGES } from "@/lib/patientRefCheck";
import { usePatientRefStatus } from "@/lib/usePatientRefStatus";
import { REF_REQUIRED_MESSAGE, invalidFieldCls } from "@/lib/requiredAssessmentInfo";
import { normalizePatientReferenceId } from "@/lib/patientReference";


function PatientRefStatusMessage() {
  const status = usePatientRefStatus();
  if (status === "idle") return null;
  const text = REF_MESSAGES[status];
  if (status === "checking") {
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Loader2 className="h-3 w-3 animate-spin" />
        {text}
      </p>
    );
  }
  if (status === "available") {
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#16A34A]">
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        {text}
      </p>
    );
  }
  return (
    <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-destructive">
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
      <span>{text}</span>
    </p>
  );
}

/**
 * Shared "Assessment Information" block used by BOTH the Automatic Front/Side
 * workflow and the Clinical Back-View workflow. It binds directly to the single
 * shared case state (state.details) — there is no separate data model.
 */

const baseInput =
  "w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-sm text-foreground shadow-sm outline-none transition placeholder:text-placeholder";
const focusPrimary = "focus:border-primary focus:ring-2 focus:ring-primary/30";
const focusTeal = "focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20";
const labelCls = "mb-1 block text-xs font-medium text-heading";

function todayIso(): string {
  const d = new Date();
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function AssessmentInfoSection({
  accent = "primary",
  idPrefix = "case",
  referencePlaceholder = "e.g. PT-001",
  defaultDateToToday = false,
  wrapper = true,
}: {
  accent?: "primary" | "teal";
  idPrefix?: string;
  referencePlaceholder?: string;
  /** Prefill the assessment date with today when it is still empty. */
  defaultDateToToday?: boolean;
  /** Render the bordered card wrapper (false = fields only). */
  wrapper?: boolean;
}) {
  const { state, setDetails } = useCase();
  const details = state.details;
  const inputCls = `${baseInput} ${accent === "teal" ? focusTeal : focusPrimary}`;
  const refMissing = details.assessmentId.trim().length === 0;


  useEffect(() => {
    if (defaultDateToToday && !details.assessmentDate) {
      setDetails({ assessmentDate: todayIso() });
    }
  }, [defaultDateToToday, details.assessmentDate, setDetails]);

  const body = (
    <>
      <div className="mb-2 flex items-center gap-2">
        <User
          className={`h-4 w-4 ${accent === "teal" ? "text-teal-700" : "text-primary"}`}
        />
        <h3 className="text-sm font-semibold text-heading">Assessment Information</h3>
      </div>
      <div className="grid gap-x-3 gap-y-2 sm:grid-cols-2">
        <div>
          <label className={labelCls} htmlFor={`${idPrefix}-assessment-id`}>
            Study Case ID <span className="text-destructive">*</span>
          </label>
          <input
            id={`${idPrefix}-assessment-id`}
            required
            aria-invalid={refMissing}
            maxLength={50}
            className={`${inputCls} ${refMissing ? invalidFieldCls : ""}`}
            placeholder={referencePlaceholder}
            value={details.assessmentId}
            onChange={(e) => setDetails({ assessmentId: e.target.value })}
            onBlur={(e) =>
              setDetails({ assessmentId: normalizePatientReferenceId(e.target.value) })
            }
          />
          {refMissing ? (
            <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-destructive">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              <span>{REF_REQUIRED_MESSAGE}</span>
            </p>
          ) : (
            <PatientRefStatusMessage />
          )}
        </div>

        <div>
          <label className={labelCls} htmlFor={`${idPrefix}-date`}>
            Assessment Date
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            className={inputCls}
            value={details.assessmentDate}
            onChange={(e) => setDetails({ assessmentDate: e.target.value })}
          />
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
        Photographs are processed on this device only and are never uploaded or
        stored. Use an anonymous Study Case ID — never a patient name.
      </p>
    </>
  );

  if (!wrapper) return body;
  return (
    <section
      className={
        accent === "teal"
          ? "rounded-xl border border-teal-500/30 bg-white p-4 shadow-sm"
          : "rounded-xl border bg-card p-4 shadow-sm"
      }
    >
      {body}
    </section>
  );
}
