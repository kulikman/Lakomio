import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

/** The current user's own application; RLS guarantees nobody else's row is visible. */
export async function getOwnApplication(userId: string): Promise<Tables<"sellers"> | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sellers")
    .select("*")
    .eq("profile_id", userId)
    .maybeSingle();

  if (error) return null;
  return data;
}

/** Active cities a confectioner can pick from. */
export async function listActiveCities(): Promise<Pick<Tables<"cities">, "id" | "name">[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("cities")
    .select("id, name")
    .eq("active", true)
    .order("name");

  if (error) return [];
  return data;
}
