import { formatToday } from "@/lib/formatDate";
import { type CaseState } from "@/lib/case-store";
import { backProtocols } from "@/lib/backProtocols";
import { computeBackMeasurements, fmt1 } from "@/lib/backMeasurements";
import { ReportFooter, REPORT_FOOTER_HEIGHT } from "@/components/ReportFooter";
import { PAGE_CONTENT_WIDTH_PX, PAGE_CONTENT_HEIGHT_PX } from "@/lib/reportPageGeometry";
import { AUTO_NOTES_MAX_HEIGHT, AUTO_NOTES_BLOCK_HEIGHT } from "@/components/ReportTemplate";

/**
 * Dedicated Clinical Back-View PDF report.
 *
 * Print/PDF output only — no navigation, buttons, badges, developer panels or
 * application layout is rendered. Every value shown is the already-saved
 * measurement; nothing is recalculated beyond formatting.
 *
 * The template is laid out at exact A4 landscape printable dimensions with a
 * permanently reserved footer band at the bottom of the page.
 */

/** A4 landscape printable box (10mm side/top margins, 13mm bottom margin). */
export const REPORT_WIDTH = PAGE_CONTENT_WIDTH_PX;
export const REPORT_HEIGHT = PAGE_CONTENT_HEIGHT_PX;
/** Height available to report content once the footer band is reserved. */
export const BACK_CONTENT_HEIGHT = REPORT_HEIGHT - REPORT_FOOTER_HEIGHT;

const ink = "#000000";
const teal = "#0F766E";
const blue = "#0B4F8C";
const grey = "#475569";

export const BACK_DISCLAIMER =
  "Disclaimer: This report is produced by software under professional evaluation. Measurements are geometric values derived from clinician-selected landmarks on a two-dimensional photograph. They are not a diagnosis and must be interpreted by a qualified clinician alongside a full physical assessment.";

/**
 * Space reserved on page 1 for the Clinical Notes body — identical to the
 * Automatic Front/Side report so both PAGE layouts paginate the same way.
 */
export const BACK_NOTES_MAX_HEIGHT = AUTO_NOTES_MAX_HEIGHT;
/** Total reserved band (heading + body). */
export const BACK_NOTES_BLOCK_HEIGHT = AUTO_NOTES_BLOCK_HEIGHT;

