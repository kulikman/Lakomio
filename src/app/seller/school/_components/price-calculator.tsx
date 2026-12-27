"use client";

import { useState } from "react";
import { formatKopecks } from "@/domain/catalog/money";

const fields = [
  { key: "price", label: "Цена для покупателя, ₽" },
  { key: "cost", label: "Расходы на один заказ, ₽" },
  { key: "hours", label: "Время работы, часы" },
  { key: "hourly", label: "Оплата своего часа, ₽" },
] as const;

function hundredths(value: string) {
  const match = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  return match ? Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
}

function rubles(amountKopecks: number) {
  return (
    (amountKopecks < 0 ? "−" : "") +
    formatKopecks({ amountKopecks: Math.abs(amountKopecks), currency: "RUB" })
  );
}

export function PriceCalculator() {
  const [values, setValues] = useState({ price: "3000", cost: "1200", hours: "3", hourly: "400" });
  const [rate, setRate] = useState(4);
  const price = hundredths(values.price);
  const cost = hundredths(values.cost);
  const hours = hundredths(values.hours);
  const hourly = hundredths(values.hourly);
  const labour = Math.floor(hours / 100) * hourly + Math.round(((hours % 100) * hourly) / 100);
  const tax = Math.round((price * rate) / 100);
  const remainder = price - cost - labour - tax;
  const inputStyle =
    "mt-1 block w-full min-h-11 rounded-xl border border-input bg-background px-3 text-base";
  return (
    <section
      aria-labelledby="calc-title"
      className="bg-card border-border space-y-4 rounded-2xl border p-5 sm:p-7"
    >
      <h2 id="calc-title" className="text-xl font-bold">
        Калькулятор цены на НПД
      </h2>
      <p className="text-muted-foreground text-sm">
        В полях уже стоит пример для медовика. Замените цифры своими. Налог рассчитан по базовой
        ставке до вычета.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(({ key, label }) => (
          <label key={key} className="text-sm font-semibold">
            {label}
            <input
              className={inputStyle}
              value={values[key]}
              inputMode="decimal"
              maxLength={10}
              aria-invalid={!Number.isFinite(hundredths(values[key]))}
              onChange={(event) => setValues({ ...values, [key]: event.target.value })}
            />
          </label>
        ))}
        <label className="text-sm font-semibold">
          Кто покупает
          <select
            className={inputStyle}
            value={rate}
            onChange={(event) => setRate(Number(event.target.value))}
          >
            <option value="4">Частный покупатель · 4%</option>
            <option value="6">Организация или ИП · 6%</option>
          </select>
        </label>
      </div>
      <div aria-live="polite" aria-atomic="true" className="bg-muted rounded-xl p-4">
        {Number.isFinite(remainder) ? (
          <dl className="grid gap-2 text-sm">
            {[
              ["Оплата вашего времени", rubles(labour)],
              ["Налог с продажи", rubles(tax)],
              ["Остаток после расходов, труда и налога", rubles(remainder)],
              [
                "Минимальная цена в целых рублях",
                rubles(Math.ceil((cost + labour) / (100 - rate)) * 100),
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-3">
                <dt>{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>
            Заполните все поля числами от 0 до 999 999,99 с точностью до двух знаков после запятой.
          </p>
        )}
      </div>
    </section>
  );
}
