"use server";

import { revalidatePath } from "next/cache";
import { supabaseAdmin } from "../../../../../../lib/supabase/server";
import { assertLead, type PortalUser } from "../../../../../../lib/portal-auth";
import {
  parseRunOfShow,
  validateRunOfShow,
  type RunOfShow,
} from "../../../../../../lib/run-of-show";

/**
 * Run-of-show actions. The whole document saves at once (one editor screen,
 * one Save) — concurrency is last-write-wins on the full jsonb value, exactly
 * like events.signup_questions. Acceptable for a planning doc touched by one
 * or two leads; the editor shows when it last saved.
 */

export type RosActionResult = { ok: true } | { ok: false; error: string };

/** Leads may only touch events in their own ministries (same rule as saveEvent). */
function inScope(pu: PortalUser, category: string): boolean {
  return pu.role === "pastoral" || pu.ministries.includes(category);
}

async function guardEvent(
  eventId: string,
): Promise<{ ok: true; slug: string; current: unknown } | { ok: false; error: string }> {
  const pu = await assertLead();
  const { data, error } = await supabaseAdmin()
    .from("events")
    .select("id, slug, category, run_of_show")
    .eq("id", eventId)
    .limit(1);
  if (error) {
    console.error("[run-of-show] event lookup failed", error);
    return { ok: false, error: "Something went wrong looking up that event." };
  }
  const event = data?.[0] as
    | { id: string; slug: string; category: string; run_of_show: unknown }
    | undefined;
  if (!event) return { ok: false, error: "That event no longer exists." };
  if (!inScope(pu, event.category)) {
    return { ok: false, error: "This event isn't in your ministries." };
  }
  return { ok: true, slug: event.slug, current: event.run_of_show };
}

function revalidateRosSurfaces(eventId: string, slug: string) {
  revalidatePath(`/portal/events/${eventId}/run-of-show`);
  revalidatePath(`/portal/events/${eventId}`);
  revalidatePath(`/portal/run-of-show/${eventId}`);
  revalidatePath(`/events/${slug}/run-of-show`);
}

async function writeRunOfShow(
  eventId: string,
  slug: string,
  value: RunOfShow | null,
): Promise<RosActionResult> {
  const { error } = await supabaseAdmin()
    .from("events")
    .update({ run_of_show: value })
    .eq("id", eventId);
  if (error) {
    console.error("[run-of-show] save failed", error);
    return { ok: false, error: "Saving didn't go through — try again in a moment." };
  }
  revalidateRosSurfaces(eventId, slug);
  return { ok: true };
}

export async function saveRunOfShow(eventId: string, input: unknown): Promise<RosActionResult> {
  const guard = await guardEvent(eventId);
  if (!guard.ok) return guard;
  const problem = validateRunOfShow(input);
  if (problem) return { ok: false, error: problem };
  const ros = parseRunOfShow(input);
  if (!ros) return { ok: false, error: "Nothing to save yet — add an activity first." };
  // Publishing is its own action; a plain save never flips the flag.
  const current = parseRunOfShow(guard.current);
  ros.published = current?.published ?? false;
  return writeRunOfShow(eventId, guard.slug, ros);
}

export async function setRunOfShowPublished(
  eventId: string,
  published: boolean,
): Promise<RosActionResult> {
  const guard = await guardEvent(eventId);
  if (!guard.ok) return guard;
  const ros = parseRunOfShow(guard.current);
  if (!ros) return { ok: false, error: "Save the run of show before publishing it." };
  ros.published = published;
  return writeRunOfShow(eventId, guard.slug, ros);
}

export async function deleteRunOfShow(eventId: string): Promise<RosActionResult> {
  const guard = await guardEvent(eventId);
  if (!guard.ok) return guard;
  return writeRunOfShow(eventId, guard.slug, null);
}
