import { notFound } from "next/navigation";
import { getEventRunOfShowBySlug } from "../../../../lib/supabase/queries";
import { parseRunOfShow } from "../../../../lib/run-of-show";
import { CHURCH_TZ } from "../../../../lib/tz";
import { RunOfShowOverview } from "../../../../components/RunOfShowOverview";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventRunOfShowBySlug(slug);
  const ros = event ? parseRunOfShow(event.run_of_show) : null;
  if (!event || !ros?.published) return {};
  return {
    title: `${event.title} — Run of Show`,
    description: `Activity timeline and schedule for ${event.title}.`,
  };
}

/**
 * Public read-only run of show — the link leads share with volunteers and
 * families. Requires the event to be published AND the run of show's own
 * published flag; internals (planning checklist, responsible groups) are
 * omitted by showInternal={false}.
 */
export default async function PublicRunOfShow({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getEventRunOfShowBySlug(slug);
  if (!event) notFound();
  const ros = parseRunOfShow(event.run_of_show);
  if (!ros?.published) notFound();

  const eventDateLabel = new Date(event.starts_at).toLocaleDateString("en-US", {
    timeZone: CHURCH_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#faf6ee" }}>
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <RunOfShowOverview ros={ros} eventTitle={event.title} eventDateLabel={eventDateLabel} />
        <p
          style={{
            textAlign: "center",
            fontSize: "12px",
            color: "#6b7261",
            padding: "0 0 28px",
            fontFamily: "'Archivo', -apple-system, sans-serif",
            margin: 0,
          }}
        >
          <a href={`/events/${event.slug}`} style={{ color: "#8f1d2c", fontWeight: 700 }}>
            Event details and signup →
          </a>
        </p>
      </div>
    </div>
  );
}
