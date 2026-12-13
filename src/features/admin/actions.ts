"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { writeAuditLog } from "@/lib/audit";
import { requireRole } from "@/lib/auth/roles";
import { createAdminClient } from "@/lib/supabase/admin";

import { decideVerification, type VerificationDecision } from "./lib/transitions";

const MISSING_APPLICATION = "Заявка не найдена.";
const ALREADY_REVIEWED = "Заявку уже рассмотрели.";
const COMMENT_REQUIRED = "Опишите причину отказа.";
const SAVE_FAILED = "Не удалось сохранить решение.";
const ROLE_FAILED = "Решение сохранено, но роль не выдана. Попробуйте ещё раз.";

async function moderate(
  sellerId: string,
  decision: VerificationDecision,
  comment: string | null
): Promise<string | null> {
  const moderator = await requireRole(["admin", "moderator"]);
  const supabase = createAdminClient();

  const { data: current, error: readError } = await supabase
    .from("sellers")
    .select("id, status, profile_id")
    .eq("id", sellerId)
    .maybeSingle();

  if (readError || !current) return MISSING_APPLICATION;

  const nextStatus = decideVerification(current.status, decision);
  if (!nextStatus) return ALREADY_REVIEWED;
  if (decision === "reject" && !comment) return COMMENT_REQUIRED;

  const reviewedAt = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("sellers")
    .update({
      status: nextStatus,
      verified_at: nextStatus === "verified" ? reviewedAt : null,
      reviewed_by: moderator.id,
      reviewed_at: reviewedAt,
      moderator_comment: comment,
    })
    .eq("id", sellerId);

  if (updateError) return SAVE_FAILED;

  if (nextStatus === "verified") {
    const { error: roleError } = await supabase
      .from("user_roles")
      .upsert(
        { user_id: current.profile_id, role: "seller" },
        { onConflict: "user_id,role", ignoreDuplicates: true }
      );

    if (roleError) return ROLE_FAILED;

    await writeAuditLog({
      userId: moderator.id,
      action: "role.granted",
      resource: `user:${current.profile_id}`,
      metadata: { role: "seller" },
    });
  }

  await writeAuditLog({
    userId: moderator.id,
    action: "seller.verification_reviewed",
    resource: `seller:${sellerId}`,
    metadata: { decision: nextStatus, comment },
  });

  return null;
}

function readField(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function verifySeller(formData: FormData): Promise<void> {
  const sellerId = readField(formData, "seller_id") ?? "";
  const error = await moderate(sellerId, "verify", readField(formData, "comment"));

  revalidatePath("/admin");
  redirect(error ? `/admin?error=${encodeURIComponent(error)}` : "/admin?ok=verified");
}

export async function rejectSeller(formData: FormData): Promise<void> {
  const sellerId = readField(formData, "seller_id") ?? "";
  const error = await moderate(sellerId, "reject", readField(formData, "comment"));

  revalidatePath("/admin");
  redirect(error ? `/admin?error=${encodeURIComponent(error)}` : "/admin?ok=rejected");
}
