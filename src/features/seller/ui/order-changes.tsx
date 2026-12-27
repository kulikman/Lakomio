"use client";

import { Button } from "@/components/ui/button";
import { publicDraft, usePracticeDraft } from "../lib/practice-draft";
import { rubles } from "../lib/practice-pricing";
import { addPracticePayment, initialOrder, orderDraft, orderState } from "../lib/practice-order";

export function OrderChanges() {
  const {
    value: draft,
    setValue: setDraft,
    problem,
  } = usePracticeDraft(publicDraft + "changes", orderDraft, initialOrder);
  const { scenario, newPrice, stage, answer, hint, payments, fullReturn, cancelledReceipts } =
    draft;
  const { price, refund, balance, receipts } = orderState(draft);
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
              payments: [],
              fullReturn: false,
              cancelledReceipts: [],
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
                  payments: [],
                  fullReturn: false,
                  cancelledReceipts: [],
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
          [fullReturn ? "Цена отменённого заказа" : "Согласованная цена", fullReturn ? 0 : price],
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
      {refund > 0 && (stage === "corrected" || stage === "paid") && !fullReturn && (
        <p className="text-sm">
          Действующий чек на аванс — {rubles(100000 - refund)} от 8 июня. Исходный чек на 1 000 ₽
          аннулирован по причине возврата.
        </p>
      )}
      {canPay && balance.toPay > 0 && stage !== "paid" && !fullReturn && (
        <form
          className="space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            setDraft(addPracticePayment);
          }}
        >
          <label className="block text-sm font-bold">
            Сколько доплатил клиент, ₽?
            <input
              required
              inputMode="decimal"
              maxLength={10}
              value={answer}
              className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
              onChange={(event) => change({ answer: event.target.value, hint: "" })}
            />
          </label>
          <Button type="submit">Получить доплату и создать учебный чек</Button>
        </form>
      )}
      {payments.length > 0 && (
        <ol className="space-y-2 text-sm" aria-label="Чеки на промежуточные платежи">
          {payments.map((amount, index) => (
            <li key={index}>
              10 июня · доплата {index + 1} · {rubles(amount)} · отдельный учебный чек.
            </li>
          ))}
        </ol>
      )}
      {stage === "paid" && !fullReturn && (
        <p role="status">
          Чеки на аванс и доплаты вместе — {rubles(price)}. Заказ полностью оплачен.
        </p>
      )}
      {(stage === "paid" || (stage === "corrected" && balance.toPay === 0)) && !fullReturn && (
        <details>
          <summary className="text-primary cursor-pointer py-3 font-semibold">
            Вернуть всю оплату после выполнения заказа
          </summary>
          <p className="text-sm">
            По договорённости верните клиенту {rubles(price)}. После фактического перевода нужно
            аннулировать каждый действующий чек по этому заказу с причиной возврата.
          </p>
          <Button
            type="button"
            className="mt-3"
            onClick={() => change({ fullReturn: true, cancelledReceipts: [], hint: "" })}
          >
            Подтвердить учебный возврат {rubles(price)}
          </Button>
        </details>
      )}
      {fullReturn && (
        <div className="space-y-3">
          <p>
            Клиенту вернули {rubles(price)}. Заказ отменён, доплата не нужна. Теперь отметьте
            аннулирование каждого действующего чека.
          </p>
          {receipts.map((amount, index) => (
            <Button
              key={index}
              type="button"
              variant="outline"
              disabled={cancelledReceipts.includes(index)}
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  cancelledReceipts: [...new Set([...current.cancelledReceipts, index])],
                }))
              }
            >
              {cancelledReceipts.includes(index) ? "Аннулирован" : "Аннулировать учебный чек"} №
              {index + 1} · {rubles(amount)}
            </Button>
          ))}
          {cancelledReceipts.length === receipts.length && (
            <p role="status">
              Все чеки аннулированы. Доход по заказу — 0 ₽. Сохраните подтверждение возврата.
              Аннулирование чека само деньги не переводит.
            </p>
          )}
        </div>
      )}
      {stage === "corrected" && balance.toPay === 0 && !fullReturn && (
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
