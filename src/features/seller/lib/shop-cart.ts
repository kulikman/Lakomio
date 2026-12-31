import { z } from "zod";
import type { ProductPhoto } from "@/domain/catalog/product";
import type { ShopFulfillment, ShopOption } from "./shop";

export const cartSelectionsSchema = z
  .array(
    z.object({
      option: z.uuid(),
      version: z.number().int().min(1).max(2147483646),
      quantity: z.number().int().min(1).max(99),
    })
  )
  .min(1)
  .max(20)
  .refine(
    (rows) => new Set(rows.map((r) => r.option)).size === rows.length,
    "Один вариант должен быть одной строкой"
  )
  .transform((rows) => [...rows].sort((a, b) => a.option.localeCompare(b.option)));
export const cartCheckoutSchema = z
  .object({
    items: cartSelectionsSchema,
    settingsVersion: z.number().int().min(1).max(2147483646),
    date: z.iso.date(),
    method: z.enum(["pickup", "delivery"]),
    address: z.string().trim().max(500),
    share: z.literal("on"),
  })
  .refine(
    (p) => p.method !== "delivery" || p.address.length >= 10,
    "Укажите полный адрес доставки"
  );
export type CartProduct = {
  id: string;
  title: string;
  description: string;
  leadHours: number;
  photo?: ProductPhoto;
};
export type CartLine = {
  product: CartProduct;
  option: ShopOption;
  choices: ShopOption[];
  quantity: number;
};
export type CartQuote = { lines: CartLine[]; missing: string[]; settings: ShopFulfillment };
export function cartSubtotal(lines: { option: Pick<ShopOption, "price">; quantity: number }[]) {
  const total = lines.reduce((sum, line) => {
    z.number().int().min(1).max(99).parse(line.quantity);
    return sum + z.number().int().min(1).max(1000000000).parse(line.option.price) * line.quantity;
  }, 0);
  return z.number().int().min(1).max(1000000000).parse(total);
}
export function cartDateLabel(value: string) {
  const date = z.iso.date().parse(value);
  const parsed = new Date(date + "T12:00:00Z");
  const label = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(parsed);
  const weekday = new Intl.DateTimeFormat("ru-RU", { weekday: "long", timeZone: "UTC" }).format(
    parsed
  );
  return `${label}, ${weekday}`;
}
export function optionSize(option: Pick<ShopOption, "weight" | "unitCount">) {
  return option.unitCount ? `${option.unitCount} шт. · ${option.weight} г` : `${option.weight} г`;
}
export function ingredientList(text: string) {
  let depth = 0,
    start = 0;
  const lines: string[] = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    if (text[i] === ")") depth = Math.max(0, depth - 1);
    if ((text[i] === "," && depth === 0) || text[i] === ";" || text[i] === "\n") {
      lines.push(text.slice(start, i).trim());
      start = i + 1;
    }
  }
  lines.push(text.slice(start).trim());
  return lines.filter(Boolean);
}
