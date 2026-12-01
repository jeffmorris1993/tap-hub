"use client";

import { hhmmToMinutes, minutesToHhmm } from "../../../../../../lib/run-of-show";

/** Shared bits for the run-of-show editor's sub-components. */

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 12px",
  border: "1.5px solid rgba(244,241,234,.14)",
  borderRadius: "9px",
  fontSize: "13.5px",
  color: "#f4f1ea",
  background: "#0b101c",
  outline: "none",
  colorScheme: "dark",
};

export const labelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "10.5px",
  fontWeight: 800,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "#9aa3b8",
  marginBottom: "5px",
};

export const smallBtnStyle: React.CSSProperties = {
  background: "transparent",
  color: "#9aa3b8",
  border: "1px solid rgba(244,241,234,.14)",
  borderRadius: "7px",
  padding: "5px 9px",
  fontSize: "12px",
  fontWeight: 800,
  cursor: "pointer",
};

export const addBtnStyle: React.CSSProperties = {
  ...smallBtnStyle,
  color: "#e7b84e",
  borderColor: "rgba(231,184,78,.35)",
};

export const dangerBtnStyle: React.CSSProperties = {
  ...smallBtnStyle,
  color: "#ff8a8a",
  borderColor: "rgba(255,138,138,.3)",
};

export const cardStyle: React.CSSProperties = {
  background: "#121a2e",
  border: "1px solid rgba(244,241,234,.08)",
  borderRadius: "18px",
  padding: "22px 24px",
  marginTop: "18px",
};

export const cardTitleStyle: React.CSSProperties = {
  margin: "0 0 4px",
  fontSize: "11px",
  fontWeight: 800,
  letterSpacing: "0.14em",
  textTransform: "uppercase",
  color: "#e7b84e",
};

export const cardHintStyle: React.CSSProperties = {
  margin: "0 0 14px",
  fontSize: "12.5px",
  color: "#6a738b",
};

export const checkboxLabelStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "7px",
  color: "#cdd3e0",
  fontSize: "12.5px",
  cursor: "pointer",
};

export const checkboxStyle: React.CSSProperties = {
  width: "15px",
  height: "15px",
  accentColor: "#e7b84e",
};

/** Index-swap used by every reorderable list (the FieldsEditor pattern). */
export function moveItem<T>(items: T[], index: number, delta: -1 | 1): T[] | null {
  const target = index + delta;
  if (target < 0 || target >= items.length) return null;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/**
 * Wall-clock minutes field. Times past midnight (minutes >= 1440) display as
 * their clock value; parseRunOfShow re-normalizes an end before its start by
 * adding a day, so "11:00 PM – 1:00 AM" round-trips.
 */
export function TimeInput({
  value,
  onChange,
  allowEmpty = false,
  width = "110px",
}: {
  value: number | null;
  onChange: (minutes: number | null) => void;
  allowEmpty?: boolean;
  width?: string;
}) {
  return (
    <input
      type="time"
      step={300}
      value={value === null ? "" : minutesToHhmm(value)}
      onChange={(e) => {
        const minutes = hhmmToMinutes(e.target.value);
        if (minutes === null) {
          if (allowEmpty) onChange(null);
          return;
        }
        onChange(minutes);
      }}
      style={{ ...inputStyle, width, padding: "8px 10px" }}
    />
  );
}
