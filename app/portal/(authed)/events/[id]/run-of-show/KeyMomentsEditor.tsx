"use client";

import {
  MAX_ROS_KEY_MOMENTS,
  newRosId,
  type RosKeyMoment,
} from "../../../../../../lib/run-of-show";
import { TimeInput, addBtnStyle, checkboxLabelStyle, checkboxStyle, dangerBtnStyle, inputStyle } from "./ui";

/**
 * The strip across the top of the overview. Entry order doesn't matter —
 * the strip always renders in time order (parseRunOfShow sorts it).
 */
export function KeyMomentsEditor({
  moments,
  defaultMinutes,
  onChange,
}: {
  moments: RosKeyMoment[];
  /** Seed time for a new moment (the event start). */
  defaultMinutes: number;
  onChange: (moments: RosKeyMoment[]) => void;
}) {
  function update(index: number, patch: Partial<RosKeyMoment>) {
    onChange(moments.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  }

  function add() {
    onChange([
      ...moments,
      {
        id: newRosId("moment", moments.map((m) => m.id)),
        minutes: defaultMinutes,
        label: "",
        featured: false,
      },
    ]);
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {moments.map((moment, index) => (
          <div
            key={moment.id}
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "center",
              flexWrap: "wrap",
              background: "#0d1424",
              border: "1px solid rgba(244,241,234,.08)",
              borderRadius: "11px",
              padding: "10px 12px",
            }}
          >
            <TimeInput value={moment.minutes} onChange={(m) => m !== null && update(index, { minutes: m })} />
            <input
              value={moment.label}
              onChange={(e) => update(index, { label: e.target.value })}
              placeholder='e.g. "Doors Open"'
              style={{ ...inputStyle, flex: "1 1 160px", minWidth: 0 }}
            />
            <label style={checkboxLabelStyle}>
              <input
                type="checkbox"
                checked={moment.featured}
                onChange={(e) => update(index, { featured: e.target.checked })}
                style={checkboxStyle}
              />
              Highlight ★
            </label>
            <button
              type="button"
              onClick={() => onChange(moments.filter((_, i) => i !== index))}
              style={dangerBtnStyle}
            >
              Delete
            </button>
          </div>
        ))}
      </div>
      {moments.length < MAX_ROS_KEY_MOMENTS && (
        <button type="button" onClick={add} style={{ ...addBtnStyle, marginTop: "10px" }}>
          + Add moment
        </button>
      )}
    </div>
  );
}
