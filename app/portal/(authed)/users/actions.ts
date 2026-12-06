"use server";

import { revalidatePath } from "next/cache";
import {
  assertPastoral,
  PORTAL_CAPABILITIES,
  type PortalRole,
  type PortalCapability,
} from "../../../../lib/portal-auth";
import { isAllowedAdminEmail } from "../../../../lib/supabase/auth";
import { supabaseAdmin } from "../../../../lib/supabase/server";

const ROLES: PortalRole[] = ["member", "lead", "pastoral"];
const MINISTRIES = ["Youth", "Sisterhood", "Brotherhood", "Marriage", "Music", "Outreach"];

export type UpdateRoleInput = {
  profileId: string;
  role: PortalRole;
  ministries: string[];
  capabilities: PortalCapability[];
};

export type UpdateRoleResult = { ok: true } | { ok: false; error: string };

export async function updateUserRole(input: UpdateRoleInput): Promise<UpdateRoleResult> {
  const actor = await assertPastoral();

  if (!ROLES.includes(input.role)) return { ok: false, error: "Unknown role." };
  const ministries =
    input.role === "lead" ? input.ministries.filter((m) => MINISTRIES.includes(m)) : [];
  if (input.role === "lead" && ministries.length === 0) {
    return { ok: false, error: "Pick at least one ministry for a lead." };
  }
  // Pastoral already sees everything, so a capability on top is noise.
  const capabilities =
    input.role === "pastoral"
      ? []
      : input.capabilities.filter((c) => PORTAL_CAPABILITIES.includes(c));

  const sb = supabaseAdmin();
  const { data } = await sb
    .from("profiles")
    .select("email, role")
    .eq("id", input.profileId)
    .limit(1);
  const target = data?.[0] as { email: string; role: PortalRole } | undefined;
  if (!target) return { ok: false, error: "That account no longer exists." };

  // Staff roles require a church address (also enforced by a DB constraint).
  if (input.role !== "member" && !isAllowedAdminEmail(target.email)) {
    return { ok: false, error: "Lead and pastoral roles require an @nehtemple.org email." };
  }
  // Capabilities expose other people's contact details, so same rule.
  if (capabilities.length > 0 && !isAllowedAdminEmail(target.email)) {
    return { ok: false, error: "Welcome-team access requires an @nehtemple.org email." };
  }

  // Never demote the last pastoral account — that would lock approvals out.
  if (target.role === "pastoral" && input.role !== "pastoral") {
    const { count } = await sb
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "pastoral");
    if ((count ?? 0) <= 1) {
      return { ok: false, error: "You can't remove the last pastoral account. Promote someone else first." };
    }
    if (target.email === actor.email) {
      // Self-demotion is allowed only when another pastoral remains — which
      // the count check above already guarantees at this point.
    }
  }

  const { error } = await sb
    .from("profiles")
    .update({ role: input.role, ministries, capabilities, updated_at: new Date().toISOString() })
    .eq("id", input.profileId);
  if (error) return { ok: false, error: error.message };

  revalidatePath("/portal/users");
  revalidatePath("/portal", "layout");
  return { ok: true };
}

export type DeleteUserResult = { ok: true } | { ok: false; error: string };

/**
 * Remove an account entirely. Exists because a mistyped signup email leaves a
 * second, unusable account for the same person and there was previously no way
 * to clear one without a developer.
 *
 * Deleting the auth user cascades public.profiles away. Their submissions
 * survive — prayer requests, feedback, event signups and visitor cards all
 * reference auth.users with `on delete set null`, so those rows stay and
 * simply stop being linked to an account.
 */
export async function deleteUserAccount(input: {
  profileId: string;
}): Promise<DeleteUserResult> {
  const actor = await assertPastoral();

  const sb = supabaseAdmin();
  const { data } = await sb
    .from("profiles")
    .select("id, email, role")
    .eq("id", input.profileId)
    .limit(1);
  const target = data?.[0] as { id: string; email: string; role: PortalRole } | undefined;
  if (!target) return { ok: false, error: "That account no longer exists." };

  if (target.email === actor.email) {
    return { ok: false, error: "You can't delete your own account." };
  }

  // Same reasoning as the demotion guard above: never leave the portal with
  // nobody who can approve.
  if (target.role === "pastoral") {
    const { count } = await sb
      .from("profiles")
      .select("*", { count: "exact", head: true })
      .eq("role", "pastoral");
    if ((count ?? 0) <= 1) {
      return {
        ok: false,
        error: "You can't delete the last pastoral account. Promote someone else first.",
      };
    }
  }

  const { error } = await sb.auth.admin.deleteUser(target.id);
  if (error) {
    console.error("[users] delete failed", error);
    return { ok: false, error: "Couldn't delete that account. Try again in a moment." };
  }

  revalidatePath("/portal/users");
  revalidatePath("/portal", "layout");
  return { ok: true };
}
