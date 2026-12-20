import { describe, expect, it } from "vitest";
import { summarizeRecipe, recipeSchema, blankLine } from "./recipe";

const flour = {
  ...blankLine,
  name: "Мука",
  grams: "200",
  rubKg: "62,55",
  kcal: "320",
  protein: "10",
  fat: "1",
  carbs: "70",
  allergens: "Пшеница",
};
const milk = {
  ...blankLine,
  name: "Молоко",
  grams: "100",
  rubKg: "90",
  kcal: "50",
  protein: "3",
  fat: "2",
  carbs: "4",
  allergens: "Молоко, пшеница",
};
const raw = {
  lines: [milk, flour],
  yieldGrams: "250",
  extra: "10,50",
  method: "секрет",
  composition: "",
  allergens: "",
  manual: { kcal: "", protein: "", fat: "", carbs: "" },
};
describe("закрытая рецептура", () => {
  it("рассчитывает стоимость партии и пищевую ценность на 100 г готового продукта", () => {
    const r = summarizeRecipe(recipeSchema.parse(raw));
    expect(r.cost).toBe(3201);
    expect(r.cost100).toBe(1280);
    expect(r.label).toEqual({
      composition: "Мука, Молоко",
      allergens: "Молоко, пшеница",
      nutrition: { kcal: 276, protein: 9.2, fat: 1.6, carbs: 57.6 },
    });
    expect(JSON.stringify(r.label)).not.toContain("секрет");
  });
  it("не заменяет отсутствующие значения нулями", () => {
    const r = summarizeRecipe(
      recipeSchema.parse({ ...raw, lines: [{ ...milk, rubKg: "", kcal: "" }] })
    );
    expect(r.label.nutrition).toBeNull();
    expect(r.cost).toBeNull();
  });
  it("допускает подтвержденный состав и ручные КБЖУ без раскрытия рецепта", () => {
    const r = summarizeRecipe(
      recipeSchema.parse({
        ...raw,
        lines: [],
        composition: "Сливки, малина",
        allergens: "Молоко",
        yieldGrams: "",
        manual: { kcal: "100", protein: "2", fat: "3", carbs: "12,5" },
      })
    );
    expect(r.label.nutrition?.carbs).toBe(12.5);
    expect(r.cost).toBeNull();
  });
  it("не показывает цену за 100 г за пределами точности", () => {
    const lines = Array.from({ length: 50 }, () => ({
      ...milk,
      grams: "1000000",
      rubKg: "1000000",
    }));
    expect(
      summarizeRecipe(recipeSchema.parse({ ...raw, lines, yieldGrams: "0,01" })).cost100
    ).toBeNull();
  });
  it("отклоняет нулевой выход и частичную ручную запись", () => {
    for (const r of [
      { ...raw, yieldGrams: "0" },
      { ...raw, manual: { ...raw.manual, kcal: "20" } },
      { ...raw, lines: [{ ...milk, grams: "-1" }] },
    ])
      expect(recipeSchema.safeParse(r).success).toBe(false);
  });
});
