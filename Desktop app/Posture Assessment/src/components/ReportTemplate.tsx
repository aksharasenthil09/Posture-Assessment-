import { formatDisplayDate } from "@/lib/formatDate";
import {
  viewLabels,
  viewShortLabels,
  viewIsAnalysable,
  viewIsUploaded,
  type ViewKey,
  type CaseState,
} from "@/lib/case-store";
import { getViewMeasurements } from "@/lib/postureMeasurements";
import { elevatedShoulderLabel } from "@/lib/postureMeasurements/shoulderTilt";
import { elevatedPelvisLabel } from "@/lib/postureMeasurements/pelvicTilt";
import { trunkShiftDirectionLabel } from "@/lib/postureMeasurements/trunkShift";
import { headTiltDirectionLabel } from "@/lib/postureMeasurements/headTilt";
import { forwardHeadDirectionLabel } from "@/lib/postureMeasurements/forwardHeadAlignment";
import { torsoInclinationDirectionLabel } from "@/lib/postureMeasurements/torsoInclination";
import { ReportFooter, REPORT_FOOTER_HEIGHT } from "@/components/ReportFooter";
import { PAGE_CONTENT_WIDTH_PX, PAGE_CONTENT_HEIGHT_PX } from "@/lib/reportPageGeometry";

/**
 * Dedicated single-page clinical report used ONLY for PDF generation.
 *
 * The template is rendered off-screen at exact A4 landscape pixel dimensions
 * (96 dpi, minus 10 mm margins) and rasterised — the Results webpage itself is
 * never printed. No navigation, badge, button or browser chrome is included.
 * No value is recalculated here: measurements come from the shared selector.
 */

/** A4 landscape printable box (10mm side/top margins, 13mm bottom margin). */
export const AUTO_REPORT_WIDTH = PAGE_CONTENT_WIDTH_PX;
export const AUTO_REPORT_HEIGHT = PAGE_CONTENT_HEIGHT_PX;
/** Height available to report content once the footer band is reserved. */
export const AUTO_CONTENT_HEIGHT = AUTO_REPORT_HEIGHT - REPORT_FOOTER_HEIGHT;

const ink = "#000000";
const blue = "#0B4F8C";
const grey = "#475569";
/** Footer disclaimer text (rendered inside the reserved footer band). */
export const AUTO_DISCLAIMER =
  "Disclaimer: These image-based posture observations are provided for research and validation purposes only. They are not a diagnosis and must be interpreted by a qualified clinician alongside a full physical examination.";

/** Very light frame used for the photograph containers. */
const frame = "#DCE7F2";

/** Annotated image height, trimmed slightly to reserve space for notes + footer. */
const IMAGE_HEIGHT = 270;

const NOT_CALCULATED = "Not yet calculated";

type Row = { label: string; value: string; interpretation: string };

function pick<T extends { available: boolean }>(
  pair: { ai: T; expert: T | null } | null,
): Extract<T, { available: true }> | null {
  if (!pair) return null;
  const chosen =
    pair.expert && pair.expert.available ? pair.expert : pair.ai.available ? pair.ai : null;
  return chosen as Extract<T, { available: true }> | null;
}

