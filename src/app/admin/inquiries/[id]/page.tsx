import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { formatKopecks } from "@/domain/catalog/money";
import { stageLabels } from "@/domain/orders/status";
import {
  ActionForm,
  formatDateRu,
  formatMoscow,
  getAdminInquiry,
  revealInquiryPhone,
  shortId,
  StageBadge,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Карточка запроса" };

export default async function AdminInquiryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const actor = await requireRole(["support", "moderator", "finance", "admin"]);
  if (!z.uuid().safeParse(id).success) notFound();
  const inquiry = await getAdminInquiry(id);
  if (!inquiry) notFound();
  const userHref = `/admin/users?user=${inquiry.customer_id}` as Route;
  const canSeeUser = actor.roles.includes("admin");
  const canSeeSeller =
    actor.roles.includes("support") ||
    actor.roles.includes("moderator") ||
    actor.roles.includes("admin");

  return (
    <section className="space-y-6">
      <Link href="/admin/inquiries" className="text-primary text-sm font-bold underline">
        ← Все запросы
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-primary text-sm font-bold">Режим просмотра</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight">
            Запрос {shortId(inquiry.id)}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Создан {formatMoscow(inquiry.created_at)}
          </p>
        </div>
        <StageBadge stage={inquiry.stage} />
      </header>

      <p className="bg-accent/20 rounded-2xl p-4 text-sm">
        Переходы стадий, цены и условия меняет только кондитер. Админка не подменяет продавца.
      </p>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Покупатель и кондитер</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Телефон покупателя</dt>
            <dd className="font-bold">{inquiry.masked_phone ?? "не указан"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Покупатель</dt>
            <dd className="font-bold">
              {canSeeUser ? (
                <Link href={userHref} className="text-primary underline">
                  {inquiry.customer_id}
                </Link>
              ) : (
                inquiry.customer_id
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Кондитер</dt>
            <dd className="font-bold">
              {canSeeSeller ? (
                <Link
                  href={`/admin/sellers/${inquiry.seller_id}`}
                  className="text-primary underline"
                >
                  {inquiry.seller_display_name}
                </Link>
              ) : (
                inquiry.seller_display_name
              )}{" "}
              · /catalog/{inquiry.seller_slug}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Дата выдачи / порции</dt>
            <dd className="font-bold">
              {formatDateRu(inquiry.event_date)} · {inquiry.portions}
            </dd>
          </div>
        </dl>
        <div className="mt-4">
          <ActionForm
            action={revealInquiryPhone}
            submitLabel="Показать телефон"
            className="space-y-2"
          >
            <input type="hidden" name="inquiry_id" value={inquiry.id} />
            <label className="block text-sm font-bold">
              Причина показа телефона
              <input
                name="reason"
                required
                maxLength={1000}
                className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
              />
            </label>
          </ActionForm>
        </div>
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Сводка запроса</h2>
        <p className="mt-3 leading-7 whitespace-pre-line">{inquiry.brief}</p>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          {inquiry.budget_rub !== null ? (
            <div>
              <dt className="text-muted-foreground">Бюджет</dt>
              <dd className="font-bold">
                {formatKopecks({ amountKopecks: inquiry.budget_rub * 100, currency: "RUB" })}
              </dd>
            </div>
          ) : null}
          {inquiry.price_kopecks !== null ? (
            <div>
              <dt className="text-muted-foreground">Предложение</dt>
              <dd className="font-bold">
                {formatKopecks({ amountKopecks: inquiry.price_kopecks, currency: "RUB" })}
              </dd>
            </div>
          ) : null}
        </dl>
        {inquiry.terms ? (
          <p className="bg-muted mt-3 rounded-2xl p-4 text-sm leading-6 whitespace-pre-line">
            {inquiry.terms}
          </p>
        ) : null}
      </section>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">История заказа</h2>
        <ol className="mt-3 space-y-3 text-sm">
          {inquiry.events.map((event) => {
            const actorLabel =
              event.actor === null
                ? "Система"
                : event.actor === inquiry.customer_id
                  ? "Покупатель"
                  : event.actor === inquiry.seller_profile_id
                    ? "Кондитер"
                    : shortId(event.actor);
            return (
              <li key={event.id} className="border-border border-l-2 pl-4">
                <p className="font-bold">
                  {stageLabels[event.stage] ?? event.stage} · {actorLabel}
                </p>
                <p className="text-muted-foreground">{formatMoscow(event.created_at)}</p>
                {event.price_kopecks !== null ? (
                  <p className="mt-1 font-bold">
                    {formatKopecks({ amountKopecks: event.price_kopecks, currency: "RUB" })}
                  </p>
                ) : null}
                {event.note ? <p className="mt-1 whitespace-pre-line">{event.note}</p> : null}
              </li>
            );
          })}
        </ol>
      </section>
    </section>
  );
}
