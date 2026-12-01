/**
 * Shared shape + validation for a per-event "Run of Show" — the activity
 * timeline document modeled on the Christmas Family Night PDF: an event
 * window, a key-moments strip, color-coded categories, stacked activities
 * (each with one or more time segments, so a paused-and-resumed activity is
 * one lane), optional sub-schedules, and a planning checklist.
 *
 * Deliberately isomorphic (no "server-only"), like lib/event-signup-forms.ts:
 * the editor imports it for inline validation and live preview, the Server
 * Actions re-validate authoritatively, and the overview renderer consumes the
 * parsed shape — one definition of what "valid" means.
 *
 * Storage: events.run_of_show jsonb (null = not configured). All times are
 * minutes past midnight, Detroit wall clock — the lib/clock.ts pattern, never
 * timestamps. Values past 1440 mean "after midnight" (an event ending at
 * 1:00 AM stores 1500); parsing normalizes a segment whose end <= start by
 * adding a day.
 */

export type RosCategory = {
  /** Stable key, generated once when the category is added. */
  id: string;
  label: string;
  /** Hex color from ROS_SWATCHES (free values are coerced to a swatch). */
  color: string;
};

export type RosSegment = {
  /** Minutes past midnight, Detroit wall clock. */
  start: number;
  end: number;
  /** Optional bar text override for this segment ("Resume 9:00–10:30"). */
  label?: string;
};

export type RosSubItem = { start: number; end: number; label: string };

/** A breakout card on the overview (e.g. the Family Feud minute-by-minute). */
export type RosSubSchedule = { title: string; note: string; items: RosSubItem[] };

export type RosActivity = {
  /** Stable key, generated once when the activity is added. Title edits keep it. */
  id: string;
  title: string;
  /** References RosCategory.id; null (or a deleted category) = uncategorized. */
  categoryId: string | null;
  /** At least one; chronological. Two or more = the PAUSED/resume pattern. */
  segments: RosSegment[];
  /** Renders hatched with a dashed border and a "TBD" tag. */
  tentative: boolean;
  /** Renders with a star; key moments pointing at it highlight crimson. */
  featured: boolean;
  /** Operational notes for the detail table. */
  notes: string;
  /** Optional bar text override for every segment ("From 7:30 · all evening"). */
  barLabel?: string;
  /** Who runs it ("Setup Team") — portal/print views only, not the public link. */
  responsible?: string;
  subSchedule?: RosSubSchedule;
};

export type RosKeyMoment = {
  id: string;
  minutes: number;
  label: string;
  /** Crimson cell in the strip (the headline attraction). */
  featured: boolean;
};

export type RosChecklistItem = { id: string; label: string; done: boolean };

export type RunOfShow = {
  versionLabel: string;
  venue: string;
  /** Free text — "150–200". */
  expectedGuests: string;
  /** Setup window; may precede eventStart. null = no setup block. */
  setupStart: number | null;
  setupEnd: number | null;
  /** Timeline x-axis domain. */
  eventStart: number;
  eventEnd: number;
  /** Gates the public /events/<slug>/run-of-show share route. */
  published: boolean;
  /** Footnote under the legend ("* Pickleball pending venue confirmation"). */
  footnote: string;
  categories: RosCategory[];
  /** Array order = lane order on the timeline. */
  activities: RosActivity[];
  keyMoments: RosKeyMoment[];
  checklist: RosChecklistItem[];
};

export const MAX_ROS_ACTIVITIES = 30;
export const MAX_ROS_SEGMENTS = 6;
export const MAX_ROS_SUB_ITEMS = 12;
export const MAX_ROS_KEY_MOMENTS = 12;
export const MAX_ROS_CHECKLIST = 30;
export const MAX_ROS_CATEGORIES = 10;
export const MAX_ROS_TITLE = 120;
export const MAX_ROS_NOTES = 500;

/** Two wall-clock days — segments can run past midnight, never past day two. */
const MAX_MINUTES = 2879;

/**
 * The fixed color palette (no free color input anywhere in the portal).
 * First five mirror the PDF's legend and seed every new run of show.
 */
export const ROS_SWATCHES: { value: string; label: string }[] = [
  { value: "#8f1d2c", label: "Crimson" },
  { value: "#c9972e", label: "Gold" },
  { value: "#1f5c43", label: "Green" },
  { value: "#cbb389", label: "Tan" },
  { value: "#3a3f4a", label: "Charcoal" },
  { value: "#2e4a7a", label: "Blue" },
  { value: "#5b3a6e", label: "Purple" },
  { value: "#2a6b6b", label: "Teal" },
  { value: "#9c5221", label: "Rust" },
  { value: "#556070", label: "Slate" },
];

