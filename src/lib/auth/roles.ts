import "server-only";

import { notFound, redirect } from "next/navigation";

import { routes } from "@/config/routes";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

import { resolveRoleGate } from "./role-gate";

export interface AuthenticatedUser {
  id: string;
  roles: AppRole[];
}

/**
 * Roles of the current user, read from `public.user_roles`.
 *
 * Roles are deliberately not stored in user metadata: metadata is editable by
 * the user, the table is not (see `AGENTS.md`).
 */
export async function getCurrentRoles(): Promise<{ id: string | null; roles: AppRole[] }> {
  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const userId = userData.user?.id;

  if (!userId) return { id: null, roles: [] };

  const { data, error } = await supabase.from("user_roles").select("role").eq("user_id", userId);
  if (error) return { id: userId, roles: [] };

  return { id: userId, roles: data.map((row) => row.role) };
}

/** Requires a session; anonymous visitors are sent to the login page. */
export async function requireUser(): Promise<AuthenticatedUser> {
  const { id, roles } = await getCurrentRoles();
  if (!id) redirect(routes.login.href);
  return { id, roles };
}

/**
 * Requires one of `allowed` roles.
 *
 * A wrong role gets `notFound()` rather than a redirect: the page should not
 * confirm that it exists. Without a session the visitor goes to login, which is
 * the normal path for someone who simply is not signed in yet.
 */
export async function requireRole(allowed: readonly AppRole[]): Promise<AuthenticatedUser> {
  const { id, roles } = await getCurrentRoles();

  switch (resolveRoleGate(id ? roles : [], allowed)) {
    case "login":
      redirect(routes.login.href);
    case "forbidden":
      notFound();
    case "ok":
      return { id: id as string, roles };
  }
}
