import { createClient } from "@/lib/supabase/server";
import type { ReviewMediaItem } from "@/components/review-media";
import { ShopReviewForm } from "./shop-review-form";
export async function ShopReviewPanel({ order, completed }: { order: string; completed: boolean }) {
  if (!completed) return null;
  const db = await createClient();
  const snapshot = await db
    .from("storefront_orders")
    .select("inquiry_id")
    .eq("inquiry_id", order)
    .maybeSingle();
  if (snapshot.error) throw new Error("Не удалось проверить возможность отзыва");
  if (!snapshot.data) return null;
  const { data: review, error } = await db
    .from("shop_reviews")
    .select("id,status")
    .eq("inquiry_id", order)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить отзыв");
  if (review && review.status !== "draft")
    return (
      <p className="border-border rounded-2xl border p-4">
        {review.status === "published"
          ? "Ваш отзыв опубликован в витрине кондитера."
          : "Ваш отзыв скрыт модерацией. Обратитесь в поддержку, если не согласны."}
      </p>
    );
  const media = review
    ? await db.rpc("own_review_media", { p_review: review.id })
    : { data: [], error: null };
  if (media.error) throw new Error("Не удалось загрузить вложения отзыва");
  return (
    <ShopReviewForm
      order={order}
      initialReview={review?.id ?? null}
      initialMedia={media.data as ReviewMediaItem[]}
    />
  );
}
