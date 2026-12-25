import "server-only";

import { redirect } from "next/navigation";

import { getCurrentRoles } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export interface AccountUser {
  id: string;
  roles: AppRole[];
}

/** Requires a buyer session and keeps the requested account path for login return. */
export async function requireBuyerUser(to: string): Promise<AccountUser> {
  const user = await getCurrentRoles();
  if (!user.id) redirect(`/login?to=${encodeURIComponent(to)}`);
  return { id: user.id, roles: user.roles };
}

export async function getAccountPhone(): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user?.phone ?? null;
}
