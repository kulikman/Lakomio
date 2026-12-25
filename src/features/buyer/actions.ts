"use server";

import type { Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

import { requireBuyerUser } from "./lib/guard";
import { notificationTarget } from "./lib/presentation";
import type { ProfileFormState } from "./lib/state";

export async function saveProfile(
  _prev: ProfileFormState,
  formData: FormData
): Promise<ProfileFormState> {
  const user = await requireBuyerUser("/account/settings");
  const rawName = formData.get("display_name");
  const name = typeof rawName === "string" ? rawName.trim() : "";
  if (name.length > 0 && (name.length < 2 || name.length > 80)) {
    return { error: "Имя должно быть от 2 до 80 символов.", saved: false };
  }
  const rawCity = formData.get("city_id");
  const cityId = typeof rawCity === "string" && rawCity.length > 0 ? rawCity : null;
  if (cityId && !z.uuid().safeParse(cityId).success) {
    return { error: "Выберите город из списка.", saved: false };
  }

  const supabase = await createClient();
  if (cityId) {
    const { data: city, error: cityError } = await supabase
      .from("cities")
      .select("id")
      .eq("id", cityId)
      .eq("active", true)
      .maybeSingle();
    if (cityError || !city) return { error: "Выберите город из списка.", saved: false };
  }

  const { error } = await supabase
    .from("profiles")
    .update({ display_name: name.length > 0 ? name : null, city_id: cityId })
    .eq("id", user.id);
  if (error) {
    logger.error("profile update failed", error);
    return { error: "Не удалось сохранить профиль. Попробуйте позже.", saved: false };
  }
  revalidatePath("/account");
  revalidatePath("/account/settings");
  return { error: null, saved: true };
}

export async function markNotificationRead(formData: FormData): Promise<void> {
  const user = await requireBuyerUser("/account/notifications");
  const parsed = z.uuid().safeParse(formData.get("id"));
  if (!parsed.success) return;
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", parsed.data)
    .eq("user_id", user.id);
  if (error) logger.error("notification read failed", error);
  revalidatePath("/account/notifications");
  revalidatePath("/account");
}

export async function markAllNotificationsRead(_formData: FormData): Promise<void> {
  const user = await requireBuyerUser("/account/notifications");
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("user_id", user.id)
    .eq("read", false);
  if (error) logger.error("notifications read-all failed", error);
  revalidatePath("/account/notifications");
  revalidatePath("/account");
}

export async function openNotification(formData: FormData): Promise<void> {
  const user = await requireBuyerUser("/account/notifications");
  const parsed = z.uuid().safeParse(formData.get("id"));
  if (!parsed.success) redirect("/account/notifications");
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read: true })
    .eq("id", parsed.data)
    .eq("user_id", user.id);
  if (error) logger.error("notification open failed", error);
  revalidatePath("/account/notifications");
  revalidatePath("/account");
  const rawHref = formData.get("href");
  redirect(notificationTarget(typeof rawHref === "string" ? rawHref : null) as Route);
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
