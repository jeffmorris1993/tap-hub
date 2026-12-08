"use server";

import { randomUUID } from "crypto";
import { cookies, headers } from "next/headers";
import { supabaseAdmin } from "../../../lib/supabase/server";
import {
  buildStoredResponses,
  parseStoredResponses,
  validateAnswers,
  type FieldErrors,
  type SignupAnswers,
  type SignupField,
  type StoredResponse,
} from "../../../lib/event-signup-forms";
import { isEmailShaped, suggestEmailFix } from "../../../lib/email-typos";
import {
  aggregateResponses,
  publicAggregates,
  type QuestionAggregate,
} from "../../../lib/poll-aggregate";
import {
  POLL_IP_RATE_LIMIT,
  POLL_IP_RATE_WINDOW_MS,
  POLL_VOTER_COOKIE,
  POLL_VOTER_COOKIE_MAX_AGE,
  hashVoterIp,
  hashVoterToken,
  loadPollSubmissions,
  maybeSendPollResults,
  parsePollQuestions,
  pollIsOpen,
} from "../../../lib/polls";

/**
 * Public multi-question poll answering. These actions are called from the
 * PollForm client island so the announcement detail page itself stays ISR —
 * cookies are only ever touched inside the action POSTs, which are never
 * cached. Text answers NEVER leave the server in aggregate form; the only
 * text echoed back is the viewer's own submission.
 */

const MAX_IDENTITY = 160;

export type PollState = {
  ok: true;
  open: boolean;
  closed: boolean;
  closesAt: string | null;
  questions: SignupField[];
  collectIdentity: boolean;
  showResults: boolean;
  /** This device already responded. */
  submitted: boolean;
  /** What this device answered (their own answers only). */
  myResponses: StoredResponse[] | null;
  myName: string | null;
  /** Aggregates for choice/scale questions (text stripped server-side).
   *  Non-null only when (submitted || closed) && showResults. */
  results: { total: number; questions: QuestionAggregate[] } | null;
};

export type PollStateResult = PollState | { ok: false; error: string };

export type PollSubmitResult =
  | PollState
  | { ok: false; error: string; fieldErrors?: FieldErrors; suggestion?: string };

type AnnRow = {
  id: string;
  kind: string;
  published: boolean;
  approval_status: string;
  poll_closes_at: string | null;
  poll_results_sent_at: string | null;
  poll_questions: unknown;
  poll_collect_identity: boolean;
  poll_show_results: boolean;
};

async function loadPoll(announcementId: string): Promise<AnnRow | null> {
  const { data, error } = await supabaseAdmin()
    .from("announcements")
    .select(
      "id, kind, published, approval_status, poll_closes_at, poll_results_sent_at, poll_questions, poll_collect_identity, poll_show_results",
    )
    .eq("id", announcementId)
    .limit(1);
  if (error || !data?.[0]) return null;
  const row = data[0] as AnnRow;
  return row.kind === "poll" && row.approval_status === "approved" && row.published ? row : null;
}

type MySubmission = { responses: StoredResponse[]; name: string | null } | null;

async function currentSubmission(announcementId: string): Promise<MySubmission> {
  const token = (await cookies()).get(POLL_VOTER_COOKIE)?.value;
  if (!token) return null;
  const { data } = await supabaseAdmin()
    .from("poll_submissions")
    .select("responses, name")
    .eq("announcement_id", announcementId)
    .eq("voter_key", hashVoterToken(token))
    .limit(1);
  const row = data?.[0] as { responses: unknown; name: string | null } | undefined;
  if (!row) return null;
  return { responses: parseStoredResponses(row.responses), name: row.name ?? null };
}

async function buildState(announcementId: string, row: AnnRow): Promise<PollState> {
  const open = pollIsOpen(row);
  const closed = !!row.poll_closes_at && Date.parse(row.poll_closes_at) <= Date.now();
  const questions = parsePollQuestions(row.poll_questions);
  const mine = await currentSubmission(announcementId);
  const reveal = (closed || mine !== null) && row.poll_show_results;

  let results: PollState["results"] = null;
  if (reveal) {
    const submissions = await loadPollSubmissions(announcementId);
    results = {
      total: submissions.length,
      questions: publicAggregates(aggregateResponses(questions, submissions.map((s) => s.responses))),
    };
  }

  return {
    ok: true,
    open,
    closed,
    closesAt: row.poll_closes_at,
    questions,
    collectIdentity: row.poll_collect_identity,
    showResults: row.poll_show_results,
    submitted: mine !== null,
    myResponses: mine?.responses ?? null,
    myName: mine?.name ?? null,
    results,
  };
}

