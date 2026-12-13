/**
 * Legal consent: which documents exist and which version is current.
 *
 * Pure module so both the auth flow and the consent screen can depend on it
 * without pulling in Next.js or Supabase.
 *
 * The documents themselves are placeholders until Anton supplies the final
 * texts; when the text changes, bump `CURRENT_LEGAL_VERSION` so every user is
 * asked again and the old acceptance stays in the history as a fact.
 */

export const CONSENT_TYPES = ["terms", "personal_data"] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export const CURRENT_LEGAL_VERSION = "2026-12-13";

export interface AcceptedConsent {
  consent_type: string;
  document_version: string;
}

/** Consent types that still need to be accepted for the given document version. */
export function missingConsents(
  accepted: readonly AcceptedConsent[],
  version: string = CURRENT_LEGAL_VERSION
): ConsentType[] {
  return CONSENT_TYPES.filter(
    (type) =>
      !accepted.some((entry) => entry.consent_type === type && entry.document_version === version)
  );
}
