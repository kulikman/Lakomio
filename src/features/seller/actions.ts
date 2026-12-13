"use server";

import { revalidatePath } from "next/cache";

import { writeAuditLog } from "@/lib/audit";
import { requireUser } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { getOwnApplication } from "./lib/repository";
import { sellerApplicationSchema } from "./lib/schema";
import type { SellerApplicationState } from "./lib/state";

/**
 * Submits or re-submits the confectioner's application.
 *
 * The write goes through the user's own client, so RLS decides: the row must
 * belong to `auth.uid()` and its status must end up `pending`. A user cannot
 * approve themselves here even if the request is forged.
 */
export async function submitApplication(
  _prev: SellerApplicationState,
  formData: FormData
): Promise<SellerApplicationState> {
  const user = await requireUser();

  const parsed = sellerApplicationSchema.safeParse({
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

  const existing = await getOwnApplication(user.id);
  if (existing?.status === "verified") {
    return { error: "Витрина уже подтверждена.", submitted: false };
  }
  if (existing?.status === "pending") {
    return { error: "Заявка уже на проверке.", submitted: false };
  }

  const values = {
    profile_id: user.id,
    display_name: parsed.data.display_name,
    slug: parsed.data.slug,
    about: parsed.data.about ?? null,
    city_id: parsed.data.city_id,
    status: "pending" as const,
  };

  const supabase = await createClient();
  const query = existing
    ? supabase.from("sellers").update(values).eq("id", existing.id)
    : supabase.from("sellers").insert(values);

  const { data, error } = await query.select("id").single();

  if (error) {
    if (error.code === "23505") {
      return { error: "Такая ссылка уже занята, выберите другую.", submitted: false };
    }
    return { error: "Не удалось отправить заявку. Попробуйте позже.", submitted: false };
  }

  await writeAuditLog({
    userId: user.id,
    action: "seller.verification_submitted",
    resource: `seller:${data.id}`,
  });

  revalidatePath("/seller/cabinet");
  return { error: null, submitted: true };
}
