"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Json } from "@/types/database";
import type { Recipe } from "../lib/recipe";
import {
  calculateOrder,
  packagingForWeight,
  type CostingInput,
  type OrderCalculation,
} from "../lib/order-costing";
import { rubles } from "../lib/practice-pricing";
import { field, panel, primary, quiet } from "./work-styles";
import { PackagingFields } from "./packaging-fields";
import { WorkForm } from "./work-form";

export function CostSummary({ value }: { value: OrderCalculation }) {
  return (
    <div className={panel}>
      <h3 className="text-lg font-bold">Расходы на заказ</h3>
      <ul className="my-3 space-y-2 text-sm">
        {value.lines.map((line, i) => (
          <li key={i} className="flex justify-between gap-3">
            <span className="min-w-0 wrap-anywhere">
              {line.name} · {(line.grams / 100).toLocaleString("ru-RU")} г
            </span>
            <span className="shrink-0">{rubles(line.cost)}</span>
          </li>
        ))}
      </ul>
      <dl className="space-y-2 text-sm">
        {(
          [
            ["Прочие расходы рецепта", value.recipeExtra],
            ["Упаковка", value.packaging],
            ["Доставка", value.delivery],
            ["Дополнительные расходы", value.other],
            ["Ваш труд", value.labour],
            ["Минимальная цена", value.minimum],
            ["Цена до скидки", value.base],
          ] as const
        ).map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt>{label}</dt>
            <dd className="shrink-0 font-bold">{rubles(amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 font-bold">
        После скидки {value.discount / 100}%:{" "}
        {value.price === null ? "ниже минимума" : rubles(value.price)}
      </p>
      {value.maxDiscount !== null && (
        <p className="mt-2 text-sm">
          Допустимая скидка — до {(value.maxDiscount / 100).toLocaleString("ru-RU")}%.
        </p>
      )}
      {value.price !== null && (
        <p className="mt-2 text-sm">
          Разница после введённых расходов и труда: {rubles(value.price - value.minimum)}.
        </p>
      )}
      <p className="text-muted-foreground mt-3 text-sm">
        Налоги и неуказанные расходы не включены. Это не чистая прибыль. Расход и стоимость
        округляем вверх, чтобы не занизить себестоимость.
      </p>
    </div>
  );
}

export function OrderCalculator({
  id,
  version,
  item,
  title,
  recipe,
  rawRecipe,
  weight,
  base,
  note,
  initial,
  packagingNames,
}: {
  id: string;
  version: number;
  item: string;
  title: string;
  recipe: Recipe;
  rawRecipe: Json;
  weight: string;
  base: string;
  note: string;
  initial?: CostingInput;
  packagingNames: string[];
}) {
  const router = useRouter();
  const [input, set] = useState<CostingInput>(
    initial ?? {
      weight,
      base,
      packaging: "",
      delivery: "0",
      other: "0",
      hours: "",
      hourly: "",
      discount: "0",
    }
  );
  const [packages, setPackages] = useState<CostingInput["packagingLines"]>(
    initial ? (initial.packagingLines ?? []) : undefined
  );
  const value = calculateOrder(recipe, input);
  const labels: Record<Exclude<keyof CostingInput, "packagingLines">, string> = {
    weight: "Вес готового заказа, г",
    packaging: "Упаковка на весь заказ, ₽",
    delivery: "Доставка на весь заказ, ₽",
    other: "Дополнительные расходы, ₽",
    hours: "Ваше время, часов",
    hourly: "Стоимость часа, ₽",
    base: "Цена до скидки, ₽",
    discount: "Скидка, %",
  };
  const hints: Partial<Record<Exclude<keyof CostingInput, "packagingLines">, string>> = {
    weight: "2000 г = 2 кг. Ингредиенты пересчитаются по выходу готовой партии.",
    packaging:
      "Коробка, подложка, лента, пакет и этикетка. Не считайте повторно то, что уже есть в рецепте.",
    delivery: "Ваши затраты на курьера или поездку. При самовывозе укажите 0.",
    other:
      "Проверьте декор, электричество, воду, потери, износ оборудования и комиссии. Каждую сумму учитывайте один раз.",
    hours: "Приготовление, закупка, общение, оформление, уборка и выдача — всё ваше рабочее время.",
    hourly: "Это оплата вашей работы. Укажите её даже если печёте дома.",
  };
  return (
    <WorkForm className="space-y-4">
      <input type="hidden" name="op" value="order_calculation" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="item" value={item} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="recipe" value={JSON.stringify(rawRecipe)} />
      <h3 className="text-xl font-bold wrap-anywhere">{title}</h3>
      <p className="my-3 text-sm">
        Выход рецепта: {recipe.yieldGrams} г. Прочие затраты рецепта: {recipe.extra || "0"} ₽ на
        партию. Они пересчитаются вместе с ингредиентами.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((name) => (
          <div key={name}>
            <label className="block" htmlFor={"cost-" + name}>
              {labels[name]}
            </label>
            <input
              id={"cost-" + name}
              aria-describedby={hints[name] ? "hint-" + name : undefined}
              className={field}
              inputMode="decimal"
              name={name}
              value={input[name]}
              required
              onChange={(e) => set({ ...input, [name]: e.target.value })}
            />
            {hints[name] && (
              <p id={"hint-" + name} className="text-muted-foreground mt-1 text-sm">
                {hints[name]}
              </p>
            )}
          </div>
        ))}
      </div>
      <PackagingFields
        title="Упаковка для заказа, шт."
        names={packagingNames}
        rows={packages ?? packagingForWeight(recipe, input.weight)}
        onChange={setPackages}
      >
        <p>
          Проверьте количество для этого заказа. Упаковка из рецепта пересчитывается на вес и
          округляется до целых штук. Стоимость всей упаковки учитывается в поле выше.
        </p>
        {packages && !!recipe.packagingLines?.length && (
          <button className={quiet} type="button" onClick={() => setPackages(undefined)}>
            Взять упаковку из рецепта
          </button>
        )}
      </PackagingFields>
      <div className="my-4" aria-live="polite">
        {value ? (
          <CostSummary value={value} />
        ) : (
          <p className={panel}>
            Заполните вес, все расходы, время и стоимость часа. У каждого ингредиента должна быть
            закупочная цена. Ноль указывайте явно.
          </p>
        )}
      </div>
      {value?.price === null && (
        <p role="alert" className="text-destructive my-3">
          Цена после скидки ниже расходов и труда. Уменьшите скидку или увеличьте цену.
        </p>
      )}
      <label className="mt-4 block" htmlFor="cost-note">
        Условия предложения
      </label>
      <textarea
        id="cost-note"
        className={field + " mb-4"}
        name="note"
        minLength={3}
        maxLength={500}
        defaultValue={note}
        required
        placeholder="Вес, оформление, время и способ выдачи"
      />
      <label className="my-4 flex gap-3">
        <input type="checkbox" name="reviewed" required className="mt-1 h-5 w-5 shrink-0" />
        Проверены вес, расходы и оплата моего труда. Передам итоговую цену и условия клиенту.
      </label>
      <div className="flex flex-wrap gap-3">
        <button className={primary} disabled={!value || value.price === null}>
          Сохранить расчёт и предложение
        </button>
        <button type="button" className={quiet} onClick={() => router.refresh()}>
          Обновить исходный рецепт
        </button>
      </div>
      <Link
        className="mt-3 inline-flex min-h-11 items-center underline"
        href={{ query: { tab: "items", recipe: item } }}
      >
        Проверить рецептуру
      </Link>
    </WorkForm>
  );
}
