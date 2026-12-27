import { MAX_PAGE } from "@/lib/navigation/pagination";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { WorkForm } from "./work-form";
import { field, primary, panel, quiet } from "./work-styles";

export async function Customers({
  page,
  customer,
  history,
}: {
  page: number;
  customer?: string;
  history: React.ReactNode;
}) {
  const db = await createClient();
  if (customer) {
    if (!z.uuid().safeParse(customer).success) notFound();
    const { data: card, error } = await db
      .rpc("my_customers", {})
      .eq("customer_id", customer)
      .maybeSingle();
    if (error) throw new Error("Не удалось открыть карточку");
    if (!card) notFound();
    return (
      <>
        <Link
          className="mb-4 inline-block text-sm font-bold underline"
          href={{ query: { tab: "clients" } }}
        >
          ← Все клиенты
        </Link>
        <article className={panel}>
          <h2 className="text-xl font-extrabold wrap-anywhere">{card.name || "Клиент"}</h2>
          <a
            href={"tel:" + card.phone}
            className="text-primary my-2 inline-block font-bold underline"
          >
            {card.phone}
          </a>
          <p className="text-sm">
            Запросов — {card.requests} · Выдано заказов — {card.completed}
          </p>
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
        </article>
        {history}
      </>
    );
  }
  const { data, error } = await db
    .rpc("my_customers", {})
    .order("last_seen", { ascending: false })
    .order("customer_id")
    .range((page - 1) * 20, page * 20);
  if (error) throw new Error("Не удалось загрузить клиентов");
  const link = (n: number) => ({ query: { tab: "clients", page: n } });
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
      {!data.length && (
        <p className={panel}>
          На этой странице нет клиентов. Карточка появится после первого запроса.
        </p>
      )}
      {data.slice(0, 20).map((c) => (
        <Link
          className={panel + " hover:border-primary block"}
          key={c.customer_id}
          href={{ query: { tab: "clients", client: c.customer_id } }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-extrabold wrap-anywhere">{c.name || c.phone}</h3>
            <span className="text-sm">
              Последний запрос ·{" "}
              {new Date(c.last_seen).toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" })}
            </span>
          </div>
          {c.name && <p className="text-sm">{c.phone}</p>}
          <p className="mt-2 text-sm">
            Запросов — {c.requests} · Выдано — {c.completed}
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
        {data.length > 20 && page < MAX_PAGE && <Link href={link(page + 1)}>Далее</Link>}
      </nav>
    </section>
  );
}
