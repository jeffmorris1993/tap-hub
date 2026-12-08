import "server-only";
import { createHash } from "crypto";
import { supabaseAdmin } from "./supabase/server";
import { normalizeEmails } from "./event-notify";
import { parseFieldList, parseStoredResponses, type SignupField, type StoredResponse } from "./event-signup-forms";
import { aggregateResponses } from "./poll-aggregate";
import { sendPollResults } from "./email/poll-results";

/**
 * Multi-question poll responses, anonymous by default.
 *
 * One response per device: the first submit sets a random httpOnly cookie
 * token and we store sha256(token) as poll_submissions.voter_key — the unique
 * (announcement_id, voter_key) constraint is the dedup, enforced at insert
 * time so there's no read-before-write race. IPs are hashed and used ONLY to
 * rate-limit bursts, never to dedup — the whole church shares one Wi-Fi IP.
 *
 * Questions live in announcements.poll_questions (flat SignupField[]), answers
 * in poll_submissions.responses (StoredResponse[] snapshot), name/contact only
 * when the poll's poll_collect_identity toggle is on.
 */

export const POLL_VOTER_COOKIE = "nt_poll_voter";
/** A device's voter cookie lives a year — long enough to cover any poll. */
export const POLL_VOTER_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** Burst guard per (poll, IP): more submissions than this inside the window is
 *  a script, not a Sunday crowd on shared Wi-Fi arriving over hours. */
export const POLL_IP_RATE_LIMIT = 15;
export const POLL_IP_RATE_WINDOW_MS = 10 * 60 * 1000;

export function hashVoterToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashVoterIp(ip: string): string {
  return createHash("sha256")
    .update(`${ip}|${process.env.POLL_IP_SALT ?? "nt-poll"}`)
    .digest("hex");
}

export type PollRow = {
  id: string;
  kind: string;
  published: boolean;
  approval_status: string;
  poll_closes_at: string | null;
};

export function pollIsOpen(row: PollRow): boolean {
  return (
    row.kind === "poll" &&
    row.published &&
    row.approval_status === "approved" &&
    !!row.poll_closes_at &&
    Date.parse(row.poll_closes_at) > Date.now()
  );
}

export function pollIsClosed(row: PollRow): boolean {
  return (
    row.kind === "poll" &&
    !!row.poll_closes_at &&
    Date.parse(row.poll_closes_at) <= Date.now()
  );
}

/** Defensive parse of announcements.poll_questions. */
export function parsePollQuestions(raw: unknown): SignupField[] {
  return parseFieldList(raw);
}

export type PollSubmission = {
  id: string;
  name: string | null;
  contact: string | null;
  responses: StoredResponse[];
  created_at: string;
};

/** All of a poll's submissions, newest first, responses parsed defensively. */
export async function loadPollSubmissions(announcementId: string): Promise<PollSubmission[]> {
  const { data, error } = await supabaseAdmin()
    .from("poll_submissions")
    .select("id, name, contact, responses, created_at")
    .eq("announcement_id", announcementId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: row.id as string,
    name: (row.name as string | null) ?? null,
    contact: (row.contact as string | null) ?? null,
    responses: parseStoredResponses(row.responses),
    created_at: row.created_at as string,
  }));
}

export async function countPollSubmissions(announcementId: string): Promise<number> {
  const { count, error } = await supabaseAdmin()
    .from("poll_submissions")
    .select("id", { count: "exact", head: true })
    .eq("announcement_id", announcementId);
  if (error) throw error;
  return count ?? 0;
}

/**
 * Send the results email for a closed, approved, not-yet-notified poll.
 * Claim-first: the conditional update stamps poll_results_sent_at and only
 * the caller whose update actually matched a row proceeds to send, so the
 * daily cron and the lazy first-viewer trigger can race safely.
 */
export async function maybeSendPollResults(announcementId: string): Promise<boolean> {
  const nowIso = new Date().toISOString();
  const { data, error } = await supabaseAdmin()
    .from("announcements")
    .update({ poll_results_sent_at: nowIso })
    .eq("id", announcementId)
    .eq("kind", "poll")
    .eq("approval_status", "approved")
    .is("poll_results_sent_at", null)
    .lte("poll_closes_at", nowIso)
    .select(
      "id, category, title, date_label, poll_closes_at, poll_notify_emails, poll_questions, submitted_by",
    );
  if (error) {
    console.error("[polls] results claim failed", announcementId, error);
    return false;
  }
  const row = data?.[0] as
    | {
        id: string;
        category: string;
        title: string;
        date_label: string | null;
        poll_closes_at: string | null;
        poll_notify_emails: string[] | null;
        poll_questions: unknown;
        submitted_by: string | null;
      }
    | undefined;
  if (!row) return false;

  const recipients = normalizeEmails([row.submitted_by, ...(row.poll_notify_emails ?? [])]);
  if (recipients.length === 0) {
    console.warn("[polls] poll closed with no notifiable recipients", announcementId);
    return true;
  }
  const questions = parsePollQuestions(row.poll_questions);
  const submissions = await loadPollSubmissions(announcementId);
  const aggregates = aggregateResponses(questions, submissions.map((s) => s.responses));
  await sendPollResults(
    { id: row.id, category: row.category, title: row.title, closedAtIso: row.poll_closes_at },
    aggregates,
    submissions.length,
    recipients,
  );
  return true;
}
