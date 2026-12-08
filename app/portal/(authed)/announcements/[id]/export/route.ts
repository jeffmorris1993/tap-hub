import { NextResponse } from "next/server";
import { getPortalUser } from "../../../../../../lib/portal-auth";
import { supabaseAdmin } from "../../../../../../lib/supabase/server";
import { toCsv } from "../../../../../../lib/csv";
import { detroitDateIso } from "../../../../../../lib/tz";
import { fmtDateTime } from "../../../../../../lib/format";
import { loadPollSubmissions, parsePollQuestions } from "../../../../../../lib/polls";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  // proxy.ts gates /portal/*, but a route handler is its own entry point —
  // verify here too. Same scope as editing the announcement: pastoral, or a
  // lead whose ministries include the announcement's category.
  const pu = await getPortalUser();
  if (!pu || (pu.role !== "pastoral" && pu.role !== "lead")) {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const { id } = await params;
  const { data } = await supabaseAdmin()
    .from("announcements")
    .select("id, category, title, kind, poll_questions")
    .eq("id", id)
    .maybeSingle();
  const row = data as
    | { id: string; category: string; title: string; kind: string; poll_questions: unknown }
    | null;
  if (!row || row.kind !== "poll") return new NextResponse("Not found", { status: 404 });
  if (pu.role !== "pastoral" && !pu.ministries.includes(row.category)) {
    return new NextResponse("Not authorized", { status: 403 });
  }

  const submissions = await loadPollSubmissions(id);

  // Question columns: the poll's current schema order, plus any labels found
  // only in stored responses — renamed questions still export what people
  // answered.
  const questionLabels: string[] = [];
  for (const field of parsePollQuestions(row.poll_questions)) {
    if (!questionLabels.includes(field.label)) questionLabels.push(field.label);
  }
  for (const s of submissions) {
    for (const r of s.responses) {
      if (!questionLabels.includes(r.label)) questionLabels.push(r.label);
    }
  }

  const headers = ["Name", "Contact", ...questionLabels, "Submitted"];

  const rows = submissions.map((s) => [
    s.name ?? "",
    s.contact ?? "",
    ...questionLabels.map((label) => {
      const match = s.responses.find((r) => r.label === label);
      if (!match) return "";
      return Array.isArray(match.value) ? match.value.join("; ") : match.value;
    }),
    fmtDateTime(s.created_at),
  ]);

  const csv = toCsv(headers, rows);
  const filename = `poll-responses-${detroitDateIso()}.csv`;
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
