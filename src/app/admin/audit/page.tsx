import { MAX_PAGE } from "@/lib/navigation/pagination";
import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  AUDIT_ACTION_PREFIXES,
  formatMoscow,
  listAdminAudit,
  parseAdminPage,
  ROLE_LABELS,
  shortId,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Журнал аудита" };

type SearchParams = Promise<{
  action?: string | string[];
  actor?: string | string[];
  resource?: string | string[];
  from?: string | string[];
  to?: string | string[];
  page?: string | string[];
}>;

function pageHref(
  filters: { action?: string; actor?: string; resource?: string; from?: string; to?: string },
  page: number
): Route {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return (query ? `/admin/audit?${query}` : "/admin/audit") as Route;
}

export default async function AdminAuditPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const actor = await requireRole(["moderator", "admin"]);
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const action = first(params.action) ?? "";
  const actorFilter = first(params.actor) ?? "";
  const resource = first(params.resource) ?? "";
  const from = first(params.from) ?? "";
  const to = first(params.to) ?? "";
  const page = parseAdminPage(params.page);
  const result = await listAdminAudit({
    action: action || undefined,
    actor: actorFilter || undefined,
    resource: resource || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
  });
  const filters = {
    action: action || undefined,
    actor: actorFilter || undefined,
    resource: resource || undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const isAdmin = actor.roles.includes("admin");

  function resourceLink(value: string | null): React.ReactElement | string {
    if (!value) return "—";
    const [kind, id] = value.split(":");
    if (!id) return value;
    if (kind === "seller")
      return (
        <Link className="text-primary underline" href={`/admin/sellers/${id}`}>
          {value}
        </Link>
      );
    if (kind === "product")
      return (
        <Link className="text-primary underline" href={`/admin/content?product=${id}` as Route}>
          {value}
        </Link>
      );
    if (kind === "inquiry")
      return (
        <Link className="text-primary underline" href={`/admin/inquiries/${id}`}>
          {value}
        </Link>
      );
    if (kind === "user" && isAdmin)
      return (
        <Link className="text-primary underline" href={`/admin/users?user=${id}` as Route}>
          {value}
        </Link>
      );
    return value;
  }

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Журнал аудита</h1>
        <p className="text-muted-foreground mt-2">
          Только чтение. Записи содержат актора, действие, ресурс и метаданные без секретов.
        </p>
      </header>

      <form
        method="get"
        action="/admin/audit"
        className="border-border bg-card grid gap-3 rounded-3xl border p-5 sm:grid-cols-2 lg:grid-cols-3"
      >
        <label className="text-sm font-bold">
          Действие
          <select
            name="action"
            defaultValue={action}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          >
            <option value="">Все</option>
            {AUDIT_ACTION_PREFIXES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Актор (UUID)
          <input
            name="actor"
            defaultValue={actorFilter}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          Ресурс
          <input
            name="resource"
            defaultValue={resource}
            placeholder="seller:<uuid>"
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          С даты
          <input
            type="date"
            name="from"
            defaultValue={from}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <label className="text-sm font-bold">
          По дату
          <input
            type="date"
            name="to"
            defaultValue={to}
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
          />
        </label>
        <div className="flex flex-wrap items-end gap-2">
          <button className="bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold">
            Применить
          </button>
          <Link
            href="/admin/audit"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Сбросить
          </Link>
        </div>
      </form>

      {result === null ? (
        <p role="alert" className="border-border bg-card rounded-3xl border p-6">
          Не удалось загрузить журнал. Обновите страницу.
        </p>
      ) : result.rows.length === 0 ? (
        <div className="border-border bg-card rounded-3xl border border-dashed p-10 text-center">
          <p className="font-extrabold">Записей не найдено</p>
          <p className="text-muted-foreground mt-1 text-sm">Измените фильтры или сбросьте их.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {result.rows.map((row) => (
            <li key={row.id} className="border-border bg-card rounded-3xl border p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-extrabold">{row.action}</p>
                <p className="text-muted-foreground text-xs">{formatMoscow(row.created_at)}</p>
              </div>
              <p className="text-muted-foreground mt-1 text-sm">
                Актор:{" "}
                {row.user_id ? (
                  <>
                    {row.actor_name ?? "Без имени"} (
                    {row.actor_roles.map((role) => ROLE_LABELS[role] ?? role).join(", ") ||
                      "без ролей"}
                    ) ·{" "}
                    {isAdmin ? (
                      <Link
                        href={`/admin/users?user=${row.user_id}` as Route}
                        className="text-primary underline"
                      >
                        {shortId(row.user_id)}
                      </Link>
                    ) : (
                      shortId(row.user_id)
                    )}
                  </>
                ) : (
                  "система/гость"
                )}
              </p>
              <p className="mt-1 text-sm">Ресурс: {resourceLink(row.resource)}</p>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer font-bold">metadata</summary>
                <pre className="bg-muted mt-1 overflow-x-auto rounded-xl p-3 text-xs">
                  {JSON.stringify(row.metadata, null, 2)}
                </pre>
              </details>
            </li>
          ))}
        </ul>
      )}

      {result && (page > 1 || result.hasMore) ? (
        <nav className="flex items-center justify-between gap-3" aria-label="Страницы журнала">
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
