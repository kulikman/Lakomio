"use client";

import { useState, useTransition } from "react";
import { saveTaxGuide } from "../actions";
import { taxLinks, taxStatus, type TaxGuide } from "../lib/tax-guide";
import { TaxStatusField } from "./tax-status-field";
import { field, panel, primary, quiet } from "./work-styles";

function Source({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      className="text-primary inline-block py-2 font-bold underline"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {children} ↗
    </a>
  );
}

const checks = [
  ["Вы готовите десерты сами?", "Перепродажа чужих изделий исключает НПД."],
  [
    "Вы работаете без сотрудников по трудовым договорам?",
    "Если есть такие сотрудники, НПД не подходит.",
  ],
  [
    "Доход от вашей самостоятельной работы за календарный год укладывается в 2,4 млн ₽?",
    "В лимит входят заказы со всех площадок.",
  ],
  [
    "Вы уточнили, что ваши изделия при таком способе продажи можно реализовывать без обязательной маркировки?",
    "Для маркируемого товара НПД не подходит. Важны вид десерта, упаковка и формат продажи.",
  ],
];

export function TaxGuideCard({
  guide,
  settings = false,
  pendingReview = false,
}: {
  guide: TaxGuide | null;
  settings?: boolean;
  pendingReview?: boolean;
}) {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");
  const [edit, setEdit] = useState(false);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const step = guide?.step ?? "intro";
  const status = guide?.tax_status;
  const npd = status === "npd" || status === "ip_npd";
  const editing = edit || !guide;
  if (!settings && !pendingReview && (status !== "none" || step === "later")) return null;

  function save(next: TaxGuide) {
    setError("");
    start(async () => {
      try {
        const problem = await saveTaxGuide(guide, next);
        if (problem) setError(problem);
        else setEdit(false);
      } catch {
        setError("Не удалось сохранить шаг. Проверьте соединение и попробуйте ещё раз.");
      }
    });
  }
  const go = (next: TaxGuide["step"]) => save({ tax_status: "none", step: next });
  const button = (label: string, next: TaxGuide["step"], main = false) => (
    <button type="button" className={main ? primary : quiet} onClick={() => go(next)}>
      {label}
    </button>
  );
  const fns = step === "fns" || step === "wait_fns";
  const waiting = step === "wait_fns" || step === "wait_bank";
  const content = (
    <fieldset disabled={busy} aria-busy={busy} className="min-w-0 space-y-3">
      {editing ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const selected = taxStatus.safeParse(
              new FormData(event.currentTarget).get("tax_status")
            );
            if (selected.success)
              save({ tax_status: selected.data, step: selected.data === status ? step : "intro" });
          }}
        >
          <TaxStatusField initial={status} />
          <button className={primary + " mt-3"}>Сохранить статус</button>
        </form>
      ) : status !== "none" ? (
        <>
          <p>
            {npd
              ? "Вы указали, что применяете НПД. Когда клиент заплатит, откройте «Помочь с чеком» в карточке согласованного заказа."
              : status === "ip_unknown"
                ? "Если не помните режим ИП, проверьте по ИНН и сегодняшней дате, применяете ли вы НПД."
                : "Вы указали другой режим работы. Изменить ответ можно здесь."}
          </p>
          {status === "ip_unknown" && (
            <Source href={taxLinks.status}>Проверить свой статус в ФНС</Source>
          )}
          {npd && <Source href={taxLinks.receipt}>Как выдать первый чек</Source>}
        </>
      ) : step === "intro" || step === "later" ? (
        <>
          <p>
            Хотите выдавать клиентам чеки с телефона? Если вам подходит самозанятость, ФНС сама
            рассчитает налог. При оплате 3 000 ₽ частным покупателем это 120 ₽ до вычета.
          </p>
          <div className="flex flex-wrap gap-2">
            {button("Подходит ли мне?", "check", true)}
            {step !== "later" && button("Позже", "later")}
          </div>
        </>
      ) : step === "check" ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            go(checks.every((_, i) => answers[i] === "yes") ? "choose" : "clarify");
          }}
        >
          <p>Проверьте четыре условия перед оформлением.</p>
          {checks.map(([question, hint], i) => (
            <label key={question} className="block">
              {question}
              <select
                className={field}
                required
                value={answers[i] ?? ""}
                onChange={(e) => setAnswers({ ...answers, [i]: e.target.value })}
              >
                <option value="" disabled>
                  Выберите ответ
                </option>
                <option value="yes">Да</option>
                <option value="no">Нет</option>
                <option value="unsure">Не знаю</option>
              </select>
              {(answers[i] === "no" || answers[i] === "unsure") && (
                <span className="text-sm">{hint}</span>
              )}
            </label>
          ))}
          <p className="text-sm">
            Требования к приготовлению, хранению и доставке десертов действуют и после оформления
            НПД.
          </p>
          <Source href={taxLinks.marking}>Маркировка тортов на заказ</Source>
          <div>
            <button className={primary}>Посмотреть результат</button>
          </div>
        </form>
      ) : step === "clarify" ? (
        <>
          <p>
            Перед оформлением уточните условия. НПД доступен для собственной продукции, без
            работников по трудовым договорам, при доходе до 2,4 млн ₽ за год и с учётом правил
            маркировки.
          </p>
          <label className="block">
            Текст для обращения — дополните и скопируйте
            <textarea
              className={field}
              rows={4}
              defaultValue="Я готовлю [изделие] и продаю [готовым / по индивидуальному заказу]. Для передачи клиенту использую [упаковка]. Подлежит ли изделие обязательной маркировке и подходит ли для такой деятельности НПД?"
            />
          </label>
          <div className="grid">
            <Source href={taxLinks.terms}>Уточнить условия в ФНС</Source>
            <Source href={taxLinks.marking}>Проверить требования к маркировке</Source>
          </div>
          {button("Изменить ответы", "check")}
        </>
      ) : step === "choose" ? (
        <>
          <p>
            Ставка НПД — 4% с оплат от частных клиентов и 6% с оплат от ИП и организаций. Расходы на
            ингредиенты налог не уменьшают. Если за месяц нет облагаемого дохода, НПД за месяц — 0
            ₽.
          </p>
          <p>Выберите, где удобнее оформить самозанятость. Этот шаг сохранится в кабинете.</p>
          <div className="flex flex-wrap gap-2">
            {button("Через ФНС", "fns", true)}
            {button("Через Т‑Банк", "bank")}
          </div>
        </>
      ) : (
        <>
          <h3 className="font-bold">
            {waiting
              ? "Ожидаем вашего подтверждения"
              : fns
                ? "Оформление через ФНС"
                : "Оформление через Т‑Банк"}
          </h3>
          {fns ? (
            <>
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  Откройте «Мой налог» и выберите вход через Госуслуги или личный кабинет ФНС.
                </li>
                <li>Проверьте данные и регион деятельности, отправьте заявление.</li>
                <li>Дождитесь уведомления о постановке на учёт и вернитесь сюда.</li>
              </ol>
              <div className="grid">
                <Source href={taxLinks.account}>Открыть «Мой налог»</Source>
                <Source href={taxLinks.fns}>Приложение и инструкция ФНС</Source>
              </div>
            </>
          ) : (
            <>
              <ol className="list-decimal space-y-1 pl-5">
                <li>В приложении банка откройте новые продукты и выберите «Самозанятость».</li>
                <li>
                  Проверьте заполненные банком данные, укажите регион и вид деятельности.
                  Подтвердите отправку.
                </li>
                <li>После уведомления о постановке на учёт вернитесь в кабинет.</li>
              </ol>
              <Source href={taxLinks.bank}>Оформить в Т‑Банке</Source>
              <details>
                <summary className="cursor-pointer py-2 font-bold">
                  Хочу открыть счёт в Т‑Банке
                </summary>
                <p>
                  Отдельный счёт удобен для заказов. Для НПД он необязателен. Если карта уже есть,
                  можете пользоваться своим счётом. Для нового счёта посмотрите тариф, заполните
                  заявку на дебетовую карту Black у банка и согласуйте получение.
                </p>
                <div className="grid">
                  <Source href={taxLinks.tariff}>Посмотреть тариф Black</Source>
                  <Source href={taxLinks.card}>Открыть карту со счётом</Source>
                </div>
              </details>
            </>
          )}
          <details>
            <summary className="cursor-pointer py-2 font-bold">Возникла проблема</summary>
            <p>
              Проверьте уведомления там, где подавали заявление. При отказе посмотрите причину и
              уточните данные. После постановки на учёт статус можно проверить по ИНН и дате.
            </p>
            <Source href={taxLinks.status}>Проверить статус в ФНС</Source>
          </details>
          <p>Вы уже получили подтверждение о постановке на учёт?</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primary}
              onClick={() => save({ tax_status: "npd", step: "intro" })}
            >
              Да, я оформил самозанятость
            </button>
            {!waiting && button("Ещё жду", fns ? "wait_fns" : "wait_bank")}
            {button("Сменить способ", "choose")}
          </div>
        </>
      )}
      {guide && !editing && (settings || pendingReview) && (
        <button type="button" className={quiet} onClick={() => setEdit(true)}>
          Изменить статус
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </fieldset>
  );
  if (pendingReview && (step === "later" || status !== "none") && !edit)
    return (
      <details className={panel + " mt-4"}>
        <summary className="cursor-pointer font-bold">Статус и памятка кондитера</summary>
        <div className="mt-3">{content}</div>
      </details>
    );
  return (
    <section className={panel + " my-4"}>
      <h2 className="mb-3 text-xl font-bold">
        {editing ? "Ваши данные для подсказок" : "Самозанятость и чеки"}
      </h2>
      {content}
    </section>
  );
}
