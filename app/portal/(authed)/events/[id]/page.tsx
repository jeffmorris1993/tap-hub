import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminEventById, listSignupsForEvent } from "../../../../../lib/supabase/admin-queries";
import { EventForm } from "../EventForm";
import { currentUserCanApprove } from "../actions";
import { SignupsList } from "./SignupsList";
import {
  EventCheckinCard,
  type EventCheckinWindow,
  type OccurrenceChoice,
} from "./EventCheckinCard";
import { requireLead } from "../../../../../lib/portal-auth";
import {
  loadOverrides,
  loadServices,
  loadServicesForEvent,
  loadWalkinCounts,
} from "../../../../../lib/attendance-data";
import {
  fmtDateIso,
  minutesToLabel,
  occurrenceKey,
  openServicesNow,
} from "../../../../../lib/attendance";
import { detroitDayIso, upcomingOccurrences } from "../../../../../lib/event-calendar";
import { supabaseAdmin } from "../../../../../lib/supabase/server";
import { parseRunOfShow } from "../../../../../lib/run-of-show";
import { CancelOccurrencesCard, type CancelableOccurrence } from "./CancelOccurrencesCard";

export const dynamic = "force-dynamic";

/** How many future dates of a recurring event we offer to open check-in for. */
const OCCURRENCE_CHOICES = 6;

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const pu = await requireLead();
  const { id } = await params;
  const [event, canApprove, signups] = await Promise.all([
    getAdminEventById(id),
    currentUserCanApprove(),
    listSignupsForEvent(id),
  ]);
  if (!event) notFound();
  // A lead can only open events in their own ministries.
  if (pu.role !== "pastoral" && !pu.ministries.includes(event.category)) notFound();

  // Arrival check-in: existing windows for this event, plus the upcoming dates
  // that could still be opened.
  const [eventServices, services, overrides, walkinCounts] = await Promise.all([
    loadServicesForEvent(event.id),
    loadServices(),
    loadOverrides(),
    loadWalkinCounts(),
  ]);

  const openNowIds = new Set(
    openServicesNow(services, overrides).map((w) => w.service.id),
  );

  const checkinCounts = new Map<string, number>();
  if (eventServices.length > 0) {
    const { data } = await supabaseAdmin()
      .from("checkins")
      .select("service_id, occurrence_date")
      .in(
        "service_id",
        eventServices.map((s) => s.id),
      );
    for (const row of (data ?? []) as Array<{ service_id: string; occurrence_date: string }>) {
      const key = occurrenceKey(row.service_id, row.occurrence_date);
      checkinCounts.set(key, (checkinCounts.get(key) ?? 0) + 1);
    }
  }

  const checkinWindows: EventCheckinWindow[] = eventServices
    .filter((s) => s.enabled && s.service_date)
    .map((s) => {
      const date = s.service_date as string;
      const key = occurrenceKey(s.id, date);
      return {
        serviceId: s.id,
        date,
        dateLabel: fmtDateIso(date),
        opensMinutes: s.opens_minutes,
        closesMinutes: s.closes_minutes,
        opensLabel: minutesToLabel(s.opens_minutes),
        closesLabel: minutesToLabel(s.closes_minutes),
        isOpenNow: openNowIds.has(s.id),
        checkins: checkinCounts.get(key) ?? 0,
        walkins: walkinCounts.get(key) ?? 0,
      };
    });

  const occurrences: OccurrenceChoice[] = upcomingOccurrences(event, OCCURRENCE_CHOICES).map(
    (start) => {
      const date = detroitDayIso(start);
      return { date, label: fmtDateIso(date) };
    },
  );

  // Upcoming dates + any stored cancellations not in that window (so a
  // canceled far-out date can still be restored).
  const todayIso = detroitDayIso(new Date());
  const canceledSet = new Set(event.canceled_dates ?? []);
  const cancelable: CancelableOccurrence[] = [
    ...occurrences.map((o) => ({ date: o.date, label: o.label, canceled: canceledSet.has(o.date) })),
    ...(event.canceled_dates ?? [])
      .filter((d) => d >= todayIso && !occurrences.some((o) => o.date === d))
      .map((d) => ({ date: d, label: fmtDateIso(d), canceled: true })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div>
      <Link
        href="/portal/events"
        style={{ color: "#9aa3b8", fontSize: "12.5px", textDecoration: "none", fontWeight: 700 }}
      >
        ← All events
      </Link>
      <h1
        style={{
          fontFamily: "var(--font-anton)",
          fontWeight: 400,
          textTransform: "uppercase",
          fontSize: "32px",
          lineHeight: 1,
          margin: "10px 0 24px",
        }}
      >
        Edit event
      </h1>
      <EventForm
        initial={event}
        canApprove={canApprove}
        allowedCategories={pu.role === "pastoral" ? undefined : pu.ministries}
      />
      {/* Existing signups stay visible even after signups are closed (both
          toggles off) — closing the form shouldn't hide collected data. */}
      {event.accepts_rsvps || event.allow_volunteers || signups.length > 0 ? (
        <SignupsList
          signups={signups}
          acceptsRsvps={event.accepts_rsvps}
          allowVolunteers={event.allow_volunteers}
          isRecurring={event.recurrence_kind !== "none"}
          eventId={event.id}
        />
      ) : (
        <section
          style={{
            marginTop: "36px",
            background: "#121a2e",
            border: "1px solid rgba(244,241,234,.08)",
            borderRadius: "18px",
            padding: "22px 24px",
            color: "#9aa3b8",
            fontSize: "13px",
            fontWeight: 600,
          }}
        >
          This event is info-only — no signups are being collected.
        </section>
      )}

      <EventCheckinCard
        eventId={event.id}
        windows={checkinWindows}
        occurrences={occurrences}
      />

      <RunOfShowCard eventId={event.id} runOfShow={event.run_of_show} />

      <CancelOccurrencesCard
        eventId={event.id}
        isRecurring={event.recurrence_kind !== "none"}
        items={cancelable}
      />
    </div>
  );
}

