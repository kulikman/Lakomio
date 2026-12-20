import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

/** The current user's own application; RLS guarantees nobody else's row is visible. */
export async function getOwnApplication() {
  const supabase = await createClient();
  const {data,error} = await supabase.rpc("my_application",{}).maybeSingle();
  if (error) throw new Error("Не удалось получить заявку.");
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
