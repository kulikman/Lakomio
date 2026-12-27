"use client";

import Link from "next/link";
import { useState } from "react";
import { costForWeight, rubles } from "../lib/practice-pricing";
import { blankLine, emptyRecipe, recipeSchema, summarizeRecipe } from "../lib/recipe";
import { PriceCalculator } from "./price-calculator";
import { field, quiet } from "./work-styles";

type Ingredient = Pick<typeof blankLine, "name" | "grams" | "rubKg">;
type Saved = {
  title: string;
  price: number;
  weight: number | null;
  yieldGrams: string;
  extra: string;
  lines: Ingredient[];
};

function RecipeCalculation({ saved }: { saved?: Saved }) {
  const [lines, setLines] = useState<Ingredient[]>(saved?.lines.length ? saved.lines : [blankLine]);
  const [yieldGrams, setYield] = useState(saved?.yieldGrams ?? "");
  const [weight, setWeight] = useState(String(saved?.weight ?? ""));
  const [extra, setExtra] = useState(saved?.extra || "0");
  const parsed = recipeSchema.safeParse({
    ...emptyRecipe,
    yieldGrams,
    extra,
    lines: lines.map((line) => ({ ...blankLine, ...line })),
  });
  const batch = parsed.success ? summarizeRecipe(parsed.data).cost : null;
  const cost = costForWeight(batch, yieldGrams, weight);
  const missing = lines
    .filter((line) => line.name.trim() && !line.rubKg.trim())
    .map((line) => line.name);
  function change(index: number, key: keyof Ingredient, value: string) {
    setLines(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  }
  return (
    <div className="min-w-0 space-y-5 wrap-anywhere">
      <p>
        {saved
          ? `Расчёт для «${saved.title}». Данные взяты из карточки изделия и сохранённой рецептуры. Здесь можно пробовать другие цифры.`
          : "Укажите, сколько продуктов уходит на всю партию и сколько стоит килограмм каждого. Затем укажите вес одного изделия."}
      </p>
      {lines.map((line, i) => (
        <fieldset key={i} className="border-border min-w-0 space-y-3 rounded-xl border p-3">
          <legend className="px-1 text-sm font-bold">Ингредиент {i + 1}</legend>
          <label className="block text-sm">
            Продукт
            <input
              className={field}
              maxLength={100}
              value={line.name}
              onChange={(e) => change(i, "name", e.target.value)}
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              На партию, г
              <input
                className={field}
                inputMode="decimal"
                value={line.grams}
                onChange={(e) => change(i, "grams", e.target.value)}
              />
            </label>
            <label className="text-sm">
              Стоимость килограмма, ₽
              <input
                className={field}
                inputMode="decimal"
                value={line.rubKg}
                onChange={(e) => change(i, "rubKg", e.target.value)}
              />
            </label>
          </div>
          {lines.length > 1 && (
            <button
              type="button"
              className={quiet}
              aria-label={`Убрать ингредиент ${i + 1}`}
              onClick={() => setLines(lines.filter((_, n) => n !== i))}
            >
              Убрать
            </button>
          )}
        </fieldset>
      ))}
      {lines.length < 50 && (
        <button type="button" className={quiet} onClick={() => setLines([...lines, blankLine])}>
          Добавить продукт
        </button>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">
          Вес всей готовой партии, г
          <input
            className={field}
            inputMode="decimal"
            value={yieldGrams}
            onChange={(e) => setYield(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Вес одного изделия, г
          <input
            className={field}
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </label>
        <label className="text-sm">
          Прочие затраты на всю партию, ₽
          <input
            className={field}
            inputMode="decimal"
            value={extra}
            onChange={(e) => setExtra(e.target.value)}
          />
        </label>
      </div>
      <p role="status" className="bg-muted rounded-xl p-3 text-sm">
        {missing.length
          ? `Добавьте цену за килограмм: ${missing.join(", ")}.`
          : cost !== null && batch !== null
            ? `Вся партия — ${rubles(batch)}. По рецепту на одно изделие — ${rubles(cost)}.`
            : "Проверьте название, количество и цену каждого продукта, выход партии и вес изделия. Вес указывается в граммах и должен быть больше нуля."}
      </p>
      <PriceCalculator practice recipeCost={cost} itemPrice={saved?.price} />
    </div>
  );
}

export function PracticePricing({ saved }: { saved?: Saved }) {
  const [own, setOwn] = useState(false);
  if (saved) return <RecipeCalculation saved={saved} />;
  return (
    <div className="space-y-4">
      <label className="block text-sm font-bold">
        На чём посчитать цену?
        <select
          className={field}
          value={own ? "own" : "sample"}
          onChange={(e) => setOwn(e.target.value === "own")}
        >
          <option value="sample">Учебный медовик</option>
          <option value="own">Ввести свой рецепт без регистрации</option>
        </select>
      </label>
      <details>
        <summary className="text-primary cursor-pointer py-3 font-semibold">
          У меня есть рецепт в Lakomio
        </summary>
        <p className="text-sm">
          В кабинете откройте «Изделия» и нажмите «Посчитать цену и скидку» у нужного десерта.
          Закупочные цены будут доступны только вам.
        </p>
        <Link
          href="/seller/cabinet?tab=items"
          className="text-primary inline-flex min-h-11 items-center font-semibold underline"
        >
          Выбрать изделие в кабинете
        </Link>
      </details>
      <div hidden={own}>
        <PriceCalculator practice />
      </div>
      <div hidden={!own}>
        <RecipeCalculation />
      </div>
    </div>
  );
}
