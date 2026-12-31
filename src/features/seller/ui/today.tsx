import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { WorkshopTask } from "@/types/database";
import { nextDay, taskDay, taskLocalTime } from "../lib/tasks";
import { stageLabels } from "../lib/workshop";
import { WorkForm } from "./work-form";
import { field, panel, primary, quiet } from "./work-styles";

function TaskCard({ task, zone, now }: { task: WorkshopTask; zone: string; now: Date }) {
  const overdue = !task.completed_at && new Date(task.due_at) < now;
  const local = taskLocalTime(task.due_at, zone);
  const format = (instant: string) =>
    new Date(instant).toLocaleString("ru-RU", {
      timeZone: zone,
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  const values = (
    <>
      <input type="hidden" name="op" value="task_change" />
      <input type="hidden" name="id" value={task.id} />
      <input type="hidden" name="version" value={task.version} />
    </>
  );
  return (
    <article className={panel}>
      <h4 className="font-extrabold wrap-anywhere">{task.title}</h4>
      <p className={overdue ? "text-destructive my-2 text-sm" : "my-2 text-sm"}>
        {overdue ? "Просрочено · " : "Срок · "}
        <time dateTime={task.due_at}>{format(task.due_at)}</time>
      </p>
      {task.inquiry_id ? (
        <Link className={quiet} href={{ query: { tab: "orders", order: task.inquiry_id } }}>
          Связанный заказ
        </Link>
      ) : task.customer_id || task.external_customer_id ? (
        <Link
          className={quiet}
          href={{
            query: {
              tab: "clients",
              client: task.external_customer_id ?? task.customer_id,
              kind: task.external_customer_id ? "external" : "account",
            },
          }}
        >
          Карточка клиента
        </Link>
      ) : (
        <p className="text-muted-foreground text-sm">Без привязки</p>
      )}
      {task.completed_at ? (
        <p className="mt-3 text-sm">Выполнено · {format(task.completed_at)}</p>
      ) : (
        <div className="mt-4 space-y-3">
          <WorkForm>
            {values}
            <input type="hidden" name="complete" value="yes" />
            <button className={primary}>Выполнить</button>
          </WorkForm>
          <details>
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold underline">
              Перенести
            </summary>
            <WorkForm className="mt-2 space-y-3">
              {values}
              <label className="mt-4 block text-sm font-bold">
                Новый срок
                <input
                  className={field}
                  name="due"
                  type="datetime-local"
                  required
                  defaultValue={local}
                />
              </label>
              <button className={`${quiet} mt-3`}>Сохранить срок</button>
            </WorkForm>
          </details>
        </div>
      )}
    </article>
  );
}

async function Handovers({ seller, day, title }: { seller: string; day: string; title: string }) {
  const db = await createClient();
  const { data, error, count } = await db
    .from("inquiries")
    .select("id,brief,event_time,stage,phone,external_customers(name)", { count: "exact" })
    .eq("seller_id", seller)
    .eq("event_date", day)
    .in("stage", ["confirmed", "in_production", "ready"])
    .order("event_time", { nullsFirst: false })
    .order("id")
    .limit(20);
  if (error) throw new Error("Не удалось загрузить выдачи. Обновите страницу.");
  return (
    <section className="space-y-3" aria-label={title}>
      <h3 className="text-xl font-extrabold">
        {title} · {day.split("-").reverse().join(".")}
      </h3>
      {!data.length && <p className={panel}>Подтверждённых выдач нет.</p>}
      {data.map((order) => (
        <article key={order.id} className={panel}>
          <p className="mb-2 text-sm wrap-anywhere">
            {order.external_customers?.name || order.phone || "Клиент"}
          </p>
          <p className="text-sm font-bold">
            {order.event_time?.slice(0, 5) ?? "Время не указано"} · {stageLabels[order.stage]}
          </p>
          <h4 className="my-3 font-bold wrap-anywhere">{order.brief}</h4>
          <Link className={quiet} href={{ query: { tab: "orders", order: order.id } }}>
            Открыть заказ
          </Link>
        </article>
      ))}
      {count !== null && count > 20 && <p className="text-sm">Показаны первые 20 из {count}.</p>}
      <Link
        className="inline-flex min-h-11 items-center text-sm font-bold underline"
        href={{
          query: {
            tab: "calendar",
            month: day.slice(0, 7),
            day,
          },
        }}
      >
        Все заказы на эту дату в календаре
      </Link>
    </section>
  );
}

export async function Today({
  seller,
  zone,
  page,
  done,
  order,
  client,
  kind,
}: {
  seller: string;
  zone: string;
  page: number;
  done: boolean;
  order?: string;
  client?: string;
  kind: "account" | "external";
}) {
  const db = await createClient();
  const now = new Date();
  const today = taskDay(now, zone);
  const { count: overdueCount, error: countError } = await db
    .from("workshop_tasks")
    .select("id", { count: "exact", head: true })
    .eq("seller_id", seller)
    .is("completed_at", null)
    .lt("due_at", now.toISOString());
  if (countError) throw new Error("Не удалось проверить просроченные дела.");
  let link = "";
  let label = "";
  if (order && client) notFound();
  if (order) {
    if (!z.uuid().safeParse(order).success) notFound();
    const { data, error } = await db
      .from("inquiries")
      .select("id,brief")
      .eq("seller_id", seller)
      .eq("id", order)
      .maybeSingle();
    if (error) throw new Error("Не удалось загрузить заказ для дела.");
    if (!data) notFound();
    link = "order:" + data.id;
    label = "Заказ: " + data.brief;
  } else if (client) {
    if (!z.uuid().safeParse(client).success) notFound();
    const { data, error } = await db
      .rpc("my_customers", {})
      .eq("customer_id", client)
      .eq("customer_kind", kind)
      .maybeSingle();
    if (error) throw new Error("Не удалось загрузить клиента для дела.");
    if (!data) notFound();
    link = kind + ":" + data.customer_id;
    label = "Клиент: " + (data.name || data.phone || "Клиент Lakomio");
  }
  const query = db
    .from("workshop_tasks")
    .select(
      "id,seller_id,title,due_at,inquiry_id,customer_id,external_customer_id,completed_at,version"
    )
    .eq("seller_id", seller);
  if (done) query.not("completed_at", "is", null).order("completed_at", { ascending: false });
  else query.is("completed_at", null).order("due_at");
  const { data: tasks, error } = await query.order("id").range((page - 1) * 20, page * 20);
  if (error) throw new Error("Не удалось загрузить дела. Обновите страницу.");
  const shown = tasks.slice(0, 20);
  const group = (task: WorkshopTask) =>
    done
      ? "Выполненные"
      : new Date(task.due_at) < now
        ? "Просроченные"
        : taskDay(new Date(task.due_at), zone) === today
          ? "На сегодня"
          : "Предстоящие";
  const href = (n: number) => ({ query: { tab: "today", tasks: done ? "done" : "open", page: n } });
  return (
    <div className="space-y-7">
      <header>
        <h2 className="text-2xl font-extrabold">Сегодня</h2>
        <p className="text-muted-foreground mt-2 text-sm">
          Даты и время — {zone}. Дела сохраняются между устройствами.
        </p>
        <a className="inline-flex min-h-11 items-center text-sm font-bold underline" href="">
          Обновить список
        </a>
        <div className="mt-2">
          <Link className={quiet} href="/seller/cabinet?tab=today#tasks">
            {overdueCount ? `Просрочено дел: ${overdueCount}` : "К активным делам"}
          </Link>
        </div>
      </header>
      <details key={link} className={panel} open={Boolean(link)}>
        <summary className="min-h-11 cursor-pointer text-lg font-bold">Новое дело</summary>
        <WorkForm reset className="mt-4 space-y-4">
          <input type="hidden" name="op" value="task_create" />
          <input type="hidden" name="link" value={link} />
          {label ? (
            <p className="text-sm wrap-anywhere">{label}</p>
          ) : (
            <p className="text-sm">
              Без привязки. Чтобы связать дело, откройте нужный заказ или карточку клиента и
              выберите «Добавить дело».
            </p>
          )}
          {link && (
            <Link className="text-sm font-bold underline" href={{ query: { tab: "today" } }}>
              Создать без привязки
            </Link>
          )}
          <label className="mt-4 block text-sm font-bold">
            Что сделать
            <input
              className={field}
              name="title"
              maxLength={200}
              required
              placeholder="Например, купить коробку для торта"
            />
          </label>
          <label className="mt-4 block text-sm font-bold">
            Срок дела
            <input
              className={field}
              name="due"
              type="datetime-local"
              required
              defaultValue={today + "T18:00"}
            />
          </label>
          <p className="text-muted-foreground mt-3 text-sm">
            Срок в часовом поясе {zone}. Дело видно только вам. Сообщение клиенту не отправится.
          </p>
          <button className={`${primary} mt-4`}>Добавить дело</button>
        </WorkForm>
      </details>
      <Handovers seller={seller} day={today} title="Выдачи сегодня" />
      <Handovers seller={seller} day={nextDay(today)} title="Выдачи завтра" />
      <section id="tasks" className="scroll-mt-24 space-y-4" aria-label="Дела мастера">
        <h2 className="text-2xl font-extrabold">Дела мастера</h2>
        <nav className="flex flex-wrap gap-2" aria-label="Состояние дел">
          <Link
            className={done ? quiet : primary}
            aria-current={!done ? "page" : undefined}
            href={{ query: { tab: "today", tasks: "open" } }}
          >
            Активные
          </Link>
          <Link
            className={done ? primary : quiet}
            aria-current={done ? "page" : undefined}
            href={{ query: { tab: "today", tasks: "done" } }}
          >
            Выполненные
          </Link>
        </nav>
        {!shown.length && (
          <p className={panel}>
            {done
              ? "Выполненных дел пока нет."
              : page > 1
                ? "На этой странице дел нет."
                : "Активных дел пока нет. Добавьте первое дело."}
          </p>
        )}
        {(done ? ["Выполненные"] : ["Просроченные", "На сегодня", "Предстоящие"]).map((name) => {
          const rows = shown.filter((task) => group(task) === name);
          return (
            rows.length > 0 && (
              <section key={name} className="space-y-3">
                <h3 className="text-lg font-extrabold">{name}</h3>
                {rows.map((task) => (
                  <TaskCard key={task.id + task.version} task={task} zone={zone} now={now} />
                ))}
              </section>
            )
          );
        })}
        <nav className="flex flex-wrap gap-3" aria-label="Страницы дел">
          {page > 1 && (
            <Link className={quiet} href={href(page - 1)}>
              Предыдущие дела
            </Link>
          )}
          {tasks.length > 20 && (
            <Link className={quiet} href={href(page + 1)}>
              Следующие дела
            </Link>
          )}
        </nav>
      </section>
    </div>
  );
}
