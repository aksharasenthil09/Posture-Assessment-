/**
 * Continuation page used when the Clinical Notes do not fit in the remaining
 * space of the main report page. Rendered at the same width/margins as the
 * report so the PDF keeps consistent margins, and at the same body font size.
 */

const ink = "#000000";
const blue = "#0B4F8C";
const grey = "#475569";

export function ClinicalNotesPage({
  notes,
  width,
  title,
}: {
  notes: string;
  width: number;
  title: string;
}) {
  return (
    <div
      style={{
        width,
        boxSizing: "border-box",
        background: "#FFFFFF",
        color: ink,
        fontFamily: "Helvetica, Arial, sans-serif",
      }}
    >
      <div style={{ borderBottom: `2px solid ${blue}`, paddingBottom: 6, marginBottom: 10 }}>
        <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: ink }}>
          Clinical Notes (continued)
        </h2>
        <p style={{ margin: "2px 0 0", fontSize: 10.5, color: grey }}>{title}</p>
      </div>
      <p
        style={{
          margin: 0,
          paddingBottom: 10,
          fontSize: 10.5,
          lineHeight: 1.5,
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          color: ink,
        }}
      >
        {notes}
      </p>
    </div>
  );
}
