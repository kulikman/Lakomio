"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { ROLE_VALUES } from "./lib/presentation";
import type { AdminActionState } from "./lib/state";
import { type VerificationDecision } from "./lib/transitions";

const SAVE_FAILED = "Не удалось сохранить решение.";
const COMMENT_MAX = 1000;

function readField(formData: FormData, name: string): string | null {
  const value = formData.get(name);
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function readReason(formData: FormData, name = "reason"): string | null {
  const value = readField(formData, name) ?? "";
  return value.length >= 1 && value.length <= COMMENT_MAX ? value : null;
}

function fail(message: string): AdminActionState {
  return { ok: false, message };
}

function rpcFailure(error: { code?: string }): AdminActionState {
  if (error.code === "42501") return fail("Недостаточно прав.");
  if (error.code === "22023") return fail("Опишите причину (1–1000 символов).");
  return fail("Не удалось выполнить действие. Попробуйте позже.");
}

async function moderate(
  sellerId: string,
  decision: VerificationDecision,
  comment: string | null
): Promise<string | null> {
  await requireRole(["admin", "moderator"]);
  if (!comment) {
    return decision === "reject" ? "Опишите причину отказа." : "Опишите причину подтверждения.";
  }
  if (comment.length > COMMENT_MAX) return "Комментарий не длиннее 1000 символов.";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("review_seller", {
    p_id: sellerId,
    p_decision: decision,
    p_comment: comment,
  });
  if (error) return SAVE_FAILED;
  if (data === "missing") return "Заявка не найдена.";
  if (data === "already_reviewed") return "Заявку уже рассмотрели.";
  return data === (decision === "verify" ? "verified" : "rejected") ? null : SAVE_FAILED;
}

export async function verifySeller(formData: FormData): Promise<void> {
  const sellerId = readField(formData, "seller_id") ?? "";
  const error = await moderate(sellerId, "verify", readField(formData, "comment"));
  revalidatePath("/admin");
  revalidatePath("/admin/audit");
  redirect(error ? `/admin?error=${encodeURIComponent(error)}` : "/admin?ok=verified");
}

export async function rejectSeller(formData: FormData): Promise<void> {
  const sellerId = readField(formData, "seller_id") ?? "";
  const error = await moderate(sellerId, "reject", readField(formData, "comment"));
  revalidatePath("/admin");
  revalidatePath("/admin/audit");
  redirect(error ? `/admin?error=${encodeURIComponent(error)}` : "/admin?ok=rejected");
}

export async function setSellerStatus(
  _prev: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["admin"]);
  const id = z.uuid().safeParse(formData.get("seller_id"));
  const status = z.enum(["verified", "suspended"]).safeParse(formData.get("status"));
  const reason = readReason(formData);
  if (!id.success || !status.success) return fail("Проверьте данные кондитера.");
  if (!reason) return fail("Опишите причину (1–1000 символов).");
  if (status.data === "suspended" && formData.get("confirm") !== "on") {
    return fail("Подтвердите действие.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_set_seller_status", {
    p_id: id.data,
    p_status: status.data,
    p_reason: reason,
  });
  if (error) return rpcFailure(error);
  if (data !== "ok") {
    const messages: Record<string, string> = {
      missing: "Кондитер не найден.",
      invalid: "Проверьте причину, активный город и роль кондитера.",
      transition: "Этот переход статуса недоступен.",
    };
    return fail(messages[data ?? ""] ?? "Не удалось изменить статус.");
  }
  revalidatePath(`/admin/sellers/${id.data}`);
  revalidatePath("/admin/sellers");
  revalidatePath("/admin/audit");
  revalidatePath("/catalog", "layout");
  revalidatePath("/seller/cabinet");
  return {
    ok: true,
    message: status.data === "suspended" ? "Кондитер приостановлен." : "Кондитер возобновлён.",
  };
}

export async function setUserRole(
  _prev: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["admin"]);
  const userId = z.uuid().safeParse(formData.get("user_id"));
  const role = z.enum(ROLE_VALUES).safeParse(formData.get("role"));
  const action = z.enum(["grant", "revoke"]).safeParse(formData.get("action"));
  const reason = readReason(formData);
  if (!userId.success || !role.success || !action.success)
    return fail("Проверьте роль и пользователя.");
  if (!reason) return fail("Опишите причину (1–1000 символов).");
  if (role.data === "seller" && action.data === "grant") {
    return fail("Роль кондитера выдаётся при подтверждении заявки.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_set_role", {
    p_user: userId.data,
    p_role: role.data,
    p_action: action.data,
    p_reason: reason,
  });
  if (error) return rpcFailure(error);
  if (data !== "ok") {
    const messages: Record<string, string> = {
      self: "Нельзя менять роли самому себе.",
      last_admin: "Нельзя снять последнюю роль администратора.",
      verification_required: "Роль кондитера выдаётся при подтверждении заявки.",
      missing: "Пользователь не найден.",
      invalid: "Проверьте роль и причину.",
    };
    return fail(messages[data ?? ""] ?? "Не удалось изменить роль.");
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin/audit");
  return {
    ok: true,
    message: action.data === "grant" ? "Роль выдана." : "Роль снята.",
  };
}

export async function revealUserPhone(
  _prev: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["admin"]);
  const userId = z.uuid().safeParse(formData.get("user_id"));
  const reason = readReason(formData);
  if (!userId.success) return fail("Пользователь не найден.");
  if (!reason) return fail("Опишите причину (1–1000 символов).");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_reveal_phone", {
    p_user: userId.data,
    p_reason: reason,
  });
  if (error) return rpcFailure(error);
  if (!data) return fail("Телефон не указан или пользователь не найден.");
  revalidatePath("/admin/audit");
  return { ok: true, message: "Телефон пользователя:", value: data };
}

