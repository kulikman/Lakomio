import type { Metadata, Route } from "next";
import Link from "next/link";

import {
  ActionForm,
  CopyTextButton,
  findAdminUsers,
  formatMoscow,
  getAdminUserCard,
  revealUserPhone,
  ROLE_LABELS,
  ROLE_VALUES,
  safeExternalUrl,
  setUserRole,
  type AdminUserSearchRow,
} from "@/features/admin";
import { requireRole } from "@/lib/auth/roles";

export const metadata: Metadata = { title: "Пользователи и роли" };

type SearchParams = Promise<{ q?: string | string[]; user?: string | string[] }>;

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: SearchParams;
}): Promise<React.ReactElement> {
  const actor = await requireRole(["admin"]);
  const params = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const query = (first(params.q) ?? "").trim();
  const userId = (first(params.user) ?? "").trim();
  const userHref = (id: string): Route => `/admin/users?user=${id}` as Route;
  const auditHref = (id: string): Route => `/admin/audit?actor=${id}` as Route;

  let card = null;
  if (userId) card = await getAdminUserCard(userId);
  const avatarUrl = card ? safeExternalUrl(card.avatar_url) : null;

  let results: AdminUserSearchRow[] | null = null;
  let searchError = false;
  if (!userId && query) {
    try {
      results = await findAdminUsers(query);
    } catch {
      searchError = true;
    }
  }

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold tracking-tight">Пользователи и роли</h1>
        <p className="text-muted-foreground mt-2">
          Поиск по телефону, имени или UUID. Телефон маскируется; полный номер показывается по
          причине с записью в аудит.
        </p>
      </header>

      <form
        method="get"
        action="/admin/users"
        className="border-border bg-card flex flex-wrap items-end gap-3 rounded-3xl border p-5"
      >
        <label className="min-w-60 flex-1 text-sm font-bold">
          Телефон, имя или UUID
          <input
            name="q"
            defaultValue={query}
            placeholder="+7…, Алёна или UUID"
            className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
          />
        </label>
        <button className="bg-primary text-primary-foreground rounded-full px-5 py-2.5 text-sm font-bold">
          Найти
        </button>
        {query || userId ? (
          <Link
            href="/admin/users"
            className="border-border rounded-full border px-4 py-2 text-sm font-bold"
          >
            Сбросить
          </Link>
        ) : null}
      </form>

      {userId && !card ? (
        <p role="alert" className="border-border bg-card rounded-3xl border p-6">
          Пользователь не найден.{" "}
          <Link href="/admin/users" className="text-primary underline">
            ← К поиску
          </Link>
        </p>
      ) : null}

      {userId && card ? (
        <>
          <Link href="/admin/users" className="text-primary text-sm font-bold underline">
            ← К поиску
          </Link>
          <section className="border-border bg-card rounded-3xl border p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-extrabold">{card.display_name ?? "Без имени"}</h2>
                <p className="text-muted-foreground mt-1 text-sm">
                  UUID: <code className="wrap-anywhere">{card.id}</code>
                </p>
                <p className="mt-2 text-sm">
                  Телефон: <strong>{card.masked_phone ?? "не указан"}</strong>
                </p>
                <p className="text-muted-foreground text-sm">
                  Город: {card.city_name ?? "не выбран"} · Регистрация:{" "}
                  {formatMoscow(card.created_at)}
                </p>
                {avatarUrl ? (
                  <p className="mt-1 text-sm">
                    Аватар:{" "}
                    <a
                      href={avatarUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      открыть
                    </a>
                  </p>
                ) : null}
                {card.seller_id ? (
                  <p className="mt-2 text-sm">
                    Кондитер:{" "}
                    <Link
                      href={`/admin/sellers/${card.seller_id}`}
                      className="text-primary font-bold underline"
                    >
                      {card.seller_slug ?? "карточка"}
                    </Link>{" "}
                    · {card.seller_status ?? "—"}
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyTextButton text={card.id} label="Скопировать UUID" />
                <Link
                  href={auditHref(card.id)}
                  className="border-border rounded-full border px-4 py-2 text-sm font-bold"
                >
                  Аудит пользователя
                </Link>
              </div>
            </div>
            <div className="mt-4">
              <ActionForm
                action={revealUserPhone}
                submitLabel="Показать телефон"
                className="space-y-2"
              >
                <input type="hidden" name="user_id" value={card.id} />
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
            <h2 className="text-lg font-extrabold">Роли</h2>
            <ul className="mt-3 space-y-3">
              {card.roles.map((item) => (
                <li key={item.role} className="border-border rounded-2xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-bold">{ROLE_LABELS[item.role] ?? item.role}</p>
                      <p className="text-muted-foreground text-xs">
                        Выдана {formatMoscow(item.granted_at)}
                      </p>
                    </div>
                    {card.id === actor.id ? (
                      <span className="text-muted-foreground text-xs">Свои роли менять нельзя</span>
                    ) : (
                      <ActionForm
                        action={setUserRole}
                        submitLabel="Снять"
                        danger
                        className="space-y-2"
                      >
                        <input type="hidden" name="user_id" value={card.id} />
                        <input type="hidden" name="role" value={item.role} />
                        <input type="hidden" name="action" value="revoke" />
                        <input
                          name="reason"
                          required
                          maxLength={1000}
                          placeholder="Причина снятия"
                          className="border-input bg-background rounded-2xl border px-3 py-2 text-sm"
                        />
                      </ActionForm>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            {card.id !== actor.id ? (
              <ActionForm action={setUserRole} submitLabel="Выдать роль" className="mt-4 space-y-2">
                <input type="hidden" name="user_id" value={card.id} />
                <input type="hidden" name="action" value="grant" />
                <label className="block text-sm font-bold">
                  Роль
                  <select
                    name="role"
                    required
                    className="border-input bg-background mt-1 block w-full rounded-2xl border px-3 py-2.5 text-sm"
                  >
                    {ROLE_VALUES.filter((role) => role !== "seller").map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm font-bold">
                  Причина выдачи
                  <input
                    name="reason"
                    required
                    maxLength={1000}
                    className="border-input bg-background mt-1 block w-full rounded-2xl border px-4 py-2.5 text-sm"
                  />
                </label>
              </ActionForm>
            ) : null}
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="border-border bg-card rounded-3xl border p-5">
              <h2 className="text-lg font-extrabold">Согласия</h2>
              {card.consents.length === 0 ? (
                <p className="text-muted-foreground mt-2 text-sm">Согласий нет.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {card.consents.map((item, index) => (
                    <li key={`${item.consent_type}-${item.document_version}-${index}`}>
                      <strong>{item.consent_type}</strong> · {item.document_version} ·{" "}
                      {formatMoscow(item.accepted_at)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="border-border bg-card rounded-3xl border p-5">
              <h2 className="text-lg font-extrabold">Последние действия</h2>
              {card.recent_audit.length === 0 ? (
                <p className="text-muted-foreground mt-2 text-sm">Записей нет.</p>
              ) : (
                <ul className="mt-2 space-y-2 text-sm">
                  {card.recent_audit.map((item) => (
                    <li key={item.id}>
                      {formatMoscow(item.created_at)} · <strong>{item.action}</strong>
                      {item.resource ? ` · ${item.resource}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      ) : null}

      {!userId && query ? (
        searchError ? (
          <p role="alert" className="border-border bg-card rounded-3xl border p-6">
            Не удалось выполнить поиск. Попробуйте ещё раз.
          </p>
        ) : results && results.length > 0 ? (
          <ul className="space-y-3">
            {results.map((row) => (
              <li key={row.id} className="border-border bg-card rounded-3xl border p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold">{row.display_name ?? "Без имени"}</p>
                    <p className="text-muted-foreground text-sm">
                      {row.masked_phone ?? "телефон не указан"}
                    </p>
                    <p className="text-muted-foreground text-xs wrap-anywhere">UUID: {row.id}</p>
                    <p className="text-muted-foreground text-xs">
                      Регистрация: {formatMoscow(row.created_at)}
                    </p>
                  </div>
                  <Link
                    href={userHref(row.id)}
                    className="bg-primary text-primary-foreground rounded-full px-4 py-2 text-sm font-bold"
                  >
                    Открыть карточку
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="border-border bg-card rounded-3xl border border-dashed p-10 text-center">
            <p className="font-extrabold">Ничего не найдено</p>
            <p className="text-muted-foreground mt-1 text-sm">Проверьте телефон, имя или UUID.</p>
          </div>
        )
      ) : null}

      {!userId && !query ? (
        <p className="border-border bg-card text-muted-foreground rounded-3xl border border-dashed p-8 text-sm">
          Введите телефон в формате +7…, имя (2–80 символов) или UUID пользователя и нажмите
          «Найти».
        </p>
      ) : null}
    </section>
  );
}
