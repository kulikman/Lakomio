import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  INQUIRY_FILTERS,
  listBuyerInquiries,
  parseBuyerPage,
  parseInquiryFilter,
  RequestCard,
  requireBuyerUser,
  type InquiryFilter,
} from "@/features/buyer";

export const metadata: Metadata = { title: "Мои запросы" };

type SearchParams = Promise<{ status?: string | string[]; page?: string | string[] }>;

function listHref(filter: InquiryFilter, page = 1): Route {
  const params = new URLSearchParams();
  if (filter !== "active") params.set("status", filter);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (query ? `/account/requests?${query}` : "/account/requests") as Route;
}

export default async function AccountRequestsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  await requireBuyerUser("/account/requests");
  const params = await searchParams;
  const filter = parseInquiryFilter(params.status);
  const page = parseBuyerPage(params.page);
  const { rows, hasMore } = await listBuyerInquiries(filter, page);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-primary text-sm font-bold tracking-wide uppercase">Кабинет покупателя</p>
        <h1 className="text-3xl font-extrabold tracking-tight">Мои запросы</h1>
        <p className="text-muted-foreground">
          Статусы запросов и предложения кондитеров. Подтверждение заказа и оплата проходят вне
          платформы, как описано на витрине.
        </p>
      </header>

      <nav className="flex flex-wrap gap-2" aria-label="Фильтр запросов">
        {INQUIRY_FILTERS.map((item) => {
          const active = filter === item.value;
          return (
            <Link
              key={item.value}
              href={listHref(item.value)}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "bg-foreground text-background rounded-full px-4 py-2 text-sm font-bold"
                  : "border-border text-muted-foreground rounded-full border px-4 py-2 text-sm font-bold"
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {rows.length > 0 ? (
        <div className="space-y-4">
          {rows.map((inquiry) => (
            <RequestCard key={inquiry.id} inquiry={inquiry} />
          ))}
        </div>
      ) : (
        <div className="border-border bg-card rounded-3xl border border-dashed p-8 text-center">
          <p className="font-extrabold">В этой вкладке запросов нет</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {filter === "active"
              ? "Новый запрос можно отправить со страницы кондитера в каталоге."
              : "Попробуйте другую вкладку или откройте все запросы."}
          </p>
          <Link
            href="/catalog"
            className="bg-primary text-primary-foreground mt-4 inline-block rounded-full px-5 py-2.5 text-sm font-bold"
          >
            Открыть каталог
          </Link>
        </div>
      )}

      {page > 1 || hasMore ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы запросов">
          {page > 1 ? (
            <Link
              href={listHref(filter, page - 1)}
              className="text-primary text-sm font-bold underline"
            >
              ← Назад
            </Link>
          ) : (
            <span />
          )}
          {hasMore && page < MAX_PAGE ? (
            <Link
              href={listHref(filter, page + 1)}
              className="text-primary text-sm font-bold underline"
            >
              Далее →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
