import { z } from "zod";

export const nutrientKeys = ["kcal", "protein", "fat", "carbs"] as const;
export type Nutrition = Record<(typeof nutrientKeys)[number], number>;
export const nutrientNames = {
  kcal: "Ккал",
  protein: "Белки, г",
  fat: "Жиры, г",
  carbs: "Углеводы, г",
};
export const emptyNutrition = { kcal: "", protein: "", fat: "", carbs: "" };
export const blankLine = { name: "", grams: "", rubKg: "", allergens: "", ...emptyNutrition };

// Prices, weights and input nutrients have at most two decimal places.
function hundredths(value: string) {
  const [whole, fraction = ""] = value.split(/[.,]/);
  return BigInt(whole || "0") * BigInt(100) + BigInt(fraction.padEnd(2, "0"));
}
function numberText(max: number) {
  return z
    .string()
    .trim()
    .regex(/^\d{1,7}([.,]\d{1,2})?$/)
    .refine((v) => Number(v.replace(",", ".")) <= max);
}
const optional = (max: number) => z.union([z.literal(""), numberText(max)]);
const positive = numberText(1000000).refine((v) => Number(v.replace(",", ".")) > 0);
const nutrientFields = {
  kcal: optional(1000),
  protein: optional(100),
  fat: optional(100),
  carbs: optional(100),
};
const row = z.object({
  ...nutrientFields,
  name: z.string().trim().min(1).max(100),
  grams: positive,
  rubKg: optional(1000000),
  allergens: z.string().trim().max(120),
});
export const maxPackagingLines = 10;
export const packagingSchema = z
  .array(
    z.object({
      name: z.string().trim().min(1).max(100),
      pieces: z.string().regex(/^[1-9]\d{0,4}$/),
    })
  )
  .max(maxPackagingLines)
  .optional();
export type PackagingLine = NonNullable<z.infer<typeof packagingSchema>>[number];

export const recipeSchema = z
  .object({
    lines: z.array(row).max(50),
    packagingLines: packagingSchema,
    yieldGrams: z.union([z.literal(""), positive]),
    extra: optional(1000000),
    method: z.string().trim().max(5000),
    composition: z.string().trim().max(5000),
    allergens: z.string().trim().max(2000),
    manual: z.object(nutrientFields),
  })
  .refine((v) => (v.lines.length ? !!v.yieldGrams : !!v.composition))
  .refine((v) => [0, 4].includes(Object.values(v.manual).filter(Boolean).length));
export type Recipe = z.infer<typeof recipeSchema>;
export const emptyRecipe: Recipe = {
  lines: [],
  yieldGrams: "",
  extra: "",
  method: "",
  composition: "",
  allergens: "",
  manual: emptyNutrition,
};

function rounded(value: bigint, divisor: bigint) {
  return Number((value + divisor / BigInt(2)) / divisor);
}
function union(values: string[]) {
  const unique = new Map<string, string>();
  for (const term of values
    .flatMap((s) => s.split(/[,;\n]/))
    .map((v) => v.trim())
    .filter(Boolean)) {
    const key = term.toLocaleLowerCase("ru");
    if (!unique.has(key)) unique.set(key, term);
  }
  return [...unique.values()].join(", ");
}
export function summarizeRecipe(recipe: Recipe) {
  const { lines, manual } = recipe;
  const weight = hundredths(recipe.yieldGrams);
  const full = lines.length > 0 && weight > BigInt(0);
  const rawCost = lines.reduce(
    (sum, line) => sum + hundredths(line.grams) * hundredths(line.rubKg),
    hundredths(recipe.extra) * BigInt(100000)
  );
  const priced = full && lines.every((line) => line.rubKg !== "");
  const cost = priced ? rounded(rawCost, BigInt(100000)) : null;
  const perHundred = priced ? rounded(rawCost, BigInt(10) * weight) : null;
  const cost100 = Number.isSafeInteger(perHundred) ? perHundred : null;
  let nutrition: Nutrition | null = null;
  if (
    manual.kcal !== "" ||
    (full && lines.every((line) => nutrientKeys.every((k) => line[k] !== "")))
  ) {
    const value = (key: (typeof nutrientKeys)[number]) => {
      if (manual.kcal !== "") return Number(hundredths(manual[key])) / 100;
      const sum = lines.reduce(
        (acc, line) => acc + hundredths(line.grams) * hundredths(line[key]),
        BigInt(0)
      );
      return rounded(sum, weight * BigInt(10)) / 10;
    };
    nutrition = {
      kcal: value("kcal"),
      protein: value("protein"),
      fat: value("fat"),
      carbs: value("carbs"),
    };
  }
  const composition =
    recipe.composition ||
    [...lines]
      .sort((a, b) => Number(hundredths(b.grams) - hundredths(a.grams)))
      .map((line) => line.name)
      .join(", ");
  const allergens = union([...lines.map((line) => line.allergens), recipe.allergens]);
  return { cost, cost100, label: { composition, allergens, nutrition } };
}
