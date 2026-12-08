import Link from "next/link";
import { notFound } from "next/navigation";
import { supabaseAdmin } from "../../../../../lib/supabase/server";
import type { AnnouncementCategory } from "../../../../../lib/announcement-types";
import { AnnouncementForm } from "../AnnouncementForm";
import { currentUserCanApprove, type ApprovalStatus } from "../actions";
import { listLinkableEvents } from "../../../../../lib/event-picker";
import { requireLead } from "../../../../../lib/portal-auth";
import { countPollSubmissions, parsePollQuestions } from "../../../../../lib/polls";
import type { SignupField } from "../../../../../lib/event-signup-forms";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  category: AnnouncementCategory;
  title: string;
  body: string;
  date_label: string | null;
  expires_at: string | null;
  pinned: boolean;
  published: boolean;
  link_url: string | null;
  action_label: string | null;
  approval_status: ApprovalStatus;
  approval_notes: string | null;
  submitted_by: string | null;
  reviewed_by: string | null;
  kind: "standard" | "poll";
  hero: boolean;
  poll_closes_at: string | null;
  poll_notify_emails: string[] | null;
  poll_results_sent_at: string | null;
  poll_questions: unknown;
  poll_collect_identity: boolean;
  poll_show_results: boolean;
};

const FIELDS =
  "id, category, title, body, date_label, expires_at, pinned, published, link_url, action_label, " +
  "approval_status, approval_notes, submitted_by, reviewed_by, " +
  "kind, hero, poll_closes_at, poll_notify_emails, poll_results_sent_at, " +
  "poll_questions, poll_collect_identity, poll_show_results";

export default async function EditAnnouncement({ params }: { params: Promise<{ id: string }> }) {
  const pu = await requireLead();
  const { id } = await params;
  const [{ data, error }, canApprove, events] = await Promise.all([
    supabaseAdmin().from("announcements").select(FIELDS).eq("id", id).limit(1),
    currentUserCanApprove(),
    listLinkableEvents(),
  ]);
  if (error) throw error;
  const row = (data?.[0] ?? null) as unknown as Row | null;
  if (!row) notFound();
  // A lead can only open announcements for their own ministries (General
  // announcements are visible on the list but managed by pastoral).
  if (pu.role !== "pastoral" && !pu.ministries.includes(row.category)) notFound();

  let pollQuestions: SignupField[] | undefined;
  let pollSubmissionCount = 0;
  if (row.kind === "poll") {
    pollQuestions = parsePollQuestions(row.poll_questions);
    pollSubmissionCount = await countPollSubmissions(row.id);
  }

  return (
    <div>
      <div style={{ display: "flex", alignItems: "center", gap: "14px", flexWrap: "wrap" }}>
        <Link
          href="/portal/announcements"
          style={{ color: "#9aa3b8", fontSize: "12.5px", textDecoration: "none", fontWeight: 700 }}
        >
          ← All announcements
        </Link>
        {row.kind === "poll" && (
          <Link
            href={`/portal/announcements/${row.id}/responses`}
            style={{
              marginLeft: "auto",
              color: "#e7b84e",
              fontSize: "12.5px",
              textDecoration: "none",
              fontWeight: 800,
            }}
          >
            Responses ({pollSubmissionCount}) →
          </Link>
        )}
      </div>
      <div style={{ marginTop: "16px" }}>
        <AnnouncementForm
          initial={row}
          canApprove={canApprove}
          events={events}
          allowedCategories={pu.role === "pastoral" ? undefined : pu.ministries}
          pollQuestions={pollQuestions}
          pollSubmissionCount={pollSubmissionCount}
        />
      </div>
    </div>
  );
}
