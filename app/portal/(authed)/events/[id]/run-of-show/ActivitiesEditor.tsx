"use client";

import { useState } from "react";
import {
  MAX_ROS_ACTIVITIES,
  MAX_ROS_SEGMENTS,
  MAX_ROS_SUB_ITEMS,
  newRosId,
  rosRangeLabel,
  type RosActivity,
  type RosCategory,
  type RosSegment,
  type RosSubItem,
} from "../../../../../../lib/run-of-show";
import {
  TimeInput,
  addBtnStyle,
  checkboxLabelStyle,
  checkboxStyle,
  dangerBtnStyle,
  inputStyle,
  labelStyle,
  moveItem,
  smallBtnStyle,
} from "./ui";

const UNCAT = "#556070";

/**
 * The activity list. Array order = lane order on the timeline, so the ↑/↓
 * reorder (house pattern, no drag-and-drop) is the Gantt row ordering.
 * One activity expands at a time for detail editing — segments (a second
 * segment is the "paused, then resumes" pattern), category, notes, and the
 * optional sub-schedule breakout.
 */
export function ActivitiesEditor({
  activities,
  categories,
  defaultStart,
  onChange,
}: {
  activities: RosActivity[];
  categories: RosCategory[];
  /** Seed time for a new activity's first segment (the event start). */
  defaultStart: number;
  onChange: (activities: RosActivity[]) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  function update(index: number, patch: Partial<RosActivity>) {
    onChange(activities.map((a, i) => (i === index ? { ...a, ...patch } : a)));
  }

  function add() {
    const id = newRosId("activity", activities.map((a) => a.id));
    onChange([
      ...activities,
      {
        id,
        title: "",
        categoryId: null,
        segments: [{ start: defaultStart, end: defaultStart + 30 }],
        tentative: false,
        featured: false,
        notes: "",
      },
    ]);
    setExpandedId(id);
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {activities.map((act, index) => {
          const category = categories.find((c) => c.id === act.categoryId) ?? null;
          const expanded = expandedId === act.id;
          return (
            <div
              key={act.id}
              style={{
                background: "#0d1424",
                border: `1px solid ${expanded ? "rgba(231,184,78,.35)" : "rgba(244,241,234,.08)"}`,
                borderRadius: "11px",
              }}
            >
              {/* collapsed row */}
              <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap", padding: "10px 12px" }}>
                <span style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
                  <button
                    type="button"
                    onClick={() => {
                      const next = moveItem(activities, index, -1);
                      if (next) onChange(next);
                    }}
                    disabled={index === 0}
                    style={{ ...smallBtnStyle, padding: "1px 7px", fontSize: "10px", opacity: index === 0 ? 0.4 : 1 }}
                    aria-label="Move up"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = moveItem(activities, index, 1);
                      if (next) onChange(next);
                    }}
                    disabled={index === activities.length - 1}
                    style={{ ...smallBtnStyle, padding: "1px 7px", fontSize: "10px", opacity: index === activities.length - 1 ? 0.4 : 1 }}
                    aria-label="Move down"
                  >
                    ↓
                  </button>
                </span>
                <span style={{ fontWeight: 700, fontSize: "13.5px", color: act.featured ? "#e7b84e" : "#f4f1ea" }}>
                  {act.featured ? "★ " : ""}
                  {act.title || <span style={{ color: "#6a738b" }}>Untitled activity</span>}
                </span>
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "11.5px",
                    fontWeight: 700,
                    color: "#cdd3e0",
                    background: "#121a2e",
                    border: "1px solid rgba(244,241,234,.1)",
                    borderRadius: "999px",
                    padding: "3px 10px",
                  }}
                >
                  <i
                    style={{
                      width: "9px",
                      height: "9px",
                      borderRadius: "3px",
                      background: category?.color ?? UNCAT,
                      display: "inline-block",
                    }}
                  />
                  {category?.label ?? "Uncategorized"}
                </span>
                {act.tentative && (
                  <span style={{ fontSize: "10.5px", fontWeight: 800, color: "#ff8a8a" }}>TBD</span>
                )}
                <span style={{ fontSize: "12px", color: "#9aa3b8", fontVariantNumeric: "tabular-nums" }}>
                  {act.segments.map((s) => rosRangeLabel(s.start, s.end)).join(" · ")}
                </span>
                <span style={{ flex: 1 }} />
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : act.id)}
                  style={{ ...smallBtnStyle, color: expanded ? "#e7b84e" : "#9aa3b8" }}
                >
                  {expanded ? "Close" : "Edit"}
                </button>
                <button
                  type="button"
                  onClick={() => onChange(activities.filter((_, i) => i !== index))}
                  style={dangerBtnStyle}
                >
                  Delete
                </button>
              </div>

              {/* expanded editor */}
              {expanded && (
                <ActivityDetail
                  act={act}
                  categories={categories}
                  onChange={(patch) => update(index, patch)}
                />
              )}
            </div>
          );
        })}
      </div>
      {activities.length < MAX_ROS_ACTIVITIES && (
        <button type="button" onClick={add} style={{ ...addBtnStyle, marginTop: "10px" }}>
          + Add activity
        </button>
      )}
    </div>
  );
}

