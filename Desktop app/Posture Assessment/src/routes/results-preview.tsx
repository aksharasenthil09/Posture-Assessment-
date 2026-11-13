import { formatDisplayDate } from "@/lib/formatDate";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { RotateCcw, AlertTriangle, Maximize2, Save, Printer, FileDown, ChevronRight } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { useTransitionState } from "@/lib/transition-store";
import { runSaveTask } from "@/lib/saveTask";
import { toast } from "sonner";
import { usePatientRefStatus } from "@/lib/usePatientRefStatus";
import { resetPatientRefCache } from "@/lib/patientRefCheck";
import { INCOMPLETE_MESSAGE, warnIncompleteAssessmentInfo } from "@/lib/requiredAssessmentInfo";
import { hasConsentForAllUploadedViews } from "@/lib/consentStatus";
import {
  useCase,
  viewLabels,
  viewShortLabels,
  measurementsForView,
  viewIsAnalysable,
  viewIsUploaded,
  type ViewKey,
  type ViewData,
  type CaseState,
} from "../lib/case-store";
import { saveLog } from "@/lib/saveLog";
import { saveAutomaticCaseToCloud, cloudErrorMessage, getCloudCaseId } from "@/lib/cloudCases";
import {
  flushPendingValidations,
  VALIDATION_FLUSH_PARTIAL_MESSAGE,
} from "@/lib/pendingValidation";
import {
  UPDATE_FAILURE_MESSAGE,
  UPDATE_SUCCESS_MESSAGE,
  UPDATING_MESSAGE,
  getEditSession,
} from "@/lib/cloudEditSession";
import { FinishAssessmentButton } from "@/components/FinishAssessmentButton";
import { LOCAL_SAVE_MESSAGE } from "@/lib/localRecords";

const RECORD_SAVE_FAILED_MESSAGE =
  "This assessment record could not be saved to the local database. Please try again.";
import {
  RECORD_TYPE_BY_VIEW,
  RESPONSE_BY_STATUS,
} from "@/lib/assessmentRecords";

import { normalizePatientReferenceId } from "@/lib/patientReference";



import {
  elevatedShoulderLabel,
  shoulderTiltUnavailableMessage,
  absoluteAngleDifference,
  type ShoulderTiltOutcome,
} from "@/lib/postureMeasurements/shoulderTilt";
import {
  elevatedPelvisLabel,
  pelvicTiltUnavailableMessage,
  absolutePelvicAngleDifference,
  type PelvicTiltOutcome,
} from "@/lib/postureMeasurements/pelvicTilt";
import {
  trunkShiftDirectionLabel,
  trunkShiftUnavailableMessage,
  absoluteTrunkShiftDifference,
  type TrunkShiftOutcome,
} from "@/lib/postureMeasurements/trunkShift";
import {
  headTiltDirectionLabel,
  headTiltMethodLabel,
  headTiltUnavailableMessage,
  absoluteHeadTiltDifference,
  type HeadTiltOutcome,
} from "@/lib/postureMeasurements/headTilt";
import {
  shoulderPelvisAlignmentUnavailableMessage,
  absoluteShoulderPelvisDifference,
  type ShoulderPelvisAlignmentOutcome,
} from "@/lib/postureMeasurements/shoulderPelvisAlignment";
import {
  forwardHeadDirectionLabel,
  forwardHeadAlignmentUnavailableMessage,
  absoluteForwardHeadDifference,
  type ForwardHeadAlignmentOutcome,
} from "@/lib/postureMeasurements/forwardHeadAlignment";
import {
  torsoInclinationDirectionLabel,
  torsoInclinationUnavailableMessage,
  absoluteTorsoInclinationDifference,
  type TorsoInclinationOutcome,
} from "@/lib/postureMeasurements/torsoInclination";
import { getViewMeasurements } from "@/lib/postureMeasurements";


import { StepProgress } from "@/components/StepProgress";
import { generateAutomaticPdf } from "@/lib/autoReportPdf";

import type { StepProgressStep } from "@/components/StepProgress";

export const Route = createFileRoute("/results-preview")({
  head: () => ({
    meta: [
      { title: "Posture Assessment Report — Results Preview" },
      {
        name: "description",
        content:
          "Structured three-view posture assessment report showing calculated measurements from AI and expert-corrected landmarks.",
      },
      { property: "og:title", content: "Posture Assessment Report — Results Preview" },
      {
        property: "og:description",
        content: "Structured three-view posture assessment report preview.",
      },
    ],
  }),
  component: ResultsPreview,
});

const NOT_YET = "Not yet calculated";

function MeasurementRow({
  label,
  children,
  details,
}: {
  label: string;
  children: React.ReactNode;
  details?: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-card p-3 shadow-sm">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <div className="mt-1 text-sm text-foreground">{children}</div>
      {details && (
        <details className="mt-2">
          <summary className="cursor-pointer text-[11px] font-medium text-primary">
            View Details
          </summary>
          <div className="mt-2 space-y-2">{details}</div>
        </details>
      )}
    </div>
  );
}

