import type { AppRole } from "@/types/database";

export type RoleGate = "ok" | "login" | "forbidden";

/**
 * Decides what to do with the roles a request actually has.
 *
 * Pure on purpose: the server helpers in `roles.ts` need Next.js and Supabase,
 * while the decision itself is the part that must be tested.
 */
export function resolveRoleGate(roles: readonly AppRole[], allowed: readonly AppRole[]): RoleGate {
  if (roles.length === 0) return "login";
  if (allowed.length === 0) return "ok";
  return allowed.some((role) => roles.includes(role)) ? "ok" : "forbidden";
}