export async function revealInquiryPhone(
  _prev: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["support", "moderator", "finance", "admin"]);
  const inquiryId = z.uuid().safeParse(formData.get("inquiry_id"));
  const reason = readReason(formData);
  if (!inquiryId.success) return fail("Запрос не найден.");
  if (!reason) return fail("Опишите причину (1–1000 символов).");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_reveal_inquiry_phone", {
    p_inquiry: inquiryId.data,
    p_reason: reason,
  });
  if (error) return rpcFailure(error);
  if (!data) return fail("Телефон не указан или запрос не найден.");
  revalidatePath("/admin/audit");
  return { ok: true, message: "Телефон покупателя:", value: data };
}

export async function moderateProduct(
  _prev: AdminActionState | null,
  formData: FormData
): Promise<AdminActionState> {
  await requireRole(["moderator", "admin"]);
  const id = z.uuid().safeParse(formData.get("product_id"));
  const action = z.enum(["hide", "draft"]).safeParse(formData.get("action"));
  const reason = readReason(formData);
  if (!id.success || !action.success) return fail("Проверьте изделие и действие.");
  if (!reason) return fail("Опишите причину (1–1000 символов).");
  if (action.data === "hide" && formData.get("confirm") !== "on") {
    return fail("Подтвердите скрытие изделия.");
  }
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_moderate_product", {
    p_id: id.data,
    p_action: action.data,
    p_reason: reason,
  });
  if (error) return rpcFailure(error);
  if (data !== "ok") {
    const messages: Record<string, string> = {
      missing: "Изделие не найдено.",
      invalid: "Опишите причину (1–1000 символов).",
      transition: "Статус изделия уже изменился. Обновите страницу.",
    };
    return fail(messages[data ?? ""] ?? "Не удалось изменить статус изделия.");
  }
  revalidatePath("/admin/content");
  revalidatePath("/admin/audit");
  revalidatePath("/catalog", "layout");
  return {
    ok: true,
    message:
      action.data === "hide" ? "Изделие скрыто с витрины." : "Изделие возвращено в черновики.",
  };
}
