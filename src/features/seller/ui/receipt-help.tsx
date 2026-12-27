"use client";
import { useState } from "react";
import { formatKopecks } from "@/domain/catalog/money";
import { taxLinks } from "../lib/tax-guide";
import { amount } from "../lib/workshop";
import { field, quiet } from "./work-styles";

export function ReceiptHelp({ brief }: { brief: string }) {
  const [paid, setPaid] = useState("");
  const [description, setDescription] = useState(brief);
  const [buyer, setBuyer] = useState("person");
  const [copyState, setCopyState] = useState("");
  const parsed = amount.safeParse(paid);
  const total = parsed.success
    ? formatKopecks({ amountKopecks: parsed.data, currency: "RUB" })
    : "";
  const summary = description.trim() && total ? description.trim() + " — " + total : "";
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyState("Скопировано.");
    } catch {
      setCopyState("Выделите и скопируйте строку выше.");
    }
  }
  return (
    <details className="border-border mt-4 border-t pt-2">
      <summary className="text-primary cursor-pointer py-3 font-bold">Помочь с чеком</summary>
      <div className="space-y-3">
        <p>
          Оформите чек, когда получите оплату. Если за торт стоимостью 3 000 ₽ перевели аванс 1 000
          ₽, укажите 1 000 ₽. На остаток выдайте отдельный чек после оплаты.
        </p>
        <label className="block">
          Сколько уже заплатил клиент, ₽?
          <input
            className={field}
            inputMode="decimal"
            value={paid}
            placeholder="Например, 1000"
            onChange={(e) => {
              setPaid(e.target.value);
              setCopyState("");
            }}
          />
        </label>
        {paid && !parsed.success && (
          <p role="alert">Укажите сумму больше нуля с точностью до копейки.</p>
        )}
        <label className="block">
          За что заплатил клиент?
          <textarea
            className={field}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setCopyState("");
            }}
          />
        </label>
        <p className="text-muted-foreground text-sm">
          Из описания заказа оставьте название изделия или фактически оказанной услуги.
        </p>
        <label className="block">
          Кто заплатил?
          <select className={field} value={buyer} onChange={(e) => setBuyer(e.target.value)}>
            <option value="person">Частный покупатель</option>
            <option value="business">Организация или ИП</option>
          </select>
        </label>
        {buyer === "business" && <p>Запросите у покупателя ИНН и наименование для чека.</p>}
        {summary && (
          <div className="bg-muted space-y-2 rounded-xl p-3">
            <p className="wrap-anywhere">{summary}</p>
            <button type="button" className={quiet} onClick={copy}>
              Скопировать описание и сумму
            </button>
            <span role="status">{copyState}</span>
          </div>
        )}
        <p>
          В «Моём налоге» выберите «Новая продажа», проверьте сумму, описание и тип покупателя.
          Сформируйте чек и отправьте его клиенту. Если уже выдали чек в банке, повторять операцию
          не нужно.
        </p>
        <div className="grid gap-2 font-bold underline">
          <a href={taxLinks.account} target="_blank" rel="noopener noreferrer">
            Открыть «Мой налог» ↗
          </a>
          <a href={taxLinks.receipt} target="_blank" rel="noopener noreferrer">
            Инструкция ФНС по чекам ↗
          </a>
        </div>
      </div>
    </details>
  );
}
