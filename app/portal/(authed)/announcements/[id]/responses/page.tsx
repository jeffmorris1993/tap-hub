import Link from "next/link";
import { notFound } from "next/navigation";
import { requireLead } from "../../../../../../lib/portal-auth";
import { supabaseAdmin } from "../../../../../../lib/supabase/server";
import { CHURCH_TZ } from "../../../../../../lib/tz";
import { aggregateResponses } from "../../../../../../lib/poll-aggregate";
import { loadPollSubmissions, parsePollQuestions, pollIsClosed } from "../../../../../../lib/polls";

export const dynamic = "force-dynamic";

const GOLD = "#e7b84e";

type Row = {
  id: string;
  category: string;
  title: string;
  kind: string;
  poll_closes_at: string | null;
  poll_questions: unknown;
  poll_collect_identity: boolean;
  published: boolean;
  approval_status: string;
};

function whenLabel(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: CHURCH_TZ,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export default async function PollResponsesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const pu = await requireLead();
  const { id } = await params;

  const { data, error } = await supabaseAdmin()
    .from("announcements")
    .select(
      "id, category, title, kind, poll_closes_at, poll_questions, poll_collect_identity, published, approval_status",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  const row = data as Row | null;
  if (!row || row.kind !== "poll") notFound();
  // Same ministry scoping as the edit page.
  if (pu.role !== "pastoral" && !pu.ministries.includes(row.category)) notFound();

  const questions = parsePollQuestions(row.poll_questions);
  const submissions = await loadPollSubmissions(row.id);
  const aggregates = aggregateResponses(questions, submissions.map((s) => s.responses));
  const closed = pollIsClosed({
    id: row.id,
    kind: row.kind,
    published: row.published,
    approval_status: row.approval_status,
    poll_closes_at: row.poll_closes_at,
  });

  return (
    <div>
      <Link
        href={`/portal/announcements/${row.id}`}
        style={{ color: "#9aa3b8", fontSize: "12.5px", textDecoration: "none", fontWeight: 700 }}
      >
        ← Back to the announcement
      </Link>
      <h1
        style={{
          fontFamily: "var(--font-anton)",
          fontWeight: 400,
          textTransform: "uppercase",
          fontSize: "32px",
          lineHeight: 1,
          margin: "14px 0 6px",
        }}
      >
        {row.title}
      </h1>
      <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap", margin: "0 0 22px" }}>
        <p style={{ color: "#9aa3b8", fontSize: "13.5px", fontWeight: 600, margin: 0 }}>
          {closed ? "Closed" : "Open"} · {submissions.length}{" "}
          {submissions.length === 1 ? "response" : "responses"}
          {row.poll_closes_at ? ` · ${closed ? "closed" : "closes"} ${whenLabel(row.poll_closes_at)}` : ""}
        </p>
        {submissions.length > 0 && (
          <a
            href={`/portal/announcements/${row.id}/export`}
            style={{
              marginLeft: "auto",
              color: "#0b101c",
              background: GOLD,
              fontSize: "12px",
              fontWeight: 800,
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              textDecoration: "none",
              padding: "9px 16px",
              borderRadius: "9px",
            }}
          >
            Download CSV
          </a>
        )}
      </div>

      {/* ── Per-question tallies ── */}
      {submissions.length > 0 && (
        <div style={{ display: "grid", gap: "14px", marginBottom: "28px" }}>
          {aggregates.map((agg) => (
            <div
              key={agg.id}
              style={{
                background: "#0e1526",
                border: "1px solid rgba(244,241,234,.1)",
                borderRadius: "13px",
                padding: "15px 16px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "10px",
                  fontSize: "13px",
                  fontWeight: 800,
                  color: "#f4f1ea",
                  marginBottom: agg.options ? "12px" : "6px",
                }}
              >
                <span>{agg.label}</span>
                <span style={{ color: "#9aa3b8", fontWeight: 700, whiteSpace: "nowrap" }}>
                  {agg.answered} answered
                  {agg.average != null ? ` · avg ${agg.average}` : ""}
                </span>
              </div>
              {agg.options ? (
                <div style={{ display: "grid", gap: "9px" }}>
                  {agg.options.map((o) => {
                    const share = agg.answered === 0 ? 0 : Math.round((o.count / agg.answered) * 100);
                    const top =
                      agg.answered > 0 &&
                      o.count > 0 &&
                      o.count === Math.max(...(agg.options ?? []).map((x) => x.count));
                    return (
                      <div key={o.label}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "10px",
                            fontSize: "12.5px",
                            marginBottom: "4px",
                          }}
                        >
                          <span style={{ color: top ? GOLD : "#cdd3e0", fontWeight: 700 }}>{o.label}</span>
                          <span
                            style={{
                              color: top ? GOLD : "#9aa3b8",
                              fontWeight: 800,
                              fontVariantNumeric: "tabular-nums",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {share}% · {o.count}
                          </span>
                        </div>
                        <div style={{ height: "7px", borderRadius: "999px", background: "#121a2e", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${share}%`,
                              height: "100%",
                              borderRadius: "999px",
                              background: top ? `linear-gradient(90deg, #b78b22, ${GOLD})` : "#3d4e77",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: "#9aa3b8", fontSize: "12.5px", fontWeight: 600, margin: 0 }}>
                  Written answers — see each response below.
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* ── Individual submissions ── */}
      {submissions.length === 0 ? (
        <p style={{ color: "#6a738b", fontSize: "14px", fontWeight: 600 }}>
          No responses yet — they&apos;ll show up here as they come in.
        </p>
      ) : (
        <div style={{ display: "grid", gap: "12px" }}>
          {submissions.map((s) => (
            <div
              key={s.id}
              style={{
                background: "#0e1526",
                border: "1px solid rgba(244,241,234,.1)",
                borderRadius: "13px",
                padding: "15px 16px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: "10px",
                  flexWrap: "wrap",
                  marginBottom: "10px",
                }}
              >
                <span style={{ fontSize: "13px", fontWeight: 800, color: "#f4f1ea" }}>
                  {s.name ?? "Anonymous"}
                  {s.contact && (
                    <span style={{ color: "#9aa3b8", fontWeight: 600, fontSize: "12px" }}> · {s.contact}</span>
                  )}
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    fontWeight: 800,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "#6a738b",
                  }}
                >
                  {whenLabel(s.created_at)}
                </span>
              </div>
              <div style={{ display: "grid", gap: "9px" }}>
                {s.responses.map((r) => (
                  <div key={r.id}>
                    <div
                      style={{
                        fontSize: "10.5px",
                        fontWeight: 800,
                        letterSpacing: "0.1em",
                        textTransform: "uppercase",
                        color: "#9aa3b8",
                      }}
                    >
                      {r.label}
                    </div>
                    <div style={{ fontSize: "14.5px", fontWeight: 600, color: "#f4f1ea", marginTop: "2px" }}>
                      {Array.isArray(r.value) ? r.value.join(", ") : r.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
