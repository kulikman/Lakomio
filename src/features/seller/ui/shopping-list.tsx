"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { ShoppingPlan } from "@/types/database";
import { hundredths } from "../lib/practice-pricing";
import { packSchedule, shoppingAdvance, shoppingDay } from "../lib/shopping-list";
import { quantityText, units } from "../lib/purchase";
import { PurchaseForm } from "./purchase-form";
import { field, panel, quiet } from "./work-styles";

type Estimate = { size?: string; price?: string };
const displayDay = (day: string) => day.split("-").reverse().join(".");
const money = (amount: bigint) => quantityText(String(amount)) + " ₽";

export function ShoppingList({
  plan,
  today,
  period,
}: {
  plan: ShoppingPlan;
  today: string;
  period: { from: string; to: string };
}) {
  const [estimates, setEstimates] = useState<Record<string, Estimate>>({});
  const advance = shoppingAdvance(useSearchParams().get("advance"));
  const orders = new Map(plan.orders.map((order) => [order.id, order]));
  const missing = plan.orders.filter((order) => order.missing);
  const unknownPackaging = plan.orders.filter((order) => order.packaging_unknown);
  const items = plan.materials.map((material) => {
    const { pack, unit } = material;
    const key = JSON.stringify([material.kind, material.name, unit]);
    const override = estimates[key] ?? {};
    const historicalSize = pack ? pack.pack_size100 * (pack.pack_unit === "kg" ? 1000 : 1) : null;
    const size = override.size === undefined ? historicalSize : hundredths(override.size);
    const validSize =
      size !== null && Number.isSafeInteger(size) && size > 0 && (unit !== "pc" || size % 100 === 0)
        ? size
        : null;
    const historicalPrice =
      pack && historicalSize === validSize
        ? { amount: pack.amount_kopecks, packs: pack.packs }
        : null;
    const manualPrice = hundredths(override.price ?? "");
    const price =
      override.price === undefined
        ? historicalPrice
        : Number.isSafeInteger(manualPrice) && manualPrice >= 0
          ? { amount: manualPrice, packs: 1 }
          : null;
    const schedule = packSchedule(
      material.days.map((d) => d.short100),
      validSize,
      price
    );
    return { material, key, override, validSize, price, schedule };
  });
  let known = BigInt(0);
  let unknown = 0;
  for (const { schedule } of items) {
    if (schedule.some((row) => row.cost === null)) unknown++;
    for (const row of schedule) known += row.cost ?? BigInt(0);
  }
  const linkOrder = (id: string) => {
    const order = orders.get(id)!;
    return (
      <Link
        key={id}
        className="block py-1 wrap-anywhere underline"
        href={{ query: { tab: "orders", order: id } }}
      >
        {order.label}
      </Link>
    );
  };
  return (
    <div className="space-y-4">
      {!plan.orders.length ? (
        <p className={panel}>
          За выбранные даты нет заказов, для которых нужно планировать закупку.
        </p>
      ) : (
        <>
          <div className={panel + " space-y-1"} aria-live="polite">
            <label className="block">
              Когда купить
              <select
                className={field}
                value={advance}
                onChange={(e) => {
                  const url = new URL(window.location.href);
                  if (e.target.value === "0") url.searchParams.delete("advance");
                  else url.searchParams.set("advance", e.target.value);
                  window.history.replaceState(null, "", url);
                }}
              >
                <option value="0">К дате выдачи</option>
                <option value="1">За день до выдачи</option>
                <option value="2">За 2 дня до выдачи</option>
                <option value="3">За 3 дня до выдачи</option>
                <option value="7">За неделю до выдачи</option>
              </select>
            </label>
            <p>Заказов в периоде: {plan.orders.length}</p>
            <p className="font-bold">
              {unknown || missing.length || unknownPackaging.length
                ? "Известная часть бюджета"
                : "Ориентир на закупку"}{" "}
              · {money(known)}
            </p>
            {unknown > 0 && <p>Без оценки стоимости: {unknown} поз.</p>}
            {missing.length > 0 && <p>В сумму не вошли заказы без расчёта.</p>}
            {unknownPackaging.length > 0 && (
              <div>
                Проверьте упаковку для этих заказов. В расчёте есть цена, но количество не указано.
                {unknownPackaging.map((o) => linkOrder(o.id))}
              </div>
            )}
          </div>
          {missing.length > 0 && (
            <section className={panel}>
              <h3 className="font-bold">Нужен расчёт заказа</h3>
              {missing.map((o) => (
                <div key={o.id}>
                  {displayDay(o.day)} · {linkOrder(o.id)}
                </div>
              ))}
            </section>
          )}
        </>
      )}
      {items.map(({ material, key, override, validSize, price, schedule }) => {
        const { name, unit, pack, days } = material;
        const label = units[unit];
        const setEstimate = (change: Estimate) =>
          setEstimates((prev) => ({ ...prev, [key]: { ...prev[key], ...change } }));
        const sizeText = validSize === null ? "" : quantityText(validSize).replace(/\s/g, "");
        const useOriginal = pack && override.size === undefined;
        return (
          <article key={key} className={panel + " min-w-0 space-y-3 wrap-anywhere"}>
            <h3 className="text-xl font-bold">{name}</h3>
            <p>
              {material.kind === "packaging" ? "Упаковка" : "Ингредиент"} ·{" "}
              {material.stock100 === null
                ? "Остаток неизвестен — проверьте запас"
                : `На складе ${quantityText(material.stock100)} ${label}`}
            </p>
            {validSize !== null && (
              <p>
                Фасовка {quantityText(validSize)} {label}
                {price && (
                  <>
                    {" "}
                    · примерно{" "}
                    {money(
                      (BigInt(price.amount) + BigInt(Math.floor(price.packs / 2))) /
                        BigInt(price.packs)
                    )}{" "}
                    за пачку
                  </>
                )}
              </p>
            )}
            {pack && override.size === undefined && override.price === undefined && (
              <Link
                className="underline"
                href={{ query: { tab: "materials", receipt: pack.receipt_id } }}
              >
                По покупке от {displayDay(pack.bought_on)}
              </Link>
            )}
            <details>
              <summary className="cursor-pointer py-2 font-semibold">
                {pack ? "Уточнить фасовку и цену" : "Указать фасовку и цену"}
              </summary>
              <div className="space-y-2">
                <label className="block">
                  В пачке, {label}
                  <input
                    className={field}
                    inputMode={unit === "pc" ? "numeric" : "decimal"}
                    value={override.size ?? sizeText}
                    onChange={(e) => setEstimate({ size: e.target.value })}
                  />
                </label>
                <label className="block">
                  Цена пачки, ₽
                  <input
                    className={field}
                    inputMode="decimal"
                    value={override.price ?? ""}
                    placeholder={
                      price ? quantityText(Math.round(price.amount / price.packs)) : "Неизвестна"
                    }
                    onChange={(e) => setEstimate({ price: e.target.value })}
                  />
                </label>
                <p className="text-sm">
                  Это оценка для открытого списка. Склад изменится после приёмки.
                </p>
                {(override.size !== undefined || override.price !== undefined) && (
                  <button
                    type="button"
                    className={quiet}
                    onClick={() => setEstimates((prev) => ({ ...prev, [key]: {} }))}
                  >
                    Сбросить оценку
                  </button>
                )}
              </div>
            </details>
            <ul className="space-y-3">
              {days.map((d, i) => {
                const step = schedule[i]!;
                const delta = BigInt(d.short100) - BigInt(days[i - 1]?.short100 ?? "0");
                return (
                  <li key={d.day} className="bg-muted space-y-1 rounded-xl p-3">
                    <p className="font-bold">Купить к {displayDay(shoppingDay(d.day, -advance))}</p>
                    <p>
                      По рецептам {quantityText(d.need100)} {label} · в резерве заказов{" "}
                      {quantityText(d.held100)} {label}
                    </p>
                    {BigInt(d.other100) > 0 && (
                      <p className="text-sm">
                        Для других заказов к этой дате учтено ещё {quantityText(d.other100)} {label}
                        .
                      </p>
                    )}
                    <p>
                      {step.packs === null
                        ? `Нужно ещё ${quantityText(String(delta))} ${label}. Укажите фасовку.`
                        : step.packs === BigInt(0)
                          ? "Дополнительно покупать не нужно"
                          : `Купить пачек: ${step.packs.toLocaleString("ru-RU")} · ${step.cost === null ? "цена неизвестна" : money(step.cost)}`}
                    </p>
                    <details>
                      <summary className="cursor-pointer py-1 underline">
                        Для каких заказов?
                      </summary>
                      {d.orders.map(linkOrder)}
                    </details>
                  </li>
                );
              })}
            </ul>
            <details key={pack?.receipt_id ?? "initial"}>
              <summary className="cursor-pointer py-2 font-bold">Принять покупку</summary>
              <PurchaseForm
                today={today}
                period={{ ...period, advance }}
                template={{
                  kind: material.kind,
                  name,
                  supplier: pack?.supplier ?? "",
                  pack_unit: useOriginal ? pack.pack_unit : unit,
                  pack_size100: useOriginal ? pack.pack_size100 : validSize,
                }}
              />
            </details>
          </article>
        );
      })}
    </div>
  );
}