function NotYet() {
  return <p className="text-sm italic text-muted-foreground">{NOT_YET}</p>;
}

function SourceBadge({ source }: { source: "ai" | "expert" }) {
  return (
    <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
      {source === "expert" ? "Expert Corrected" : "AI Analysis"}
    </span>
  );
}


function ShoulderTiltCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: ShoulderTiltOutcome;
  expertOutcome: ShoulderTiltOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Shoulder Tilt"
      details={
        primary ? (
          <>
            <div className="text-xs text-[#4A4A4A]">
              <p className="font-semibold text-heading">Landmarks</p>
              <ul className="ml-4 list-disc">
                <li>Left Shoulder</li>
                <li>Right Shoulder</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              Source:{" "}
              <span className="font-semibold text-heading">
                {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
              </span>
            </p>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.angleDegreesRounded}°
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.angleDegreesRounded}°
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absoluteAngleDifference(
                      aiOutcome.angleDegrees,
                      expertOutcome.angleDegrees,
                    )}
                    °
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.angleDegreesRounded}°
          </span>
          <p className="text-sm font-semibold text-heading">
            {elevatedShoulderLabel(primary.elevated)}
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {shoulderTiltUnavailableMessage(aiOutcome.reason)}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}


function getShoulderTilt(
  state: CaseState,
  viewKey: ViewKey,
): { ai: ShoulderTiltOutcome; expert: ShoulderTiltOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.shoulderTilt) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.shoulderTilt;
}

function getPelvicTilt(
  state: CaseState,
  viewKey: ViewKey,
): { ai: PelvicTiltOutcome; expert: PelvicTiltOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.pelvicTilt) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.pelvicTilt;
}

function getTrunkShift(
  state: CaseState,
  viewKey: ViewKey,
): { ai: TrunkShiftOutcome; expert: TrunkShiftOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.trunkShift) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.trunkShift;
}

function getHeadTilt(
  state: CaseState,
  viewKey: ViewKey,
): { ai: HeadTiltOutcome; expert: HeadTiltOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.headTilt) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.headTilt;
}

function getShoulderPelvisAlignment(
  state: CaseState,
  viewKey: ViewKey,
): { ai: ShoulderPelvisAlignmentOutcome; expert: ShoulderPelvisAlignmentOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.shoulderPelvisAlignment) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.shoulderPelvisAlignment;
}

function getForwardHeadAlignment(
  state: CaseState,
  viewKey: ViewKey,
): { ai: ForwardHeadAlignmentOutcome; expert: ForwardHeadAlignmentOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.forwardHeadAlignment) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.forwardHeadAlignment;
}

function getTorsoInclination(
  state: CaseState,
  viewKey: ViewKey,
): { ai: TorsoInclinationOutcome; expert: TorsoInclinationOutcome | null } {
  const m = getViewMeasurements(state, viewKey);
  if (!m.torsoInclination) {
    return { ai: { available: false, reason: "view_not_supported" }, expert: null };
  }
  return m.torsoInclination;
}





function TrunkShiftCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: TrunkShiftOutcome;
  expertOutcome: TrunkShiftOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Trunk Shift"
      details={
        primary ? (
          <>
            <p className="text-xs text-muted-foreground">
              Normalized displacement:{" "}
              <span className="font-semibold text-heading tabular-nums">
                {primary.shiftPercentRounded.toFixed(1)}%
              </span>
            </p>
            <div className="text-xs text-[#4A4A4A]">
              <p className="font-semibold text-heading">Landmarks</p>
              <ul className="ml-4 list-disc">
                <li>Left Shoulder</li>
                <li>Right Shoulder</li>
                <li>Left Hip</li>
                <li>Right Hip</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              Source:{" "}
              <span className="font-semibold text-heading">
                {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
              </span>
            </p>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.shiftPercentRounded.toFixed(1)}%
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.shiftPercentRounded.toFixed(1)}%
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absoluteTrunkShiftDifference(
                      aiOutcome.shiftPercent,
                      expertOutcome.shiftPercent,
                    ).toFixed(1)}
                    %
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.shiftPercentRounded.toFixed(1)}%
          </span>
          <p className="text-sm font-semibold text-heading">
            {trunkShiftDirectionLabel(primary.direction)}
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {trunkShiftUnavailableMessage(aiOutcome.reason)}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}


function PelvicTiltCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: PelvicTiltOutcome;
  expertOutcome: PelvicTiltOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Pelvic Tilt"
      details={
        primary ? (
          <>
            <div className="text-xs text-[#4A4A4A]">
              <p className="font-semibold text-heading">Landmarks</p>
              <ul className="ml-4 list-disc">
                <li>Left Hip</li>
                <li>Right Hip</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              Source:{" "}
              <span className="font-semibold text-heading">
                {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
              </span>
            </p>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.angleDegreesRounded}°
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.angleDegreesRounded}°
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absolutePelvicAngleDifference(
                      aiOutcome.angleDegrees,
                      expertOutcome.angleDegrees,
                    )}
                    °
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.angleDegreesRounded}°
          </span>
          <p className="text-sm font-semibold text-heading">
            {elevatedPelvisLabel(primary.elevated)}
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {pelvicTiltUnavailableMessage(aiOutcome.reason)}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}

