import { notFound } from "next/navigation";
import { getAdminEventById } from "../../../../../lib/supabase/admin-queries";
import { parseRunOfShow } from "../../../../../lib/run-of-show";
import { CHURCH_TZ } from "../../../../../lib/tz";
import { RunOfShowOverview } from "../../../../../components/RunOfShowOverview";
import { PrintBar } from "./PrintBar";

export const dynamic = "force-dynamic";

/**
 * Chrome-free printable run of show. Lives in the (kiosk) group so the admin
 * shell stays out of the way of the print dialog; the group layout already
 * gates on requireLead(). Works for unpublished drafts — this is the lead's
 * own preview/print surface.
 */
export default async function RunOfShowPrint({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getAdminEventById(id);
  if (!event) notFound();
  const ros = parseRunOfShow(event.run_of_show);
  if (!ros) notFound();

  const eventDateLabel = new Date(event.starts_at).toLocaleDateString("en-US", {
    timeZone: CHURCH_TZ,
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div style={{ minHeight: "100vh", background: "#faf6ee" }}>
      {/* Print setup: landscape like the original PDF, toolbar hidden. */}
      <style>{`
        @media print {
          .ros-no-print { display: none !important; }
        }
        @page { size: letter landscape; margin: 0.4in; }
      `}</style>
      <PrintBar
        backHref={`/portal/events/${event.id}/run-of-show`}
        publicUrl={ros.published ? `/events/${event.slug}/run-of-show` : null}
      />
      <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <RunOfShowOverview
          ros={ros}
          eventTitle={event.title}
          eventDateLabel={eventDateLabel}
          showInternal
        />
      </div>
    </div>
  );
}
