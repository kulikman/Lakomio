"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { type VerificationDecision } from "./lib/transitions";

const MISSING_APPLICATION = "Заявка не найдена.";
const ALREADY_REVIEWED = "Заявку уже рассмотрели.";
const COMMENT_REQUIRED = "Опишите причину отказа.";
const SAVE_FAILED = "Не удалось сохранить решение.";
async function moderate(
  sellerId: string,
  decision: VerificationDecision,
  comment: string | null
): Promise<string | null> {
  await requireRole(["admin", "moderator"]);
  if (decision === "reject" && !comment) return COMMENT_REQUIRED;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_seller", {
    p_id: sellerId,
    p_decision: decision,
    p_comment: comment,
  });
  if (error) return SAVE_FAILED;
  if (data === "missing") return MISSING_APPLICATION;
  if (data === "already_reviewed") return ALREADY_REVIEWED;
  return data === (decision === "verify" ? "verified" : "rejected") ? null : SAVE_FAILED;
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