export async function getPollState(announcementId: string): Promise<PollStateResult> {
  const row = await loadPoll(announcementId);
  if (!row) return { ok: false, error: "This poll isn't available." };

  // Lazy results trigger: the daily cron can lag a closed poll by hours, so
  // the first view after close fires the (race-safe, send-once) email too.
  if (row.poll_closes_at && Date.parse(row.poll_closes_at) <= Date.now() && !row.poll_results_sent_at) {
    await maybeSendPollResults(announcementId);
  }

  return buildState(announcementId, row);
}

export async function submitPoll(
  announcementId: string,
  answers: SignupAnswers,
  identity?: { name: string; contact: string; confirmedContact?: boolean },
): Promise<PollSubmitResult> {
  const row = await loadPoll(announcementId);
  if (!row) return { ok: false, error: "This poll isn't available." };
  if (!pollIsOpen(row)) {
    return { ok: false, error: "This poll has closed." };
  }

  const questions = parsePollQuestions(row.poll_questions);
  const fieldErrors = validateAnswers(questions, answers);
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, error: "Check the highlighted answers below.", fieldErrors };
  }
  const responses = buildStoredResponses(questions, answers);
  if (responses.length === 0) {
    return { ok: false, error: "Answer at least one question." };
  }

  // Identity is governed by the row's toggle, never by what the client sent.
  let name: string | null = null;
  let contact: string | null = null;
  if (row.poll_collect_identity) {
    name = identity?.name?.trim().slice(0, MAX_IDENTITY) || null;
    contact = identity?.contact?.trim().slice(0, MAX_IDENTITY) || null;
    if (!name) return { ok: false, error: "Please share your name." };
    if (!contact) return { ok: false, error: "Email or phone helps us follow up." };
    if (isEmailShaped(contact) && !identity?.confirmedContact) {
      const suggestion = suggestEmailFix(contact);
      if (suggestion) {
        return { ok: false, error: "Double-check that email address.", suggestion };
      }
    }
  }

  const cookieStore = await cookies();
  let token = cookieStore.get(POLL_VOTER_COOKIE)?.value;
  if (!token) {
    token = randomUUID();
    cookieStore.set(POLL_VOTER_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: POLL_VOTER_COOKIE_MAX_AGE,
      path: "/",
    });
  }

  // Burst rate limit per (poll, IP). Soft signal only — never a dedup, the
  // church building shares one Wi-Fi IP across hundreds of members.
  const forwarded = (await headers()).get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || null;
  const ipHash = ip ? hashVoterIp(ip) : null;
  if (ipHash) {
    const windowStart = new Date(Date.now() - POLL_IP_RATE_WINDOW_MS).toISOString();
    const { count } = await supabaseAdmin()
      .from("poll_submissions")
      .select("id", { count: "exact", head: true })
      .eq("announcement_id", announcementId)
      .eq("ip_hash", ipHash)
      .gte("created_at", windowStart);
    if ((count ?? 0) >= POLL_IP_RATE_LIMIT) {
      return {
        ok: false,
        error: "Too many responses from this network right now — try again in a few minutes.",
      };
    }
  }

  const { error } = await supabaseAdmin().from("poll_submissions").insert({
    announcement_id: announcementId,
    voter_key: hashVoterToken(token),
    ip_hash: ipHash,
    name,
    contact,
    responses,
  });
  // 23505 = unique violation on (announcement_id, voter_key): this device
  // already responded. Not an error — just show them where things stand.
  if (error && (error as { code?: string }).code !== "23505") {
    console.error("[polls] submission insert failed", error);
    return { ok: false, error: "Couldn't record your answers — please try again." };
  }

  return buildState(announcementId, row);
}
