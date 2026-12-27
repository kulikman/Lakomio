"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

const situations = {
  none: {
    title: "Заказов в этом месяце нет",
    result: "0 ₽",
    why: "Когда за месяц нет дохода, облагаемого НПД, за этот месяц по НПД платить нечего.",
  },
  deposit: {
    title: "Покупатель перевёл аванс 1 000 ₽",
    result: "40 ₽ до вычета",
    why: "Для частного покупателя базовая ставка — 4%. С полученной тысячи это 40 ₽. Если ещё действует налоговый вычет, ФНС начислит меньше.",
  },
  gift: {
    title: "Мама подарила 1 000 ₽",
    result: "0 ₽ по НПД",
    why: "Это личный денежный подарок. В доход от продажи десертов он не входит, чек на него не нужен.",
  },
};

export function TaxExercise() {
  const [situation, setSituation] = useState<keyof typeof situations>("none");
  const current = situations[situation];
  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 font-semibold">Что произошло в этом месяце?</legend>
      {Object.entries(situations).map(([key, item]) => (
        <label
          key={key}
          className="border-input flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2"
        >
          <input
            type="radio"
            name="situation"
            checked={key === situation}
            onChange={() => setSituation(key as keyof typeof situations)}
          />
          {item.title}
        </label>
      ))}
      <div role="status" className="bg-muted rounded-xl p-4">
        <p className="text-xl font-bold">{current.result}</p>
        <p className="mt-1 text-sm leading-6">{current.why}</p>
      </div>
    </fieldset>
  );
}

type ReceiptState = "draft" | "issuedWrong" | "cancelled" | "issuedRight" | "refunded";

export function ReceiptExercise() {
  const [state, setState] = useState<ReceiptState>("draft");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [hint, setHint] = useState("");
  const correct = state === "issuedRight";
  function restart() {
    setState("draft");
    setAmount("");
    setReason("");
    setHint("");
  }
  return (
    <div className="space-y-3">
      <p>
        8 июня клиент заказал медовик за 3 000 ₽ и перевёл 1 000 ₽. Остальные 2 000 ₽ он отдаст при
        получении. Выберите сумму для чека на 8 июня.
      </p>
      {(state === "draft" || state === "cancelled") && (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (state === "cancelled" && amount !== "1000") {
              setHint("Посмотрите на сумму поступления 8 июня. Остаток клиент пока не перевёл.");
              return;
            }
            setHint("");
            setState(amount === "1000" ? "issuedRight" : "issuedWrong");
          }}
        >
          {state === "cancelled" && (
            <p role="status">
              Ошибочный чек аннулирован. Создайте новый на дату фактического получения аванса — 8
              июня.
            </p>
          )}
          <label className="block text-sm font-bold">
            Сумма учебного чека
            <select
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setHint("");
              }}
              className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
            >
              <option value="">Выберите сумму</option>
              <option value="1000">1 000 ₽ — аванс</option>
              <option value="3000">3 000 ₽ — цена всего торта</option>
            </select>
          </label>
          <Button type="submit">
            {state === "cancelled" ? "Создать исправленный учебный чек" : "Создать учебный чек"}
          </Button>
        </form>
      )}
      {state === "issuedWrong" && (
        <div className="space-y-3">
          <p role="status" className="bg-muted rounded-xl p-4">
            Учебный чек на 3 000 ₽. Вы указали на 2 000 ₽ больше, чем получили. В «Моём налоге»
            такой чек аннулируют, затем создают правильный.
          </p>
          <label className="block text-sm font-bold">
            Почему аннулируете чек?
            <select
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setHint("");
              }}
              className="border-input bg-card mt-1 block min-h-11 w-full rounded-xl border px-3 text-base"
            >
              <option value="">Выберите причину</option>
              <option value="error">Ошибка в сумме</option>
              <option value="refund">Возврат денег клиенту</option>
            </select>
          </label>
          <Button
            type="button"
            disabled={!reason}
            onClick={() => {
              if (reason === "refund") {
                setHint(
                  "Клиент оставил аванс. Возврат выбирают, когда деньги действительно вернули. Здесь ошибка в сумме."
                );
                return;
              }
              setState("cancelled");
              setAmount("");
              setHint("");
            }}
          >
            Аннулировать учебный чек
          </Button>
        </div>
      )}
      {correct && (
        <div className="space-y-3">
          <p role="status" className="bg-muted rounded-xl p-4">
            8 июня · аванс за медовик · 1 000 ₽. Покупателю передают этот чек. Когда поступят
            оставшиеся 2 000 ₽, на них оформляют отдельный чек. Если банк уже сформировал чек,
            достаточно отправить его покупателю.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setReason("");
                setState("issuedWrong");
              }}
            >
              Потренироваться исправлять ошибку
            </Button>
            <Button type="button" variant="outline" onClick={() => setState("refunded")}>
              А если я вернул весь аванс?
            </Button>
          </div>
        </div>
      )}
      {state === "refunded" && (
        <p role="status" className="bg-muted rounded-xl p-4">
          Если вы уже вернули покупателю всю 1 000 ₽, найдите исходный чек и аннулируйте его с
          причиной возврата. По этому авансу остаётся 0 ₽ дохода. При аннулировании чека деньги
          покупателю автоматически не переводятся.
        </p>
      )}
      {hint && (
        <p role="alert" className="text-sm">
          {hint}
        </p>
      )}
      {state !== "draft" && (
        <button className="text-primary min-h-11 underline" type="button" onClick={restart}>
          Начать пример заново
        </button>
      )}
    </div>
  );
}
