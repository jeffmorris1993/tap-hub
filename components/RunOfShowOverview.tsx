import {
  rosRangeLabel,
  rosScheduleRows,
  rosTimeLabel,
  rosTimeShort,
  type RosActivity,
  type RunOfShow,
} from "../lib/run-of-show";

/**
 * The rendered run-of-show document — key-moments strip, stacked activity
 * timeline, derived operations table, breakout sub-schedules — modeled on the
 * Christmas Family Night PDF. Pure and isomorphic: the portal editor renders
 * it as a live preview of the draft, the kiosk route renders it for print,
 * and the public share page renders it read-only.
 *
 * Unlike the rest of the portal this view deliberately uses a light
 * "document" palette (it is a handout, printed or shared), so colors live
 * here as constants rather than following the dark admin shell.
 *
 * Timeline layout: CSS grid with 5-minute tracks. One grid per lane (same
 * column template throughout, so lanes align), every child on gridRow 1 —
 * tick cells paint the vertical rules, segment bars overlay them. Stored
 * minutes are snapped to the 5-minute grid at render time only; the detail
 * table below always shows exact values.
 */

const INK = "#23301f";
const DIM = "#6b7261";
const LINE = "#e4ddc8";
const PAPER = "#faf6ee";
const PANEL = "#fffdf7";
const GREEN = "#1d3b2a";
const CRIMSON = "#8f1d2c";
const GOLDTEXT = "#e7c877";
const UNCAT = "#556070";

const TITLE_COL = 180;
const TRACK_MIN = 5;

function snap(minutes: number): number {
  return Math.round(minutes / TRACK_MIN) * TRACK_MIN;
}

/** Dark text on light bars (tan, gold), light text on dark bars. */
function barText(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return lum > 150 ? "#2a2211" : "#f7f3e8";
}

function hatch(color: string): string {
  return `repeating-linear-gradient(45deg, ${color}2e 0 6px, transparent 6px 12px)`;
}

const sectionTitle: React.CSSProperties = {
  fontFamily: "Georgia, 'Times New Roman', serif",
  fontSize: "19px",
  fontWeight: 600,
  color: GREEN,
  margin: "0 0 10px",
};

function activityColor(act: RosActivity, ros: RunOfShow): string {
  return ros.categories.find((c) => c.id === act.categoryId)?.color ?? UNCAT;
}