function buildRows(state: CaseState, viewKey: ViewKey): Row[] {
  const m = getViewMeasurements(state, viewKey);
  const rows: Row[] = [];
  const push = (
    label: string,
    pair: Parameters<typeof pick>[0],
    fmt: (v: never) => { value: string; interpretation: string },
  ) => {
    if (!pair) return;
    const v = pick(pair);
    if (!v) {
      rows.push({ label, value: NOT_CALCULATED, interpretation: "—" });
      return;
    }
    const out = fmt(v as never);
    rows.push({ label, value: out.value, interpretation: out.interpretation });
  };

  push("Head Tilt", m.headTilt, (v: never) => {
    const x = v as unknown as { angleDegreesRounded: number; direction: never };
    return {
      value: `${x.angleDegreesRounded.toFixed(1)}°`,
      interpretation: headTiltDirectionLabel(x.direction),
    };
  });
  push("Shoulder Tilt", m.shoulderTilt, (v: never) => {
    const x = v as unknown as { angleDegreesRounded: number; elevated: never };
    return {
      value: `${x.angleDegreesRounded.toFixed(1)}°`,
      interpretation: elevatedShoulderLabel(x.elevated),
    };
  });
  push("Pelvic Tilt", m.pelvicTilt, (v: never) => {
    const x = v as unknown as { angleDegreesRounded: number; elevated: never };
    return {
      value: `${x.angleDegreesRounded.toFixed(1)}°`,
      interpretation: elevatedPelvisLabel(x.elevated),
    };
  });
  push("Trunk Shift", m.trunkShift, (v: never) => {
    const x = v as unknown as { shiftPercentRounded: number; direction: never };
    return {
      value: `${x.shiftPercentRounded.toFixed(1)}%`,
      interpretation: trunkShiftDirectionLabel(x.direction),
    };
  });
  push("Shoulder–Pelvis Alignment", m.shoulderPelvisAlignment, (v: never) => {
    const x = v as unknown as { differenceRounded: number };
    return {
      value: `${x.differenceRounded.toFixed(1)}°`,
      interpretation: "Shoulder vs pelvic tilt difference",
    };
  });
  push("Forward Head Alignment", m.forwardHeadAlignment, (v: never) => {
    const x = v as unknown as { displayedPercent: number; direction: never };
    return {
      value: `${x.displayedPercent.toFixed(1)}%`,
      interpretation: forwardHeadDirectionLabel(x.direction),
    };
  });
  push("Torso Inclination", m.torsoInclination, (v: never) => {
    const x = v as unknown as { displayedAngle: number; direction: never };
    return {
      value: `${x.displayedAngle.toFixed(1)}°`,
      interpretation: torsoInclinationDirectionLabel(x.direction),
    };
  });

  return rows;
}

