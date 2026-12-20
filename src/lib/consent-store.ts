import "server-only";

import { redirect } from "next/navigation";
import {
  missingConsents,
  CURRENT_LEGAL_VERSION,
  CONSENT_TYPES,
  type AcceptedConsent,
} from "@/lib/consent";
import { createClient } from "@/lib/supabase/server";

/** Consents the current user has already accepted (RLS limits rows to their own). */
export async function getAcceptedConsents(userId: string): Promise<AcceptedConsent[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("user_consents")
    .select("consent_type, document_version")
    .eq("user_id", userId);

  if (error) return [];
  return data;
}

/**
 * Records acceptance of every current document, idempotently.
 *
 * The unique constraint `(user_id, consent_type, document_version)` is what
 * makes a repeated submit harmless.
 */
export async function recordConsents(
  userId: string,
  version: string = CURRENT_LEGAL_VERSION
): Promise<string | null> {
  const supabase = await createClient();
  const { error } = await supabase.from("user_consents").upsert(
    CONSENT_TYPES.map((type) => ({
      user_id: userId,
      consent_type: type,
      document_version: version,
    })),
    { onConflict: "user_id,consent_type,document_version", ignoreDuplicates: true }
  );

  return error ? error.message : null;
}

export async function requireConsents(userId: string, to = "/catalog") {
  if (missingConsents(await getAcceptedConsents(userId)).length)
    redirect(`/consent?to=${encodeURIComponent(to)}`);
}
