"use client";

import { useId, useState } from "react";
import {
  discountedPrice,
  hundredths,
  maximumDiscount,
  minimumPrice,
  rubles,
} from "../lib/practice-pricing";

const fields = [
  { key: "price", label: "Цена для покупателя, ₽" },
  { key: "cost", label: "Расходы на один заказ, ₽" },
  { key: "hours", label: "Время работы, часы" },
  { key: "hourly", label: "Оплата своего часа, ₽" },
] as const;

export function PriceCalculator({
  practice = false,
  recipeCost,
  itemPrice,
}: {
  practice?: boolean;
  recipeCost?: number | null;
  itemPrice?: number;
}) {
  const own = recipeCost !== undefined;
  const titleId = useId();
  const [values, setValues] = useState({
    price:
      itemPrice === undefined ? (own ? "" : "3000") : String(itemPrice / 100).replace(".", ","),
    cost: own ? "0" : "1200",
    hours: own ? "" : "3",
    hourly: own ? "" : "400",
  });
  const [discount, setDiscount] = useState("10");
  const [rate, setRate] = useState(4);
  function parseField(key: keyof typeof values) {
    const value = hundredths(values[key]);
    return value <= (key === "price" ? 1000000000 : 99999999) ? value : NaN;
  }
  const price = parseField("price");
  const cost = parseField("cost") + (recipeCost === null ? NaN : (recipeCost ?? 0));
  const hours = parseField("hours");
  const hourly = parseField("hourly");
  const labour = Math.floor(hours / 100) * hourly + Math.round(((hours % 100) * hourly) / 100);
  const tax = Math.round((price * rate) / 100);
  const remainder = price - cost - labour - tax;
  const minimum = minimumPrice(cost + labour, rate);
  const limit = maximumDiscount(price, minimum);
  const maxPercent = limit === null ? "" : String(limit / 100).replace(".", ",");
  const reduced = discountedPrice(price, hundredths(discount), minimum);
  const afterDiscount =
    reduced === null ? NaN : reduced - Math.round((reduced * rate) / 100) - cost - labour;
  const ready = Number.isSafeInteger(remainder) && Number.isSafeInteger(minimum);
  const inputStyle =
    "mt-1 block w-full min-h-11 rounded-xl border border-input bg-background px-3 text-base";
  return (
    <section
      aria-labelledby={titleId}
      className="bg-card border-border space-y-4 rounded-2xl border p-5 sm:p-7"
    >
      <h2 id={titleId} className="text-xl font-bold">
        Калькулятор цены на НПД
      </h2>
      <p className="text-muted-foreground text-sm">
        {own
          ? "Укажите время работы и сколько хотите получать за час. Дополнительно внесите только расходы, которые ещё не учтены в рецепте."
          : "В полях уже стоит пример для медовика. Замените цифры своими."}{" "}
        Налог рассчитан по базовой ставке до вычета.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map(({ key, label }) => (
          <label key={key} className="text-sm font-semibold">
            {own && key === "cost" ? "Дополнительно на одно изделие, ₽" : label}
            <input
              className={inputStyle}
              value={values[key]}
              inputMode="decimal"
              maxLength={10}
              aria-invalid={!Number.isFinite(parseField(key))}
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
        {ready ? (
          <dl className="grid gap-2 text-sm">
            {[
              ["Оплата вашего времени", rubles(labour)],
              ["Налог с продажи", rubles(tax)],
              ["Остаток после расходов, труда и налога", rubles(remainder)],
              ["Минимальная цена с учётом налога", rubles(minimum)],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-wrap justify-between gap-x-3">
                <dt>{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>
            Для расчёта нужны цена, расходы, время и ставка за час. Используйте положительные числа
            или ноль, до двух знаков после запятой.
          </p>
        )}
      </div>
      {practice && (
        <fieldset className="border-border space-y-2 border-t pt-4">
          <legend className="font-bold">Проверить скидку</legend>
          {ready && (
            <p className="text-sm">
              Цена после скидки должна покрывать расходы и оплату вашего времени после налога.
              Минимум — {rubles(minimum)}.
            </p>
          )}
          <label className="block text-sm">
            Скидка покупателю, %
            <input
              className={inputStyle}
              value={limit ? discount : ready ? "0" : ""}
              disabled={!limit}
              aria-invalid={Boolean(limit) && reduced === null}
              aria-describedby={titleId + "-discount"}
              inputMode="decimal"
              maxLength={6}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </label>
          <div id={titleId + "-discount"} aria-live="polite" className="text-sm leading-6">
            {!ready ? (
              <p>Заполните данные для расчёта предельной скидки.</p>
            ) : limit === null ? (
              <p>
                Исходная цена ниже минимума. Поднимите её хотя бы до {rubles(minimum)}, чтобы
                покрыть расходы и труд.
              </p>
            ) : limit === 0 ? (
              <p>При этой цене скидка недоступна.</p>
            ) : reduced === null ? (
              <p>Скидка не применена. Введите от 0 до {maxPercent}%.</p>
            ) : (
              <>
                <p>Максимальная скидка — {maxPercent}%.</p>
                <p>Цена со скидкой — {rubles(reduced)}.</p>
                <p>
                  Остаток без скидки — {rubles(remainder)}. Со скидкой — {rubles(afterDiscount)}.
                </p>
              </>
            )}
          </div>
        </fieldset>
      )}
    </section>
  );
}
