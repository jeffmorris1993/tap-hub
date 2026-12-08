"use client";

import {
  scaleSpec,
  scaleValues,
  type SignupField,
} from "../../lib/event-signup-forms";

/**
 * The one public renderer for a custom question, shared by event signups,
 * standalone /f/<slug> forms, and announcement polls. Renders by field type;
 * errors show inline below.
 */

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "14px 15px",
  border: "1.5px solid rgba(244,241,234,.14)",
  borderRadius: "11px",
  fontSize: "15px",
  color: "#f4f1ea",
  background: "#0b101c",
  outline: "none",
};

const fieldLabelStyle: React.CSSProperties = {
  display: "block",
  fontSize: "11.5px",
  fontWeight: 800,
  letterSpacing: "0.07em",
  textTransform: "uppercase",
  color: "#cdd3e0",
  marginBottom: "9px",
};

const fieldErrorStyle: React.CSSProperties = {
  color: "#ff8a8a",
  fontSize: "13px",
  fontWeight: 700,
  margin: "-6px 0 12px",
};

const choiceRowStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "11px",
  padding: "12px 14px",
  border: "1.5px solid rgba(244,241,234,.14)",
  borderRadius: "11px",
  background: "#0b101c",
  color: "#f4f1ea",
  fontSize: "14px",
  fontWeight: 600,
  cursor: "pointer",
};

const scalePillStyle: React.CSSProperties = {
  position: "relative",
  minWidth: "42px",
  padding: "12px 0",
  flex: "1 1 0",
  textAlign: "center",
  border: "1.5px solid rgba(244,241,234,.14)",
  borderRadius: "11px",
  background: "#0b101c",
  color: "#f4f1ea",
  fontSize: "14px",
  fontWeight: 700,
  cursor: "pointer",
  fontVariantNumeric: "tabular-nums",
};

export function QuestionField({
  field,
  value,
  error,
  onChange,
}: {
  field: SignupField;
  value: string | string[] | undefined;
  error: string | undefined;
  onChange: (value: string | string[]) => void;
}) {
  const label = (
    <div style={fieldLabelStyle}>
      {field.label}
      {field.required && <span style={{ color: "#e7b84e", marginLeft: "4px" }}>*</span>}
    </div>
  );
  const errorLine = error ? <div style={fieldErrorStyle}>{error}</div> : null;

  if (field.type === "textarea") {
    return (
      <div>
        {label}
        <textarea
          value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          style={{ ...inputStyle, marginBottom: "12px", resize: "vertical", minHeight: "78px" }}
        />
        {errorLine}
      </div>
    );
  }
  if (field.type === "select" || field.type === "checkboxes") {
    const multi = field.type === "checkboxes";
    const selected = multi
      ? new Set(Array.isArray(value) ? value : [])
      : new Set(typeof value === "string" && value ? [value] : []);
    return (
      <div>
        {label}
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "12px" }}>
          {(field.options ?? []).map((option) => {
            const on = selected.has(option);
            return (
              <label
                key={option}
                style={{
                  ...choiceRowStyle,
                  borderColor: on ? "#e7b84e" : "rgba(244,241,234,.14)",
                }}
              >
                <input
                  type={multi ? "checkbox" : "radio"}
                  name={field.id}
                  checked={on}
                  onChange={() => {
                    if (multi) {
                      const next = new Set(selected);
                      if (next.has(option)) next.delete(option);
                      else next.add(option);
                      onChange([...next]);
                    } else {
                      onChange(option);
                    }
                  }}
                  style={{ accentColor: "#e7b84e", width: "16px", height: "16px", flexShrink: 0 }}
                />
                {option}
              </label>
            );
          })}
        </div>
        {errorLine}
      </div>
    );
  }
  if (field.type === "scale") {
    const { minLabel, maxLabel } = scaleSpec(field);
    const current = typeof value === "string" ? value : "";
    return (
      <div>
        {label}
        <div style={{ marginBottom: "12px" }}>
          <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
            {scaleValues(field).map((n) => {
              const on = current === String(n);
              return (
                <label
                  key={n}
                  style={{
                    ...scalePillStyle,
                    borderColor: on ? "#e7b84e" : "rgba(244,241,234,.14)",
                    color: on ? "#e7b84e" : "#f4f1ea",
                  }}
                >
                  <input
                    type="radio"
                    name={field.id}
                    checked={on}
                    onChange={() => onChange(String(n))}
                    style={{
                      position: "absolute",
                      opacity: 0,
                      width: "100%",
                      height: "100%",
                      left: 0,
                      top: 0,
                      margin: 0,
                      cursor: "pointer",
                    }}
                  />
                  {n}
                </label>
              );
            })}
          </div>
          {(minLabel || maxLabel) && (
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: "12px",
                marginTop: "6px",
                color: "#9aa3b8",
                fontSize: "12px",
                fontWeight: 600,
              }}
            >
              <span>{minLabel ?? ""}</span>
              <span>{maxLabel ?? ""}</span>
            </div>
          )}
        </div>
        {errorLine}
      </div>
    );
  }
  return (
    <div>
      {label}
      <input
        value={typeof value === "string" ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        style={{ ...inputStyle, marginBottom: "12px" }}
      />
      {errorLine}
    </div>
  );
}
