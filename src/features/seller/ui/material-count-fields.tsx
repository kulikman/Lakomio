"use client";

import { useState } from "react";
import { countDifference, materialQuantity, type MaterialUnit } from "../lib/material-count";
import { quantityText, units } from "../lib/purchase";
import { WorkForm } from "./work-form";
import { field, primary } from "./work-styles";

function CountFields({ before100, unit }: { before100: string; unit: MaterialUnit }) {
  const [counted, setCounted] = useState("");
  const difference = countDifference(before100, counted, unit);
  return (
    <div className="space-y-2">
      <p className="text-sm">
        По учёту {quantityText(before100)} {units[unit]}
      </p>
      <label className="block">
        Фактически на полке, {units[unit]}
        <input
          name="counted"
          className={field}
          inputMode={unit === "pc" ? "numeric" : "decimal"}
          required
          value={counted}
          onChange={(e) => setCounted(e.target.value)}
        />
      </label>
      <p className="text-sm">
        Посчитайте весь запас, включая отложенное для заказов. Если позиция закончилась, введите 0.
      </p>
      <p aria-live="polite" className="font-bold">
        {difference ?? (counted ? "Проверьте количество и единицу измерения." : "")}
      </p>
    </div>
  );
}

export function ConsumptionFields({
  name,
  kind,
  unit,
  need100,
}: {
  name: string;
  kind: "ingredient" | "packaging";
  unit: MaterialUnit;
  need100: string;
}) {
  const [used, setUsed] = useState(quantityText(need100).replace(/\s/g, ""));
  const [loss, setLoss] = useState("0");
  const used100 = materialQuantity(used, unit);
  const loss100 = materialQuantity(loss, unit);
  const total =
    used100 !== null && loss100 !== null
      ? quantityText(String(BigInt(used100) + BigInt(loss100)))
      : null;
  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-bold wrap-anywhere">
        {name} · {units[unit]}
      </legend>
      <p className="text-sm">
        По рецепту {quantityText(need100)} {units[unit]}
      </p>
      <input type="hidden" name="materialName" value={name} />
      <input type="hidden" name="materialKind" value={kind} />
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          На изделие, {units[unit]}
          <input
            name="used"
            className={field}
            inputMode={unit === "pc" ? "numeric" : "decimal"}
            required
            value={used}
            onChange={(e) => setUsed(e.target.value)}
          />
        </label>
        <label>
          Потери, {units[unit]}
          <input
            name="loss"
            className={field}
            inputMode={unit === "pc" ? "numeric" : "decimal"}
            required
            value={loss}
            onChange={(e) => setLoss(e.target.value)}
          />
        </label>
      </div>
      <p className="text-sm" aria-live="polite">
        {total === null
          ? "Проверьте количество и потери."
          : `Всего к списанию ${total} ${units[unit]}`}
      </p>
    </fieldset>
  );
}

export function StocktakeForm({
  position,
}: {
  position?: {
    kind: "ingredient" | "packaging";
    name: string;
    base_unit: MaterialUnit;
    quantity100: string;
  };
}) {
  const [kind, setKind] = useState(position?.kind ?? "ingredient");
  const [unit, setUnit] = useState<MaterialUnit>(position?.base_unit ?? "g");
  return (
    <WorkForm clearErrorOnEdit className="space-y-3">
      <div className="grid gap-3">
        <input type="hidden" name="op" value="stocktake" />
        {position ? (
          <>
            <input type="hidden" name="kind" value={position.kind} />
            <input type="hidden" name="name" value={position.name} />
            <input type="hidden" name="unit" value={position.base_unit} />
            <input type="hidden" name="before" value={position.quantity100} />
          </>
        ) : (
          <>
            <label>
              Категория позиции
              <select
                className={field}
                name="kind"
                value={kind}
                onChange={(e) => {
                  const k = e.target.value === "packaging" ? "packaging" : "ingredient";
                  setKind(k);
                  setUnit(k === "packaging" ? "pc" : "g");
                }}
              >
                <option value="ingredient">Ингредиент</option>
                <option value="packaging">Упаковка</option>
              </select>
            </label>
            <label>
              Название позиции
              <input name="name" className={field} required maxLength={100} />
            </label>
            <label>
              Единица остатка
              <select
                name="unit"
                className={field}
                value={unit}
                onChange={(e) => setUnit(e.target.value as MaterialUnit)}
              >
                {(kind === "packaging" ? (["pc"] as const) : (["g", "ml", "pc"] as const)).map(
                  (u) => (
                    <option key={u} value={u}>
                      {units[u]}
                    </option>
                  )
                )}
              </select>
            </label>
          </>
        )}
        <CountFields key={unit} before100={position?.quantity100 ?? "0"} unit={unit} />
        <label>
          Причина пересчёта
          <input
            name="reason"
            className={field}
            required
            maxLength={300}
            defaultValue={position ? "Плановая инвентаризация" : "Начальный остаток"}
          />
        </label>
        <button className={primary}>Сохранить пересчёт</button>
      </div>
    </WorkForm>
  );
}
