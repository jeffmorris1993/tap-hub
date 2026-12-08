"use client";

import { FieldsEditor } from "../../../../components/forms/FieldsEditor";
import type {
  SignupField,
  SignupQuestions,
  SignupRole,
} from "../../../../lib/event-signup-forms";

function RoleSection({
  roleTitle,
  fields,
  onChange,
}: {
  roleTitle: string;
  fields: SignupField[];
  onChange: (fields: SignupField[]) => void;
}) {
  return (
    <div style={{ marginBottom: "14px" }}>
      <div
        style={{
          fontSize: "11.5px",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "#e7b84e",
          marginBottom: "4px",
        }}
      >
        {roleTitle}
      </div>
      <p style={{ color: "#9aa3b8", fontSize: "12px", marginBottom: "10px", lineHeight: 1.5 }}>
        Leave empty to use the standard form (name, contact, notes). Adding questions replaces the
        notes box for this form.
      </p>
      <FieldsEditor fields={fields} onChange={onChange} />
    </div>
  );
}

/**
 * Per-role custom signup question builder, rendered inside EventForm.
 * The parent decides which role sections are relevant (RSVPs on and no
 * external registration → attendee; volunteers on → volunteer).
 */
export function SignupQuestionsEditor({
  value,
  onChange,
  showAttendee,
  showVolunteer,
}: {
  value: SignupQuestions;
  onChange: (value: SignupQuestions) => void;
  showAttendee: boolean;
  showVolunteer: boolean;
}) {
  if (!showAttendee && !showVolunteer) return null;

  function setRole(role: SignupRole, fields: SignupField[]) {
    onChange({ ...value, [role]: fields });
  }

  return (
    <div
      style={{
        border: "1px solid rgba(231,184,78,.2)",
        borderRadius: "13px",
        padding: "14px 14px 6px",
      }}
    >
      <div
        style={{
          fontSize: "11.5px",
          fontWeight: 800,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "#cdd3e0",
          marginBottom: "12px",
        }}
      >
        Custom signup questions
      </div>
      {showAttendee && (
        <RoleSection
          roleTitle="Attendee questions"
          fields={value.attendee}
          onChange={(fields) => setRole("attendee", fields)}
        />
      )}
      {showVolunteer && (
        <RoleSection
          roleTitle="Volunteer questions"
          fields={value.volunteer}
          onChange={(fields) => setRole("volunteer", fields)}
        />
      )}
    </div>
  );
}
