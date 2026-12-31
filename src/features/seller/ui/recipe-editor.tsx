"use client";
import { useState } from "react";
import { formatKopecks } from "@/domain/catalog/money";
import { Composition } from "@/components/composition";
import {
  blankLine,
  recipeSchema,
  summarizeRecipe,
  nutrientKeys,
  nutrientNames,
  type Recipe,
} from "../lib/recipe";
import { field, primary, quiet, panel } from "./work-styles";
import { PackagingFields } from "./packaging-fields";
import { WorkForm } from "./work-form";

type Props = {
  item: string;
  title: string;
  initial: Recipe;
  editable: boolean;
  approved: boolean;
  weight: number | null;
};
function nutritionInputs(values: Recipe["manual"], update: (value: Recipe["manual"]) => void) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {nutrientKeys.map((k) => (
        <label key={k}>
          {nutrientNames[k]}
          <input
            inputMode="decimal"
            className={field}
            value={values[k]}
            onChange={(e) => update({ ...values, [k]: e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

const rubles = (value: number | null) =>
  value === null ? "Не рассчитана" : formatKopecks({ amountKopecks: value, currency: "RUB" });
export function RecipeEditor({ item, title, initial, editable, approved, weight }: Props) {
  const [draft, setDraft] = useState(initial);
  const [confirmed, confirm] = useState(approved);
  const parsed = recipeSchema.safeParse(draft);
  const summary = parsed.success ? summarizeRecipe(parsed.data) : null;
  const changed = !parsed.success || JSON.stringify(initial) !== JSON.stringify(parsed.data);
  function edit(patch: Partial<Recipe>) {
    setDraft({ ...draft, ...patch });
    confirm(false);
  }
  function editLine(index: number, patch: Partial<Recipe["lines"][number]>) {
    edit({ lines: draft.lines.map((line, i) => (i === index ? { ...line, ...patch } : line)) });
  }
  return (
    <WorkForm>
      <input type="hidden" name="op" value="recipe" />
      <input type="hidden" name="id" value={item} />
      <input type="hidden" name="payload" value={JSON.stringify(draft)} />
      <div className="space-y-5 text-sm" id="recipe-editor">
        <h2 className="text-2xl font-extrabold wrap-anywhere">{title}</h2>
        {!editable && <p>Для изменений верните изделие в черновики.</p>}
        <fieldset disabled={!editable} className="min-w-0 space-y-4">
          <div className={panel}>
            <h3 className="text-lg font-extrabold">Закрытая рецептура</h3>
            <p className="my-3 leading-6">
              Количество, закупочные цены и способ приготовления видны только вам. Для расчёта
              укажите вес готовой партии и данные ингредиентов. Цены вводите в рублях за килограмм.
            </p>
            {draft.lines.map((line, i) => (
              <div key={i} className="bg-muted mb-4 space-y-3 rounded-2xl p-4">
                <div className="flex items-center justify-between">
                  <strong>Ингредиент {i + 1}</strong>
                  <button
                    type="button"
                    className="text-destructive underline"
                    onClick={() => edit({ lines: draft.lines.filter((_, idx) => idx !== i) })}
                  >
                    Убрать
                  </button>
                </div>
                <label className="block">
                  Название
                  <input
                    value={line.name}
                    required
                    maxLength={100}
                    className={field}
                    onChange={(e) => editLine(i, { name: e.target.value })}
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label>
                    Масса, г
                    <input
                      value={line.grams}
                      required
                      inputMode="decimal"
                      className={field}
                      onChange={(e) => editLine(i, { grams: e.target.value })}
                    />
                  </label>
                  <label>
                    Цена, ₽/кг
                    <input
                      value={line.rubKg}
                      inputMode="decimal"
                      className={field}
                      onChange={(e) => editLine(i, { rubKg: e.target.value })}
                    />
                  </label>
                </div>
                <label className="block">
                  Аллергены ингредиента
                  <input
                    value={line.allergens}
                    maxLength={120}
                    className={field}
                    onChange={(e) => editLine(i, { allergens: e.target.value })}
                  />
                </label>
                <details>
                  <summary className="mb-2 cursor-pointer font-bold">
                    КБЖУ ингредиента на 100 г
                  </summary>
                  {nutritionInputs(line, (patch) => editLine(i, patch))}
                </details>
              </div>
            ))}
            <button
              className={quiet}
              type="button"
              disabled={draft.lines.length >= 50}
              onClick={() => edit({ lines: [...draft.lines, { ...blankLine }] })}
            >
              ＋ Добавить ингредиент
            </button>
            {!!draft.lines.length && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label>
                  Выход готовой партии, г
                  <input
                    className={field}
                    value={draft.yieldGrams}
                    required
                    inputMode="decimal"
                    onChange={(e) => edit({ yieldGrams: e.target.value })}
                  />
                </label>
                <label>
                  Прочие затраты на партию, ₽
                  <input
                    className={field}
                    value={draft.extra}
                    inputMode="decimal"
                    placeholder="0"
                    onChange={(e) => edit({ extra: e.target.value })}
                  />
                </label>
              </div>
            )}
            <label className="mt-4 block">
              Способ приготовления
              <textarea
                className={field}
                value={draft.method}
                maxLength={5000}
                onChange={(e) => edit({ method: e.target.value })}
              />
            </label>
            {summary && draft.lines.length > 0 && (
              <div className="bg-foreground text-background mt-4 rounded-xl p-4">
                <p>
                  Себестоимость партии · <strong>{rubles(summary.cost)}</strong>
                </p>
                <p>
                  На 100 г · <strong>{rubles(summary.cost100)}</strong>
                </p>
                {summary.cost === null && <p>Укажите закупочную цену каждого ингредиента.</p>}
              </div>
            )}
          </div>
          <PackagingFields
            title="Упаковка на партию, шт."
            rows={draft.packagingLines ?? []}
            onChange={(packagingLines) => edit({ packagingLines })}
          >
            <p>
              Укажите, сколько коробок и подложек требуется на указанный выше выход. В заказе
              Lakomio подставит эти позиции, и вы сможете их поправить. Используйте названия из
              закупок.
            </p>
          </PackagingFields>
          <div className={panel + " space-y-4"}>
            <h3 className="text-lg font-extrabold">Сведения для покупателя</h3>
            <label className="block">
              Состав
              <textarea
                className={field}
                value={draft.composition}
                placeholder="Если оставить пустым, используем названия ингредиентов по убыванию массы."
                maxLength={5000}
                onChange={(e) => edit({ composition: e.target.value })}
              />
            </label>
            <label className="block">
              Дополнительные аллергены через запятую
              <input
                className={field}
                value={draft.allergens}
                maxLength={2000}
                onChange={(e) => edit({ allergens: e.target.value })}
              />
            </label>
            <details>
              <summary className="cursor-pointer font-bold">
                Ввести КБЖУ готового изделия вручную
              </summary>
              <p className="my-3">
                Заполните все четыре поля на 100 г или оставьте их пустыми для расчёта из
                ингредиентов.
              </p>
              {nutritionInputs(draft.manual, (manual) => edit({ manual }))}
            </details>
          </div>
        </fieldset>
        {summary ? (
          <div className={panel}>
            <h3 className="font-bold">
              {approved && !changed ? "Подтверждённая этикетка" : "Предпросмотр этикетки"}
            </h3>
            <div
              id={approved && !changed ? "product-label" : undefined}
              className="border-foreground/30 mt-3 border border-dashed p-4"
            >
              <strong className="text-lg wrap-anywhere">{title}</strong>
              {weight && <p>Масса · {weight} г</p>}
              <Composition label={summary.label} />
            </div>
            {!summary.label.nutrition && (
              <p className="mt-2 text-xs">
                КБЖУ не указаны. Для расчёта нужны все четыре значения каждого ингредиента.
              </p>
            )}
            {approved && !changed && (
              <button type="button" className={quiet + " mt-3"} onClick={() => window.print()}>
                Печать этикетки
              </button>
            )}
          </div>
        ) : (
          <p role="status">
            Введите состав или заполните ингредиенты и выход. Для чисел используйте до двух знаков
            после запятой.
          </p>
        )}
        {editable && (
          <>
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                className="size-5 shrink-0"
                name="confirmed"
                checked={confirmed}
                onChange={(e) => confirm(e.target.checked)}
              />
              Я проверил состав, аллергены и пищевую ценность. Показывать этикетку после публикации
              изделия.
            </label>
            <button className={primary} disabled={!summary}>
              Сохранить рецептуру
            </button>
          </>
        )}
      </div>
    </WorkForm>
  );
}
