import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminEventById } from "../../../../../../lib/supabase/admin-queries";
import { requireLead } from "../../../../../../lib/portal-auth";
import { CHURCH_TZ, detroitMinutesOf } from "../../../../../../lib/tz";
import { emptyRunOfShow, parseRunOfShow } from "../../../../../../lib/run-of-show";
import { RunOfShowEditor } from "./RunOfShowEditor";

export const dynamic = "force-dynamic";

export default async function RunOfShowPage({ params }: { params: Promise<{ id: string }> }) {
  const pu = await requireLead();
  const { id } = await params;
  const event = await getAdminEventById(id);
  if (!event) notFound();
  // A lead can only open events in their own ministries.
  if (pu.role !== "pastoral" && !pu.ministries.includes(event.category)) notFound();

  const stored = parseRunOfShow(event.run_of_show);
  // First visit seeds the window from the event's own times.
  const startsAt = new Date(event.starts_at);
  const initial =
    stored ??
    emptyRunOfShow(
      detroitMinutesOf(startsAt),
      event.ends_at ? detroitMinutesOf(new Date(event.ends_at)) : undefined,
    );

  const eventDateLabel = startsAt.toLocaleDateString("en-US", {
    timeZone: CHURCH_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div>
      <Link
        href={`/portal/events/${event.id}`}
        style={{ color: "#9aa3b8", fontSize: "12.5px", textDecoration: "none", fontWeight: 700 }}
      >
        ← {event.title}
      </Link>
      <h1
        style={{
          fontFamily: "var(--font-anton)",
          fontWeight: 400,
          textTransform: "uppercase",
          fontSize: "32px",
          lineHeight: 1,
          margin: "10px 0 6px",
        }}
      >
        Run of Show
      </h1>
      <p style={{ color: "#9aa3b8", fontSize: "13.5px", margin: "0 0 24px", fontWeight: 600 }}>
        {eventDateLabel}
        {initial.venue ? ` · ${initial.venue}` : ""}
      </p>
      <RunOfShowEditor
        eventId={event.id}
        eventSlug={event.slug}
        eventTitle={event.title}
        eventDateLabel={eventDateLabel}
        initial={initial}
        exists={stored !== null}
      />
    </div>
  );
}
