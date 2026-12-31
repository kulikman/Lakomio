"use client";
import { useState } from "react";
import type { PurchaseRevision } from "@/types/database";
import { hundredths, rubles } from "../lib/practice-pricing";
import { purchaseQuote, units, priceUnit, quantityText, type PackUnit } from "../lib/purchase";
import { WorkForm } from "./work-form";
import { field, primary } from "./work-styles";

type Template = Pick<PurchaseRevision, "kind" | "name" | "pack_unit" | "supplier"> & {
  pack_size100: number | null;
};

export function PurchaseForm({
  today,
  old,
  template = old,
  period,
}: {
  today: string;
  old?: PurchaseRevision;
  template?: Template;
  period?: { from: string; to: string; advance: number };
}) {
  const [kind, setKind] = useState<PurchaseRevision["kind"]>(template?.kind ?? "ingredient");
  const [unit, setUnit] = useState<PackUnit>(template?.pack_unit ?? "g");
  const [packs, setPacks] = useState(String(old?.packs ?? 1));
  const [size, setSize] = useState(
    template?.pack_size100 ? String(template.pack_size100 / 100) : ""
  );
  const [total, setTotal] = useState(old ? String(old.amount_kopecks / 100) : "");
  const preview = purchaseQuote(packs, size, unit, total);
  return (
    <WorkForm>
      <div className="grid gap-4">
        <input type="hidden" name="op" value="purchase" />
        <input type="hidden" name="version" value={old?.version ?? 0} />
        {old && <input type="hidden" name="receipt" value={old.receipt_id} />}
        {period && template ? (
          <>
            <input type="hidden" name="kind" value={template.kind} />
            <input type="hidden" name="name" value={template.name} />
            <input type="hidden" name="planFrom" value={period.from} />
            <input type="hidden" name="planTo" value={period.to} />
            <input type="hidden" name="advance" value={period.advance} />
            <p>Укажите полученное количество и фактическую сумму покупки.</p>
          </>
        ) : (
          <>
            <label>
              Что купили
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
              <input
                className={field}
                name="name"
                defaultValue={template?.name}
                required
                maxLength={100}
                placeholder={
                  kind === "packaging"
                    ? "Например, коробка 20 × 20 см"
                    : "Например, сливочное масло"
                }
              />
            </label>
          </>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <label>
            Количество пачек
            <input
              name="packs"
              inputMode="numeric"
              className={field}
              value={packs}
              onChange={(e) => setPacks(e.target.value)}
              required
            />
          </label>
          <label>
            В одной пачке
            <input
              name="size"
              inputMode="decimal"
              className={field}
              value={size}
              onChange={(e) => setSize(e.target.value)}
              required
            />
          </label>
          <label>
            Единица фасовки
            <select
              name="unit"
              className={field}
              value={unit}
              onChange={(e) => setUnit(e.target.value as PackUnit)}
            >
              {Object.entries(units)
                .filter(([u]) =>
                  period
                    ? template?.pack_unit === "pc"
                      ? u === "pc"
                      : u === "g" || u === "kg"
                    : kind !== "packaging" || u === "pc"
                )
                .map(([u, label]) => (
                  <option key={u} value={u}>
                    {label}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <p className="text-muted-foreground text-sm">
          {kind === "packaging"
            ? "В одной связке 50 коробок? Укажите 1 пачку по 50 штук."
            : "Для покупки на развес укажите 1 пачку и вес всей покупки."}
        </p>
        <label>
          Сумма за всю позицию, ₽
          <input
            className={field}
            name="total"
            inputMode="decimal"
            required
            value={total}
            onChange={(e) => setTotal(e.target.value)}
          />
        </label>
        {hundredths(total) === 0 && (
          <label>
            <input type="checkbox" name="free" required /> Получено бесплатно
          </label>
        )}
        <div className="bg-muted rounded-xl p-3" aria-live="polite">
          {preview ? (
            <p>
              Получено {quantityText(preview.quantity100)} {units[preview.unit]} ·{" "}
              {rubles(preview.price)} за {priceUnit[preview.unit]}
            </p>
          ) : (
            <p>Введите количество, фасовку и сумму для расчёта цены за единицу.</p>
          )}
        </div>
        <label>
          Дата покупки
          <input
            className={field}
            type="date"
            name="date"
            required
            max={today}
            defaultValue={old?.bought_on ?? today}
          />
        </label>
        <label>
          Поставщик (необязательно)
          <input
            className={field}
            name="supplier"
            defaultValue={template?.supplier}
            maxLength={120}
            placeholder="Магазин или оптовый поставщик"
          />
        </label>
        {old && (
          <label>
            Причина исправления
            <input
              className={field}
              name="reason"
              minLength={3}
              maxLength={300}
              required
              placeholder="Например, в пачке оказалось 40 коробок"
            />
          </label>
        )}
        {!old && <input type="hidden" name="reason" value="" />}
        <button className={primary} disabled={!preview}>
          {old ? "Сохранить исправление" : period ? "Записать полученное" : "Записать покупку"}
        </button>
      </div>
    </WorkForm>
  );
}
