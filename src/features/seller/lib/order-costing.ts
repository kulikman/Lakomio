import { z } from "zod";
import { packagingSchema, recipeSchema, type Recipe } from "./recipe";
import { discountedPrice, hundredths, maximumDiscount } from "./practice-pricing";

const decimal = (max: number, positive = false) =>
  z
    .string()
    .trim()
    .refine((value) => {
      const n = hundredths(value);
      return Number.isSafeInteger(n) && n >= (positive ? 1 : 0) && n <= max * 100;
    });
export const costingInputSchema = z.object({
  weight: decimal(1000000, true),
  packaging: decimal(1000000),
  packagingLines: packagingSchema,
  delivery: decimal(1000000),
  other: decimal(1000000),
  hours: decimal(10000),
  hourly: decimal(1000000),
  base: decimal(10000000, true),
  discount: decimal(100),
});
export type CostingInput = z.infer<typeof costingInputSchema>;
export const costingFormSchema = costingInputSchema.extend({
  id: z.uuid(),
  item: z.uuid(),
  submission: z.uuid(),
  version: z.coerce.number().int().positive(),
  note: z.string().trim().min(3).max(500),
});
const up = (value: bigint, divisor: bigint) => (value + divisor - BigInt(1)) / divisor;

export function packagingForWeight(recipe: Recipe, weight: string) {
  const grams = hundredths(weight);
  const batch = hundredths(recipe.yieldGrams);
  if (!(grams > 0 && grams <= 100000000 && batch > 0)) return [];
  return (recipe.packagingLines ?? []).map(({ name, pieces }) => ({
    name,
    pieces: String(up(BigInt(pieces) * BigInt(grams), BigInt(batch))),
  }));
}

/** All quantities are hundredths of grams; money is integer kopecks. */
export function calculateOrder(rawRecipe: Recipe, rawInput: CostingInput) {
  const parsed = costingInputSchema.safeParse(rawInput);
  const checked = recipeSchema.safeParse(rawRecipe);
  if (!parsed.success || !checked.success) return null;
  const input = parsed.data;
  const recipe = checked.data;
  if (!recipe.lines.length || !recipe.yieldGrams || recipe.lines.some((r) => !r.rubKg)) return null;
  const weight = hundredths(input.weight);
  const ratio = BigInt(hundredths(recipe.yieldGrams));
  const lines = recipe.lines.map((line) => {
    const grams = up(BigInt(hundredths(line.grams)) * BigInt(weight), ratio);
    return {
      name: line.name,
      grams: Number(grams),
      rubKg: hundredths(line.rubKg),
      cost: Number(up(grams * BigInt(hundredths(line.rubKg)), BigInt(100000))),
    };
  });
  if (lines.some((r) => !Number.isSafeInteger(r.grams) || !Number.isSafeInteger(r.cost)))
    return null;
  const recipeExtra = Number(up(BigInt(hundredths(recipe.extra || "0")) * BigInt(weight), ratio));
  const ingredients = lines.reduce((sum, r) => sum + r.cost, 0);
  const labour = Number(
    up(BigInt(hundredths(input.hours)) * BigInt(hundredths(input.hourly)), BigInt(100))
  );
  const packaging = hundredths(input.packaging);
  const delivery = hundredths(input.delivery);
  const other = hundredths(input.other);
  const minimum = Math.max(1, ingredients + recipeExtra + packaging + delivery + other + labour);
  if (!Number.isSafeInteger(minimum) || minimum > 1000000000) return null;
  const base = hundredths(input.base);
  const discount = hundredths(input.discount);
  const price = discountedPrice(base, discount, minimum);
  return {
    weight,
    lines,
    recipeExtra,
    ingredients,
    labour,
    packaging,
    delivery,
    other,
    minimum,
    base,
    discount,
    price,
    maxDiscount: maximumDiscount(base, minimum),
  };
}
export type OrderCalculation = NonNullable<ReturnType<typeof calculateOrder>>;
const integer = z.number().int().nonnegative();
export const calculationSnapshotSchema = z.object({
  title: z.string(),
  recipe: recipeSchema,
  input: costingInputSchema,
  result: z.object({
    weight: integer,
    lines: z.array(z.object({ name: z.string(), grams: integer, rubKg: integer, cost: integer })),
    ingredients: integer,
    recipeExtra: integer,
    packaging: integer,
    delivery: integer,
    other: integer,
    labour: integer,
    minimum: integer,
    base: integer,
    discount: integer,
    price: integer.positive(),
    maxDiscount: integer,
  }),
});