const SWATCH_VALUES = ROS_SWATCHES.map((s) => s.value);
const DEFAULT_COLOR = "#556070";

export const DEFAULT_ROS_CATEGORIES: RosCategory[] = [
  { id: "featured", label: "Featured", color: "#8f1d2c" },
  { id: "children", label: "Children", color: "#c9972e" },
  { id: "sports", label: "Sports", color: "#1f5c43" },
  { id: "food", label: "Food", color: "#cbb389" },
  { id: "casual", label: "Casual & fellowship", color: "#3a3f4a" },
];

export function emptyRunOfShow(eventStart = 18 * 60, eventEnd?: number): RunOfShow {
  return {
    versionLabel: "Version 1",
    venue: "",
    expectedGuests: "",
    setupStart: null,
    setupEnd: null,
    eventStart,
    eventEnd: eventEnd ?? eventStart + 180,
    published: false,
    footnote: "",
    categories: DEFAULT_ROS_CATEGORIES.map((c) => ({ ...c })),
    activities: [],
    keyMoments: [],
    checklist: [],
  };
}

/** Slugified label + numeric suffix, unique among existingIds. */
export function newRosId(label: string, existingIds: string[]): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "item";
  if (!existingIds.includes(base)) return base;
  let n = 2;
  while (existingIds.includes(`${base}-${n}`)) n += 1;
  return `${base}-${n}`;
}

/* ---------------------------------- time ---------------------------------- */

function clampMinutes(n: number): number {
  return Math.min(MAX_MINUTES, Math.max(0, Math.round(n)));
}

function asMinutes(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  return clampMinutes(raw);
}

/** "7:30 PM" (wraps past midnight). */
export function rosTimeLabel(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(m / 60);
  const mm = m % 60;
  const ampm = h24 < 12 ? "AM" : "PM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mm).padStart(2, "0")} ${ampm}`;
}

/** "7:30" — for tick marks and key-moment cells where AM/PM is implied. */
export function rosTimeShort(minutes: number): string {
  const label = rosTimeLabel(minutes);
  return label.replace(/ [AP]M$/, "");
}

/** "7:00–8:30 PM" (single AM/PM suffix when both ends share it). */
export function rosRangeLabel(start: number, end: number): string {
  const a = rosTimeLabel(start);
  const b = rosTimeLabel(end);
  const aSuffix = a.slice(-2);
  if (aSuffix === b.slice(-2)) return `${a.slice(0, -3)}–${b}`;
  return `${a}–${b}`;
}

/** "19:30" value for <input type="time">. */
export function minutesToHhmm(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** Parse an <input type="time"> value. Empty/garbage → null. */
export function hhmmToMinutes(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/* ---------------------------------- parse ---------------------------------- */

function asText(raw: unknown, max: number): string {
  return typeof raw === "string" ? raw.trim().slice(0, max) : "";
}

function parseCategory(raw: unknown): RosCategory | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  const id = asText(c.id, 60);
  const label = asText(c.label, MAX_ROS_TITLE);
  if (!id || !label) return null;
  const color =
    typeof c.color === "string" && SWATCH_VALUES.includes(c.color.toLowerCase())
      ? c.color.toLowerCase()
      : DEFAULT_COLOR;
  return { id, label, color };
}

function parseSegment(raw: unknown): RosSegment | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const start = asMinutes(s.start);
  let end = asMinutes(s.end);
  if (start === null || end === null) return null;
  // A segment ending "before" it starts runs past midnight.
  if (end <= start) end = clampMinutes(end + 1440);
  if (end <= start) return null;
  const label = asText(s.label, MAX_ROS_TITLE);
  return { start, end, ...(label ? { label } : {}) };
}

function parseSubItem(raw: unknown): RosSubItem | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const start = asMinutes(s.start);
  let end = asMinutes(s.end);
  const label = asText(s.label, MAX_ROS_TITLE);
  if (start === null || end === null || !label) return null;
  if (end <= start) end = clampMinutes(end + 1440);
  if (end <= start) return null;
  return { start, end, label };
}

