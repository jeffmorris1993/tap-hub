"use client";

import { useEffect, useState, useTransition } from "react";
import {
  getPollState,
  submitPoll,
  type PollState,
  type PollStateResult,
} from "../app/announcements/[id]/poll-actions";
import {
  validateAnswers,
  type FieldErrors,
  type SignupAnswers,
} from "../lib/event-signup-forms";
import type { QuestionAggregate } from "../lib/poll-aggregate";
import { QuestionField } from "./forms/QuestionField";
import { EmailSuggestion } from "./EmailSuggestion";

/**
 * The multi-question poll block on a poll announcement's detail page. A client
 * island so the page itself stays ISR: poll state (which depends on the
 * viewer's response cookie) is fetched through a server action on mount.
 */

const GOLD = "#e7b84e";

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "14px 15px",
  border: "1.5px solid rgba(244,241,234,.14)",
  borderRadius: "11px",
  fontSize: "15px",
  color: "#f4f1ea",
  background: "#0b101c",
  outline: "none",
  marginBottom: "12px",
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

function closesLabel(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** Aggregate bars for one choice/scale question. */
function ResultBars({
  agg,
  total,
  closed,
  mine,
}: {
  agg: QuestionAggregate;
  total: number;
  closed: boolean;
  mine: string | string[] | undefined;
}) {
  const options = agg.options ?? [];
  const topCount = Math.max(0, ...options.map((o) => o.count));
  const mineSet = new Set(Array.isArray(mine) ? mine : mine ? [mine] : []);
  return (
    <div style={{ marginBottom: "20px" }}>
      <div style={{ ...fieldLabelStyle, display: "flex", justifyContent: "space-between", gap: "10px" }}>
        <span>{agg.label}</span>
        {agg.average != null && (
          <span style={{ color: "#9aa3b8", whiteSpace: "nowrap" }}>avg {agg.average}</span>
        )}
      </div>
      <div style={{ display: "grid", gap: "11px" }}>
        {options.map((o) => {
          const share = agg.answered === 0 ? 0 : Math.round((o.count / agg.answered) * 100);
          const leading = agg.answered > 0 && o.count === topCount && o.count > 0;
          const isMine = mineSet.has(o.label);
          return (
            <div key={o.label}>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                  gap: "10px",
                  marginBottom: "5px",
                }}
              >
                <span style={{ fontSize: "13.5px", fontWeight: 700, color: leading ? GOLD : "#f4f1ea" }}>
                  {closed && leading ? "🏆 " : ""}
                  {o.label}
                  {isMine && (
                    <span style={{ color: "#9aa3b8", fontWeight: 600, fontSize: "11.5px" }}> · yours</span>
                  )}
                </span>
                <span
                  style={{
                    fontSize: "12px",
                    fontWeight: 800,
                    color: leading ? GOLD : "#9aa3b8",
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                  }}
                >
                  {share}% · {o.count}
                </span>
              </div>
              <div style={{ height: "8px", borderRadius: "999px", background: "#121a2e", overflow: "hidden" }}>
                <div
                  style={{
                    width: `${share}%`,
                    height: "100%",
                    borderRadius: "999px",
                    background: leading ? `linear-gradient(90deg, #b78b22, ${GOLD})` : "#3d4e77",
                    transition: "width .5s ease",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      {total > 0 && agg.answered < total && (
        <p style={{ marginTop: "7px", color: "#6a738b", fontSize: "11.5px", fontWeight: 600 }}>
          {agg.answered} of {total} answered this one
        </p>
      )}
    </div>
  );
}

export function PollForm({ announcementId }: { announcementId: string }) {
  const [state, setState] = useState<PollState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<SignupAnswers>({});
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getPollState(announcementId).then((r: PollStateResult) => {
      if (cancelled) return;
      if (r.ok) setState(r);
      else setError(r.error);
    });
    return () => {
      cancelled = true;
    };
  }, [announcementId]);

  function setAnswer(id: string, value: string | string[]) {
    setAnswers((cur) => ({ ...cur, [id]: value }));
    setFieldErrors((cur) => {
      if (!cur[id]) return cur;
      const next = { ...cur };
      delete next[id];
      return next;
    });
  }

  /** `useContact` lets the suggestion buttons submit an address that isn't in
   *  state yet, so accepting a correction takes one tap instead of two. */
  function onSubmit(opts?: { useContact?: string; confirmedContact?: boolean }) {
    if (!state?.open || state.submitted || pending) return;
    const errors = validateAnswers(state.questions, answers);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError("Check the highlighted answers below.");
      return;
    }
    const contactToUse = opts?.useContact ?? contact;
    setError(null);
    setSuggestion(null);
    startTransition(async () => {
      const r = await submitPoll(
        announcementId,
        answers,
        state.collectIdentity
          ? { name, contact: contactToUse, confirmedContact: opts?.confirmedContact }
          : undefined,
      );
      if (r.ok) {
        setContact(contactToUse);
        setState(r);
        setError(null);
        setFieldErrors({});
      } else {
        setError(r.error);
        setFieldErrors(r.fieldErrors ?? {});
        setSuggestion(r.suggestion ?? null);
      }
    });
  }

  if (error && !state) {
    return (
      <div style={{ marginTop: "18px", color: "#9aa3b8", fontSize: "13px", fontWeight: 600 }}>
        {error}
      </div>
    );
  }

  if (!state) {
    // Skeleton rows while the state loads.
    return (
      <div style={{ marginTop: "18px", display: "grid", gap: "9px" }} aria-busy>
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            style={{
              height: "48px",
              borderRadius: "12px",
              background: "#121a2e",
              border: "1px solid rgba(244,241,234,.06)",
              opacity: 0.6 - i * 0.12,
            }}
          />
        ))}
      </div>
    );
  }

  const statusLine = (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "7px",
        fontSize: "10.5px",
        fontWeight: 800,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        color: state.closed ? "#9aa3b8" : "#7ed996",
        marginBottom: "14px",
      }}
    >
      <span
        style={{
          width: "7px",
          height: "7px",
          borderRadius: "50%",
          background: state.closed ? "#6a738b" : "#4eb86b",
        }}
      />
      {state.closed
        ? `Poll closed${state.closesAt ? ` · ${closesLabel(state.closesAt)}` : ""}`
        : `Poll open · closes ${closesLabel(state.closesAt)}`}
    </div>
  );

  // ── Answering view: open and this device hasn't responded yet. ──
  if (state.open && !state.submitted) {
    return (
      <div style={{ marginTop: "18px" }}>
        {statusLine}

        {state.collectIdentity && (
          <>
            <div style={fieldLabelStyle}>
              Your name<span style={{ color: GOLD, marginLeft: "4px" }}>*</span>
            </div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              style={inputStyle}
            />
            <div style={fieldLabelStyle}>
              Email or phone<span style={{ color: GOLD, marginLeft: "4px" }}>*</span>
            </div>
            <input
              value={contact}
              onChange={(e) => {
                setContact(e.target.value);
                setSuggestion(null);
              }}
              autoComplete="email"
              inputMode="email"
              style={inputStyle}
            />
          </>
        )}

        {state.questions.map((field) => (
          <QuestionField
            key={field.id}
            field={field}
            value={answers[field.id]}
            error={fieldErrors[field.id]}
            onChange={(value) => setAnswer(field.id, value)}
          />
        ))}

        {suggestion && (
          <EmailSuggestion
            suggestion={suggestion}
            pending={pending}
            onAccept={() => {
              setContact(suggestion);
              onSubmit({ useContact: suggestion, confirmedContact: true });
            }}
            onKeep={() => onSubmit({ confirmedContact: true })}
          />
        )}

        {error && (
          <div style={{ color: "#ff8a8a", fontSize: "13px", fontWeight: 700, margin: "4px 0 12px" }}>
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={() => onSubmit()}
          disabled={pending}
          style={{
            width: "100%",
            marginTop: "6px",
            background: GOLD,
            color: "#0b101c",
            fontWeight: 800,
            fontSize: "14px",
            letterSpacing: "0.05em",
            textTransform: "uppercase",
            padding: "17px",
            borderRadius: "12px",
            border: "none",
            cursor: pending ? "wait" : "pointer",
            opacity: pending ? 0.7 : 1,
          }}
        >
          {pending ? "Sending…" : "Submit your answers"}
        </button>
        <p style={{ marginTop: "12px", color: "#9aa3b8", fontSize: "12px", fontWeight: 600 }}>
          🗳️ One response per device
          {state.collectIdentity ? "" : " · answers are anonymous"}
        </p>
      </div>
    );
  }

  // ── After submitting / closed. ──
  const myByQuestion = new Map(
    (state.myResponses ?? []).map((r) => [r.id, r.value] as const),
  );

  return (
    <div style={{ marginTop: "18px" }}>
      {statusLine}

      {state.submitted && (
        <div
          style={{
            padding: "14px 16px",
            borderRadius: "12px",
            background: "rgba(231,184,78,.08)",
            border: "1px solid rgba(231,184,78,.25)",
            marginBottom: "18px",
          }}
        >
          <div style={{ fontSize: "14px", fontWeight: 800, color: "#f4f1ea" }}>
            ✓ Thanks{state.myName ? `, ${state.myName}` : ""} — your response is in.
          </div>
          {(state.myResponses ?? []).length > 0 && (
            <div style={{ marginTop: "10px", display: "grid", gap: "7px" }}>
              {(state.myResponses ?? []).map((r) => (
                <div key={r.id} style={{ fontSize: "12.5px", lineHeight: 1.5 }}>
                  <span style={{ color: "#9aa3b8", fontWeight: 700 }}>{r.label}: </span>
                  <span style={{ color: "#cdd3e0", fontWeight: 600 }}>
                    {Array.isArray(r.value) ? r.value.join(", ") : r.value}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!state.submitted && state.closed && !state.results && (
        <p style={{ color: "#9aa3b8", fontSize: "13.5px", fontWeight: 600, lineHeight: 1.6 }}>
          This poll has closed — thanks to everyone who responded.
        </p>
      )}

      {state.results && (
        <>
          {state.results.questions
            .filter((agg) => agg.options && agg.options.length > 0)
            .map((agg) => (
              <ResultBars
                key={agg.id}
                agg={agg}
                total={state.results!.total}
                closed={state.closed}
                mine={myByQuestion.get(agg.id)}
              />
            ))}
          <p style={{ marginTop: "2px", color: "#9aa3b8", fontSize: "12px", fontWeight: 600 }}>
            {state.closed
              ? state.results.total === 0
                ? "No responses came in."
                : `${state.results.total} ${state.results.total === 1 ? "response" : "responses"} · thanks for taking part! 🎉`
              : `${state.results.total} ${state.results.total === 1 ? "response" : "responses"} so far. Results update live.`}
          </p>
        </>
      )}

    </div>
  );
}
