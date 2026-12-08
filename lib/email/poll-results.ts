import "server-only";
import { Resend } from "resend";
import type { QuestionAggregate } from "../poll-aggregate";
import { renderBrandedEmail, siteUrl, type Field } from "./template";

const DEFAULT_FROM = "NT Gateway Announcements <events@nehtemple.org>";

export type PollResultsSnapshot = {
  id: string;
  category: string;
  title: string;
  closedAtIso: string | null;
};

async function send(opts: { from: string; to: string | string[]; subject: string; html: string; text: string }) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("[poll-results] RESEND_API_KEY not set — skipping send.");
    return;
  }
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send(opts);
    if (error) console.error("[poll-results] resend error", error, "to:", opts.to);
  } catch (err) {
    console.error("[poll-results] send failed", err);
  }
}

function pct(count: number, answered: number): string {
  return answered === 0 ? "0%" : `${Math.round((count / answered) * 100)}%`;
}

/** One question's tallies as readable lines (ranked for choices, in scale
 *  order for scales). Text questions summarize to a count — the content lives
 *  in the portal, not in email. */
function questionLines(agg: QuestionAggregate): string {
  if (agg.texts) {
    return agg.answered === 0
      ? "No written answers."
      : `${agg.answered} written ${agg.answered === 1 ? "answer" : "answers"} — view them in the portal.`;
  }
  const options = agg.options ?? [];
  const ordered =
    agg.type === "scale" ? options : [...options].sort((a, b) => b.count - a.count);
  const lines = ordered.map(
    (o) => `${o.label} — ${o.count} (${pct(o.count, agg.answered)})`,
  );
  if (agg.type === "scale" && agg.average != null) {
    lines.push(`Average: ${agg.average}`);
  }
  return lines.join("\n");
}

/** Results email to the poll creator + watchers, sent once when the voting
 *  window closes (daily cron, or lazily by the first viewer after close). */
export async function sendPollResults(
  poll: PollResultsSnapshot,
  aggregates: QuestionAggregate[],
  total: number,
  recipients: string[],
): Promise<void> {
  if (recipients.length === 0) return;
  const from = process.env.EVENT_APPROVAL_FROM || DEFAULT_FROM;
  const responsesHref = `${siteUrl()}/portal/announcements/${poll.id}/responses`;
  const publicHref = `${siteUrl()}/announcements/${poll.id}`;

  const noticeText =
    total === 0
      ? "No responses came in. Consider reposting the poll with a longer window or more promotion."
      : `${total} ${total === 1 ? "response" : "responses"}.`;

  const fields: Field[] = aggregates.map((agg) => ({
    label: agg.label,
    value: questionLines(agg),
  }));

  const html = renderBrandedEmail({
    eyebrow: "Nehemiah's Temple · Poll Results",
    headline: `Poll closed — ${poll.title}`,
    intro: "The voting window has ended. Here's how the congregation responded.",
    notice: { variant: "highlight", text: noticeText },
    fields,
    cta: { label: "View all responses", href: responsesHref },
    footnote: `You're receiving this because you created this poll or were added as a results watcher. Public announcement: ${publicHref}`,
  });

  const text = [
    `Poll closed — ${poll.title}`,
    "",
    noticeText,
    "",
    ...aggregates.flatMap((agg) => [agg.label, ...questionLines(agg).split("\n").map((l) => `  ${l}`), ""]),
    `View all responses: ${responsesHref}`,
    `Public announcement: ${publicHref}`,
  ].join("\n");

  await send({
    from,
    to: recipients,
    subject: `Poll results — ${poll.title}`,
    html,
    text,
  });
}
