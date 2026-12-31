"use server";

import { revalidatePath } from "next/cache";

import { CURRENT_LEGAL_VERSION } from "@/lib/consent";
import { requireConsents } from "@/lib/consent-store";
import { requireUser } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { guideSchema, type TaxGuide } from "./lib/tax-guide";
import { getOwnApplication } from "./lib/repository";
import { sellerApplicationSchema } from "./lib/schema";
import type { SellerApplicationState } from "./lib/state";

const termsVersionError =
  "Обновите страницу, прочитайте действующие условия и отправьте заявку ещё раз.";

/**
 * Submits or re-submits the confectioner's application.
 *
 */
export async function submitApplication(
  _prev: SellerApplicationState,
  formData: FormData
): Promise<SellerApplicationState> {
  const user = await requireUser();

  await requireConsents(user.id, "/seller/cabinet");
  const termsVersion = formData.get("terms_version");
  if (termsVersion !== CURRENT_LEGAL_VERSION) {
    return { error: termsVersionError, submitted: false };
  }
  const parsed = sellerApplicationSchema.safeParse({
    tax_status: formData.get("tax_status"),
    display_name: formData.get("display_name"),
    slug: formData.get("slug"),
    about: formData.get("about") ?? undefined,
    city_id: formData.get("city_id"),
  });

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Проверьте поля заявки.",
      submitted: false,
    };
  }

  const existing = await getOwnApplication();
  if (existing?.status === "verified") {
    return { error: "Витрина уже подтверждена.", submitted: false };
  }
  if (existing?.status === "pending") {
    return { error: "Заявка уже на проверке.", submitted: false };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("apply_seller_with_status", {
    p_tax_status: parsed.data.tax_status,
    p_city: parsed.data.city_id,
    p_name: parsed.data.display_name,
    p_slug: parsed.data.slug,
    p_about: parsed.data.about ?? null,
    p_terms_version: termsVersion,
  });
  if (error) {
    if (error.code === "22023" && error.message === "seller_terms_version_mismatch") {
      return { error: termsVersionError, submitted: false };
    }
    if (error.code === "23505") {
      return { error: "Такая ссылка уже занята, выберите другую.", submitted: false };
    }
    return { error: "Не удалось отправить заявку. Попробуйте позже.", submitted: false };
  }

  if (!data) return { error: "Заявка уже рассмотрена или ожидает проверки.", submitted: false };

  revalidatePath("/seller/cabinet");
  return { error: null, submitted: true };
}

export async function saveTaxGuide(
  previous: TaxGuide | null,
  next: TaxGuide
): Promise<string | null> {
  const user = await requireUser();
  await requireConsents(user.id, "/seller/cabinet");
  const old = guideSchema.nullable().safeParse(previous);
  const updated = guideSchema.safeParse(next);
  if (!old.success || !updated.success) return "Проверьте выбранный шаг.";
  const db = await createClient();
  const { data, error } = await db.rpc("save_seller_tax_guide", {
    p_old_status: old.data?.tax_status ?? null,
    p_old_step: old.data?.step ?? null,
    p_status: updated.data.tax_status,
    p_step: updated.data.step,
  });
  if (error) return "Не удалось сохранить шаг. Попробуйте ещё раз.";
  revalidatePath("/seller/cabinet");
  return data ? null : "Откройте актуальную версию кабинета и повторите выбор.";
}
