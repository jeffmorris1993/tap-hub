"use client";

import {
  MAX_ROS_CHECKLIST,
  newRosId,
  type RosChecklistItem,
} from "../../../../../../lib/run-of-show";
import {
  addBtnStyle,
  checkboxStyle,
  dangerBtnStyle,
  inputStyle,
  moveItem,
  smallBtnStyle,
} from "./ui";

/** Planning checklist — portal-only; never on the public share link. */
export function ChecklistEditor({
  items,
  onChange,
}: {
  items: RosChecklistItem[];
  onChange: (items: RosChecklistItem[]) => void;
}) {
  function update(index: number, patch: Partial<RosChecklistItem>) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function add() {
    onChange([
      ...items,
      { id: newRosId("task", items.map((i) => i.id)), label: "", done: false },
    ]);
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {items.map((item, index) => (
          <div key={item.id} style={{ display: "flex", gap: "9px", alignItems: "center" }}>
            <input
              type="checkbox"
              checked={item.done}
              onChange={(e) => update(index, { done: e.target.checked })}
              aria-label="Done"
              style={checkboxStyle}
            />
            <input
              value={item.label}
              onChange={(e) => update(index, { label: e.target.value })}
              placeholder='e.g. "Confirm food delivery and serving logistics"'
              style={{
                ...inputStyle,
                flex: 1,
                minWidth: 0,
                padding: "8px 10px",
                ...(item.done
                  ? { textDecoration: "line-through", color: "#6a738b" }
                  : {}),
              }}
            />
            <button
              type="button"
              onClick={() => {
                const next = moveItem(items, index, -1);
                if (next) onChange(next);
              }}
              disabled={index === 0}
              style={{ ...smallBtnStyle, opacity: index === 0 ? 0.4 : 1 }}
              aria-label="Move up"
            >
              ↑
            </button>
            <button
              type="button"
              onClick={() => {
                const next = moveItem(items, index, 1);
                if (next) onChange(next);
              }}
              disabled={index === items.length - 1}
              style={{ ...smallBtnStyle, opacity: index === items.length - 1 ? 0.4 : 1 }}
              aria-label="Move down"
            >
              ↓
            </button>
            <button
              type="button"
              onClick={() => onChange(items.filter((_, i) => i !== index))}
              style={dangerBtnStyle}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      {items.length < MAX_ROS_CHECKLIST && (
        <button type="button" onClick={add} style={{ ...addBtnStyle, marginTop: "10px" }}>
          + Add item
        </button>
      )}
    </div>
  );
}
