import { z } from "zod";
import { hundredths } from "./practice-pricing";

export const units = { g: "г", kg: "кг", ml: "мл", l: "л", pc: "шт." } as const;
export type PackUnit = keyof typeof units;
export const priceUnit = { g: "кг", ml: "л", pc: "шт." } as const;
const unitSchema = z.enum(["g", "kg", "ml", "l", "pc"]);
export function purchaseQuote(packs: string, size: string, rawUnit: string, total: string) {
  const known = unitSchema.safeParse(rawUnit);
  if (!known.success || !/^\d{1,5}$/.test(packs) || Number(packs) < 1) return null;
  const unit = known.data;
  const scale = hundredths(size);
  const sum = hundredths(total);
  if (
    !(scale > 0 && scale <= 100000000 && sum >= 0 && sum <= 1000000000) ||
    (unit === "pc" && scale % 100 !== 0)
  )
    return null;
  const base = unit === "kg" ? "g" : unit === "l" ? "ml" : unit;
  const quantity100 = Number(packs) * scale * (unit === "kg" || unit === "l" ? 1000 : 1);
  if (!Number.isSafeInteger(quantity100) || quantity100 > 1000000000000) return null;
  const divisor = BigInt(quantity100);
  const price = Number(
    (BigInt(sum) * BigInt(base === "pc" ? 100 : 100000) + divisor / BigInt(2)) / divisor
  );
  return { quantity100, unit: base, price };
}

export const purchaseSchema = z
  .object({
    submission: z.uuid(),
    receipt: z.uuid().optional(),
    version: z
      .string()
      .regex(/^\d{1,9}$/)
      .transform(Number),
    kind: z.enum(["ingredient", "packaging"]),
    name: z.string().trim().min(1).max(100),
    unit: unitSchema,
    packs: z.string(),
    size: z.string(),
    total: z.string(),
    date: z.iso.date(),
    supplier: z.string().trim().max(120),
    reason: z.string().trim().max(300),
    free: z.literal("on").optional(),
  })
  .refine(
    (p) =>
      Boolean(purchaseQuote(p.packs, p.size, p.unit, p.total)) &&
      (p.kind !== "packaging" || p.unit === "pc") &&
      (hundredths(p.total) !== 0 || p.free === "on") &&
      (p.version === 0 ? !p.receipt && !p.reason : !!p.receipt && p.reason.length >= 3)
  );

export function quantityText(hundred: number | string) {
  const value = BigInt(hundred);
  const fraction = String(value % BigInt(100))
    .padStart(2, "0")
    .replace(/0+$/, "");
  return (value / BigInt(100)).toLocaleString("ru-RU") + (fraction ? "," + fraction : "");
}
