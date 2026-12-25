import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import {
  ActionForm,
  formatDateRu,
  formatMoscow,
  getAdminSeller,
  setSellerStatus,
  shortId,
  StageBadge,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Карточка кондитера" };

const STATUS_LABEL = {
  pending: "На проверке",
  verified: "Подтверждён",
  rejected: "Отклонён",
  suspended: "Приостановлен",
} as const;

export default async function AdminSellerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  const actor = await requireRole(["moderator", "support", "admin"]);
  if (!z.uuid().safeParse(id).success) notFound();
  const seller = await getAdminSeller(id);
  if (!seller) notFound();
  const isAdmin = actor.roles.includes("admin");
  const canViewAudit = actor.roles.includes("moderator") || isAdmin;
  const userHref = (userId: string): Route => `/admin/users?user=${userId}` as Route;
  const auditHref = `/admin/audit?resource=${encodeURIComponent("seller:" + id)}` as Route;

  return (
    <section className="space-y-6">
      <Link href="/admin/sellers" className="text-primary text-sm font-bold underline">
        ← Все кондитеры
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight">{seller.display_name}</h1>
          <p className="text-muted-foreground mt-1">
            /catalog/{seller.slug} · {seller.city ?? "город не указан"}
          </p>
        </div>
        <span className="bg-accent/20 rounded-full px-3 py-1 text-sm font-bold">
          {STATUS_LABEL[seller.status]}
        </span>
      </header>

      <div className="flex flex-wrap gap-2">
        {seller.status === "verified" ? (
          <Link
            href={`/catalog/${seller.slug}`}
            className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold"
          >
            Открыть витрину ↗
          </Link>
        ) : null}
        {isAdmin ? (
          <Link
            href={userHref(seller.profile_id)}
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Владелец: {shortId(seller.profile_id)}
          </Link>
        ) : (
          <span className="border-border rounded-full border px-4 py-2 text-sm font-bold">
            Владелец: {shortId(seller.profile_id)}
          </span>
        )}
        {canViewAudit ? (
          <Link
            href={auditHref}
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Аудит по кондитеру
          </Link>
        ) : null}
      </div>

      <section className="border-border bg-card rounded-3xl border p-5">
        <h2 className="text-lg font-extrabold">Публичные данные</h2>
        <p className="mt-2 leading-7 whitespace-pre-line">
          {seller.about ?? "Описание не заполнено."}
        </p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Slug</dt>
            <dd className="font-bold">{seller.slug}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Город</dt>
            <dd className="font-bold">{seller.city ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Заявка подана</dt>
            <dd className="font-bold">{formatMoscow(seller.applied_at)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Подтверждён</dt>
            <dd className="font-bold">
              {seller.verified_at ? formatMoscow(seller.verified_at) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Проверил</dt>
            <dd className="font-bold">
              {seller.reviewed_by ? (seller.reviewer_name ?? shortId(seller.reviewed_by)) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Дата решения</dt>
            <dd className="font-bold">
              {seller.reviewed_at ? formatMoscow(seller.reviewed_at) : "—"}
            </dd>
          </div>
        </dl>
        {seller.moderator_comment ? (
          <p className="bg-muted mt-4 rounded-2xl p-4 text-sm">
            <strong>Комментарий модератора:</strong> {seller.moderator_comment}
          </p>
        ) : null}
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <div className="border-border bg-card rounded-3xl border p-5">
          <h2 className="text-lg font-extrabold">Изделия</h2>
          <p className="text-muted-foreground mt-2 text-sm">
            Черновики: {seller.product_counts.draft} · На витрине: {seller.product_counts.published}{" "}
            · В архиве: {seller.product_counts.archived}
          </p>
        </div>
        <div className="border-border bg-card rounded-3xl border p-5">
          <h2 className="text-lg font-extrabold">Последние запросы</h2>
          {seller.recent_inquiries.length === 0 ? (
            <p className="text-muted-foreground mt-2 text-sm">Запросов пока нет.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {seller.recent_inquiries.map((inquiry) => (
                <li key={inquiry.id}>
                  <Link
                    href={`/admin/inquiries/${inquiry.id}`}
                    className="text-primary font-bold underline"
                  >
                    {formatDateRu(inquiry.event_date)}
                  </Link>{" "}
                  <StageBadge stage={inquiry.stage} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {isAdmin && (seller.status === "verified" || seller.status === "suspended") ? (
        <section className="border-border bg-card rounded-3xl border p-5">
          <h2 className="text-lg font-extrabold">
            {seller.status === "verified" ? "Приостановить кондитера" : "Возобновить кондитера"}
          </h2>
          {seller.status === "verified" ? (
            <p className="text-muted-foreground mt-1 text-sm">
              Витрина и товары исчезнут из каталога, рабочий кабинет закроется; данные сохранятся.
            </p>
          ) : (
            <p className="text-muted-foreground mt-1 text-sm">
              Возобновление вернёт витрину и доступ в кабинет, если роль кондитера и активный город
              на месте.
            </p>
          )}
          <ActionForm
            action={setSellerStatus}
            submitLabel={seller.status === "verified" ? "Приостановить" : "Возобновить"}
            danger={seller.status === "verified"}
            className="mt-4 space-y-3"
          >
            <input type="hidden" name="seller_id" value={seller.id} />
            <input
              type="hidden"
              name="status"
              value={seller.status === "verified" ? "suspended" : "verified"}
            />
            <label className="block text-sm font-bold">
              Причина
              <textarea
                name="reason"
                required
                maxLength={1000}
                rows={3}
                className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
              />
            </label>
            {seller.status === "verified" ? (
              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" name="confirm" required className="size-5 shrink-0" />
                Подтверждаю приостановку витрины
              </label>
            ) : null}
          </ActionForm>
        </section>
      ) : null}
    </section>
  );
}
