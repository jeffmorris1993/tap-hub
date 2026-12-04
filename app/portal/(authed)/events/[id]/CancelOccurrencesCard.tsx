"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "../../Toaster";
import { ConfirmDialog } from "../../ConfirmDialog";
import { setEventOccurrenceCanceled } from "../actions";

export type CancelableOccurrence = {
  /** Detroit YYYY-MM-DD. */
  date: string;
  label: string;
  canceled: boolean;
};

const btnStyle: React.CSSProperties = {
  background: "transparent",
  border: "1px solid rgba(255,138,138,.3)",
  color: "#ff8a8a",
  borderRadius: "7px",
  padding: "5px 11px",
  fontSize: "12px",
  fontWeight: 800,
  cursor: "pointer",
};

/**
 * Cancel one date of the event (or the event itself, for one-offs). The date
 * stays visible across the site with a "Canceled" badge; reminders, new
 * signups, and calendar exports skip it. Restoring un-cancels.
 */
export function CancelOccurrencesCard({
  eventId,
  isRecurring,
  items,
}: {
  eventId: string;
  isRecurring: boolean;
  items: CancelableOccurrence[];
}) {
  const [confirmDate, setConfirmDate] = useState<CancelableOccurrence | null>(null);
  const [pending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function apply(date: string, canceled: boolean) {
    startTransition(async () => {
      const result = await setEventOccurrenceCanceled(eventId, date, canceled);
      setConfirmDate(null);
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      toast(canceled ? "Date canceled — it now shows as canceled everywhere." : "Date restored.", "success");
      router.refresh();
    });
  }

  if (items.length === 0) return null;

  return (
    <section
      style={{
        marginTop: "36px",
        background: "#121a2e",
        border: "1px solid rgba(244,241,234,.08)",
        borderRadius: "18px",
        padding: "22px 24px",
      }}
    >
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
        Cancellations
      </h2>
      <p style={{ margin: "6px 0 14px", fontSize: "12.5px", color: "#9aa3b8" }}>
        {isRecurring
          ? "Cancel a single date — it stays listed with a Canceled badge, reminders stop, and new signups for that date are blocked. The rest of the series is untouched."
          : "Canceling marks the event as canceled everywhere without unpublishing it — people see the news instead of a missing page."}
      </p>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {items.map((item) => (
          <div
            key={item.date}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              background: "#0d1424",
              border: "1px solid rgba(244,241,234,.08)",
              borderRadius: "11px",
              padding: "10px 14px",
              flexWrap: "wrap",
            }}
          >
            <span
              style={{
                fontSize: "13px",
                fontWeight: 700,
                color: item.canceled ? "#6a738b" : "#f4f1ea",
                textDecoration: item.canceled ? "line-through" : "none",
              }}
            >
              {item.label}
            </span>
            {item.canceled && (
              <span
                style={{
                  fontSize: "10px",
                  fontWeight: 800,
                  letterSpacing: "0.1em",
                  textTransform: "uppercase",
                  color: "#ff8a8a",
                  background: "rgba(255,138,138,.14)",
                  borderRadius: "6px",
                  padding: "3px 8px",
                }}
              >
                Canceled
              </span>
            )}
            <span style={{ flex: 1 }} />
            {item.canceled ? (
              <button
                type="button"
                disabled={pending}
                onClick={() => apply(item.date, false)}
                style={{ ...btnStyle, color: "#7ed996", borderColor: "rgba(78,184,107,.35)" }}
              >
                Restore
              </button>
            ) : (
              <button type="button" disabled={pending} onClick={() => setConfirmDate(item)} style={btnStyle}>
                {isRecurring ? "Cancel this date" : "Cancel event"}
              </button>
            )}
          </div>
        ))}
      </div>

      <ConfirmDialog
        open={confirmDate !== null}
        title={isRecurring ? `Cancel ${confirmDate?.label ?? "this date"}?` : "Cancel this event?"}
        body="It will show as Canceled across the site, reminder emails for the date stop, and new signups for it are blocked. You can restore it any time."
        confirmLabel="Cancel it"
        cancelLabel="Keep it"
        danger
        pending={pending}
        onConfirm={() => confirmDate && apply(confirmDate.date, true)}
        onCancel={() => setConfirmDate(null)}
      />
    </section>
  );
}