function ViewColumn({
  state,
  viewKey,
  imageUrl,
}: {
  state: CaseState;
  viewKey: ViewKey;
  imageUrl: string | null;
}) {
  const view = state.views[viewKey];
  const uploaded = viewIsUploaded(view);
  const analysable = uploaded && viewIsAnalysable(viewKey, view);
  const rows = analysable ? buildRows(state, viewKey) : [];
  const sideLabel =
    viewKey === "side" && view.side ? (view.side === "left" ? "Left side" : "Right side") : null;

  return (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
      <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: blue, lineHeight: 1.2 }}>
        {viewLabels[viewKey]}
        {sideLabel ? (
          <span style={{ fontSize: 10, fontWeight: 500, color: grey }}> · {sideLabel}</span>
        ) : null}
      </h2>

      <div
        style={{
          flex: "1 1 auto",
          minHeight: 0,
          maxHeight: IMAGE_HEIGHT,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: `1px solid ${frame}`,
          borderRadius: 3,
          background: "#FFFFFF",
          overflow: "hidden",
        }}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt=""
            style={{ maxHeight: "100%", maxWidth: "100%", objectFit: "contain" }}
          />
        ) : (
          <span style={{ fontSize: 10, color: grey }}>No photograph uploaded</span>
        )}
      </div>

      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}>
        <thead>
          <tr>
            {["Measurement", "Value", "Interpretation"].map((h, i) => (
              <th
                key={h}
                style={{
                  textAlign: "left",
                  fontSize: 11,
                  fontWeight: 700,
                  letterSpacing: "0.02em",
                  color: ink,
                  padding: "0 10px 5px 0",
                  width: i === 0 ? "38%" : i === 1 ? "19%" : "43%",
                }}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length > 0 ? (
            rows.map((r) => (
              <tr key={r.label}>
                <td
                  style={{
                    padding: "9px 10px 9px 0",
                    verticalAlign: "top",
                    fontSize: 11,
                    fontWeight: 700,
                    color: ink,
                  }}
                >
                  {r.label}
                </td>
                <td
                  style={{
                    padding: "9px 10px 9px 0",
                    verticalAlign: "top",
                    fontSize: 15,
                    fontWeight: 700,
                    color: ink,
                  }}
                >
                  {r.value}
                </td>
                <td
                  style={{
                    padding: "9px 0",
                    verticalAlign: "top",
                    fontSize: 11,
                    fontWeight: 700,
                    color: ink,
                  }}
                >
                  {r.interpretation}
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={3} style={{ padding: "4px 0", color: grey }}>
                {uploaded
                  ? "This photograph was not analysed."
                  : "No photograph uploaded for this view."}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

/** Space reserved on page 1 for the Clinical Notes body. */
export const AUTO_NOTES_MAX_HEIGHT = 68;
/** Total reserved band (heading + body) so the notes can never be clipped. */
export const AUTO_NOTES_BLOCK_HEIGHT = AUTO_NOTES_MAX_HEIGHT + 20;

export function ReportTemplate({
  state,
  images,
  notesContinued = false,
}: {
  state: CaseState;
  images: Partial<Record<ViewKey, string | null>>;
  /** When true the notes are printed on continuation pages instead. */
  notesContinued?: boolean;
}) {
  const { details } = state;
  const analysedViews = (["front", "side"] as ViewKey[])
    .filter((k) => viewIsUploaded(state.views[k]) && viewIsAnalysable(k, state.views[k]))
    .map((k) => viewShortLabels[k]);
  const generated = new Date();

  return (
    <div
      style={{
        width: AUTO_REPORT_WIDTH,
        height: AUTO_REPORT_HEIGHT,
        boxSizing: "border-box",
        background: "#FFFFFF",
        color: ink,
        fontFamily: "Helvetica, Arial, sans-serif",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: AUTO_CONTENT_HEIGHT,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 10,
          overflow: "hidden",
        }}
      >
        <header
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 14,
            borderBottom: `2px solid ${blue}`,
            paddingBottom: 8,
          }}
        >
          <img src={"/posture-logo.png"} alt="" style={{ height: 42, width: "auto" }} />
          <div style={{ flex: 1 }}>
            <h1 style={{ margin: 0, fontSize: 23, lineHeight: 1.1, fontWeight: 700, color: ink }}>
              Clinical Posture Assessment Report
            </h1>
            <p style={{ margin: "3px 0 0", fontSize: 11.5, color: blue, fontWeight: 600 }}>
              Physiotherapy Assessment System
            </p>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "auto auto",
              columnGap: 10,
              rowGap: 2,
              fontSize: 11,
              color: grey,
              textAlign: "right",
            }}
          >
            <span>Study Case ID</span>
            <strong style={{ color: ink }}>{details.assessmentId || "—"}</strong>
            <span>Assessment Date</span>
            <strong style={{ color: ink }}>{details.assessmentDate || "—"}</strong>
            <span>Views Analysed</span>
            <strong style={{ color: ink }}>
              {analysedViews.length ? analysedViews.join(" + ") : "—"}
            </strong>
          </div>
        </header>

        <div style={{ display: "flex", gap: 30, flex: 1, minHeight: 0, overflow: "hidden" }}>
          <ViewColumn state={state} viewKey="front" imageUrl={images.front ?? null} />
          <ViewColumn state={state} viewKey="side" imageUrl={images.side ?? null} />
        </div>

        {details.notes.trim() ? (
          <section
            style={{
              flex: "0 0 auto",
              height: AUTO_NOTES_BLOCK_HEIGHT,
              overflow: "hidden",
            }}
          >
            <p
              style={{
                margin: "0 0 3px",
                fontSize: 10,
                fontWeight: 600,
                letterSpacing: "0.02em",
                color: blue,
              }}
            >
              Clinical Notes
            </p>
            {notesContinued ? (
              <p style={{ margin: 0, fontSize: 10, lineHeight: 1.5, color: grey }}>
                The complete clinical notes are printed on the following page(s).
              </p>
            ) : (
              <p
                data-notes-body=""
                style={{
                  margin: 0,
                  fontSize: 10,
                  lineHeight: 1.5,
                  paddingBottom: 4,
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                  color: ink,
                }}
              >
                {details.notes.trim()}
              </p>
            )}
          </section>
        ) : null}
      </div>

      <ReportFooter disclaimer={AUTO_DISCLAIMER} timestamp={formatDisplayDate(generated)} />
    </div>
  );
}
