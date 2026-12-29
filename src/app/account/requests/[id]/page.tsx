import { ShopOrderSnapshot, ShopReviewPanel } from "@/features/seller";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { formatKopecks } from "@/domain/catalog/money";
import { formatScheduleChange } from "@/domain/orders/history";
import { stageLabels } from "@/domain/orders/status";
import {
  formatDateRu,
  formatDateTimeMoscow,
  getBuyerInquiry,
  getBuyerInquiryEvents,
  requireBuyerUser,
  StageBadge,
  type BuyerInquiry,
} from "@/features/buyer";

export const metadata: Metadata = { title: "Запрос" };

function currentStepText(inquiry: BuyerInquiry): string {
  switch (inquiry.stage) {
    case "request_submitted":
      return "Запрос отправлен кондитеру. Ожидайте ответа. Дата пока не забронирована.";
    case "clarification":
      return "Кондитер уточняет детали и может связаться с вами по подтверждённому номеру.";
    case "quoted":
      return "Кондитер свяжется с вами по подтверждённому номеру, чтобы согласовать заказ. До подтверждения дата не забронирована.";
    case "confirmed":
      return "Заказ подтверждён.";
    case "in_production":
      return "Кондитер готовит заказ.";
    case "ready":
      return "Заказ готов к выдаче. Связь с кондитером — по договорённости вне платформы.";
    case "completed":
      return "Заказ выдан.";
    case "declined":
      return "Кондитер отклонил запрос.";
    case "cancelled":
      return "Заказ отменён.";
  }
}

export default async function AccountRequestPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const validId = z.uuid().safeParse(id).success;
  await requireBuyerUser(validId ? `/account/requests/${id}` : "/account/requests");
  if (!validId) notFound();

  const inquiry = await getBuyerInquiry(id);
  if (!inquiry) notFound();
  const events = await getBuyerInquiryEvents(id);
  const isClosed = ["completed", "declined", "cancelled"].includes(inquiry.stage);
  const showQuote =
    ["quoted", "confirmed", "in_production", "ready", "completed"].includes(inquiry.stage) &&
    (inquiry.price_kopecks !== null || Boolean(inquiry.terms));
  const lastNote = events
    .filter((event) => event.stage === inquiry.stage && event.note)
    .at(-1)?.note;

  return (
    <div className="min-w-0 space-y-6 wrap-anywhere">
      <Link href="/account/requests" className="text-primary text-sm font-bold underline">
        ← Мои запросы
      </Link>

      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-muted-foreground text-sm">Запрос кондитеру</p>
            <h1 className="text-3xl font-extrabold tracking-tight">
              <Link href={`/catalog/${inquiry.seller_slug}`} className="underline">
                {inquiry.seller_display_name}
              </Link>
            </h1>
          </div>
          <StageBadge stage={inquiry.stage} />
        </div>
        <p className="text-muted-foreground text-sm">
          Создан {formatDateTimeMoscow(inquiry.created_at)}
        </p>
      </header>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Текущий шаг</h2>
        <p className="mt-2 leading-7">{currentStepText(inquiry)}</p>
        {!isClosed && (
          <p className="text-muted-foreground mt-2 text-sm">
            Изменение и отмену оформляет кондитер. Согласуйте с ним новые условия или сообщите, что
            передумали.
          </p>
        )}
        {inquiry.stage === "declined" || inquiry.stage === "cancelled" ? (
          lastNote ? (
            <p className="bg-destructive/10 text-destructive mt-2 rounded-2xl p-3 text-sm">
              Причина: {lastNote}
            </p>
          ) : (
            <p className="text-muted-foreground mt-2 text-sm">Причина не указана.</p>
          )
        ) : null}
      </section>

      <ShopOrderSnapshot order={id} />
      <ShopReviewPanel order={id} completed={inquiry.stage === "completed"} />
      {showQuote ? (
        <section className="border-primary/25 bg-accent/10 rounded-3xl border p-5">
          <h2 className="text-lg font-extrabold">Предложение кондитера</h2>
          {inquiry.price_kopecks !== null ? (
            <p className="mt-2 text-2xl font-extrabold">
              {formatKopecks({ amountKopecks: inquiry.price_kopecks, currency: "RUB" })}
            </p>
          ) : null}
          {inquiry.terms ? (
            <p className="mt-2 leading-7 whitespace-pre-line">{inquiry.terms}</p>
          ) : null}
        </section>
      ) : null}

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Параметры запроса</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Дата выдачи</dt>
            <dd className="font-bold">{formatDateRu(inquiry.event_date)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Порций</dt>
            <dd className="font-bold">{inquiry.portions}</dd>
          </div>
          {inquiry.budget_rub !== null ? (
            <div>
              <dt className="text-muted-foreground">Бюджет</dt>
              <dd className="font-bold">
                {formatKopecks({ amountKopecks: inquiry.budget_rub * 100, currency: "RUB" })}
              </dd>
            </div>
          ) : null}
        </dl>
        <div className="mt-4">
          <h3 className="text-muted-foreground text-sm font-bold">Описание</h3>
          <p className="mt-1 leading-7 whitespace-pre-line">{inquiry.brief}</p>
        </div>
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">История</h2>
        <ol className="mt-4 space-y-4">
          <li className="border-border border-l-2 pl-4">
            <p className="font-bold">Запрос получен</p>
            <p className="text-muted-foreground text-sm">
              {formatDateTimeMoscow(inquiry.created_at)}
            </p>
          </li>
          {events.map((event) => (
            <li key={event.id} className="border-border border-l-2 pl-4">
              <p className="font-bold">
                {event.kind === "reschedule"
                  ? "Дата перенесена"
                  : (stageLabels[event.stage] ?? event.stage)}
              </p>
              <p className="text-muted-foreground text-sm">
                {formatDateTimeMoscow(event.created_at)}
              </p>
              {formatScheduleChange(event) && (
                <p className="mt-1 text-sm font-bold">{formatScheduleChange(event)}</p>
              )}
              {event.kind !== "reschedule" && event.price_kopecks !== null ? (
                <p className="mt-1 text-sm font-bold">
                  {formatKopecks({ amountKopecks: event.price_kopecks, currency: "RUB" })}
                </p>
              ) : null}
              {event.note ? <p className="mt-1 text-sm whitespace-pre-line">{event.note}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href={`/catalog/${inquiry.seller_slug}`}
          className="border-border rounded-full border px-4 py-2 text-sm font-bold"
        >
          Открыть витрину
        </Link>
        {isClosed ? (
          <Link
            href={`/catalog/${inquiry.seller_slug}`}
            className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold"
          >
            Оставить новый запрос
          </Link>
        ) : null}
      </div>
    </div>
  );
}
