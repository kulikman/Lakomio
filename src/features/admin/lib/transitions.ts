import type { SellerStatus } from "@/types/database";

export type VerificationDecision = "verify" | "reject";

/**
 * Only a pending application can be decided.
 *
 * Everything else returns `null`: a repeated click on "Подтвердить" must be a
 * harmless no-op rather than a second grant or a silent status overwrite.
 */
export function decideVerification(
  current: SellerStatus,
  decision: VerificationDecision
): "verified" | "rejected" | null {
  if (current !== "pending") return null;
  return decision === "verify" ? "verified" : "rejected";
}
