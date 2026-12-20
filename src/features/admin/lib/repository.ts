import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

export interface ApplicationSummary {
  id: string;
  profile_id: string;
  display_name: string;
  slug: string;
  about: string | null;
  applied_at: string;
}

/**
 * Applications waiting for a decision.
 *
 * Read with the service role on purpose: the moderator needs rows that RLS
 * would hide, and the caller is already checked by `requireRole`.
 */
export async function listPendingApplications(): Promise<ApplicationSummary[] | null> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("sellers")
    .select("id, profile_id, display_name, slug, about, applied_at")
    .eq("status", "pending")
    .order("applied_at", { ascending: true });

  if (error) return null;
  return data;
}
