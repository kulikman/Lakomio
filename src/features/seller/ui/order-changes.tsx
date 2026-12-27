"use client";

import { z } from "zod";
import { Button } from "@/components/ui/button";
import { publicDraft, usePracticeDraft } from "../lib/practice-draft";
import { paymentBalance, rubles } from "../lib/practice-pricing";

const draftSchema = z.object({
  scenario: z.enum(["payment", "change", "partial"]),
  newPrice: z.enum(["250000", "350000", "80000"]),
  stage: z.enum(["start", "returned", "cancelled", "corrected", "paid"]),
  answer: z.enum(["", "100000", "150000", "200000", "250000", "300000"]),
  hint: z.string().max(300),
});

export function OrderChanges() {
  const {
    value: draft,
    setValue: setDraft,
    problem,
  } = usePracticeDraft(publicDraft + "changes", draftSchema, {
    scenario: "payment",
    newPrice: "250000",
    stage: "start",
    answer: "",
    hint: "",
  });
  const { scenario, newPrice, stage, answer, hint } = draft;
  const price = scenario === "partial" ? 270000 : scenario === "change" ? Number(newPrice) : 300000;
  const refund = scenario === "partial" ? 30000 : Math.max(0, 100000 - price);
  const returned = refund && stage !== "start" ? refund : 0;
  const before = paymentBalance(price, 100000, returned)!;
  const balance = paymentBalance(price, 100000 + (stage === "paid" ? before.toPay : 0), returned)!;
  const canPay = refund === 0 || stage === "corrected";
  const change = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });
  return (
    <section
      aria-labelledby="order-changes"
      className="border-border space-y-3 rounded-xl border p-4"
    >
      <h3 id="order-changes" className="text-xl font-bold">
        После аванса
      </h3>
      <label className="block text-sm font-bold">
        Что произошло с заказом?
        <select
          className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
          value={scenario}
          onChange={(event) =>
            change({
              scenario: event.target.value as typeof scenario,
              stage: "start",
              answer: "",
              hint: "",
            })
          }
        >
          <option value="payment">Клиент доплачивает при выдаче</option>
          <option value="change">Клиент изменил заказ после аванса</option>
          <option value="partial">Вернули часть аванса за декор</option>
        </select>
      </label>
      {scenario === "change" && (
        <>
          <label className="block text-sm font-bold">
            Новая цена, согласованная с клиентом
            <select
              className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
              value={newPrice}
              onChange={(event) =>
                change({
                  newPrice: event.target.value as typeof newPrice,
                  stage: "start",
                  answer: "",
                  hint: "",
                })
              }
            >
              <option value="250000">2 500 ₽ — торт меньше</option>
              <option value="350000">3 500 ₽ — добавили декор</option>
              <option value="80000">800 ₽ — небольшой набор десертов</option>
            </select>
          </label>
          <p className="text-sm">
            Сначала согласуйте новый вес, состав, декор, цену и дату. Аванс 1 000 ₽ уже получен.
            Само изменение заказа не создаёт новый доход. Чек нужен на новое поступление, а возврат
            оформляют после перевода денег клиенту.
          </p>
        </>
      )}
      {scenario === "partial" && (
        <p className="text-sm">
          Клиент отказался от части декора. Согласовали цену 2 700 ₽ и возврат 300 ₽ из аванса 1 000
          ₽. После возврата у вас останется 700 ₽, доплата составит 2 000 ₽.
        </p>
      )}
      <dl
        className="bg-muted space-y-1 rounded-xl p-3 text-sm"
        aria-label="Учебные расчёты по заказу"
      >
        {[
          ["Согласованная цена", price],
          ["У вас после возвратов", balance.received],
          ["Осталось доплатить", balance.toPay],
          ["Нужно вернуть клиенту", balance.toReturn],
        ].map(([label, amount]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3">
            <dt>{label}</dt>
            <dd className="font-bold">{rubles(Number(amount))}</dd>
          </div>
        ))}
      </dl>
      {refund > 0 && stage === "start" && (
        <Button type="button" onClick={() => change({ stage: "returned" })}>
          Подтвердить учебный возврат {rubles(refund)}
        </Button>
      )}
      {stage === "returned" && (
        <div className="space-y-2">
          <p>
            Учебные {rubles(refund)} вернули клиенту. Теперь скорректируйте чек на аванс. Найдите
            чек от 8 июня на 1 000 ₽ и укажите причину возврата.
          </p>
          <Button type="button" onClick={() => change({ stage: "cancelled" })}>
            Аннулировать исходный учебный чек
          </Button>
        </div>
      )}
      {stage === "cancelled" && (
        <div className="space-y-2">
          <p>
            Вместо аннулированного чека оформите новый на {rubles(100000 - refund)} с датой
            получения аванса — 8 июня. Передайте его покупателю. Он заменяет исходный чек на 1 000
            ₽.
          </p>
          <Button type="button" onClick={() => change({ stage: "corrected" })}>
            Создать заменяющий учебный чек
          </Button>
        </div>
      )}
      {refund > 0 && (stage === "corrected" || stage === "paid") && (
        <p className="text-sm">
          Действующий чек на аванс — {rubles(100000 - refund)} от 8 июня. Исходный чек на 1 000 ₽
          аннулирован по причине возврата.
        </p>
      )}
      {canPay && balance.toPay > 0 && stage !== "paid" && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (Number(answer) !== before.toPay) {
              change({
                hint: "Сверьте остаток после аванса и возвратов. На всю цену второй чек выдавать не нужно.",
              });
              return;
            }
            change({ stage: "paid", hint: "" });
          }}
        >
          <label className="block text-sm font-bold">
            Какую доплату получили 10 июня?
            <select
              required
              value={answer}
              className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
              onChange={(event) =>
                change({ answer: event.target.value as typeof answer, hint: "" })
              }
            >
              <option value="">Выберите сумму</option>
              {[100000, 150000, 200000, 250000, 300000].map((value) => (
                <option key={value} value={value}>
                  {rubles(value)}
                </option>
              ))}
            </select>
          </label>
          <Button type="submit">Получить доплату и создать учебный чек</Button>
        </form>
      )}
      {stage === "paid" && (
        <p role="status">
          10 июня · доплата за заказ · {rubles(before.toPay)}. Два действующих чека вместе —{" "}
          {rubles(price)}. Заказ полностью оплачен.
        </p>
      )}
      {stage === "corrected" && balance.toPay === 0 && (
        <p role="status">
          После возврата осталось {rubles(balance.received)}. Это вся новая цена заказа. Доплата не
          требуется.
        </p>
      )}
      {hint && <p role="alert">{hint}</p>}
      {problem && <p role="status">{problem}</p>}
      <a
        className="text-primary inline-flex min-h-11 items-center text-sm underline"
        href="https://npd.nalog.ru/faq/"
        target="_blank"
        rel="noopener noreferrer"
      >
        Ответы ФНС о чеках и возвратах ↗
      </a>
    </section>
  );
}
