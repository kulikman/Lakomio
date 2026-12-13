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

/**
 * A verified seller without the `seller` role is a half-applied decision: the
 * status update succeeded and the role grant did not. The moderator must be
 * able to fix that by pressing "Подтвердить" again, so this repair path is
 * allowed and idempotent.
 */
export function shouldRepairRole(current: SellerStatus, decision: VerificationDecision): boolean {
  return current === "verified" && decision === "verify";
}