function parseActivity(raw: unknown, categoryIds: Set<string>): RosActivity | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const id = asText(a.id, 60);
  const title = asText(a.title, MAX_ROS_TITLE);
  if (!id || !title) return null;
  const segments = (Array.isArray(a.segments) ? a.segments : [])
    .map(parseSegment)
    .filter((s): s is RosSegment => s !== null)
    .sort((x, y) => x.start - y.start)
    .slice(0, MAX_ROS_SEGMENTS);
  if (segments.length === 0) return null;
  const categoryId =
    typeof a.categoryId === "string" && categoryIds.has(a.categoryId) ? a.categoryId : null;
  const barLabel = asText(a.barLabel, MAX_ROS_TITLE);
  const responsible = asText(a.responsible, MAX_ROS_TITLE);

  let subSchedule: RosSubSchedule | undefined;
  if (a.subSchedule && typeof a.subSchedule === "object") {
    const ss = a.subSchedule as Record<string, unknown>;
    const items = (Array.isArray(ss.items) ? ss.items : [])
      .map(parseSubItem)
      .filter((i): i is RosSubItem => i !== null)
      .sort((x, y) => x.start - y.start)
      .slice(0, MAX_ROS_SUB_ITEMS);
    if (items.length > 0 || asText(ss.title, MAX_ROS_TITLE)) {
      subSchedule = {
        title: asText(ss.title, MAX_ROS_TITLE) || title,
        note: asText(ss.note, MAX_ROS_NOTES),
        items,
      };
    }
  }

  return {
    id,
    title,
    categoryId,
    segments,
    tentative: a.tentative === true,
    featured: a.featured === true,
    notes: asText(a.notes, MAX_ROS_NOTES),
    ...(barLabel ? { barLabel } : {}),
    ...(responsible ? { responsible } : {}),
    ...(subSchedule ? { subSchedule } : {}),
  };
}

function parseIdLabelList<T>(
  raw: unknown,
  max: number,
  build: (r: Record<string, unknown>, id: string, label: string) => T | null,
): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = asText(r.id, 60);
    const label = asText(r.label, MAX_ROS_TITLE);
    if (!id || !label || seen.has(id)) continue;
    const built = build(r, id, label);
    if (!built) continue;
    seen.add(id);
    out.push(built);
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Defensive parse of the jsonb column (or any untrusted input). Malformed
 * entries are dropped, duplicate ids deduped, counts capped, times clamped,
 * cross-midnight segments normalized, dangling categoryIds nulled. Returns
 * null only for a null/non-object value — i.e. "no run of show configured".
 */
export function parseRunOfShow(raw: unknown): RunOfShow | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;

  const categories: RosCategory[] = [];
  const seenCats = new Set<string>();
  for (const item of Array.isArray(r.categories) ? r.categories : []) {
    const cat = parseCategory(item);
    if (!cat || seenCats.has(cat.id)) continue;
    seenCats.add(cat.id);
    categories.push(cat);
    if (categories.length >= MAX_ROS_CATEGORIES) break;
  }
  const categoryIds = new Set(categories.map((c) => c.id));

  const activities: RosActivity[] = [];
  const seenActs = new Set<string>();
  for (const item of Array.isArray(r.activities) ? r.activities : []) {
    const act = parseActivity(item, categoryIds);
    if (!act || seenActs.has(act.id)) continue;
    seenActs.add(act.id);
    activities.push(act);
    if (activities.length >= MAX_ROS_ACTIVITIES) break;
  }

  const keyMoments = parseIdLabelList<RosKeyMoment>(r.keyMoments, MAX_ROS_KEY_MOMENTS, (km, id, label) => {
    const minutes = asMinutes(km.minutes);
    if (minutes === null) return null;
    return { id, minutes, label, featured: km.featured === true };
  }).sort((a, b) => a.minutes - b.minutes);

  const checklist = parseIdLabelList<RosChecklistItem>(r.checklist, MAX_ROS_CHECKLIST, (c, id, label) => ({
    id,
    label,
    done: c.done === true,
  }));

  const eventStart = asMinutes(r.eventStart) ?? 18 * 60;
  let eventEnd = asMinutes(r.eventEnd) ?? eventStart + 180;
  if (eventEnd <= eventStart) eventEnd = clampMinutes(eventEnd + 1440);
  if (eventEnd <= eventStart) eventEnd = eventStart + 180;

  const setupStart = asMinutes(r.setupStart);
  let setupEnd = asMinutes(r.setupEnd);
  if (setupStart !== null && setupEnd !== null && setupEnd <= setupStart) {
    setupEnd = clampMinutes(setupEnd + 1440);
  }

  return {
    versionLabel: asText(r.versionLabel, 40),
    venue: asText(r.venue, MAX_ROS_TITLE),
    expectedGuests: asText(r.expectedGuests, 60),
    setupStart,
    setupEnd: setupStart === null ? null : setupEnd,
    eventStart,
    eventEnd,
    published: r.published === true,
    footnote: asText(r.footnote, MAX_ROS_NOTES),
    categories,
    activities,
    keyMoments,
    checklist,
  };
}

/* --------------------------------- validate -------------------------------- */

/**
 * Admin-save check of an untrusted draft. Runs on the RAW value (before
 * parseRunOfShow), because the parse silently drops exactly the mistakes an
 * admin needs to hear about — blank titles, segments with no duration.
 * Returns a human-readable problem, or null when clean.
 */