export function BackViewReportTemplate({
  state,
  compositeUrl,
  notesContinued = false,
}: {
  state: CaseState;
  compositeUrl: string | null;
  /** When true the notes are printed on continuation pages instead. */
  notesContinued?: boolean;
}) {
  const clinical = state.backClinical;
  const view = state.views.back;
  const protocol = clinical.protocol ? backProtocols[clinical.protocol] : null;
  const m = computeBackMeasurements(clinical.savedPoints, clinical.imageAspect);

  const rows: { label: string; value: string; detail: string }[] = m
    ? [
        { label: "Shoulder Tilt", value: `${fmt1(m.shoulderTilt)}°`, detail: m.shoulderDirection },
        { label: "Pelvic Tilt", value: `${fmt1(m.pelvicTilt)}°`, detail: m.pelvicDirection },
        {
          label: "Shoulder–Pelvis Alignment",
          value: `${fmt1(m.alignmentDifference)}°`,
          detail: "Angular difference between shoulder and pelvic alignment",
        },
        {
          label: "C7–Gluteal Plumb-Line Deviation",
          value: m.deviationPercent === null ? "—" : `${fmt1(m.deviationPercent)}%`,
          detail: `of shoulder width · ${m.deviationDirection}`,
        },
      ]
    : [];

  const meta: { label: string; value: string }[] = [
    { label: "Study Case ID", value: state.details.assessmentId || "—" },
    { label: "Assessment Date", value: state.details.assessmentDate || "—" },
    { label: "Report Generated", value: formatToday() },
    { label: "Protocol Used", value: protocol?.name ?? "—" },
  ];

  const avoid = { breakInside: "avoid", pageBreakInside: "avoid" } as const;

  return (
    <div
      style={{
        width: REPORT_WIDTH,
        height: REPORT_HEIGHT,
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
          height: BACK_CONTENT_HEIGHT,
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 14,
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <header
          style={{
            ...avoid,
            display: "flex",
            alignItems: "flex-start",
            gap: 14,
            borderBottom: `2px solid ${teal}`,
            paddingBottom: 8,
          }}
        >
          <img src={"/posture-logo.png"} alt="" style={{ height: 42, width: "auto" }} />
          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 24, lineHeight: 1.1, margin: 0, fontWeight: 700, color: ink }}>
              Clinical Back-View Measurement Report
            </h1>
            <p style={{ margin: "3px 0 0", fontSize: 12, color: blue, fontWeight: 600 }}>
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
            {meta.map((x) => (
              <div key={x.label} style={{ display: "contents" }}>
                <span>{x.label}</span>
                <strong style={{ color: ink }}>{x.value}</strong>
              </div>
            ))}
          </div>
        </header>

        {/* Two-column body */}
        <div style={{ display: "flex", gap: 16, flex: 1, minHeight: 0, overflow: "hidden" }}>
          <section style={{ ...avoid, width: "55%", display: "flex", flexDirection: "column" }}>
            <h2 style={{ fontSize: 15, margin: "0 0 6px", color: teal, fontWeight: 700 }}>
              Back-View Photograph With Saved Geometry
            </h2>
            <div
              style={{
                flex: "1 1 auto",
                minHeight: 0,
                overflow: "hidden",
                border: "1px solid #CBD5E1",
                borderRadius: 6,
                padding: 6,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#F8FAFC",
              }}
            >
              {compositeUrl ? (
                <img
                  src={compositeUrl}
                  alt="Back-view photograph with saved landmarks and geometry"
                  style={{
                    maxWidth: "100%",
                    maxHeight: "100%",
                    width: "auto",
                    height: "auto",
                    objectFit: "contain",
                  }}
                />
              ) : (
                <span style={{ fontSize: 10, color: grey }}>No photograph available.</span>
              )}
            </div>
            <p
              style={{
                flex: "0 0 auto",
                margin: "14px 0 4px",
                fontSize: 9,
                lineHeight: 1.4,
                color: grey,
                overflow: "visible",
              }}
            >
              Landmarks: clinician-selected. Geometry: shoulder line, pelvic line, C7 plumb line,
              C7–gluteal reference line and midpoint markers.
            </p>
          </section>

          <section style={{ ...avoid, width: "45%", display: "flex", flexDirection: "column" }}>
            <h2 style={{ fontSize: 15, margin: "0 0 6px", color: teal, fontWeight: 700 }}>
              Basic Back-View Measurements
            </h2>
            {rows.length === 0 ? (
              <p style={{ fontSize: 10, color: grey, margin: 0 }}>
                Measurements are unavailable for the saved landmark set.
              </p>
            ) : (
              <table
                style={{
                  ...avoid,
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11,
                }}
              >
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} style={{ ...avoid, borderBottom: "1px solid #E2E8F0" }}>
                      <th
                        style={{
                          textAlign: "left",
                          verticalAlign: "top",
                          padding: "9px 12px 9px 0",
                          fontSize: 11,
                          fontWeight: 700,
                          color: ink,
                          width: "45%",
                        }}
                      >
                        {r.label}
                      </th>
                      <td style={{ padding: "9px 0", verticalAlign: "top" }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: ink, lineHeight: 1.1 }}>
                          {r.value}
                        </div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: ink, marginTop: 2 }}>
                          {r.detail}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p style={{ marginTop: 8, fontSize: 9, color: grey }}>
              <strong style={{ color: ink }}>Source:</strong> Clinician-Selected Landmarks. No
              automatic AI landmark detection was used in this measurement.
            </p>
          </section>
        </div>

        {/* Clinical notes */}
        {state.details.notes.trim() ? (
          <section
            style={{
              ...avoid,
              flex: "0 0 auto",
              height: BACK_NOTES_BLOCK_HEIGHT,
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
                {state.details.notes.trim()}
              </p>
            )}
          </section>
        ) : null}
      </div>

      <ReportFooter disclaimer={BACK_DISCLAIMER} timestamp={formatToday()} />
    </div>
  );
}