/** Entry point to the event's activity-timeline document. */
function RunOfShowCard({ eventId, runOfShow }: { eventId: string; runOfShow: unknown }) {
  const ros = parseRunOfShow(runOfShow);
  const status = !ros ? "Not set up" : ros.published ? "Published" : "Draft";
  const statusColor = !ros ? "#6a738b" : ros.published ? "#7ed996" : "#e7b84e";
  return (
    <section
      style={{
        marginTop: "36px",
        background: "#121a2e",
        border: "1px solid rgba(244,241,234,.08)",
        borderRadius: "18px",
        padding: "22px 24px",
        display: "flex",
        alignItems: "center",
        gap: "14px",
        flexWrap: "wrap",
      }}
    >
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <h2
          style={{
            margin: 0,
            fontSize: "11px",
            fontWeight: 800,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "#e7b84e",
          }}
        >
          Run of Show
        </h2>
        <p style={{ margin: "6px 0 0", fontSize: "12.5px", color: "#9aa3b8" }}>
          The activity timeline for the day — categories, key moments, and a printable overview.
        </p>
      </div>
      <span
        style={{
          fontSize: "11.5px",
          fontWeight: 800,
          color: statusColor,
          border: `1px solid ${statusColor}55`,
          borderRadius: "999px",
          padding: "4px 12px",
        }}
      >
        {status}
      </span>
      <Link
        href={`/portal/events/${eventId}/run-of-show`}
        style={{
          background: "#e7b84e",
          color: "#0b101c",
          borderRadius: "9px",
          padding: "9px 16px",
          fontSize: "13px",
          fontWeight: 800,
          textDecoration: "none",
        }}
      >
        {ros ? "Open editor" : "Set up"}
      </Link>
    </section>
  );
}