export function validateRunOfShow(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return "Nothing to save yet — add an activity first.";
  }
  const r = raw as Record<string, unknown>;

  const eventStart = asMinutes(r.eventStart);
  const eventEnd = asMinutes(r.eventEnd);
  if (eventStart === null || eventEnd === null) {
    return "Set the event's start and end times.";
  }

  const categories = Array.isArray(r.categories) ? r.categories : [];
  if (categories.length > MAX_ROS_CATEGORIES) {
    return `Keep it to ${MAX_ROS_CATEGORIES} categories or fewer.`;
  }
  for (const item of categories) {
    if (!item || typeof item !== "object") continue;
    if (!asText((item as Record<string, unknown>).label, MAX_ROS_TITLE)) {
      return "Every category needs a name (or delete the empty one).";
    }
  }

  const activities = Array.isArray(r.activities) ? r.activities : [];
  if (activities.length > MAX_ROS_ACTIVITIES) {
    return `Keep it to ${MAX_ROS_ACTIVITIES} activities or fewer.`;
  }
  for (const item of activities) {
    if (!item || typeof item !== "object") continue;
    const a = item as Record<string, unknown>;
    const title = asText(a.title, MAX_ROS_TITLE) || "Untitled activity";
    if (!asText(a.title, MAX_ROS_TITLE)) {
      return "Every activity needs a title (or delete the empty one).";
    }
    const segments = Array.isArray(a.segments) ? a.segments : [];
    if (segments.length === 0) {
      return `"${title}" needs at least one time segment.`;
    }
    if (segments.length > MAX_ROS_SEGMENTS) {
      return `"${title}" has too many segments (max ${MAX_ROS_SEGMENTS}).`;
    }
    for (const seg of segments) {
      if (!seg || typeof seg !== "object") continue;
      const s = seg as Record<string, unknown>;
      if (asMinutes(s.start) === null || asMinutes(s.end) === null) {
        return `"${title}" has a segment with a missing time.`;
      }
      if (asMinutes(s.start) === asMinutes(s.end)) {
        return `"${title}" has a segment that starts and ends at the same time.`;
      }
    }
    const sub = a.subSchedule;
    if (sub && typeof sub === "object") {
      const items = Array.isArray((sub as Record<string, unknown>).items)
        ? ((sub as Record<string, unknown>).items as unknown[])
        : [];
      for (const si of items) {
        if (!si || typeof si !== "object") continue;
        if (!asText((si as Record<string, unknown>).label, MAX_ROS_TITLE)) {
          return `"${title}" has a sub-schedule line with no description.`;
        }
      }
    }
  }

  for (const km of Array.isArray(r.keyMoments) ? r.keyMoments : []) {
    if (!km || typeof km !== "object") continue;
    if (!asText((km as Record<string, unknown>).label, MAX_ROS_TITLE)) {
      return "Every key moment needs a label (or delete the empty one).";
    }
  }
  for (const c of Array.isArray(r.checklist) ? r.checklist : []) {
    if (!c || typeof c !== "object") continue;
    if (!asText((c as Record<string, unknown>).label, MAX_ROS_TITLE)) {
      return "Every checklist item needs a description (or delete the empty one).";
    }
  }
  return null;
}

/* -------------------------------- derived views ----------------------------- */

export type RosScheduleRow = {
  start: number;
  end: number | null;
  title: string;
  detail: string;
  featured: boolean;
  tentative: boolean;
};

/**
 * The "page 2" operations table, derived from the timeline so the two can
 * never drift: optional setup row, every activity segment in time order, and
 * a closing row at eventEnd.
 */
export function rosScheduleRows(ros: RunOfShow): RosScheduleRow[] {
  const rows: RosScheduleRow[] = [];
  if (ros.setupStart !== null && ros.setupEnd !== null) {
    rows.push({
      start: ros.setupStart,
      end: ros.setupEnd,
      title: "Setup and final preparations",
      detail: "",
      featured: false,
      tentative: false,
    });
  }
  for (const act of ros.activities) {
    act.segments.forEach((seg, i) => {
      rows.push({
        start: seg.start,
        end: seg.end,
        title: act.segments.length > 1 && seg.label ? `${act.title} — ${seg.label}` : act.title,
        // Notes belong to the activity; print them once, on its first segment.
        detail: i === 0 ? act.notes : (seg.label ?? "Continues"),
        featured: act.featured,
        tentative: act.tentative,
      });
    });
  }
  rows.sort((a, b) => a.start - b.start || (a.end ?? a.start) - (b.end ?? b.start));
  rows.push({
    start: ros.eventEnd,
    end: null,
    title: "Event concludes",
    detail: "",
    featured: false,
    tentative: false,
  });
  return rows;
}
