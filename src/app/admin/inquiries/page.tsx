import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Link from "next/link";

import { formatKopecks } from "@/domain/catalog/money";
import { stageLabels } from "@/domain/orders/status";
import {
  CopyTextButton,
  formatDateRu,
  formatMoscow,
  listAdminInquiries,
  parseAdminPage,
  shortId,
  StageBadge,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Запросы и заказы" };

type SearchParams = Promise<{
  id?: string | string[];
  seller?: string | string[];
  stage?: string | string[];
  date?: string | string[];
  created?: string | string[];
  page?: string | string[];
}>;

function pageHref(
  filters: { id?: string; seller?: string; stage?: string; date?: string; created?: string },
  page: number
): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (query ? `/admin/inquiries?${query}` : "/admin/inquiries") as Route;
}

export default async function AdminInquiriesPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const actor = await requireRole(["support", "moderator", "finance", "admin"]);
  const canSeeSeller =
    actor.roles.includes("support") ||
    actor.roles.includes("moderator") ||
    actor.roles.includes("admin");
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const id = first(params.id) ?? "";
  const seller = first(params.seller) ?? "";
  const stage = first(params.stage) ?? "";
  const date = first(params.date) ?? "";
  const created = first(params.created) ?? "";
  const page = parseAdminPage(params.page);
  const result = await listAdminInquiries({
    id: id || undefined,
    seller: seller || undefined,
    stage: stage || undefined,
    date: date || undefined,
    created: created || undefined,
    page,
  });
  const filters = {
    id: id || undefined,
    seller: seller || undefined,
    stage: stage || undefined,
    date: date || undefined,
    created: created || undefined,
  };

  return (
    <section className="space-y-6">
      <header>
        <p className="text-primary text-sm font-bold tracking-wide uppercase">Режим просмотра</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Запросы и заказы</h1>
        <p className="text-muted-foreground mt-2">
          Поддержка видит сводку и историю, но не меняет стадии, цены и условия. Переходы стадий
          выполняет только кондитер.
        </p>
      </header>

      <form
        method="get"
        action="/admin/inquiries"
        className="border-border bg-card grid gap-3 rounded-3xl border p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm font-bold">
          ID запроса (UUID)
          <input
            name="id"
            defaultValue={id}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Кондитер (slug или название)
          <input
            name="seller"
            defaultValue={seller}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Стадия
          <select
            name="stage"
            defaultValue={stage}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Все</option>
            {Object.entries(stageLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Дата выдачи
          <input
            type="date"
            name="date"
            defaultValue={date}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Дата создания
          <input
            type="date"
            name="created"
            defaultValue={created}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button className="bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold">
            Применить
          </button>
          <Link
            href="/admin/inquiries"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Сбросить
          </Link>
        </div>
      </form>

      {result === null ? (
        <p role="alert" className="border-border bg-card rounded-3xl border p-6">
          Не удалось загрузить запросы. Обновите страницу.
        </p>
      ) : result.rows.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border border-dashed p-10 text-center">
          <p className="font-extrabold">Запросы не найдены</p>
          <p className="text-muted-foreground mt-1 text-sm">Измените фильтры или сбросьте поиск.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {result.rows.map((row) => (
            <article key={row.id} className="border-border bg-card rounded-3xl border p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-muted-foreground text-xs">Запрос {shortId(row.id)}</p>
                  <h2 className="text-lg font-extrabold">
                    {canSeeSeller ? (
                      <Link href={`/admin/sellers/${row.seller_id}`} className="underline">
                        {row.seller_display_name}
                      </Link>
                    ) : (
                      row.seller_display_name
                    )}
                  </h2>
                  <p className="text-muted-foreground mt-1 text-sm">
                    Создан {formatMoscow(row.created_at)} · выдача {formatDateRu(row.event_date)} ·
                    порций {row.portions}
                    {row.price_kopecks !== null
                      ? ` · ${formatKopecks({ amountKopecks: row.price_kopecks, currency: "RUB" })}`
                      : ""}
                  </p>
                </div>
                <StageBadge stage={row.stage} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  href={`/admin/inquiries/${row.id}`}
                  className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold"
                >
                  Открыть
                </Link>
                <CopyTextButton text={row.id} label="Скопировать ID" />
              </div>
            </article>
          ))}
        </div>
      )}

      {result && (page > 1 || result.hasMore) ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы запросов">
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
