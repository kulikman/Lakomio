"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireConsents } from "@/lib/consent-store";
import { limit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { phoneSchema } from "@/lib/validations";
import { getStorefront } from "./lib/repository";
import { requestSchema, sellerApplicationSchema } from "./lib/schema";
import { bookingMessages } from "./lib/calendar";
import { rescheduleMessages } from "./lib/reschedule";

export async function checkRescheduleDate(id: string, day: string) {
  if (!z.uuid().safeParse(id).success || !z.iso.date().safeParse(day).success)
    return { available: false, message: "Укажите корректную дату." };
  const db = await createClient();
  const { data, error } = await db.rpc("reschedule_day", { p_id: id, p_day: day });
  if (error || !data)
    return {
      available: false,
      message: "Не удалось проверить дату. При сохранении проверим её ещё раз.",
    };
  return {
    available: data === "open",
    message: rescheduleMessages[data] ?? rescheduleMessages.missing!,
  };
}

export async function checkBookingDate(slug: string, day: string) {
  if (
    !sellerApplicationSchema.shape.slug.safeParse(slug).success ||
    !z.iso.date().safeParse(day).success
  )
    return { available: false, message: "Укажите корректную дату." };
  const db = await createClient();
  const { data, error } = await db.rpc("booking_day", { p_slug: slug, p_day: day });
  if (error || !data)
    return {
      available: false,
      message: "Не удалось проверить дату. При сохранении проверим её ещё раз.",
    };
  return { available: data === "open", message: bookingMessages[data] ?? bookingMessages.missing! };
}

export async function sendInquiry(
  slug: string,
  token: string,
  _prev: { sent: boolean; error: string },
  form: FormData
) {
  const fail = (error: string) => ({ sent: false, error });
  if (
    !sellerApplicationSchema.shape.slug.safeParse(slug).success ||
    !z.uuid().safeParse(token).success
  )
    return fail("Обновите страницу.");
  if (form.get("share") !== "on") return fail("Подтвердите передачу телефона кондитеру.");
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  const phone = phoneSchema.safeParse("+" + (user?.phone ?? "").replace(/^\+/, ""));
  if (!user?.phone_confirmed_at || !phone.success)
    return fail("Войдите повторно по подтверждённому номеру.");
  await requireConsents(user.id, "/catalog/" + slug);
  const shop = await getStorefront(slug);
  if (!shop) return fail("Витрина больше не принимает запросы.");
  const parsed = requestSchema(shop.today).safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Проверьте дату, число порций, описание и бюджет.");
  if (!(await limit("inquiry:" + user.id, { limit: 10, windowMs: 600000 })).success)
    return fail("Отправка временно ограничена. Повторите позже.");
  const { eventDate, portions, brief, budget } = parsed.data;
  const { data, error } = await createAdminClient().rpc("submit_inquiry", {
    p_slug: slug,
    p_user: user.id,
    p_phone: phone.data,
    p_token: token,
    p_date: eventDate,
    p_portions: portions,
    p_budget: budget,
    p_brief: brief,
  });
  if (error?.message === "day_full") return fail("На эту дату нет мест. Выберите другой день.");
  if (error && bookingMessages[error.message]) return fail(bookingMessages[error.message]!);
  if (error || !data)
    return fail("Не удалось отправить запрос. Проверьте дату и доступность витрины.");
  revalidatePath("/seller/cabinet");
  return { sent: true, error: "" };
}