export function RunOfShowOverview({
  ros,
  eventTitle,
  eventDateLabel,
  showInternal = false,
}: {
  ros: RunOfShow;
  eventTitle: string;
  eventDateLabel: string;
  /** Portal/print extras — checklist, responsible groups. Off for the public link. */
  showInternal?: boolean;
}) {
  // Timeline domain, rounded out to half hours.
  const domainStart = Math.floor(ros.eventStart / 30) * 30;
  const domainEnd = Math.max(Math.ceil(ros.eventEnd / 30) * 30, domainStart + 60);
  const tracks = (domainEnd - domainStart) / TRACK_MIN;
  // Half-hour ticks up to five hours; hourly beyond.
  const tickMinutes = domainEnd - domainStart <= 300 ? 30 : 60;
  const tickTracks = tickMinutes / TRACK_MIN;
  const ticks: number[] = [];
  for (let t = domainStart; t < domainEnd; t += tickMinutes) ticks.push(t);

  const laneGrid: React.CSSProperties = {
    display: "grid",
    gridTemplateColumns: `${TITLE_COL}px repeat(${tracks}, minmax(0, 1fr))`,
  };

  function colStart(minutes: number): number {
    const clamped = Math.min(Math.max(snap(minutes), domainStart), domainEnd);
    return (clamped - domainStart) / TRACK_MIN + 2;
  }

  const subSchedules = ros.activities.filter((a) => a.subSchedule);
  const scheduleRows = rosScheduleRows(ros);
  const usedCategoryIds = new Set(ros.activities.map((a) => a.categoryId));
  const hasTentative = ros.activities.some((a) => a.tentative);

  return (
    <div
      style={{
        background: PAPER,
        color: INK,
        padding: "26px 30px 34px",
        fontFamily: "'Archivo', -apple-system, 'Helvetica Neue', sans-serif",
        fontSize: "14px",
        lineHeight: 1.5,
      }}
    >
      {/* header */}
      <div style={{ display: "flex", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <div
            style={{
              fontSize: "10px",
              letterSpacing: ".24em",
              textTransform: "uppercase",
              color: CRIMSON,
              fontWeight: 700,
            }}
          >
            Nehemiah Temple · Run of Show{ros.versionLabel ? ` · ${ros.versionLabel}` : ""}
          </div>
          <h1
            style={{
              fontFamily: "Georgia, 'Times New Roman', serif",
              fontSize: "30px",
              fontWeight: 600,
              color: GREEN,
              margin: "4px 0 0",
            }}
          >
            {eventTitle}
          </h1>
        </div>
        <div style={{ textAlign: "right", fontSize: "12.5px", color: DIM, alignSelf: "flex-end" }}>
          <div style={{ color: GREEN, fontWeight: 700 }}>
            {eventDateLabel}
            {ros.venue ? ` · ${ros.venue}` : ""}
          </div>
          <div>
            {ros.setupStart !== null ? `Setup ${rosTimeLabel(ros.setupStart)} · ` : ""}
            Event {rosRangeLabel(ros.eventStart, ros.eventEnd)}
            {ros.expectedGuests ? ` · ${ros.expectedGuests} guests expected` : ""}
          </div>
        </div>
      </div>
      <hr style={{ border: 0, borderTop: `2px solid ${CRIMSON}`, margin: "14px 0 18px" }} />

      {/* key moments strip */}
      {ros.keyMoments.length > 0 && (
        <div
          style={{
            display: "flex",
            borderRadius: "8px",
            overflow: "hidden",
            marginBottom: "22px",
          }}
        >
          <div
            style={{
              flex: "0 0 auto",
              background: GREEN,
              color: GOLDTEXT,
              padding: "8px 14px",
              fontSize: "10.5px",
              fontWeight: 800,
              letterSpacing: ".14em",
              textTransform: "uppercase",
              display: "flex",
              alignItems: "center",
            }}
          >
            Key
            <br />
            Moments
          </div>
          {ros.keyMoments.map((km) => (
            <div
              key={km.id}
              style={{
                flex: 1,
                minWidth: "76px",
                background: km.featured ? CRIMSON : GREEN,
                color: "#f3eeda",
                padding: "7px 10px",
                borderLeft: `1px solid ${PAPER}`,
              }}
            >
              <div
                style={{
                  fontFamily: "Georgia, serif",
                  fontSize: "15px",
                  color: GOLDTEXT,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {rosTimeShort(km.minutes)}
              </div>
              <div style={{ fontSize: "10.5px" }}>{km.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* timeline */}
      {ros.activities.length > 0 && (
        <div
          style={{
            background: PANEL,
            border: `1px solid ${LINE}`,
            borderRadius: "10px",
            padding: "16px 18px",
            marginBottom: "22px",
          }}
        >
          <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap" }}>
            <h2 style={sectionTitle}>Activity Timeline</h2>
            <span style={{ fontSize: "12px", color: DIM }}>
              {rosRangeLabel(ros.eventStart, ros.eventEnd)} · activities stacked by what runs at the
              same time
            </span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <div style={{ minWidth: "680px" }}>
              {/* ruler */}
              <div style={{ ...laneGrid, borderBottom: `1px solid ${LINE}` }}>
                <div />
                {ticks.map((t) => (
                  <div
                    key={t}
                    style={{
                      gridColumn: `${colStart(t)} / span ${tickTracks}`,
                      gridRow: 1,
                      fontSize: "11px",
                      fontWeight: 700,
                      color: DIM,
                      paddingBottom: "5px",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {rosTimeShort(t)}
                  </div>
                ))}
                <div
                  style={{
                    gridColumn: `${tracks + 1} / span 1`,
                    gridRow: 1,
                    fontSize: "11px",
                    fontWeight: 700,
                    color: DIM,
                    textAlign: "right",
                    paddingBottom: "5px",
                    whiteSpace: "nowrap",
                  }}
                >
                  {rosTimeLabel(domainEnd)}
                </div>
              </div>

              {/* lanes */}
              {ros.activities.map((act) => {
                const color = activityColor(act, ros);
                return (
                  <div key={act.id} style={{ ...laneGrid, borderBottom: `1px solid ${LINE}55` }}>
                    <div
                      style={{
                        gridColumn: "1",
                        gridRow: 1,
                        fontSize: "12.5px",
                        fontWeight: 600,
                        color: act.featured ? CRIMSON : INK,
                        padding: "9px 10px 9px 0",
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {act.featured ? "★ " : ""}
                        {act.title}
                      </span>
                      {act.tentative && (
                        <span style={{ color: CRIMSON, fontSize: "10px", fontWeight: 800 }}>TBD</span>
                      )}
                    </div>
                    {/* vertical rules */}
                    {ticks.map((t) => (
                      <div
                        key={t}
                        style={{
                          gridColumn: `${colStart(t)} / span ${tickTracks}`,
                          gridRow: 1,
                          borderLeft: `1px solid ${LINE}88`,
                        }}
                      />
                    ))}
                    {/* segment bars */}
                    {act.segments.map((seg, i) => {
                      const from = colStart(seg.start);
                      const to = Math.max(colStart(seg.end), from + 1);
                      const label =
                        seg.label ?? act.barLabel ?? rosRangeLabel(seg.start, seg.end);
                      return (
                        <div
                          key={i}
                          style={{
                            gridColumn: `${from} / ${to}`,
                            gridRow: 1,
                            alignSelf: "center",
                            height: "24px",
                            margin: "7px 0",
                            borderRadius: "6px",
                            background: act.tentative ? hatch(color) : color,
                            border: act.tentative ? `1.5px dashed ${DIM}` : "none",
                            color: act.tentative ? INK : barText(color),
                            fontSize: "10.5px",
                            fontWeight: 700,
                            display: "flex",
                            alignItems: "center",
                            padding: "0 7px",
                            overflow: "hidden",
                            whiteSpace: "nowrap",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {act.featured && !act.tentative ? "★ " : ""}
                          {label}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>

          {/* legend */}
          <div
            style={{
              display: "flex",
              gap: "16px",
              flexWrap: "wrap",
              alignItems: "center",
              marginTop: "12px",
              fontSize: "11.5px",
              color: DIM,
              fontWeight: 600,
            }}
          >
            {ros.categories
              .filter((c) => usedCategoryIds.has(c.id))
              .map((c) => (
                <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  <i
                    style={{
                      width: "11px",
                      height: "11px",
                      borderRadius: "3px",
                      background: c.color,
                      display: "inline-block",
                    }}
                  />
                  {c.label}
                </span>
              ))}
            {hasTentative && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <i
                  style={{
                    width: "11px",
                    height: "11px",
                    borderRadius: "3px",
                    background: hatch(UNCAT),
                    border: `1px dashed ${DIM}`,
                    display: "inline-block",
                  }}
                />
                Tentative (TBD)
              </span>
            )}
            {ros.footnote && <span style={{ marginLeft: "auto", fontWeight: 400 }}>{ros.footnote}</span>}
          </div>
        </div>
      )}

      {/* main schedule table */}
      <h2 style={sectionTitle}>Main Schedule</h2>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12.5px", minWidth: "560px" }}>
          <thead>
            <tr>
              {["Time", "Activity", "Operational Notes"].map((h) => (
                <th
                  key={h}
                  style={{
                    background: GREEN,
                    color: "#f3eeda",
                    textAlign: "left",
                    padding: "7px 10px",
                    fontSize: "10.5px",
                    letterSpacing: ".12em",
                    textTransform: "uppercase",
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scheduleRows.map((row, i) => (
              <tr key={i} style={row.featured ? { background: "#f6e4e4" } : undefined}>
                <td
                  style={{
                    padding: "7px 10px",
                    borderBottom: `1px solid ${LINE}`,
                    whiteSpace: "nowrap",
                    fontWeight: 700,
                    color: row.featured ? CRIMSON : GREEN,
                    fontVariantNumeric: "tabular-nums",
                    verticalAlign: "top",
                    width: "120px",
                  }}
                >
                  {row.end !== null ? rosRangeLabel(row.start, row.end) : rosTimeLabel(row.start)}
                </td>
                <td
                  style={{
                    padding: "7px 10px",
                    borderBottom: `1px solid ${LINE}`,
                    fontWeight: 700,
                    color: row.featured ? CRIMSON : INK,
                    verticalAlign: "top",
                    width: "200px",
                  }}
                >
                  {row.featured ? `${row.title} ★` : row.title}
                  {row.tentative ? " (TBD)" : ""}
                </td>
                <td
                  style={{
                    padding: "7px 10px",
                    borderBottom: `1px solid ${LINE}`,
                    color: row.featured ? CRIMSON : DIM,
                    verticalAlign: "top",
                  }}
                >
                  {row.detail}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* breakout cards + checklist */}
      {(subSchedules.length > 0 || (showInternal && ros.checklist.length > 0)) && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
            gap: "16px",
            marginTop: "22px",
          }}
        >
          {subSchedules.map((act) => {
            const sub = act.subSchedule;
            if (!sub) return null;
            return (
              <div
                key={act.id}
                style={{
                  background: PANEL,
                  border: `1px solid ${LINE}`,
                  borderTop: `3px solid ${activityColor(act, ros)}`,
                  borderRadius: "10px",
                  padding: "14px 16px",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", alignItems: "baseline" }}>
                  <h3 style={{ ...sectionTitle, fontSize: "16px", color: CRIMSON, margin: 0 }}>
                    {sub.title}
                  </h3>
                  <span style={{ fontSize: "11.5px", fontWeight: 700, color: GREEN, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
                    {rosRangeLabel(act.segments[0].start, act.segments[act.segments.length - 1].end)}
                  </span>
                </div>
                {sub.note && <p style={{ fontSize: "12px", color: DIM, margin: "4px 0 8px" }}>{sub.note}</p>}
                <div style={{ marginTop: sub.note ? 0 : "8px" }}>
                  {sub.items.map((item, i) => (
                    <div key={i} style={{ display: "flex", gap: "10px", fontSize: "12.5px", padding: "2px 0" }}>
                      <span style={{ fontWeight: 700, color: CRIMSON, minWidth: "88px", fontVariantNumeric: "tabular-nums" }}>
                        {rosTimeShort(item.start)}–{rosTimeShort(item.end)}
                      </span>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
                {showInternal && act.responsible && (
                  <p style={{ fontSize: "11.5px", color: DIM, margin: "8px 0 0" }}>
                    Responsible: <b style={{ color: INK }}>{act.responsible}</b>
                  </p>
                )}
              </div>
            );
          })}

          {showInternal && ros.checklist.length > 0 && (
            <div
              style={{
                background: PANEL,
                border: `1px solid ${LINE}`,
                borderTop: `3px solid ${GREEN}`,
                borderRadius: "10px",
                padding: "14px 16px",
              }}
            >
              <h3 style={{ ...sectionTitle, fontSize: "16px", margin: "0 0 8px" }}>Planning Checklist</h3>
              {ros.checklist.map((item) => (
                <div key={item.id} style={{ display: "flex", gap: "9px", alignItems: "flex-start", padding: "3px 0", fontSize: "12.5px" }}>
                  <span
                    style={{
                      width: "14px",
                      height: "14px",
                      flex: "none",
                      marginTop: "2px",
                      borderRadius: "4px",
                      border: `1.5px solid ${item.done ? GREEN : DIM}`,
                      background: item.done ? GREEN : "transparent",
                      color: "#f3eeda",
                      fontSize: "10px",
                      fontWeight: 900,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {item.done ? "✓" : ""}
                  </span>
                  <span style={{ color: item.done ? DIM : INK, textDecoration: item.done ? "line-through" : "none" }}>
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* responsible-groups footnote for activities without a breakout card */}
      {showInternal &&
        ros.activities.some((a) => a.responsible && !a.subSchedule) && (
          <p style={{ fontSize: "11.5px", color: DIM, marginTop: "16px" }}>
            {ros.activities
              .filter((a) => a.responsible && !a.subSchedule)
              .map((a) => `${a.title}: ${a.responsible}`)
              .join(" · ")}
          </p>
        )}
    </div>
  );
}
