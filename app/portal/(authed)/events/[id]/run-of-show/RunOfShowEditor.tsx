"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  parseRunOfShow,
  type RunOfShow,
} from "../../../../../../lib/run-of-show";
import { RunOfShowOverview } from "../../../../../../components/RunOfShowOverview";
import { useToast } from "../../../Toaster";
import { ConfirmDialog } from "../../../ConfirmDialog";
import { deleteRunOfShow, saveRunOfShow, setRunOfShowPublished } from "./actions";
import { ActivitiesEditor } from "./ActivitiesEditor";
import { CategoryManager } from "./CategoryManager";
import { ChecklistEditor } from "./ChecklistEditor";
import { KeyMomentsEditor } from "./KeyMomentsEditor";
import {
  TimeInput,
  cardHintStyle,
  cardStyle,
  cardTitleStyle,
  dangerBtnStyle,
  inputStyle,
  labelStyle,
  smallBtnStyle,
} from "./ui";

const saveBtnStyle: React.CSSProperties = {
  background: "#e7b84e",
  color: "#0b101c",
  border: "none",
  borderRadius: "9px",
  padding: "10px 20px",
  fontSize: "13.5px",
  fontWeight: 800,
  cursor: "pointer",
};

export function RunOfShowEditor({
  eventId,
  eventSlug,
  eventTitle,
  eventDateLabel,
  initial,
  exists,
}: {
  eventId: string;
  eventSlug: string;
  eventTitle: string;
  eventDateLabel: string;
  initial: RunOfShow;
  exists: boolean;
}) {
  const [draft, setDraft] = useState<RunOfShow>(initial);
  const [saved, setSaved] = useState(exists);
  const [dirty, setDirty] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, startTransition] = useTransition();
  const { toast } = useToast();
  const router = useRouter();

  function set(patch: Partial<RunOfShow>) {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  }

  function save() {
    startTransition(async () => {
      const result = await saveRunOfShow(eventId, draft);
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      setSaved(true);
      setDirty(false);
      toast("Run of show saved.", "success");
      router.refresh();
    });
  }

  function togglePublished() {
    const next = !draft.published;
    startTransition(async () => {
      if (dirty || !saved) {
        const saveResult = await saveRunOfShow(eventId, draft);
        if (!saveResult.ok) {
          toast(saveResult.error, "error");
          return;
        }
        setSaved(true);
        setDirty(false);
      }
      const result = await setRunOfShowPublished(eventId, next);
      if (!result.ok) {
        toast(result.error, "error");
        return;
      }
      setDraft((d) => ({ ...d, published: next }));
      toast(next ? "Run of show published — the share link is live." : "Share link turned off.", "success");
      router.refresh();
    });
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteRunOfShow(eventId);
      if (!result.ok) {
        toast(result.error, "error");
        setConfirmDelete(false);
        return;
      }
      toast("Run of show deleted.", "success");
      router.push(`/portal/events/${eventId}`);
      router.refresh();
    });
  }

  // The preview renders the normalized document (cross-midnight segments
  // fixed up, key moments sorted) — exactly what viewers will see.
  const preview = parseRunOfShow(draft);
  const publicUrl = `/events/${eventSlug}/run-of-show`;

  return (
    <div>
      {/* action bar */}
      <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={save} disabled={pending} style={{ ...saveBtnStyle, opacity: pending ? 0.6 : 1 }}>
          {pending ? "Saving…" : saved ? "Save changes" : "Save run of show"}
        </button>
        <button
          type="button"
          onClick={togglePublished}
          disabled={pending}
          style={{
            ...smallBtnStyle,
            padding: "9px 14px",
            color: draft.published ? "#7ed996" : "#e7b84e",
            borderColor: draft.published ? "rgba(78,184,107,.4)" : "rgba(231,184,78,.35)",
          }}
        >
          {draft.published ? "Share link is live — turn off" : "Publish share link"}
        </button>
        {saved && (
          <a
            href={`/portal/run-of-show/${eventId}`}
            target="_blank"
            rel="noreferrer"
            style={{ ...smallBtnStyle, padding: "9px 14px", textDecoration: "none" }}
          >
            Print view ↗
          </a>
        )}
        {draft.published && (
          <a
            href={publicUrl}
            target="_blank"
            rel="noreferrer"
            style={{ ...smallBtnStyle, padding: "9px 14px", textDecoration: "none" }}
          >
            Public link ↗
          </a>
        )}
        <span style={{ flex: 1 }} />
        {dirty && (
          <span style={{ fontSize: "12px", color: "#e7b84e", fontWeight: 700 }}>Unsaved changes</span>
        )}
        {saved && (
          <button type="button" onClick={() => setConfirmDelete(true)} style={dangerBtnStyle}>
            Delete
          </button>
        )}
      </div>

      {/* event window + meta */}
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Event window</h2>
        <p style={cardHintStyle}>The timeline runs from event start to event end.</p>
        <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
          <div>
            <label style={labelStyle}>Setup starts</label>
            <TimeInput value={draft.setupStart} onChange={(m) => set({ setupStart: m })} allowEmpty />
          </div>
          <div>
            <label style={labelStyle}>Setup ends</label>
            <TimeInput value={draft.setupEnd} onChange={(m) => set({ setupEnd: m })} allowEmpty />
          </div>
          <div>
            <label style={labelStyle}>Event starts</label>
            <TimeInput value={draft.eventStart} onChange={(m) => m !== null && set({ eventStart: m })} />
          </div>
          <div>
            <label style={labelStyle}>Event ends</label>
            <TimeInput value={draft.eventEnd} onChange={(m) => m !== null && set({ eventEnd: m })} />
          </div>
          <div style={{ flex: "1 1 180px", minWidth: 0 }}>
            <label style={labelStyle}>Venue</label>
            <input
              value={draft.venue}
              onChange={(e) => set({ venue: e.target.value })}
              placeholder='e.g. "Oakland Fieldhouse"'
              style={inputStyle}
            />
          </div>
          <div style={{ width: "120px" }}>
            <label style={labelStyle}>Guests</label>
            <input
              value={draft.expectedGuests}
              onChange={(e) => set({ expectedGuests: e.target.value })}
              placeholder="150–200"
              style={inputStyle}
            />
          </div>
          <div style={{ width: "120px" }}>
            <label style={labelStyle}>Version</label>
            <input
              value={draft.versionLabel}
              onChange={(e) => set({ versionLabel: e.target.value })}
              placeholder="Version 1"
              style={inputStyle}
            />
          </div>
        </div>
      </section>

      {/* activities */}
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Activities</h2>
        <p style={cardHintStyle}>
          Order here is lane order on the timeline. Activities running at the same time stack.
        </p>
        <ActivitiesEditor
          activities={draft.activities}
          categories={draft.categories}
          defaultStart={draft.eventStart}
          onChange={(activities) => set({ activities })}
        />
      </section>

      {/* categories */}
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Categories</h2>
        <p style={cardHintStyle}>Each category colors its activity bars and appears in the legend.</p>
        <CategoryManager
          categories={draft.categories}
          activities={draft.activities}
          onChange={(categories, activities) => set({ categories, activities })}
        />
        <div style={{ marginTop: "14px" }}>
          <label style={labelStyle}>Legend footnote (optional)</label>
          <input
            value={draft.footnote}
            onChange={(e) => set({ footnote: e.target.value })}
            placeholder='e.g. "* Pickleball pending venue confirmation"'
            style={inputStyle}
          />
        </div>
      </section>

      {/* key moments */}
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Key moments</h2>
        <p style={cardHintStyle}>
          The strip across the top of the overview — doors open, dinner, the main attraction. Always
          shown in time order.
        </p>
        <KeyMomentsEditor
          moments={draft.keyMoments}
          defaultMinutes={draft.eventStart}
          onChange={(keyMoments) => set({ keyMoments })}
        />
      </section>

      {/* checklist */}
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Planning checklist</h2>
        <p style={cardHintStyle}>Portal-only — never shown on the public share link.</p>
        <ChecklistEditor items={draft.checklist} onChange={(checklist) => set({ checklist })} />
      </section>

      {/* live preview */}
      {preview && preview.activities.length > 0 && (
        <section style={{ ...cardStyle, padding: "22px 24px 24px" }}>
          <h2 style={cardTitleStyle}>Preview</h2>
          <p style={cardHintStyle}>What the printed overview and share link will look like.</p>
          <div style={{ borderRadius: "12px", overflow: "hidden" }}>
            <RunOfShowOverview
              ros={preview}
              eventTitle={eventTitle}
              eventDateLabel={eventDateLabel}
              showInternal
            />
          </div>
        </section>
      )}

      {/* bottom save, for long documents */}
      <div style={{ marginTop: "18px", display: "flex", gap: "10px", alignItems: "center" }}>
        <button type="button" onClick={save} disabled={pending} style={{ ...saveBtnStyle, opacity: pending ? 0.6 : 1 }}>
          {pending ? "Saving…" : saved ? "Save changes" : "Save run of show"}
        </button>
        {dirty && (
          <span style={{ fontSize: "12px", color: "#e7b84e", fontWeight: 700 }}>Unsaved changes</span>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete this run of show?"
        body="The timeline, categories, key moments, and checklist for this event will be removed. This can't be undone."
        confirmLabel="Delete"
        danger
        pending={pending}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
