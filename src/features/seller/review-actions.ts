"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { limit } from "@/lib/rate-limit";
import type { ReviewMediaItem } from "@/components/review-media";
export async function beginShopReview(order: string) {
  if (!z.uuid().safeParse(order).success) return null;
  const db = await createClient();
  const { data, error } = await db.rpc("start_shop_review", { p_order: order });
  return error ? null : data;
}
export async function listOwnReviewMedia(review: string): Promise<ReviewMediaItem[] | null> {
  if (!z.uuid().safeParse(review).success) return null;
  const db = await createClient();
  const { data, error } = await db.rpc("own_review_media", { p_review: review });
  return error ? null : (data as ReviewMediaItem[]);
}
export async function removeOwnReviewMedia(id: string) {
  if (!z.uuid().safeParse(id).success) return false;
  const db = await createClient();
  const { data, error } = await db.rpc("remove_shop_review_media", { p_id: id });
  const item = z.object({ review: z.uuid(), kind: z.enum(["photo", "video"]) }).safeParse(data);
  if (error || !item.success) return false;
  const base = item.data.review + "/" + id;
  await createAdminClient()
    .storage.from("review-media")
    .remove(item.data.kind === "photo" ? [base + ".webp"] : [base + ".mp4", base + "-poster.webp"]);
  return true;
}
export async function publishShopReview(review: string, stars: number, body: string) {
  const parsed = z
    .object({
      review: z.uuid(),
      stars: z.number().int().min(1).max(5),
      body: z.string().trim().min(3).max(3000),
    })
    .safeParse({ review, stars, body });
  if (!parsed.success)
    return { ok: false, message: "Выберите оценку и напишите отзыв от 3 до 3000 символов." };
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user || !(await limit("review-publish:" + user.id, { limit: 10, windowMs: 600000 })).success)
    return { ok: false, message: "Войдите в аккаунт или повторите позже." };
  const { data, error } = await db.rpc("publish_shop_review", {
    p_review: review,
    p_stars: stars,
    p_body: parsed.data.body,
  });
  if (error || data !== "ok")
    return {
      ok: false,
      message:
        "Не удалось опубликовать. Отзыв доступен только покупателю выданного заказа. Повторите попытку.",
    };
  revalidatePath("/catalog/[slug]", "page");
  revalidatePath("/account/requests/[id]", "page");
  return { ok: true, message: "Отзыв опубликован. Спасибо!" };
}
