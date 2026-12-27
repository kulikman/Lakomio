import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  formatDateRu,
  listAdminCities,
  listAdminSellers,
  parseAdminPage,
  type AdminSellerRow,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";
import type { SellerStatus } from "@/types/database";

export const metadata: Metadata = { title: "Кондитеры" };

const STATUS_LABEL: Record<SellerStatus, string> = {
  pending: "На проверке",
  verified: "Подтверждён",
  rejected: "Отклонён",
  suspended: "Приостановлен",
};

const STATUS_TONE: Record<SellerStatus, string> = {
  pending: "bg-accent/20 text-foreground",
  verified: "bg-success/15 text-success",
  rejected: "bg-destructive/10 text-destructive",
  suspended: "bg-destructive/10 text-destructive",
};

const STATUSES: SellerStatus[] = ["pending", "verified", "rejected", "suspended"];

type SearchParams = Promise<{
  status?: string | string[];
  q?: string | string[];
  city?: string | string[];
  page?: string | string[];
}>;

function pageHref(filters: { status?: string; q?: string; city?: string }, page: number): Route {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (filters.city) params.set("city", filters.city);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (query ? `/admin/sellers?${query}` : "/admin/sellers") as Route;
}

function Badge({ status }: { status: SellerStatus }): React.ReactElement {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${STATUS_TONE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export default async function AdminSellersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  await requireRole(["moderator", "support", "admin"]);
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = first(params.status) ?? "";
  const q = first(params.q) ?? "";
  const city = first(params.city) ?? "";
  const page = parseAdminPage(params.page);
  const [result, cities] = await Promise.all([
    listAdminSellers({ status, q, city, page }),
    listAdminCities(),
  ]);
  const filters = { status: status || undefined, q: q || undefined, city: city || undefined };

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Кондитеры</h1>
        <p className="text-muted-foreground mt-2">
          Реестр витрин: фильтры, карточка, приостановка и возобновление (только администратор).
        </p>
      </header>

      <form
        method="get"
        action="/admin/sellers"
        className="border-border bg-card grid gap-3 rounded-3xl border p-5 sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="text-sm font-bold">
          Статус
          <select
            name="status"
            defaultValue={status}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Все</option>
            {STATUSES.map((item) => (
              <option key={item} value={item}>
                {STATUS_LABEL[item]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Поиск
          <input
            name="q"
            defaultValue={q}
            placeholder="Название или slug"
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Город
          <select
            name="city"
            defaultValue={city}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Все</option>
            {cities.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button className="bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold">
            Применить
          </button>
          <Link
            href="/admin/sellers"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Сбросить
          </Link>
        </div>
      </form>

      {result === null ? (
        <p role="alert" className="border-border bg-card rounded-3xl border p-6">
          Не удалось загрузить кондитеров. Обновите страницу.
        </p>
      ) : result.rows.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border border-dashed p-10 text-center">
          <p className="font-extrabold">Кондитеров не найдено</p>
          <p className="text-muted-foreground mt-1 text-sm">Измените фильтры или сбросьте поиск.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {result.rows.map((row: AdminSellerRow) => (
            <article key={row.id} className="border-border bg-card rounded-3xl border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold">{row.display_name}</h2>
                  <p className="text-muted-foreground text-sm">
                    /catalog/{row.slug} · {row.city ?? "город не указан"}
                  </p>
                  <p className="text-muted-foreground mt-1 text-xs">
                    Заявка {formatDateRu(row.applied_at.slice(0, 10))}
                    {row.verified_at
                      ? ` · подтверждён ${formatDateRu(row.verified_at.slice(0, 10))}`
                      : ""}
                  </p>
                </div>
                <Badge status={row.status} />
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link
                  href={`/admin/sellers/${row.id}`}
                  className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold"
                >
                  Открыть
                </Link>
                {row.status === "verified" ? (
                  <Link
                    href={`/catalog/${row.slug}`}
                    className="border-border rounded-full border px-4 py-2 text-sm font-bold"
                  >
                    Витрина
                  </Link>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      )}

      {result && (page > 1 || result.hasMore) ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы кондитеров">
          {page > 1 ? (
            <Link
              href={pageHref(filters, page - 1)}
              className="text-primary text-sm font-bold underline"
            >
              ← Назад
            </Link>
          ) : (
            <span />
          )}
          {result.hasMore && page < MAX_PAGE ? (
            <Link
              href={pageHref(filters, page + 1)}
              className="text-primary text-sm font-bold underline"
            >
              Далее →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </section>
  );
}
