"use client";

import {
  MAX_ROS_CATEGORIES,
  ROS_SWATCHES,
  newRosId,
  type RosActivity,
  type RosCategory,
} from "../../../../../../lib/run-of-show";
import { addBtnStyle, dangerBtnStyle, inputStyle } from "./ui";

/**
 * Category rows with the fixed swatch palette — no free color input anywhere
 * in the portal. Deleting a category un-assigns it from activities (the
 * caller gets both updated lists so the change is atomic in the draft).
 */
export function CategoryManager({
  categories,
  activities,
  onChange,
}: {
  categories: RosCategory[];
  activities: RosActivity[];
  onChange: (categories: RosCategory[], activities: RosActivity[]) => void;
}) {
  function update(index: number, patch: Partial<RosCategory>) {
    onChange(
      categories.map((c, i) => (i === index ? { ...c, ...patch } : c)),
      activities,
    );
  }

  function remove(index: number) {
    const removed = categories[index];
    onChange(
      categories.filter((_, i) => i !== index),
      activities.map((a) => (a.categoryId === removed.id ? { ...a, categoryId: null } : a)),
    );
  }

  function add() {
    onChange(
      [
        ...categories,
        {
          id: newRosId("category", categories.map((c) => c.id)),
          label: "",
          color: ROS_SWATCHES[categories.length % ROS_SWATCHES.length].value,
        },
      ],
      activities,
    );
  }

  return (
    <div>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {categories.map((cat, index) => {
          const inUse = activities.filter((a) => a.categoryId === cat.id).length;
          return (
            <div
              key={cat.id}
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
              <input
                value={cat.label}
                onChange={(e) => update(index, { label: e.target.value })}
                placeholder='e.g. "Sports"'
                style={{ ...inputStyle, flex: "1 1 150px", minWidth: 0 }}
              />
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                {ROS_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.value}
                    type="button"
                    title={swatch.label}
                    aria-label={`${swatch.label} color`}
                    onClick={() => update(index, { color: swatch.value })}
                    style={{
                      width: "22px",
                      height: "22px",
                      borderRadius: "6px",
                      background: swatch.value,
                      border: "none",
                      cursor: "pointer",
                      outline: cat.color === swatch.value ? "2px solid #e7b84e" : "none",
                      outlineOffset: "2px",
                    }}
                  />
                ))}
              </div>
              <span style={{ fontSize: "11.5px", color: "#6a738b", fontWeight: 600 }}>
                {inUse > 0 ? `${inUse} ${inUse === 1 ? "activity" : "activities"}` : "unused"}
              </span>
              <button type="button" onClick={() => remove(index)} style={dangerBtnStyle}>
                Delete
              </button>
            </div>
          );
        })}
      </div>
      {categories.length < MAX_ROS_CATEGORIES && (
        <button type="button" onClick={add} style={{ ...addBtnStyle, marginTop: "10px" }}>
          + Add category
        </button>
      )}
    </div>
  );
}