function HeadTiltCard({
  viewKey,
  aiOutcome,
  expertOutcome,
}: {
  viewKey: ViewKey;
  aiOutcome: HeadTiltOutcome;
  expertOutcome: HeadTiltOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Head Tilt"
      details={
        primary ? (
          <>
            <p className="text-xs text-muted-foreground">
              Reference:{" "}
              <span className="font-semibold text-heading">
                {headTiltMethodLabel(primary.method)}
              </span>
            </p>
            <div className="text-xs text-[#4A4A4A]">
              <p className="font-semibold text-heading">Landmarks</p>
              <ul className="ml-4 list-disc">
                {primary.method === "eye_centres" ? (
                  <>
                    <li>Left Eye</li>
                    <li>Right Eye</li>
                  </>
                ) : (
                  <>
                    <li>Left Ear</li>
                    <li>Right Ear</li>
                  </>
                )}
              </ul>
            </div>
            {viewKey === "back" && (
              <p className="text-xs font-medium text-heading">
                Calculated from back-view head landmarks — physiotherapist review
                required.
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Source:{" "}
              <span className="font-semibold text-heading">
                {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
              </span>
            </p>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.angleDegreesRounded.toFixed(1)}°
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.angleDegreesRounded.toFixed(1)}°
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absoluteHeadTiltDifference(
                      aiOutcome.angleDegrees,
                      expertOutcome.angleDegrees,
                    ).toFixed(1)}
                    °
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.angleDegreesRounded.toFixed(1)}°
          </span>
          <p className="text-sm font-semibold text-heading">
            {headTiltDirectionLabel(primary.direction)}
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {headTiltUnavailableMessage(aiOutcome.reason, viewKeyToHeadTiltView(viewKey))}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}

function viewKeyToHeadTiltView(_v: ViewKey): "front" | "back" {
  return _v === "back" ? "back" : "front";
}

function ShoulderPelvisAlignmentCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: ShoulderPelvisAlignmentOutcome;
  expertOutcome: ShoulderPelvisAlignmentOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Shoulder–Pelvis Alignment"
      details={
        primary ? (
          <>
            <div className="grid grid-cols-2 gap-2 text-xs text-foreground">
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Shoulder Angle</p>
                <p className="font-semibold tabular-nums text-heading">
                  {primary.shoulder.angleDegreesRounded.toFixed(1)}°
                </p>
              </div>
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Pelvic Angle</p>
                <p className="font-semibold tabular-nums text-heading">
                  {primary.pelvic.angleDegreesRounded.toFixed(1)}°
                </p>
              </div>
            </div>
            <div className="text-xs text-[#4A4A4A]">
              <p className="font-semibold text-heading">Landmarks</p>
              <ul className="ml-4 list-disc">
                <li>Left Shoulder</li>
                <li>Right Shoulder</li>
                <li>Left Hip</li>
                <li>Right Hip</li>
              </ul>
            </div>
            <p className="text-xs text-muted-foreground">
              Source:{" "}
              <span className="font-semibold text-heading">
                {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
              </span>
            </p>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.differenceRounded.toFixed(1)}°
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.differenceRounded.toFixed(1)}°
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absoluteShoulderPelvisDifference(
                      aiOutcome.differenceDegrees,
                      expertOutcome.differenceDegrees,
                    ).toFixed(1)}
                    °
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.differenceRounded.toFixed(1)}°
          </span>
          <p className="text-sm font-semibold text-heading">
            Angular difference between shoulder and pelvic alignment.
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {shoulderPelvisAlignmentUnavailableMessage(aiOutcome.reason)}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}

function ForwardHeadAlignmentCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: ForwardHeadAlignmentOutcome;
  expertOutcome: ForwardHeadAlignmentOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
    <MeasurementRow
      label="Forward Head Alignment"
      details={
        primary ? (
          <>
            <div className="grid grid-cols-1 gap-1 text-xs text-foreground sm:grid-cols-2">
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Reference</p>
                <p className="font-semibold text-heading">Ear relative to shoulder</p>
              </div>
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Normalization</p>
                <p className="font-semibold text-heading">Torso length</p>
              </div>
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Selected Side</p>
                <p className="font-semibold text-heading">
                  {primary.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"}
                </p>
              </div>
              <div className="rounded-md border bg-background p-2">
                <p className="text-muted-foreground">Source</p>
                <p className="font-semibold text-heading">
                  {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
                </p>
              </div>
            </div>
            {aiOutcome.available && expertOutcome && expertOutcome.available && (
              <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                <p>
                  AI:{" "}
                  <span className="font-semibold tabular-nums">
                    {aiOutcome.displayedPercent.toFixed(1)}%
                  </span>
                </p>
                <p>
                  Expert Corrected:{" "}
                  <span className="font-semibold tabular-nums">
                    {expertOutcome.displayedPercent.toFixed(1)}%
                  </span>
                </p>
                <p>
                  Absolute Difference:{" "}
                  <span className="font-semibold tabular-nums">
                    {absoluteForwardHeadDifference(
                      aiOutcome.forwardHeadPercent,
                      expertOutcome.forwardHeadPercent,
                    ).toFixed(1)}
                    %
                  </span>
                </p>
              </div>
            )}
          </>
        ) : undefined
      }
    >
      {primary ? (
        <div className="space-y-1">
          <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
            {primary.displayedPercent.toFixed(1)}%
          </span>
          <p className="text-[11px] text-muted-foreground">of torso length</p>
          <p className="text-sm font-semibold text-heading">
            {forwardHeadDirectionLabel(primary.direction)}
          </p>
        </div>
      ) : !aiOutcome.available ? (
        <p className="text-[13px] italic text-muted-foreground">
          {forwardHeadAlignmentUnavailableMessage(aiOutcome.reason)}
        </p>
      ) : (
        <NotYet />
      )}
    </MeasurementRow>
  );
}



