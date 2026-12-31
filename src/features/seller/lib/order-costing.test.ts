import { describe, expect, it } from "vitest";
import { blankLine, emptyRecipe } from "./recipe";
import { calculateOrder, costingInputSchema, packagingForWeight } from "./order-costing";

const recipe = {
  ...emptyRecipe,
  lines: [{ ...blankLine, name: "Мука", grams: "200", rubKg: "62,55" }],
  yieldGrams: "250",
  extra: "10,50",
};
const input = {
  weight: "2000",
  packaging: "150",
  delivery: "300",
  other: "50",
  hours: "2,5",
  hourly: "400",
  base: "2500",
  discount: "10",
};
describe("расчёт реального заказа", () => {
  it("подставляет целые штуки из рецепта на выбранный вес", () => {
    const packagingLines = [{ name: "Коробка", pieces: "1" }];
    expect(packagingForWeight({ ...recipe, packagingLines }, "375")).toEqual([
      { name: "Коробка", pieces: "2" },
    ]);
    expect(packagingForWeight(recipe, "375")).toEqual([]);
  });
  it("сохраняет количество упаковки на весь заказ отдельно от её цены", () => {
    const packagingLines = [{ name: "Коробка 20 × 20", pieces: "2" }];
    const checked = costingInputSchema.parse({ ...input, packagingLines });
    expect(checked).toHaveProperty("packagingLines", packagingLines);
    expect(calculateOrder(recipe, checked)?.packaging).toBe(15000);
    expect(costingInputSchema.parse(input)).not.toHaveProperty("packagingLines");
    for (const pieces of ["", "0", "1,5", "-1", "1000000"]) {
      expect(
        costingInputSchema.safeParse({ ...input, packagingLines: [{ name: "Коробка", pieces }] })
          .success
      ).toBe(false);
    }
    expect(
      costingInputSchema.safeParse({ ...input, packagingLines: [{ name: "  ", pieces: "2" }] })
        .success
    ).toBe(false);
  });
  it("масштабирует рецепт по готовому весу, остальные расходы учитывает один раз", () => {
    expect(calculateOrder(recipe, input)).toMatchObject({
      lines: [{ name: "Мука", grams: 160000, cost: 10008 }],
      recipeExtra: 8400,
      ingredients: 10008,
      labour: 100000,
      minimum: 168408,
      price: 225000,
      base: 250000,
      discount: 1000,
    });
  });
  it("не разрешает скидку ниже расходов и труда даже на копейку", () => {
    expect(calculateOrder(recipe, { ...input, base: "1684,08", discount: "0" })?.price).toBe(
      168408
    );
    expect(calculateOrder(recipe, { ...input, base: "1684,07", discount: "0" })?.price).toBeNull();
    expect(
      calculateOrder(recipe, { ...input, base: "1684,08", discount: "0,01" })?.price
    ).toBeNull();
  });
  it("округляет расход и стоимость вверх, не округляет стоимость партии перед масштабированием", () => {
    const r = {
      ...recipe,
      extra: "0",
      yieldGrams: "3",
      lines: [{ ...recipe.lines[0]!, grams: "1", rubKg: "1" }],
    };
    expect(
      calculateOrder(r, { ...input, weight: "1", hours: "0,01", hourly: "0,01" })
    ).toMatchObject({
      lines: [{ grams: 34, cost: 1 }],
      labour: 1,
    });
  });
  it("не заменяет пропущенную закупочную цену нулём и не принимает неполные данные", () => {
    expect(
      calculateOrder({ ...recipe, lines: [{ ...recipe.lines[0]!, rubKg: "" }] }, input)
    ).toBeNull();
    expect(calculateOrder({ ...recipe, lines: [] }, input)).toBeNull();
    for (const weight of ["", "0", "-1", "1.001", "1000001"])
      expect(costingInputSchema.safeParse({ ...input, weight }).success).toBe(false);
    expect(costingInputSchema.safeParse({ ...input, packaging: "" }).success).toBe(false);
  });
  it("допускает явный ноль, но не бесплатный заказ и не переполнение", () => {
    const zero = {
      ...input,
      packaging: "0",
      delivery: "0",
      other: "0",
      hours: "0",
      hourly: "0",
      base: "1",
      discount: "100",
    };
    const freeRecipe = { ...recipe, extra: "0", lines: [{ ...recipe.lines[0]!, rubKg: "0" }] };
    expect(calculateOrder(freeRecipe, zero)?.price).toBeNull();
    expect(calculateOrder(freeRecipe, { ...zero, discount: "0" })?.minimum).toBe(1);
    expect(
      calculateOrder({ ...recipe, yieldGrams: "0.01" }, { ...input, weight: "1000000" })
    ).toBeNull();
  });
});
