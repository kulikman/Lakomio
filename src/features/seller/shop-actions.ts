"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { phoneSchema } from "@/lib/validations";
import { requireConsents } from "@/lib/consent-store";
import { limit } from "@/lib/rate-limit";
import { checkoutSchema, earliestShopDay, fulfillmentSchema, optionSchema } from "./lib/shop";
import { amount } from "./lib/workshop";
import { getStorefront } from "./lib/repository";
import { checkBookingDate } from "./inquiry";
import { bookingMessages } from "./lib/calendar";

const result = (code: string | null, error: unknown) => ({
  ok: !error && code === "ok",
  message: error
    ? "Не удалось сохранить. Повторите попытку."
    : code === "ok"
      ? "Сохранено"
      : code === "stale"
        ? "Данные уже изменились. Обновите страницу и проверьте новую версию."
        : code === "limit"
          ? "Не больше 50 вариантов на изделие."
          : "Проверьте поля и доступ к изделию.",
});
function refreshShop() {
  revalidatePath("/seller/cabinet");
  revalidatePath("/catalog/[slug]", "page");
}
export async function saveShopOption(form: FormData) {
  const id = z.uuid().safeParse(form.get("id"));
  const product = z.uuid().safeParse(form.get("product"));
  const version = z.coerce.number().int().min(0).max(2147483646).safeParse(form.get("version"));
  const price = amount.safeParse(form.get("price"));
  const nutrition =
    form.get("known") === "on"
      ? Object.fromEntries(
          ["kcal", "protein", "fat", "carbs"].map((key) => {
            const value = String(form.get(key) ?? "").trim();
            return [key, value ? Number(value.replace(",", ".")) : NaN];
          })
        )
      : null;
  const option = optionSchema.safeParse({
    filling: form.get("filling"),
    weight: Number(form.get("weight")),
    portions: Number(form.get("portions")),
    unitCount: String(form.get("unitCount") ?? "").trim() ? Number(form.get("unitCount")) : null,
    price: price.success ? price.data : null,
    composition: form.get("composition"),
    allergens: form.get("allergens"),
    nutrition,
  });
  if (!id.success || !product.success || !version.success || !option.success)
    return {
      ok: false,
      message: "Проверьте начинку, вес, цену, состав и все четыре значения КБЖУ.",
    };
  const db = await createClient();
  const { data, error } = await db.rpc("save_shop_option", {
    p_id: id.data,
    p_product: product.data,
    p_version: version.data,
    p_details: option.data,
    p_active: form.get("active") === "on",
  });
  if (!error && data === "ok") refreshShop();
  return result(data, error);
}
export async function saveShopFulfillment(form: FormData) {
  const version = z.coerce.number().int().min(0).max(2147483646).safeParse(form.get("version"));
  const fee =
    form.get("deliveryFee") === "0"
      ? { success: true, data: 0 }
      : amount.safeParse(form.get("deliveryFee"));
  const parsed = fulfillmentSchema.safeParse({
    pickup: form.get("pickup") === "on",
    pickupNote: form.get("pickupNote"),
    delivery: form.get("delivery") === "on",
    deliveryArea: form.get("deliveryArea"),
    deliveryFee: fee.success ? fee.data : null,
    carrier: form.get("carrier") ?? "seller",
  });
  if (!parsed.success || !version.success)
    return {
      ok: false,
      message: "Укажите место самовывоза, зону доставки и её точную цену (0 — бесплатно).",
    };
  const db = await createClient();
  const p = parsed.data;
  const { data, error } = await db.rpc("save_cart_fulfillment", {
    p_version: version.data,
    p_pickup: p.pickup,
    p_pickup_note: p.pickupNote,
    p_delivery: p.delivery,
    p_delivery_area: p.deliveryArea,
    p_delivery_fee: p.deliveryFee,
    p_carrier: p.carrier ?? "seller",
  });
  if (!error && data === "ok") refreshShop();
  return result(data, error);
}
export async function checkShopDay(slug: string, product: string, day: string) {
  if (!z.uuid().safeParse(product).success || !z.iso.date().safeParse(day).success)
    return { available: false, message: "Укажите дату." };
  const shop = await getStorefront(slug);
  const db = await createClient();
  const { data } = await db
    .from("products")
    .select("seller_id,lead_time_hours")
    .eq("id", product)
    .maybeSingle();
  if (!shop || !data || data.seller_id !== shop.id)
    return { available: false, message: "Изделие недоступно." };
  if (day < earliestShopDay(shop.today, data.lead_time_hours))
    return { available: false, message: bookingMessages.too_soon! };
  return checkBookingDate(slug, day);
}
export async function submitShopOrder(slug: string, token: string, form: FormData) {
  const fail = (message: string) => ({ ok: false as const, message });
  if (
    !z.uuid().safeParse(token).success ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 60
  )
    return fail("Обновите страницу.");
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Проверьте дату, адрес и согласие на передачу телефона.");
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  const phone = phoneSchema.safeParse("+" + (user?.phone ?? "").replace(/^\+/, ""));
  if (!user?.phone_confirmed_at || !phone.success)
    return fail("Войдите по подтверждённому номеру.");
  await requireConsents(user.id, "/catalog/" + slug);
  if (!(await limit("shop-order:" + user.id, { limit: 10, windowMs: 600000 })).success)
    return fail("Слишком много попыток. Повторите позже.");
  const p = parsed.data;
  const { data, error } = await createAdminClient().rpc("submit_shop_order", {
    p_user: user.id,
    p_phone: phone.data,
    p_token: token,
    p_option: p.option,
    p_option_version: p.optionVersion,
    p_settings_version: p.settingsVersion,
    p_day: p.date,
    p_method: p.method,
    p_address: p.address,
  });
  const response = data as { code?: string; id?: string } | null;
  if (error || !["ok", "conflict"].includes(response?.code ?? "") || !response?.id)
    return fail(
      response?.code === "stale"
        ? "Цена или условия получения изменились. Обновите витрину и пересмотрите итог перед отправкой."
        : (bookingMessages[response?.code ?? error?.message ?? ""] ??
            "Ответ не получен. Повторите отправку с теми же данными.")
    );
  revalidatePath("/seller/cabinet");
  revalidatePath("/account/requests");
  return {
    ok: true as const,
    message:
      response.code === "conflict"
        ? "Этот черновик уже отправлен. Откройте сохранённый заказ; изменения нужно согласовать с кондитером."
        : "Заказ отправлен",
    id: response.id,
  };
}
