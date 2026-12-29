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

import { z } from "zod";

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

const orderPrefix = "/seller/cabinet?tab=orders&order=";
export function sellerOrderPath(id: unknown) {
  const parsed = z.uuid().safeParse(id);
  return parsed.success ? (`${orderPrefix}${parsed.data}` as const) : null;
}

/** Accept only known in-app destinations after authentication. */
export function returnPath(
  value: unknown
):
  | "/catalog"
  | `/seller/cabinet?tab=orders&order=${string}`
  | "/seller/cabinet"
  | `/catalog/${string}`
  | "/account"
  | "/account/requests"
  | "/account/notifications"
  | "/account/settings"
  | "/account/consents"
  | `/account/requests/${string}`
  | "/admin" {
  if (typeof value === "string" && value.startsWith(orderPrefix))
    return sellerOrderPath(value.slice(orderPrefix.length)) ?? "/catalog";
  if (value === "/seller/cabinet" || value === "/admin") return value;
  if (
    value === "/account" ||
    value === "/account/requests" ||
    value === "/account/notifications" ||
    value === "/account/settings" ||
    value === "/account/consents"
  )
    return value;
  if (
    typeof value === "string" &&
    /^\/account\/requests\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      value
    )
  )
    return value as `/account/requests/${string}`;
  if (
    typeof value === "string" &&
    value.length >= 12 &&
    value.length <= 69 &&
    /^\/catalog\/[a-z0-9]+(-[a-z0-9]+)*$/.test(value)
  )
    return value as `/catalog/${string}`;
  return "/catalog";
}
