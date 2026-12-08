import "server-only";
import { supabaseAdmin } from "./supabase/server";
import { listPublishedEvents } from "./supabase/queries";
import type { RecurringEventFields } from "./events-occurrence";
import { nextActiveOccurrence } from "./event-calendar";
import { CHURCH_TZ, detroitDateIso, localToUtcIso } from "./tz";
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_COLORS,
  type AnnouncementCategory,
} from "./announcement-types";

export { ANNOUNCEMENT_CATEGORIES, ANNOUNCEMENT_COLORS };
export type { AnnouncementCategory };

/** Manual announcements without an explicit expires_at auto-archive this many
 *  days after creation; also the "fresh" window for ranking. */
export const ANNOUNCEMENT_FRESH_DAYS = 14;
export const ANNOUNCEMENT_FRESH_MS = ANNOUNCEMENT_FRESH_DAYS * 24 * 60 * 60 * 1000;

export type Announcement = {
  /** Stable id for React keys. UUID for manual, "e-<slug>" for events. */
  id: string;
  kind: "manual" | "event";
  /** Where to navigate when this card is tapped — the detail page for a
   *  manual announcement, or the event detail for an event-derived one. */
  href: string;
  category: AnnouncementCategory;
  title: string;
  body: string;
  /** Display label (e.g. "Begins Sun, Mar 1 · 10:30 AM"). */
  dateLabel: string;
  /** Timestamp used for sorting non-pinned items, newest events first. */
  sortDate: string;
  pinned: boolean;
  link?: { href: string; label: string };
  /** Optional inline metadata shown under the body (event details). */
  meta?: { location?: string; cost?: string | null };
  /** Present when this announcement is a poll. */
  poll?: { closesAt: string | null; closed: boolean };
};

type ManualRow = {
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
  created_at: string;
  kind: "standard" | "poll";
  hero: boolean;
  poll_closes_at: string | null;
};

