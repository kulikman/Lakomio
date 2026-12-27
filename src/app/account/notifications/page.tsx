import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  countUnreadNotifications,
  formatDateTimeMoscow,
  listBuyerNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  openNotification,
  parseBuyerPage,
  requireBuyerUser,
} from "@/features/buyer";

export const metadata: Metadata = { title: "Уведомления" };

type SearchParams = Promise<{ page?: string | string[] }>;

function pageHref(page: number): Route {
  return (page > 1 ? `/account/notifications?page=${page}` : "/account/notifications") as Route;
}

export default async function AccountNotificationsPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const user = await requireBuyerUser("/account/notifications");
  const params = await searchParams;
  const page = parseBuyerPage(params.page);
  const [{ rows, hasMore }, unread] = await Promise.all([
    listBuyerNotifications(user.id, page),
    countUnreadNotifications(user.id),
  ]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-primary text-sm font-bold tracking-wide uppercase">
            Кабинет покупателя
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight">Уведомления</h1>
        </div>
        {unread > 0 ? (
          <form action={markAllNotificationsRead}>
            <button className="border-border rounded-full border px-4 py-2 text-sm font-bold">
              Прочитать все
            </button>
          </form>
        ) : null}
      </header>

      {rows.length > 0 ? (
        <ul className="space-y-3">
          {rows.map((item) => (
            <li
              key={item.id}
              className={
                item.read
                  ? "border-border bg-card rounded-3xl border p-5"
                  : "border-primary/35 bg-card rounded-3xl border p-5"
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="font-extrabold">{item.title}</h2>
                {!item.read ? (
                  <span className="bg-primary/10 text-primary rounded-full px-2.5 py-1 text-xs font-bold">
                    Новое
                  </span>
                ) : null}
              </div>
              {item.body ? <p className="mt-2 text-sm leading-6">{item.body}</p> : null}
              <p className="text-muted-foreground mt-1 text-xs">
                {formatDateTimeMoscow(item.created_at)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {item.href ? (
                  <form action={openNotification}>
                    <input type="hidden" name="id" value={item.id} />
                    <input type="hidden" name="href" value={item.href} />
                    <button className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold">
                      Открыть
                    </button>
                  </form>
                ) : null}
                {!item.read ? (
                  <form action={markNotificationRead}>
                    <input type="hidden" name="id" value={item.id} />
                    <button className="border-border rounded-full border px-4 py-2 text-sm font-bold">
                      Отметить прочитанным
                    </button>
                  </form>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="border-border bg-card rounded-3xl border border-dashed p-8 text-center">
          <p className="font-extrabold">Уведомлений пока нет</p>
          <p className="text-muted-foreground mt-1 text-sm">
            Здесь появятся ответы кондитеров и изменения статусов ваших запросов.
          </p>
        </div>
      )}

      {page > 1 || hasMore ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы уведомлений">
          {page > 1 ? (
            <Link href={pageHref(page - 1)} className="text-primary text-sm font-bold underline">
              ← Назад
            </Link>
          ) : (
            <span />
          )}
          {hasMore && page < MAX_PAGE ? (
            <Link href={pageHref(page + 1)} className="text-primary text-sm font-bold underline">
              Далее →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
