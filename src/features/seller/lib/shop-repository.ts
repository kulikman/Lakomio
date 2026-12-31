import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { ShopFulfillment, ShopOption, ShopReview, ShopSnapshot } from "./shop";
import { optionSchema } from "./shop";
import type { Tables } from "@/types/database";

export function mapShopOption(row: Tables<"shop_options">): ShopOption {
  return {
    ...optionSchema.parse(row.details),
    id: row.id,
    product_id: row.product_id,
    version: row.version,
    active: row.active,
  };
}
export function mapFulfillment(row: Tables<"shop_fulfillment">): ShopFulfillment {
  return {
    pickup: row.pickup,
    pickupNote: row.pickup_note,
    delivery: row.delivery,
    deliveryArea: row.delivery_area,
    deliveryFee: row.delivery_fee,
    carrier: row.delivery_carrier,
    version: row.version,
  };
}
export type ShopReviewPage = {
  count: number;
  rating: number | null;
  photoCount: number;
  videoCount: number;
  products: { product_id: string; rating: number; count: number }[];
  rows: ShopReview[];
};
export async function getShopData(seller: string, products: string[], page: number, media: string) {
  const db = await createClient();
  const [options, fulfillment, reviews] = await Promise.all([
    products.length
      ? db.from("shop_options").select("*").in("product_id", products).order("id")
      : { data: [], error: null },
    db.from("shop_fulfillment").select("*").eq("seller_id", seller).maybeSingle(),
    db.rpc("public_shop_reviews", { p_seller: seller, p_page: page, p_kind: media }),
  ]);
  if (options.error || fulfillment.error || reviews.error)
    throw new Error("Не удалось загрузить магазин");
  return {
    options: (options.data ?? []).map(mapShopOption),
    fulfillment: fulfillment.data ? mapFulfillment(fulfillment.data) : null,
    reviews: reviews.data as ShopReviewPage | null,
  };
}
export async function getShopSnapshot(order: string): Promise<ShopSnapshot | null> {
  const db = await createClient();
  const { data, error } = await db
    .from("storefront_orders")
    .select("snapshot")
    .eq("inquiry_id", order)
    .maybeSingle();
  if (error) throw new Error("Не удалось загрузить снимок покупки");
  return data?.snapshot as ShopSnapshot | null;
}
