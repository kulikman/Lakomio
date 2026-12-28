import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { WorkForm } from "./work-form";
import { field, primary, panel, quiet } from "./work-styles";
import { customerFilters, customerSearch } from "../lib/customer-search";
import { ExternalCustomerForm } from "./manual-order-form";

export async function Customers({
  page,
  customer,
  history,
  kind = "account",
  q,
  segment,
  days,
  returnPage = 1,
  zone,
}: {
  page: number;
  customer?: string;
  history: React.ReactNode;
  kind?: "account" | "external";
  q?: string;
  segment?: string;
  days?: string;
  returnPage?: number;
  zone: string;
}) {
  const db = await createClient();
  const filters = customerFilters({ q, segment, days });
  const base = {
    tab: "clients",
    q: filters?.q || undefined,
    segment: filters?.segment === "all" ? undefined : filters?.segment,
    days: filters ? String(filters.days) : undefined,
  };
  const link = (n: number) => ({ query: { ...base, page: n } });

  if (customer) {
    if (!z.uuid().safeParse(customer).success) notFound();
    const { data: card, error } = await db
      .rpc("my_customers", {})
      .eq("customer_id", customer)
      .eq("customer_kind", kind)
      .maybeSingle();
    if (error) throw new Error("Не удалось открыть карточку");
    if (!card) notFound();
    return (
      <>
        <Link className="mb-4 inline-block text-sm font-bold underline" href={link(returnPage)}>
          ← К списку клиентов
        </Link>
        <article className={panel}>
          <h2 className="text-xl font-extrabold wrap-anywhere">{card.name || "Клиент"}</h2>
          <p className="my-2 text-sm">
            {kind === "external" ? "Внешний клиент" : "Клиент Lakomio"}
          </p>
          {card.phone && (
            <a
              href={"tel:" + card.phone}
              className="text-primary my-2 inline-block font-bold underline"
            >
              {card.phone}
            </a>
          )}
          {card.contact && <p className="my-2 text-sm wrap-anywhere">Контакт: {card.contact}</p>}
          <p className="text-sm">
            {kind === "external" ? "Заказов" : "Запросов"} — {card.requests} · Выдано заказов —{" "}
            {card.completed}
          </p>
          <Link
            className={quiet}
            href={{ query: { tab: "today", taskClient: card.customer_id, kind } }}
          >
            Добавить дело
          </Link>
          {card.completed > 0 && (
            <Link
              className={quiet}
              href={{ query: { tab: "orders", repeatClient: card.customer_id, kind } }}
            >
              Повторить заказ
            </Link>
          )}
          {kind === "external" ? (
            <div className="mt-4 space-y-4">
              <Link
                className={primary}
                href={{ query: { tab: "orders", contact: card.customer_id } }}
              >
                Добавить заказ этому клиенту
              </Link>
              <ExternalCustomerForm
                customer={{
                  id: card.customer_id,
                  name: card.name,
                  phone: card.phone,
                  contact: card.contact,
                  preferences: card.preferences,
                  version: card.version,
                }}
              />
            </div>
          ) : (
            <WorkForm key={card.customer_id} className="mt-4">
              <input type="hidden" name="op" value="customer" />
              <input type="hidden" name="id" value={card.customer_id} />
              <label className="block text-sm font-bold">
                Имя клиента
                <input className={field} name="name" maxLength={100} defaultValue={card.name} />
              </label>
              <label className="mt-3 block text-sm font-bold">
                Предпочтения
                <textarea
                  className={field}
                  rows={3}
                  name="preferences"
                  maxLength={1000}
                  defaultValue={card.preferences}
                  placeholder="Любимые вкусы и пожелания к оформлению"
                />
              </label>
              <p className="my-3 text-xs">
                Видно только вам. Перед каждым заказом уточняйте ограничения у клиента.
              </p>
              <button className={primary}>Сохранить карточку</button>
            </WorkForm>
          )}
        </article>
        {history}
      </>
    );
  }
  let query = db.rpc("my_customers", {});
  if (filters) {
    const search = customerSearch(filters.q);
    if (search) query = query.or(search);
    const threshold = new Date();
    threshold.setUTCDate(threshold.getUTCDate() - filters.days);
    const cutoff = threshold.toISOString();
    if (filters.segment === "new") query = query.lte("completed", 1).gte("last_seen", cutoff);
    if (filters.segment === "repeat") query = query.gte("completed", 2).gte("last_seen", cutoff);
    if (filters.segment === "inactive") query = query.gt("requests", 0).lt("last_seen", cutoff);
  }
  const { data, error } = filters
    ? await query
        .order("last_seen", { ascending: false })
        .order("customer_id")
        .order("customer_kind")
        .range((page - 1) * 20, page * 20)
    : { data: [], error: null };
  if (error) throw new Error("Не удалось загрузить клиентов");
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold">Клиенты</h2>
        {data.length > 0 && (
          <a href="/seller/cabinet/customers" download className={quiet}>
            Скачать CSV
          </a>
        )}
      </div>
      <form
        key={JSON.stringify(filters)}
        method="get"
        action="/seller/cabinet"
        className={panel + " space-y-3"}
        aria-label="Поиск клиентов"
      >
        <input type="hidden" name="tab" value="clients" />
        <label className="block">
          Имя, телефон или контакт
          <input
            className={field}
            name="q"
            maxLength={100}
            defaultValue={filters?.q ?? ""}
            type="search"
            placeholder="Например, Анна или +7 999"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            Группа клиентов
            <select className={field} name="segment" defaultValue={filters?.segment ?? "all"}>
              <option value="all">Все</option>
              <option value="new">Новые</option>
              <option value="repeat">Повторные</option>
              <option value="inactive">Давно не обращались</option>
            </select>
          </label>
          <label>
            Период, дней
            <input
              className={field}
              type="number"
              name="days"
              min={1}
              max={365}
              required
              defaultValue={filters?.days ?? 90}
            />
          </label>
        </div>
        <p className="text-sm">
          Новые — до одного выданного заказа, повторные — от двух. Эти группы показывают обращения
          за выбранный период. «Давно не обращались» — последнее обращение было раньше этого
          периода. «Все» — вся история.
        </p>
        <div className="flex flex-wrap gap-2">
          <button className={primary}>Найти</button>
          <Link className={quiet} href="/seller/cabinet?tab=clients">
            Сбросить
          </Link>
        </div>
        {(filters?.q || filters?.segment !== "all") && (
          <p className="text-sm">CSV выгружает всю вашу клиентскую базу.</p>
        )}
      </form>
      {!filters && (
        <p role="alert">Проверьте поисковый запрос, группу и период от 1 до 365 дней.</p>
      )}
      <details className={panel}>
        <summary className="cursor-pointer text-lg font-bold">Добавить клиента</summary>
        <p className="my-3 text-sm">
          Клиенту не нужен аккаунт Lakomio. Контакты и заметки доступны только вашей мастерской.
        </p>
        <ExternalCustomerForm />
      </details>
      {filters && !data.length && (
        <p className={panel}>
          {filters.q || filters.segment !== "all"
            ? "Клиенты не найдены. Измените запрос или сбросьте фильтры."
            : "На этой странице нет клиентов. Добавьте клиента вручную или дождитесь первого запроса."}
        </p>
      )}
      {data.slice(0, 20).map((c) => (
        <Link
          className={panel + " hover:border-primary block"}
          key={(c.customer_kind ?? "account") + c.customer_id}
          href={{
            query: {
              ...base,
              client: c.customer_id,
              kind: c.customer_kind ?? "account",
              clientPage: page,
            },
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold wrap-anywhere">{c.name || c.phone || "Клиент"}</h3>
            <span className="text-sm">
              {c.customer_kind === "external"
                ? c.requests
                  ? "Последняя запись"
                  : "Добавлен"
                : "Последний запрос"}{" "}
              · {new Date(c.last_seen).toLocaleDateString("ru-RU", { timeZone: zone })}
            </span>
          </div>
          <p className="text-muted-foreground mt-2 text-xs">
            {c.customer_kind === "external" ? "Внешний клиент" : "Lakomio"}
          </p>
          {c.name && <p className="text-sm">{c.phone}</p>}
          {c.contact && <p className="text-sm wrap-anywhere">{c.contact}</p>}
          <p className="mt-2 text-sm">
            {c.customer_kind === "external" ? "Заказов" : "Запросов"} — {c.requests} · Выдано —{" "}
            {c.completed}
          </p>
          {c.preferences && (
            <p className="text-muted-foreground mt-2 line-clamp-2 text-sm wrap-anywhere">
              {c.preferences}
            </p>
          )}
        </Link>
      ))}
      <nav className="flex gap-4 font-bold">
        {page > 1 && <Link href={link(page - 1)}>Назад</Link>}
        {data.length > 20 && <Link href={link(page + 1)}>Далее</Link>}
      </nav>
    </section>
  );
}
