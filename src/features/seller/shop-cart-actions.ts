"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { phoneSchema } from "@/lib/validations";
import { requireConsents } from "@/lib/consent-store";
import { limit } from "@/lib/rate-limit";
import { getStorefront } from "./lib/repository";
import { mapFulfillment, mapShopOption } from "./lib/shop-repository";
import {
  cartCheckoutSchema,
  cartSelectionsSchema,
  type CartLine,
  type CartQuote,
} from "./lib/shop-cart";
import { earliestShopDay } from "./lib/shop";
import { checkBookingDate } from "./inquiry";
import { bookingMessages } from "./lib/calendar";

export async function readShopCart(
  slug: string,
  input: unknown
): Promise<{ ok: true; quote: CartQuote } | { ok: false; message: string }> {
  const parsed = cartSelectionsSchema.safeParse(input);
  if (!parsed.success || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || slug.length > 60)
    return { ok: false, message: "Проверьте количество: от 1 до 99, не больше 20 вариантов." };
  const shop = await getStorefront(slug);
  if (!shop) return { ok: false, message: "Витрина недоступна." };
  const db = await createClient();
  const selected = await db
    .from("shop_options")
    .select("*")
    .in(
      "id",
      parsed.data.map((i) => i.option)
    )
    .eq("active", true);
  if (selected.error)
    return { ok: false, message: "Не удалось обновить корзину. Повторите попытку." };
  const ids = [...new Set(selected.data.map((o) => o.product_id))];
  const [products, allOptions, receiving, photos] = await Promise.all([
    ids.length
      ? db
          .from("products")
          .select("id,title,description,lead_time_hours")
          .in("id", ids)
          .eq("seller_id", shop.id)
          .eq("status", "published")
      : { data: [], error: null },
    ids.length
      ? db.from("shop_options").select("*").in("product_id", ids).eq("active", true)
      : { data: [], error: null },
    db.from("shop_fulfillment").select("*").eq("seller_id", shop.id).maybeSingle(),
    ids.length
      ? db
          .from("product_photos")
          .select("id,product_id,managed,storage_path,alt,position")
          .in("product_id", ids)
          .order("position")
      : { data: [], error: null },
  ]);
  if (products.error || allOptions.error || receiving.error || photos.error || !receiving.data)
    return { ok: false, message: "Не удалось обновить изделия или получение. Повторите попытку." };
  const options = allOptions.data.map(mapShopOption);
  const missing: string[] = [];
  const lines: CartLine[] = [];
  for (const row of parsed.data) {
    const option = options.find((o) => o.id === row.option);
    const product = products.data.find((p) => p.id === option?.product_id);
    if (!option || !product) {
      missing.push(row.option);
      continue;
    }
    const photo = photos.data.find((p) => p.product_id === product.id);
    lines.push({
      product: {
        id: product.id,
        title: product.title,
        description: product.description,
        leadHours: product.lead_time_hours,
        photo: photo
          ? {
              id: photo.id,
              url: photo.managed
                ? "/api/photos/" + photo.id
                : db.storage.from("product-photos").getPublicUrl(photo.storage_path).data.publicUrl,
              alt: photo.alt,
              position: photo.position,
            }
          : undefined,
      },
      option,
      choices: options.filter((o) => o.product_id === product.id),
      quantity: row.quantity,
    });
  }
  return { ok: true, quote: { lines, missing, settings: mapFulfillment(receiving.data) } };
}
export async function checkCartDay(slug: string, input: unknown, day: string) {
  if (!z.iso.date().safeParse(day).success) return { available: false, message: "Выберите дату." };
  const [result, shop] = await Promise.all([readShopCart(slug, input), getStorefront(slug)]);
  if (!result.ok || !shop || result.quote.missing.length)
    return { available: false, message: "Сначала обновите корзину и удалите недоступные изделия." };
  const lead = Math.max(...result.quote.lines.map((l) => l.product.leadHours));
  if (day < earliestShopDay(shop.today, lead))
    return { available: false, message: bookingMessages.too_soon! };
  return checkBookingDate(slug, day);
}
export async function submitShopCart(slug: string, token: string, input: unknown) {
  const fail = (message: string) => ({ ok: false as const, message });
  if (
    !z.uuid().safeParse(token).success ||
    !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
    slug.length > 60
  )
    return fail("Обновите страницу.");
  const parsed = cartCheckoutSchema.safeParse(input);
  if (!parsed.success)
    return fail("Проверьте корзину, дату, полный адрес и согласие на передачу контакта.");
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
  const shop = await getStorefront(slug);
  if (!shop) return fail("Витрина недоступна.");
  const p = parsed.data;
  const { data, error } = await createAdminClient().rpc("submit_shop_cart", {
    p_user: user.id,
    p_phone: phone.data,
    p_token: token,
    p_seller: shop.id,
    p_items: p.items,
    p_settings_version: p.settingsVersion,
    p_day: p.date,
    p_method: p.method,
    p_address: p.address,
  });
  const response = data as { code?: string; id?: string } | null;
  if (error || !response?.id || !["ok", "conflict"].includes(response.code ?? ""))
    return fail(
      response?.code === "stale"
        ? "Цена или получение изменились. Нажмите «Обновить корзину» и проверьте новую сумму."
        : response?.code === "missing"
          ? "Изделие больше недоступно. Обновите корзину и удалите его."
          : response?.code === "invalid"
            ? "Проверьте количество и объём заказа: не больше 1000 порций и 20 вариантов."
            : (bookingMessages[response?.code ?? error?.message ?? ""] ??
              "Ответ не получен. Повторите отправку с тем же составом.")
    );
  revalidatePath("/seller/cabinet");
  revalidatePath("/account/requests");
  return {
    ok: true as const,
    id: response.id,
    message:
      response.code === "conflict"
        ? "Этот черновик уже отправлен. Откройте сохранённый заказ; изменения согласуйте с кондитером."
        : "Заказ отправлен",
  };
}