function ActivityDetail({
  act,
  categories,
  onChange,
}: {
  act: RosActivity;
  categories: RosCategory[];
  onChange: (patch: Partial<RosActivity>) => void;
}) {
  function updateSegment(index: number, patch: Partial<RosSegment>) {
    onChange({
      segments: act.segments.map((s, i) => (i === index ? { ...s, ...patch } : s)),
    });
  }

  function addSegment() {
    const last = act.segments[act.segments.length - 1];
    const start = last ? last.end + 30 : 18 * 60;
    onChange({ segments: [...act.segments, { start, end: start + 30 }] });
  }

  const sub = act.subSchedule;

  function updateSubItem(index: number, patch: Partial<RosSubItem>) {
    if (!sub) return;
    onChange({
      subSchedule: {
        ...sub,
        items: sub.items.map((s, i) => (i === index ? { ...s, ...patch } : s)),
      },
    });
  }

  return (
    <div
      style={{
        borderTop: "1px solid rgba(244,241,234,.08)",
        padding: "16px 14px",
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
        gap: "16px",
      }}
    >
      <div>
        <label style={labelStyle}>Activity title</label>
        <input
          value={act.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder='e.g. "Christmas Family Feud"'
          style={inputStyle}
        />

        <div style={{ marginTop: "12px" }}>
          <label style={labelStyle}>Category</label>
          <select
            value={act.categoryId ?? ""}
            onChange={(e) => onChange({ categoryId: e.target.value || null })}
            style={{ ...inputStyle, WebkitAppearance: "none", appearance: "none" }}
          >
            <option value="">Uncategorized</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: "flex", gap: "18px", marginTop: "12px" }}>
          <label style={checkboxLabelStyle}>
            <input
              type="checkbox"
              checked={act.featured}
              onChange={(e) => onChange({ featured: e.target.checked })}
              style={checkboxStyle}
            />
            Featured ★
          </label>
          <label style={checkboxLabelStyle}>
            <input
              type="checkbox"
              checked={act.tentative}
              onChange={(e) => onChange({ tentative: e.target.checked })}
              style={checkboxStyle}
            />
            Tentative (TBD)
          </label>
        </div>

        <div style={{ marginTop: "14px" }}>
          <label style={labelStyle}>Time segments</label>
          {act.segments.map((seg, i) => (
            <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "7px", flexWrap: "wrap" }}>
              <TimeInput value={seg.start} onChange={(m) => m !== null && updateSegment(i, { start: m })} width="100px" />
              <span style={{ color: "#6a738b" }}>→</span>
              <TimeInput value={seg.end} onChange={(m) => m !== null && updateSegment(i, { end: m })} width="100px" />
              <input
                value={seg.label ?? ""}
                onChange={(e) => updateSegment(i, { label: e.target.value || undefined })}
                placeholder="Bar text (optional)"
                style={{ ...inputStyle, flex: "1 1 120px", minWidth: 0, padding: "8px 10px" }}
              />
              {act.segments.length > 1 && (
                <button
                  type="button"
                  onClick={() => onChange({ segments: act.segments.filter((_, j) => j !== i) })}
                  style={dangerBtnStyle}
                  aria-label="Remove segment"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {act.segments.length < MAX_ROS_SEGMENTS && (
            <button type="button" onClick={addSegment} style={addBtnStyle}>
              + Add segment
            </button>
          )}
          <p style={{ fontSize: "11.5px", color: "#6a738b", margin: "7px 0 0" }}>
            Two segments draw separate bars with a paused gap between them — e.g. basketball
            7:00–8:30, resume 9:00–10:30. An end time earlier than its start means past midnight.
          </p>
        </div>
      </div>

      <div>
        <label style={labelStyle}>Operational notes</label>
        <textarea
          value={act.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
          rows={3}
          placeholder="What the team needs to know — shown in the detail table."
          style={{ ...inputStyle, resize: "vertical" }}
        />

        <div style={{ marginTop: "12px" }}>
          <label style={labelStyle}>Bar label override (optional)</label>
          <input
            value={act.barLabel ?? ""}
            onChange={(e) => onChange({ barLabel: e.target.value || undefined })}
            placeholder='e.g. "Main Attraction" — default is the time range'
            style={inputStyle}
          />
        </div>

        <div style={{ marginTop: "12px" }}>
          <label style={labelStyle}>Responsible group (portal only)</label>
          <input
            value={act.responsible ?? ""}
            onChange={(e) => onChange({ responsible: e.target.value || undefined })}
            placeholder='e.g. "Setup Team"'
            style={inputStyle}
          />
        </div>

        <div style={{ marginTop: "14px" }}>
          <label style={labelStyle}>Sub-schedule (breakout card)</label>
          {!sub ? (
            <button
              type="button"
              onClick={() =>
                onChange({
                  subSchedule: {
                    title: act.title,
                    note: "",
                    items: [],
                  },
                })
              }
              style={addBtnStyle}
            >
              + Add sub-schedule
            </button>
          ) : (
            <div>
              <input
                value={sub.title}
                onChange={(e) => onChange({ subSchedule: { ...sub, title: e.target.value } })}
                placeholder="Card title"
                style={inputStyle}
              />
              <input
                value={sub.note}
                onChange={(e) => onChange({ subSchedule: { ...sub, note: e.target.value } })}
                placeholder='Context line — e.g. "40 participants · four teams of 10"'
                style={{ ...inputStyle, marginTop: "7px" }}
              />
              <div style={{ marginTop: "7px" }}>
                {sub.items.map((item, i) => (
                  <div key={i} style={{ display: "flex", gap: "8px", alignItems: "center", marginBottom: "6px", flexWrap: "wrap" }}>
                    <TimeInput value={item.start} onChange={(m) => m !== null && updateSubItem(i, { start: m })} width="96px" />
                    <span style={{ color: "#6a738b" }}>→</span>
                    <TimeInput value={item.end} onChange={(m) => m !== null && updateSubItem(i, { end: m })} width="96px" />
                    <input
                      value={item.label}
                      onChange={(e) => updateSubItem(i, { label: e.target.value })}
                      placeholder='e.g. "Introductions and rules"'
                      style={{ ...inputStyle, flex: "1 1 130px", minWidth: 0, padding: "8px 10px" }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ subSchedule: { ...sub, items: sub.items.filter((_, j) => j !== i) } })
                      }
                      style={dangerBtnStyle}
                      aria-label="Remove line"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {sub.items.length < MAX_ROS_SUB_ITEMS && (
                  <button
                    type="button"
                    onClick={() => {
                      const last = sub.items[sub.items.length - 1];
                      const start = last ? last.end : act.segments[0]?.start ?? 18 * 60;
                      onChange({
                        subSchedule: { ...sub, items: [...sub.items, { start, end: start + 15, label: "" }] },
                      });
                    }}
                    style={addBtnStyle}
                  >
                    + Add line
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onChange({ subSchedule: undefined })}
                  style={{ ...dangerBtnStyle, marginLeft: "8px" }}
                >
                  Remove sub-schedule
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
