import { z } from "zod";
import type { ProductLabel } from "@/types/database";

const cents = z.number().int().min(0).max(1000000000);
const version = z.coerce.number().int().min(1).max(2147483646);
export const nutritionSchema = z.object({
  kcal: z.number().min(0).max(1000),
  protein: z.number().min(0).max(100),
  fat: z.number().min(0).max(100),
  carbs: z.number().min(0).max(100),
});
export const optionSchema = z.object({
  filling: z.string().trim().min(1).max(80),
  weight: z.number().int().min(1).max(100000),
  portions: z.number().int().min(1).max(1000),
  unitCount: z.number().int().min(1).max(1000).nullable().optional(),
  price: cents.refine((value) => value > 0),
  composition: z.string().trim().min(1).max(3000),
  allergens: z.string().trim().max(1000),
  nutrition: nutritionSchema.nullable(),
});
export type ShopOption = z.infer<typeof optionSchema> & {
  id: string;
  product_id: string;
  version: number;
  active: boolean;
};
export const fulfillmentSchema = z
  .object({
    pickup: z.boolean(),
    pickupNote: z.string().trim().max(500),
    delivery: z.boolean(),
    deliveryArea: z.string().trim().max(300),
    deliveryFee: cents,
    carrier: z.enum(["seller", "yandex_go"]).optional(),
  })
  .refine(
    (p) => (!p.pickup || p.pickupNote.length >= 3) && (!p.delivery || p.deliveryArea.length >= 3),
    "Укажите место самовывоза и зону доставки"
  );
export type ShopFulfillment = z.infer<typeof fulfillmentSchema> & { version: number };
export const checkoutSchema = z
  .object({
    option: z.uuid(),
    optionVersion: version,
    settingsVersion: version,
    date: z.iso.date(),
    method: z.enum(["pickup", "delivery"]),
    address: z.string().trim().max(500),
    share: z.literal("on"),
  })
  .refine(
    (p) => p.method !== "delivery" || p.address.length >= 10,
    "Укажите полный адрес доставки"
  );
export type ShopSingleSnapshot = {
  title: string;
  filling: string;
  weight: number;
  portions: number;
  label: ProductLabel;
  productPrice: number;
  deliveryFee: number;
  total: number;
  method: "pickup" | "delivery";
  location: string;
  date: string;
};
export type ShopCartSnapshot = {
  kind: "cart";
  title: string;
  items: {
    product: string;
    option: string;
    title: string;
    filling: string;
    weight: number;
    portions: number;
    unitCount: number | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
    label: ProductLabel;
  }[];
  productPrice: number;
  deliveryFee: number;
  total: number;
  method: "pickup" | "delivery";
  carrier: "seller" | "yandex_go";
  location: string;
  date: string;
};
export type ShopSnapshot = ShopSingleSnapshot | ShopCartSnapshot;
export type ShopReview = {
  id: string;
  product_id: string | null;
  stars: number;
  body: string;
  created_at: string;
  media: { id: string; kind: "photo" | "video"; duration: number | null }[];
};
export function calculateShopTotal(
  price: number,
  method: "pickup" | "delivery",
  fee: number | null
) {
  const product = cents.refine((n) => n > 0).parse(price);
  return cents.parse(product + (method === "delivery" ? cents.parse(fee) : 0));
}
export function earliestShopDay(today: string, leadHours: number) {
  const date = new Date(z.iso.date().parse(today) + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + Math.ceil(leadHours / 24));
  return date.toISOString().slice(0, 10);
}

export function reviewCount(count: number) {
  const forms: Record<string, string> = {
    one: "отзыв",
    few: "отзыва",
    many: "отзывов",
    other: "отзыва",
  };
  return `${count} ${forms[new Intl.PluralRules("ru").select(count)]}`;
}

export function portionCount(count: number) {
  const form = new Intl.PluralRules("ru").select(count);
  return `${count} ${form === "one" ? "порция" : form === "few" ? "порции" : "порций"}`;
}