function ViewSection({
  viewKey,
  view,
  state,
  onOpenReview,
  defaultOpen = false,
}: {
  viewKey: ViewKey;
  view: ViewData;
  state: CaseState;
  onOpenReview: (v: ViewKey) => void;
  defaultOpen?: boolean;
}) {
  const uploaded = viewIsUploaded(view);
  const analysable = viewIsAnalysable(viewKey, view);
  const measurements = measurementsForView[viewKey];
  const viewSubtitle =
    viewKey === "side" && view.side
      ? view.side === "left"
        ? "Side View (Facing Left)"
        : "Side View (Facing Right)"
      : viewLabels[viewKey];

  const { ai: aiTilt, expert: expertTilt } = getShoulderTilt(state, viewKey);
  const { ai: aiPelvic, expert: expertPelvic } = getPelvicTilt(state, viewKey);
  const { ai: aiTrunk, expert: expertTrunk } = getTrunkShift(state, viewKey);
  const { ai: aiHead, expert: expertHead } = getHeadTilt(state, viewKey);
  const { ai: aiAlign, expert: expertAlign } = getShoulderPelvisAlignment(
    state,
    viewKey,
  );
  const { ai: aiFwdHead, expert: expertFwdHead } = getForwardHeadAlignment(
    state,
    viewKey,
  );
  const { ai: aiTorso, expert: expertTorso } = getTorsoInclination(
    state,
    viewKey,
  );

  

  const landmarksOutcome = state.landmarks[viewKey];
  const hasDetection = landmarksOutcome?.status === "success";
  const hasSavedExpert = Boolean(state.expertEdits[viewKey].saved);
  const activeSourceLabel = hasSavedExpert
    ? "Expert-Corrected Landmarks"
    : "AI Landmarks";

  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="rounded-xl border bg-card shadow-sm">
      <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2">
          <ChevronRight
            className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-90" : ""}`}
          />
          <div>
            <h2 className="text-base font-semibold text-heading">
              {viewLabels[viewKey]}
            </h2>
            {uploaded && (
              <p className="text-[11px] text-muted-foreground">
                {viewSubtitle}
                {hasDetection && <> · {activeSourceLabel}</>}
              </p>
            )}
          </div>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
            analysable
              ? "bg-green/15 text-green"
              : uploaded
                ? "bg-amber-100 text-amber-800"
                : "bg-muted text-muted-foreground"
          }`}
        >
          {analysable ? "Analysed" : uploaded ? "Excluded" : "Not Assessed"}
        </span>
      </button>
      {open && (
      <div className="border-t px-4 pb-4 pt-4">
      {!uploaded ? (
        <p className="rounded-md border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          Not Assessed
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="overflow-hidden rounded-lg border bg-muted/30">
              <img
                src={view.dataUrl!}
                alt={`${viewLabels[viewKey]} preview`}
                className="mx-auto max-h-60 w-auto object-contain"
              />
            </div>
            {analysable && (
              <button
                type="button"
                onClick={() => onOpenReview(viewKey)}
                className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-[11px] font-medium text-heading hover:bg-accent"
              >
                <Maximize2 className="h-3 w-3" />
                Review Landmarks
              </button>
            )}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Measurements
            </p>
            {analysable ? (
              <div className="mt-2 space-y-2">
                {measurements.map((m) => {
                  if (m === "Shoulder Tilt") {
                    return (
                      <ShoulderTiltCard
                        key={m}
                        aiOutcome={aiTilt}
                        expertOutcome={expertTilt}
                      />
                    );
                  }
                  if (m === "Pelvic Tilt") {
                    return (
                      <PelvicTiltCard
                        key={m}
                        aiOutcome={aiPelvic}
                        expertOutcome={expertPelvic}
                      />
                    );
                  }
                  if (m === "Trunk Shift") {
                    return (
                      <TrunkShiftCard
                        key={m}
                        aiOutcome={aiTrunk}
                        expertOutcome={expertTrunk}
                      />
                    );
                  }
                  if (m === "Head Tilt") {
                    return (
                      <HeadTiltCard
                        key={m}
                        viewKey={viewKey}
                        aiOutcome={aiHead}
                        expertOutcome={expertHead}
                      />
                    );
                  }
                  if (m === "Shoulder–Pelvis Alignment") {
                    return (
                      <ShoulderPelvisAlignmentCard
                        key={m}
                        aiOutcome={aiAlign}
                        expertOutcome={expertAlign}
                      />
                    );
                  }
                  if (m === "Forward Head Alignment") {
                    return (
                      <ForwardHeadAlignmentCard
                        key={m}
                        aiOutcome={aiFwdHead}
                        expertOutcome={expertFwdHead}
                      />
                    );
                  }
                  if (m === "Torso Inclination") {
                    return (
                      <TorsoInclinationCard
                        key={m}
                        aiOutcome={aiTorso}
                        expertOutcome={expertTorso}
                      />
                    );
                  }




                  return (
                    <MeasurementRow key={m} label={m}>
                      <NotYet />
                    </MeasurementRow>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 rounded-md border border-amber-400/60 bg-amber-50 p-3 text-xs text-heading">
                This image is not eligible for analysis (permission not confirmed or
                side selection missing). The measurement cannot be calculated from this
                photograph.
              </p>
            )}
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Comments
              </p>
              <p className="mt-1 whitespace-pre-wrap rounded-md border bg-background p-3 text-sm text-foreground">
                {view.reviewNotes.trim() || "—"}
              </p>
            </div>
          </div>
        </div>
      )}
      </div>
      )}
    </div>
    </section>
  );
}

function ResultsPreview() {
  const navigate = useNavigate();
  const { state, reset, setDetails, assessmentSessionId, clearAssessmentImages } =
    useCase();
  const [imagesCleared, setImagesCleared] = useState(false);
  /** True once a local PDF has been generated and downloaded in this session. */
  const [pdfDownloaded, setPdfDownloaded] = useState(false);
  const refStatus = usePatientRefStatus();
  // M1 — the one shared consent rule: consent on EVERY uploaded photograph.
  const requiredInfoMissing =
    state.details.assessmentId.trim().length === 0 ||
    !hasConsentForAllUploadedViews(state);

  const { details, views } = state;
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The save outcome is held in memory for this screen only.
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [missingField, setMissingField] = useState<"id" | "date" | null>(null);
  const infoRef = useRef<HTMLDivElement | null>(null);
  const saveTimeoutRef = useRef<number | null>(null);
  const transition = useTransitionState();

  // Destination-ready signal: clear the "Preparing Assessment Report" overlay
  // only once this page has mounted and painted.
  useEffect(() => {
    if (!transition.busy) return;
    let cancelled = false;
    const id = requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (!cancelled) transition.finish();
      }),
    );
    return () => {
      cancelled = true;
      cancelAnimationFrame(id);
    };
  }, [transition]);


  if (!details.assessmentId) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-2xl font-semibold text-heading">No active assessment</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Start a new assessment to view results.
        </p>
        <Link
          to="/automatic-assessment"
          className="mt-6 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Go to New Assessment
        </Link>
      </div>
    );
  }

  const viewKeys: ViewKey[] = ["front", "side"];
  const analysedKeys = viewKeys.filter((k) => viewIsAnalysable(k, views[k]));
  const uploadedKeys = viewKeys.filter((k) => viewIsUploaded(views[k]));
  const cloudSession = getEditSession();
  const cloudDirty = false;


  function handleStartOver() {
    if (
      window.confirm(
        "Start over? This will clear all assessment information, uploaded photographs, notes, and permissions.",
      )
    ) {
      reset();
      navigate({ to: "/automatic-assessment" });
    }
  }

  function openReview(v: ViewKey) {
    navigate({ to: "/landmark-review/$view", params: { view: v } });
  }

  function focusMissing(field: "id" | "date", message: string) {
    setMissingField(field);
    setSaveError(message);
    setSaveMessage(null);
    infoRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  /**
   * True when the duplicate check refers to a DIFFERENT patient's case. A
   * reference that resolves to the case this session already owns (an open
   * edit session, or a case saved earlier from this session) is an in-place
   * update, not a conflict.
   */
  function duplicateBlocksSave(): boolean {
    if (refStatus !== "duplicate") return false;
    const own =
      getEditSession()?.caseId ??
      getCloudCaseId("automatic", normalizePatientReferenceId(details.assessmentId));
    return !own;
  }

  /** Returns an error message when the case is not ready to be saved. */
  function validateCase(): string | null {
    if (!details.assessmentId.trim()) {
      focusMissing("id", "Enter a Study Case ID before saving.");
      toast.error("Enter a Study Case ID before saving.");
      return "invalid";
    }
    if (!hasConsentForAllUploadedViews(state)) {
      setMissingField(null);
      setSaveMessage(null);
      setSaveError(INCOMPLETE_MESSAGE);
      warnIncompleteAssessmentInfo();
      return "invalid";
    }
    if (duplicateBlocksSave()) {
      setMissingField(null);
      setSaveMessage(null);
      const message =
        "This Study Case ID already exists in another case. Enter a unique ID before saving.";
      setSaveError(message);
      toast.error(message);
      return "invalid";
    }
    if (!details.assessmentDate) {
      focusMissing("date", "Select an Assessment Date before saving.");
      toast.error("Select an Assessment Date before saving.");
      return "invalid";
    }

    if (analysedKeys.length === 0) {
      setMissingField(null);
      setSaveError("At least one analysed view is required.");
      setSaveMessage(null);
      toast.error("At least one analysed view is required.");
      return "invalid";
    }
    const incomplete = analysedKeys.find((k) => {
      const m = getViewMeasurements(state, k);
      return !Object.values(m).some(
        (pair) => pair && ((pair.expert ?? pair.ai) as { available: boolean }).available,
      );
    });
    if (incomplete) {
      setMissingField(null);
      const message = `Measurement results are missing for the ${viewShortLabels[incomplete]}. Complete the landmark review before saving.`;
      setSaveError(message);
      setSaveMessage(null);
      toast.error(message);
      return "invalid";
    }

    setMissingField(null);
    return null;
  }





  async function writeCase() {
    if (saving) return;
    saveLog("cloud save requested");

    // The whole transaction — cloud write, edit-session bookkeeping and the
    // pending-validation flush — is handed to the shared wrapper, so "Retry
    // Save" repeats exactly what the Save button does.
    const session = getEditSession();

    await runSaveTask<{ validationIncomplete: boolean }>({
      onStart: () => {
        setSaving(true);
        setSaveError(null);
        setSaveMessage(session ? UPDATING_MESSAGE : null);
      },
      operation: async () => {
        // M2 — pending validation is flushed only for THIS assessment session,
        // and only against the UUID this save resolved to.
        let validationIncomplete = false;
        const flushForCase = async (caseId: string) => {
          const result = await flushPendingValidations(caseId, assessmentSessionId);
          if (result.failed.length > 0) validationIncomplete = true;
          saveLog("pending validation flush", result);
        };

        // A case opened from the cloud is UPDATED in place (same UUID); only a
        // brand-new assessment inserts a new case row.
        // Results-only model: saving upserts one minimal record per view.
        const summary = await saveAutomaticCaseToCloud(state);
        await flushForCase(summary.caseId);
        saveLog("cloud save summary", summary);

        return { validationIncomplete };
      },
      onSuccess: ({ validationIncomplete }) => {
        // C3 — completed cases are never copied into browser storage.
        setSavedAt(new Date().toISOString());
        // The duplicate-check cache now holds a stale "available" result for
        // this reference; refresh it so a follow-up save resolves correctly.
        resetPatientRefCache();
        if (validationIncomplete) {
          // Partial success: the case row is safe, the validation row is not.
          // The entry stays pending so the clinician can retry validation.
          setSaveMessage(null);
          setSaveError(VALIDATION_FLUSH_PARTIAL_MESSAGE);
          toast.warning(VALIDATION_FLUSH_PARTIAL_MESSAGE);
        } else {
          setSaveError(null);
          const message = session ? UPDATE_SUCCESS_MESSAGE : LOCAL_SAVE_MESSAGE;
          setSaveMessage(message);
          toast.success(message);
        }
      },
      onFailure: () => {
        // Local write failed: the clinical validation stays valid in memory
        // and the clinician can retry saving the minimal record.
        saveLog("local record save failed");
        setSaveMessage(null);
        setSaveError(RECORD_SAVE_FAILED_MESSAGE);
        toast.warning(RECORD_SAVE_FAILED_MESSAGE);
      },


      onSettled: () => {
        setSaving(false);
        if (saveTimeoutRef.current) window.clearTimeout(saveTimeoutRef.current);
      },
    });
  }



  function handleSaveCase() {
    saveLog("save button click detected");
    if (saving) return;
    const invalid = validateCase();
    saveLog("validation result", invalid ? "failed" : "passed");
    if (invalid) return;
    void writeCase();
  }


  async function handleSavePDF() {
    setSaveError(null);
    try {
      // Rendered and saved locally; the PDF is never uploaded.
      const outcome = await generateAutomaticPdf(state, "save");
      if (outcome === "saved") setPdfDownloaded(true);
    } catch {
      setSaveError("The PDF could not be generated. Please try again.");
    }
  }

  async function handlePrintPDF() {
    setSaveError(null);
    try {
      // Rendered locally into a temporary file that is removed after printing.
      const outcome = await generateAutomaticPdf(state, "print");
      if (outcome === "saved") setPdfDownloaded(true);
    } catch {
      setSaveError("The PDF could not be prepared for printing. Please try again.");
    }
  }


  const automaticSteps: StepProgressStep[] = [
    { label: "Upload Required Photographs", to: "/automatic-assessment" },
    { label: "Automatic Landmark Detection", to: "/automatic-assessment" },
    { label: "Review Measurements", to: "/landmark-review" },
    { label: "Complete Assessment", to: "/results-preview" },
  ];
  const defaultSteps: StepProgressStep[] = [
    { label: "Assessment Setup", to: "/automatic-assessment" },
    { label: "Results", to: "/results-preview" },
  ];
  const useAutomaticSteps = uploadedKeys.length > 0;

  return (
    <>
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-12" data-print-hide>

        <div data-print-hide>
          <StepProgress
            steps={useAutomaticSteps ? automaticSteps : defaultSteps}
            currentIndex={useAutomaticSteps ? 3 : 1}
          />
        </div>


      {/* Report header */}
      <div className="mb-8 rounded-xl border bg-card p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <img
            src={"/posture-logo.png"}
            alt="Posture Assessment logo"
            className="h-14 w-14 flex-shrink-0 object-contain"
          />
          <div>
            <p className="text-base font-semibold text-heading">POSTURE ASSESSMENT REPORT</p>
            <p className="text-xs text-muted-foreground">
              Physiotherapy Assessment System — PDF Report Preview
            </p>
          </div>
        </div>
      </div>

      {/* Group 1 — Automatic posture results */}
      <div className="print-avoid-break mb-3 border-l-4 border-primary pl-3">
        <h2 className="text-lg font-semibold text-heading">Automatic Posture Results</h2>
      </div>
      <div className="print-two-col grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-[55%_45%]">
        {(["front", "side"] as ViewKey[]).map((k) => (
          <ViewSection
            key={k}
            viewKey={k}
            view={views[k]}
            state={state}
            onOpenReview={openReview}
            defaultOpen
          />
        ))}
      </div>
      <p className="mt-5 text-[12px] italic text-muted-foreground" data-print-hide>
        These are image-based posture measurements and are not a clinical diagnosis.
      </p>




      {/* Case Information */}
      <section className="mt-4 rounded-xl border bg-card p-5 shadow-sm" ref={infoRef}>
        <h2 className="mb-4 text-sm font-semibold text-heading">Case Information</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div
            className={
              missingField === "id"
                ? "rounded-md p-2 ring-2 ring-destructive"
                : undefined
            }
          >
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Study Case ID</p>
            <p className="mt-1 text-sm font-semibold text-heading">
              {details.assessmentId || "—"}
            </p>
            {missingField === "id" && (
              <input
                autoFocus
                type="text"
                value={details.assessmentId}
                onChange={(e) => setDetails({ assessmentId: e.target.value })}
                onBlur={(e) =>
                  setDetails({
                    assessmentId: normalizePatientReferenceId(e.target.value),
                  })
                }
                placeholder="Study Case ID"
                className="mt-2 w-full rounded-md border border-destructive bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-destructive/30"
              />
            )}
          </div>
          <div
            className={
              missingField === "date"
                ? "rounded-md p-2 ring-2 ring-destructive"
                : undefined
            }
          >
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Assessment Date</p>
            <p className="mt-1 text-sm text-foreground">{details.assessmentDate || "—"}</p>
            {missingField === "date" && (
              <input
                autoFocus
                type="date"
                value={details.assessmentDate}
                onChange={(e) => setDetails({ assessmentDate: e.target.value })}
                className="mt-2 w-full rounded-md border border-destructive bg-background px-2 py-1.5 text-sm outline-none focus:ring-2 focus:ring-destructive/30"
              />
            )}
          </div>

          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Views Analysed</p>
            <p className="mt-1 text-sm text-foreground">
              {analysedKeys.length} of {uploadedKeys.length || 0} uploaded
            </p>
          </div>
        </div>
        {details.notes.trim() && (
          <div className="mt-4" data-print-hide>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              Clinical Notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{details.notes}</p>
          </div>
        )}
      </section>

      {/* Assessment Actions */}
      <section className="mt-4 rounded-xl border bg-card p-4 shadow-sm" data-print-hide>
        <h2 className="mb-3 text-sm font-semibold text-heading">Assessment Actions</h2>


        <div className="flex flex-col gap-3 lg:flex-row">
          {(!cloudSession || cloudDirty) && (
            // The button is never silently inert: every blocking condition is
            // reported by handleSaveCase (inline error + toast).
            <button
              type="button"
              onClick={handleSaveCase}
              disabled={saving}
              title={
                requiredInfoMissing
                  ? INCOMPLETE_MESSAGE
                  : refStatus === "duplicate"
                    ? "This Study Case ID already exists. Enter a unique ID to continue."
                    : undefined
              }
              className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 lg:w-auto"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving…" : cloudSession ? "Update Case" : "Save Case"}
            </button>
          )}


          <button
            type="button"
            onClick={handleSavePDF}
            disabled={analysedKeys.length === 0}
            title={
              analysedKeys.length === 0
                ? "Analyse at least one photograph first"
                : undefined
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-5 py-2.5 text-sm font-medium text-heading hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
          >
            <FileDown className="h-4 w-4" />
            Save PDF
          </button>
          <button
            type="button"
            onClick={handlePrintPDF}
            disabled={analysedKeys.length === 0}
            title={
              analysedKeys.length === 0
                ? "Analyse at least one photograph first"
                : undefined
            }
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-5 py-2.5 text-sm font-medium text-heading hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 lg:w-auto"
          >
            <Printer className="h-4 w-4" />
            Print PDF
          </button>
          <button
            type="button"
            onClick={handleStartOver}
            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-input bg-background px-5 py-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-primary lg:w-auto"
          >
            <RotateCcw className="h-4 w-4" />
            Start New Assessment
          </button>
        </div>


        {pdfDownloaded && !savedAt && (
          <div className="mt-4 rounded-md border border-emerald-500/40 bg-emerald-50 p-3 text-sm">
            <p className="font-medium text-emerald-800">
              PDF generated on this device. Nothing was uploaded.
            </p>
            <div className="mt-2">
              <FinishAssessmentButton
                disabled={imagesCleared}
                onFinish={() => {
                  clearAssessmentImages();
                  setImagesCleared(true);
                }}
                label={
                  imagesCleared
                    ? "Photographs cleared from memory"
                    : "Finish & Clear Assessment"
                }
              />
            </div>
          </div>
        )}


        {saveError && (
          <div className="mt-4 flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-heading">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-destructive" />
            {saveError}
          </div>
        )}

        {saveMessage && (
          <div className="mt-4 rounded-md border border-green/40 bg-green/10 p-3 text-sm text-foreground">
            <p className="flex items-center gap-2 font-medium">
              <span className="text-green">✓</span>
              {saveMessage}
            </p>
            {savedAt && (
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <FinishAssessmentButton
                  disabled={imagesCleared}
                  onFinish={() => {
                    clearAssessmentImages();
                    setImagesCleared(true);
                  }}
                  label={
                    imagesCleared
                      ? "Photographs cleared from memory"
                      : "Finish & Clear Assessment"
                  }
                />
                <Link
                  to="/saved-cases"
                  className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-xs font-medium text-heading hover:bg-accent"
                >
                  Return to Saved Cases
                </Link>
              </div>
            )}
          </div>
        )}


        {savedAt && (
          <p className="mt-3 text-xs text-muted-foreground">
            Status: Saved to cloud · {formatDisplayDate(savedAt)}
          </p>
        )}

      </section>


    </div>
    </>
  );
}


function TorsoInclinationCard({
  aiOutcome,
  expertOutcome,
}: {
  aiOutcome: TorsoInclinationOutcome;
  expertOutcome: TorsoInclinationOutcome | null;
}) {
  const primary =
    expertOutcome && expertOutcome.available
      ? expertOutcome
      : aiOutcome.available
        ? aiOutcome
        : null;

  return (
      <MeasurementRow
        label="Torso Inclination"
        details={
          primary ? (
            <>
              <div className="grid grid-cols-1 gap-1 text-xs text-foreground sm:grid-cols-2">
                <div className="rounded-md border bg-background p-2">
                  <p className="text-muted-foreground">Reference</p>
                  <p className="font-semibold text-heading">
                    Shoulder–Hip axis relative to vertical
                  </p>
                </div>
                <div className="rounded-md border bg-background p-2">
                  <p className="text-muted-foreground">Selected Side</p>
                  <p className="font-semibold text-heading">
                    {primary.side === "left" ? "Side View (Facing Left)" : "Side View (Facing Right)"}
                  </p>
                </div>
                <div className="rounded-md border bg-background p-2 sm:col-span-2">
                  <p className="text-muted-foreground">Source</p>
                  <p className="font-semibold text-heading">
                    {primary.source === "ai" ? "AI Analysis" : "Expert Corrected"}
                  </p>
                </div>
              </div>
              {aiOutcome.available && expertOutcome && expertOutcome.available && (
                <div className="rounded-md border bg-background p-2 text-xs text-foreground">
                  <p>
                    AI:{" "}
                    <span className="font-semibold tabular-nums">
                      {aiOutcome.displayedAngle.toFixed(1)}°
                    </span>
                  </p>
                  <p>
                    Expert Corrected:{" "}
                    <span className="font-semibold tabular-nums">
                      {expertOutcome.displayedAngle.toFixed(1)}°
                    </span>
                  </p>
                  <p>
                    Absolute Difference:{" "}
                    <span className="font-semibold tabular-nums">
                      {absoluteTorsoInclinationDifference(
                        aiOutcome.angle,
                        expertOutcome.angle,
                      ).toFixed(1)}
                      °
                    </span>
                  </p>
                </div>
              )}
            </>
          ) : undefined
        }
      >
        {primary ? (
          <div className="space-y-1">
            <span className="block text-2xl font-bold tabular-nums text-heading leading-none">
              {primary.displayedAngle.toFixed(1)}°
            </span>
            <p className="text-sm font-semibold text-heading">
              {torsoInclinationDirectionLabel(primary.direction)}
            </p>
          </div>
        ) : !aiOutcome.available ? (
          <p className="text-[13px] italic text-muted-foreground">
            {torsoInclinationUnavailableMessage(aiOutcome.reason)}
          </p>
        ) : (
          <NotYet />
        )}
      </MeasurementRow>
  );
}