function fmtEventDateLabel(starts_at: string, ends_at: string | null, allDay = false): string {
  const start = new Date(starts_at);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: CHURCH_TZ,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  const parts = fmt.formatToParts(start);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  const date = `${get("weekday")}, ${get("month")} ${get("day")}`;
  if (allDay) return date;
  const time = `${get("hour")}:${get("minute")} ${get("dayPeriod")}`;
  if (ends_at) {
    const end = new Date(ends_at);
    const sameDay = new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(start) ===
      new Intl.DateTimeFormat("en-US", { timeZone: CHURCH_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(end);
    if (sameDay) {
      const endTime = new Intl.DateTimeFormat("en-US", {
        timeZone: CHURCH_TZ,
        hour: "numeric",
        minute: "2-digit",
      }).format(end);
      return `${date} · ${time}–${endTime}`;
    }
  }
  return `${date} · ${time}`;
}

export async function listAnnouncements(): Promise<Announcement[]> {
  const sb = supabaseAdmin();
  const nowIso = new Date().toISOString();

  const [manualRes, events] = await Promise.all([
    sb
      .from("announcements")
      .select(
        "id, category, title, body, date_label, expires_at, pinned, published, link_url, action_label, created_at, kind, hero, poll_closes_at",
      )
      .eq("published", true)
      .eq("approval_status", "approved")
      .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
      .order("pinned", { ascending: false })
      .order("created_at", { ascending: false }),
    listPublishedEvents(),
  ]);

  let manualRows: ManualRow[] = [];
  if (manualRes.error) {
    // Swallow "table not found" so the build / first page load succeeds
    // when the migration hasn't been applied yet. Other errors still
    // bubble.
    const code = (manualRes.error as { code?: string }).code;
    if (code === "PGRST205" || code === "42P01" || code === "42703") {
      console.warn("[announcements] announcements table/columns missing — run the migrations");
    } else {
      throw manualRes.error;
    }
  } else {
    manualRows = (manualRes.data ?? []) as ManualRow[];
  }

  // Auto-archive: rows with no explicit expiry disappear ANNOUNCEMENT_FRESH_DAYS
  // after creation. Kept in JS rather than nested in the PostgREST .or above.
  const freshCutoffMs = Date.now() - ANNOUNCEMENT_FRESH_MS;
  manualRows = manualRows.filter(
    (r) => r.expires_at !== null || Date.parse(r.created_at) > freshCutoffMs,
  );

  const manual: Announcement[] = manualRows.map((r) => ({
    id: r.id,
    kind: "manual",
    href: `/announcements/${r.id}`,
    category: r.category,
    title: r.title,
    body: r.body,
    dateLabel: r.date_label ?? "",
    sortDate: r.created_at,
    pinned: r.pinned,
    link: r.link_url
      ? { href: r.link_url, label: r.action_label ?? "Learn more" }
      : undefined,
    poll:
      r.kind === "poll"
        ? {
            closesAt: r.poll_closes_at,
            closed: !!r.poll_closes_at && Date.parse(r.poll_closes_at) <= Date.now(),
          }
        : undefined,
  }));

  // Event-derived announcements: include each published event whose next
  // occurrence is today or later. Show "until the day of the event" by
  // filtering on nextOccurrence — once the start time has passed we stop
  // surfacing the event in announcements (the events page still holds it
  // for the rest of the day with its "Live"/"Done" badges).
  // Real instants: the engine works in UTC instants and resolves Detroit
  // wall time internally, so "start of today" must be the true UTC moment
  // Detroit's day began — not a locally re-parsed shifted Date.
  const now = new Date();
  const todayStartIso = localToUtcIso(`${detroitDateIso()}T00:00`);
  const todayStart = todayStartIso ? new Date(todayStartIso) : now;

  const fromEvents: Announcement[] = events.flatMap((e) => {
    // Opted out of the announcements feed (usually because a manual
    // announcement covers it). The event stays on /events and its signup page.
    if (e.announce === false) return [];

    // Skip events that have already kicked off. For a one-time event the
    // nextOccurrence check below catches it; for a recurring series we
    // need this explicit gate so a multi-week program doesn't keep
    // announcing itself every day after it starts. Once an event is
    // "ongoing" it lives on the Events page, not the Announcements tab.
    const firstStart = new Date(e.starts_at);
    if (firstStart.getTime() <= now.getTime()) return [];

    // Skip canceled dates — the card should headline the next occurrence
    // that's actually happening (a manual cancellation announcement carries
    // the news; this card shouldn't advertise the canceled day).
    const next = nextActiveOccurrence(e as RecurringEventFields, todayStart);
    if (!next) return [];
    const startIso = next.toISOString();
    const endIso = e.ends_at && e.recurrence_kind === "none" ? e.ends_at : null;
    return [
      {
        id: `e-${e.slug}`,
        kind: "event",
        href: `/events/${e.slug}`,
        // Events now carry the same audience-based category set as
        // announcements, so we can pass it through directly. A Youth
        // event surfaces as a Youth-colored announcement card.
        category: e.category,
        title: e.title,
        body: e.description_long,
        dateLabel: fmtEventDateLabel(startIso, endIso, e.all_day),
        sortDate: startIso,
        pinned: false,
        link: e.accepts_rsvps
          ? { href: `/events/${e.slug}`, label: "Sign up" }
          : { href: `/events/${e.slug}`, label: "Event details" },
        meta: {
          location: e.location,
          cost: e.cost,
        },
      },
    ];
  });

  // Combine: pinned manual first, then everything else sorted by date.
  // Manual items use created_at as sort key; events use the next start.
  // Sort the non-pinned tail by sortDate ascending so the next event up
  // appears first (matches what people expect to see).
  const pinned = manual.filter((a) => a.pinned);
  const rest = [...manual.filter((a) => !a.pinned), ...fromEvents].sort((a, b) => {
    // Events: ascending by start (soonest first).
    // Manual: descending by created_at (newest first).
    // Mix them by date ascending — close-to-today wins.
    return a.sortDate.localeCompare(b.sortDate);
  });

  // Events bias: a brand-new manual announcement should rank near the
  // top even if its sortDate (created_at) is in the past. Bring manual
  // items posted in the last 14 days to the front of the non-pinned
  // tail.
  const recentMs = ANNOUNCEMENT_FRESH_MS;
  const fresh = rest.filter(
    (a) => a.kind === "manual" && Date.now() - Date.parse(a.sortDate) < recentMs,
  );
  const older = rest.filter((a) => !(a.kind === "manual" && Date.now() - Date.parse(a.sortDate) < recentMs));

  return [...pinned, ...fresh, ...older];
}

export function filterByCategory(items: Announcement[], category: string): Announcement[] {
  if (!category || category === "All") return items;
  return items.filter((a) => a.category === category);
}

export type HeroAnnouncement = {
  id: string;
  category: AnnouncementCategory;
  title: string;
  body: string;
  dateLabel: string | null;
  isPoll: boolean;
  pollClosesAt: string | null;
  pollClosed: boolean;
  /** How many responses the poll has (null for non-polls). */
  responseCount: number | null;
  /** The poll's "Show results to voters" toggle. */
  showResults: boolean;
};

/**
 * The announcement featured as the homepage hero card (the slot the Ignite
 * Parent Form card occupies). Newest hero wins; same visibility rules as the
 * public feed. Returns null when nothing is hero-pinned.
 */
export async function getHeroAnnouncement(): Promise<HeroAnnouncement | null> {
  const sb = supabaseAdmin();
  const nowIso = new Date().toISOString();
  const { data, error } = await sb
    .from("announcements")
    .select("id, category, title, body, date_label, expires_at, created_at, kind, poll_closes_at, poll_show_results")
    .eq("published", true)
    .eq("approval_status", "approved")
    .eq("hero", true)
    .or(`expires_at.is.null,expires_at.gt.${nowIso}`)
    .order("created_at", { ascending: false })
    .limit(3);
  if (error) {
    // Same grace as listAnnouncements: a missing column/table before the
    // migration runs shouldn't take the homepage down.
    console.warn("[announcements] hero lookup failed", error.message);
    return null;
  }

  type HeroRow = Pick<
    ManualRow,
    "id" | "category" | "title" | "body" | "date_label" | "expires_at" | "created_at" | "kind" | "poll_closes_at"
  > & { poll_show_results?: boolean };
  const freshCutoffMs = Date.now() - ANNOUNCEMENT_FRESH_MS;
  const row = ((data ?? []) as HeroRow[]).find(
    (r) => r.expires_at !== null || Date.parse(r.created_at) > freshCutoffMs,
  );
  if (!row) return null;

  const isPoll = row.kind === "poll";
  const pollClosed = isPoll && !!row.poll_closes_at && Date.parse(row.poll_closes_at) <= Date.now();

  let responseCount: number | null = null;
  if (isPoll) {
    try {
      const { countPollSubmissions } = await import("./polls");
      responseCount = await countPollSubmissions(row.id);
    } catch (err) {
      console.warn("[announcements] hero response count failed", err);
    }
  }

  return {
    id: row.id,
    category: row.category,
    title: row.title,
    body: row.body,
    dateLabel: row.date_label,
    isPoll,
    pollClosesAt: row.poll_closes_at,
    pollClosed,
    responseCount,
    showResults: isPoll ? row.poll_show_results !== false : true,
  };
}
